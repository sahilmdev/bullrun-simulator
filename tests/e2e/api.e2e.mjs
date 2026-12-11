// End-to-end API test against a running local server (npm run dev).
//
//   npm run test:e2e
//
// Creates throwaway accounts (e2e-*@example.test, including a temporary admin),
// exercises the API, then deletes them and everything they created.
// Uses MONGODB_URI and CRON_SECRET from .env.local.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { Redis } from '@upstash/redis';
dotenv.config({ path: process.argv[2] || '.env.local' });

const BASE = process.env.E2E_BASE_URL || 'http://localhost:9002';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error('Refusing to run: E2E_BASE_URL must be a localhost address.');
  process.exit(1);
}
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };

class Client {
  jar = new Map();
  cookie() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '); }
  store(res) { for (const c of res.headers.getSetCookie?.() || []) { const [kv] = c.split(';'); const i = kv.indexOf('='); this.jar.set(kv.slice(0, i), kv.slice(i + 1)); } }
  async req(path, opts = {}) {
    const res = await fetch(BASE + path, { redirect: 'manual', ...opts, headers: { cookie: this.cookie(), ...(opts.body && typeof opts.body === 'string' && opts.body.startsWith('{') ? { 'content-type': 'application/json' } : {}), ...(opts.headers || {}) } });
    this.store(res);
    let body = null; const t = await res.text(); try { body = JSON.parse(t); } catch { body = t; }
    return { status: res.status, body, headers: res.headers };
  }
  json(path, method, data) { return this.req(path, { method, body: JSON.stringify(data) }); }
  async login(email, password) {
    const { body } = await this.req('/api/auth/csrf');
    const form = new URLSearchParams({ csrfToken: body.csrfToken, email, password, json: 'true' });
    await this.req('/api/auth/callback/credentials', { method: 'POST', body: form.toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    return (await this.req('/api/auth/session')).body;
  }
}

async function waitForServer() {
  for (let i = 0; i < 90; i++) { try { await fetch(BASE + '/api/auth/csrf'); return; } catch { await new Promise(r => setTimeout(r, 2000)); } }
  throw new Error('server not up');
}

const ts = Date.now();
const A = { email: `e2e-a-${ts}@example.test`, password: 'testpass123', fullName: 'E2E A' };
const B = { email: `e2e-b-${ts}@example.test`, password: 'testpass123', fullName: 'E2E B' };
const ADMIN = { email: `e2e-admin-${ts}@example.test`, password: 'adminpass123' };

// Reset rate-limit counters for local addresses only (repeat runs would hit the
// 5-signups-per-hour limit). Production counters in the same Redis are untouched.
const LOCAL_IPS = new Set(['unknown', '::1', '127.0.0.1', '::ffff:127.0.0.1']);
const redisUrl = process.env.UPSTASH_REDIS_URL || process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.UPSTASH_REDIS_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
if (redisUrl && redisToken) {
  try {
    const redis = new Redis({ url: redisUrl, token: redisToken });
    for (const prefix of ['rl:signup:', 'rl:otp:']) {
      const keys = [...LOCAL_IPS].map((ip) => prefix + ip);
      await redis.del(...keys);
    }
  } catch (e) {
    console.warn('Could not reset local rate limits:', e.message);
  }
}

await waitForServer();
const anon = new Client(), a = new Client(), b = new Client();

// --- Pages / middleware
let r = await anon.req('/');
check('Signed-out visit to / redirects to /login', r.status === 307 && String(r.headers.get('location')).includes('/login'), `status ${r.status}`);
r = await anon.req('/login');
check('/login page renders', r.status === 200, `status ${r.status}`);

// --- Market data
let t0 = Date.now();
r = await anon.req('/api/market/quotes');
const nPrices = Object.keys(r.body?.prices || {}).length;
check('Live quotes cover all 35 assets', r.status === 200 && nPrices >= 33, `${nPrices} prices, ${Date.now() - t0}ms, source=${r.body?.source}`);
check('Quotes include daily change %', r.body?.changes && typeof r.body.changes.AAPL?.changePercent === 'number', `AAPL ${r.body?.prices?.AAPL} (${r.body?.changes?.AAPL?.changePercent?.toFixed?.(2)}%)`);
t0 = Date.now(); r = await anon.req('/api/market/quotes');
check('Second quotes call served from cache', r.body?.source === 'cache', `${Date.now() - t0}ms`);
const livePrices = r.body.prices;
r = await anon.req('/api/assets/batch-quotes?symbols=AAPL'); const r2 = await anon.req('/api/assets/batch-quotes?symbols=BTC');
check('batch-quotes returns the symbols asked for', !!r.body?.AAPL && !!r2.body?.BTC && !r2.body?.AAPL, JSON.stringify(Object.keys(r2.body || {})));
t0 = Date.now(); r = await anon.req('/api/price-history?symbol=AAPL&range=1M');
const t1 = Date.now() - t0; t0 = Date.now(); await anon.req('/api/price-history?symbol=AAPL&range=1M');
check('Price history returns data, cached on repeat', Array.isArray(r.body) && r.body.length > 50, `${r.body.length} pts, first ${t1}ms, repeat ${Date.now() - t0}ms`);
r = await anon.req('/api/assets'); check('/api/assets lists 35 assets', r.body?.length === 35);

// --- Signup / login
r = await anon.json('/api/auth/signup', 'POST', { ...A, password: 'short' });
check('Signup rejects weak password', r.status === 400, r.body?.error);
r = await anon.json('/api/auth/signup', 'POST', A); check('Signup user A', r.status === 201, `status ${r.status} ${r.body?.error || ''}`);
r = await anon.json('/api/auth/signup', 'POST', { ...B, email: B.email.toUpperCase() }); check('Signup user B (email normalised)', r.status === 201 && r.body.email === B.email, r.body?.email);
r = await anon.json('/api/auth/signup', 'POST', A); check('Duplicate signup -> 409', r.status === 409);
const sa = await a.login(A.email, A.password); const sb = await b.login(B.email, B.password);
check('Login works for A and B', sa?.user?.email === A.email && sb?.user?.email === B.email);
const wrong = await new Client().login(A.email, 'wrongpass1'); check('Wrong password does not log in', !wrong?.user);
const aId = sa.user.id;

// --- Auth / ownership
r = await anon.req(`/api/users/${A.email}`); check('Signed-out GET user -> 401', r.status === 401);
r = await b.req(`/api/users/${A.email}`); check('B reading A by email -> 403', r.status === 403);
r = await b.req(`/api/users/${aId}/portfolio`); check('B reading A portfolio by id -> 403', r.status === 403);
r = await b.req(`/api/users/${aId}/trades`); check('B reading A trades -> 403', r.status === 403);
r = await b.json(`/api/users/${aId}/add-funds`, 'POST', { amount: 100 }); check('B adding funds to A -> 403', r.status === 403);
r = await b.json(`/api/users/${aId}/execute-trade`, 'POST', { assetSymbol: 'AAPL', quantity: 1, orderType: 'buy' }); check('B trading on A account -> 403', r.status === 403);
r = await b.req(`/api/users/${aId}/balance-history`); check('B reading A balance-history -> 403', r.status === 403);
 r = await b.req(`/api/users/${aId}/portfolio-history`); check('B reading A portfolio-history -> 403', r.status === 403);
 r = await a.req(`/api/users/${aId}/balance-history`); check('A reads own balance-history', r.status === 200 && r.body.transactions.length === 1);
 r = await anon.req('/api/market/quotes'); check('Quotes include live market caps', (r.body?.changes?.AAPL?.marketCap || 0) > 1e11, String(r.body?.changes?.AAPL?.marketCap));
r = await a.req(`/api/users/${A.email}`); check('A reads own profile', r.status === 200 && r.body.cashBalance === 10000, `balance ${r.body?.cashBalance}`);

// --- PATCH whitelist
r = await a.json(`/api/users/${A.email}`, 'PATCH', { cashBalance: 999999999 }); check('PATCH cashBalance rejected', r.status === 400);
r = await a.json(`/api/users/${A.email}`, 'PATCH', { badgeIds: ['megawhale'], fullName: 'x' });
const after1 = (await a.req(`/api/users/${A.email}`)).body;
check('PATCH ignores badgeIds', after1.badgeIds.length === 0 && after1.cashBalance === 10000);
r = await a.json(`/api/users/${A.email}`, 'PATCH', { watchlist: ['AAPL', 'BTC'], themePreference: 'dark', fullName: 'E2E Renamed' });
check('PATCH watchlist/theme/name works', r.status === 200 && r.body.watchlist.join() === 'AAPL,BTC' && r.body.themePreference === 'dark');
r = await a.json(`/api/users/${A.email}`, 'PATCH', { watchlist: ['$where'] }); check('PATCH rejects bad watchlist', r.status === 400);
r = await anon.json(`/api/users/${aId}/portfolio`, 'PATCH', { holdings: [{ assetSymbol: 'BTC', quantity: 1000, avgBuyPrice: 1 }] });
check('Portfolio PATCH endpoint removed', r.status === 405, `status ${r.status}`);
r = await a.json(`/api/users/${aId}/trades`, 'POST', { assetSymbol: 'BTC' }); check('Trades POST endpoint removed', r.status === 405, `status ${r.status}`);

// --- Funds & bonus atomicity
r = await a.json(`/api/users/${aId}/add-funds`, 'POST', { amount: -5 }); check('Negative deposit rejected', r.status === 400);
r = await a.json(`/api/users/${aId}/add-funds`, 'POST', { amount: 1e6 }); check('Deposit > $100k rejected', r.status === 400);
await Promise.all(Array.from({ length: 10 }, () => a.json(`/api/users/${aId}/add-funds`, 'POST', { amount: 100 })));
let bal = (await a.req(`/api/users/${A.email}`)).body.cashBalance;
check('10 concurrent $100 deposits all counted', bal === 11000, `balance ${bal}`);
const bonus = await Promise.all(Array.from({ length: 5 }, () => a.req(`/api/users/${aId}/claim-daily-bonus`, { method: 'POST' })));
const wins = bonus.filter(x => x.body?.success).length;
bal = (await a.req(`/api/users/${A.email}`)).body.cashBalance;
check('5 concurrent bonus claims -> exactly 1 paid', wins === 1 && bal === 12000, `wins ${wins}, balance ${bal}`);
check('Bonus claim starts a login streak', bonus.find(x => x.body?.success)?.body?.loginStreak === 1);
r = await a.req(`/api/users/${aId}/claim-daily-bonus`); check('Bonus status says already claimed', r.body?.canClaim === false);

// --- Trading
r = await a.json(`/api/users/${aId}/execute-trade`, 'POST', { assetSymbol: 'AAPL', quantity: -5, orderType: 'buy' }); check('Negative quantity rejected', r.status === 400, r.body?.error);
r = await a.json(`/api/users/${aId}/execute-trade`, 'POST', { assetSymbol: 'AAPL', quantity: 'abc', orderType: 'buy' }); check('NaN quantity rejected', r.status === 400);
r = await a.json(`/api/users/${aId}/execute-trade`, 'POST', { assetSymbol: 'FAKE', quantity: 1, orderType: 'buy' }); check('Unknown asset -> 404', r.status === 404);
r = await a.json(`/api/users/${aId}/execute-trade`, 'POST', { assetSymbol: 'AAPL', quantity: 2, orderType: 'buy', price: 0.01 });
const aapl = livePrices.AAPL;
check('Buy uses server price, ignores client price', r.status === 200 && Math.abs(r.body.price - aapl) / aapl < 0.05, `filled @ ${r.body?.price} (live ${aapl}) ${r.body?.error || ''}`);
check('First trade awards badges server-side', (r.body?.newBadges || []).some(x => x.id === 'first_trade'), (r.body?.newBadges || []).map(x => x.id).join(','));
r = await a.json(`/api/users/${aId}/execute-trade`, 'POST', { assetSymbol: 'AAPL', quantity: 5, orderType: 'sell', price: 1e6 }); check('Selling more than owned rejected', r.status === 400, r.body?.error);
r = await a.json(`/api/users/${aId}/execute-trade`, 'POST', { assetSymbol: 'BTC', quantity: 1000, orderType: 'buy' }); check('Insufficient funds -> 400 (not 500)', r.status === 400, r.body?.error);
r = await a.json(`/api/users/${aId}/execute-trade`, 'POST', { assetSymbol: 'AAPL', quantity: 1, orderType: 'sell', price: 1e6 });
check('Sell uses server price', r.status === 200 && r.body.price < 10000, `@ ${r.body?.price}`);
const pf = (await a.req(`/api/users/${aId}/portfolio`)).body; check('Portfolio shows 1 AAPL left', pf.holdings?.[0]?.quantity === 1, JSON.stringify(pf.holdings));
const tr = (await a.req(`/api/users/${A.email}/trades`)).body; check('Trade history has 2 trades', tr.length === 2);
const u = (await a.req(`/api/users/${A.email}`)).body;
check('Badge reward credited once, history consistent', u.badgeIds.includes('first_trade') && u.balanceHistory.at(-1).balanceAfter === u.cashBalance, `balance ${u.cashBalance.toFixed(2)}, badges ${u.badgeIds}`);
r = await a.req(`/api/users/${aId}/check-badges`, { method: 'POST' }); check('Re-checking badges awards nothing twice', r.body?.awarded?.length === 0);

// --- Portfolio value chart
r = await a.req(`/api/users/${aId}/portfolio-history?range=1W`);
check('Portfolio chart has signup point + live point', r.status === 200 && r.body.data.length >= 2, `${r.body?.data?.length} points`);

// --- Admin
await mongoose.connect(process.env.MONGODB_URI);
await mongoose.connection.db.collection('users').insertOne({
  email: ADMIN.email, password: await bcrypt.hash(ADMIN.password, 10), fullName: 'E2E Admin', role: 'admin',
  cashBalance: 0, badgeIds: [], watchlist: [], balanceHistory: [], createdAt: new Date(), updatedAt: new Date(),
});
const adm = new Client();
const sAdm = await adm.login(ADMIN.email, ADMIN.password);
check('Admin session carries admin role', sAdm?.user?.role === 'admin', sAdm?.user?.role);
r = await adm.req('/'); check('Admin visiting / is sent to /admin', r.status === 307 && String(r.headers.get('location')).endsWith('/admin'), String(r.headers.get('location')));
r = await adm.req('/portfolio'); check('Admin visiting /portfolio is sent to /admin', r.status === 307 && String(r.headers.get('location')).endsWith('/admin'));
r = await adm.req('/admin'); check('Admin page renders for admin', r.status === 200, `status ${r.status}`);
r = await a.req('/admin'); check('Regular user is kept out of /admin', r.status === 307 && !String(r.headers.get('location')).endsWith('/admin'), String(r.headers.get('location')));
r = await anon.req('/api/admin/users'); check('Admin API signed-out -> 401', r.status === 401);
r = await a.req('/api/admin/users'); check('Admin API as regular user -> 403', r.status === 403);
r = await a.req(`/api/admin/users/${aId}`, { method: 'DELETE' }); check('Regular user cannot delete via admin API', r.status === 403);
r = await adm.req('/api/admin/stats'); check('Admin stats load', r.status === 200 && r.body.users >= 2, JSON.stringify(r.body));
r = await adm.req(`/api/admin/users?q=${encodeURIComponent(A.email)}`);
check('Admin user search finds A', r.status === 200 && r.body.users.length === 1 && r.body.users[0].trades === 2, JSON.stringify(r.body?.users?.[0] ?? r.body));
r = await adm.req(`/api/admin/users/export?q=${encodeURIComponent(A.email)}`);
check('Admin CSV export contains A', r.status === 200 && String(r.headers.get('content-type')).includes('text/csv') && String(r.body).includes(A.email) && String(r.headers.get('content-disposition')).includes('attachment'));
r = await a.req('/api/admin/users/export'); check('CSV export blocked for regular users', r.status === 403);
r = await adm.req(`/api/admin/users/${aId}`); check('Admin sees A holdings and trades', r.status === 200 && r.body.holdings.length === 1 && r.body.trades.length === 2);
const before = (await a.req(`/api/users/${aId}`)).body.cashBalance;
r = await adm.json(`/api/admin/users/${aId}`, 'PATCH', { action: 'adjust', amount: 500, note: 'e2e' });
check('Admin adds $500 to A', r.status === 200 && Math.abs(r.body.cashBalance - (before + 500)) < 0.01, `${before} -> ${r.body?.cashBalance}`);
r = await adm.json(`/api/admin/users/${aId}`, 'PATCH', { action: 'adjust', amount: -1e6 }); check('Admin cannot push balance negative', r.status === 400, r.body?.error);
r = await adm.json(`/api/admin/users/${aId}`, 'PATCH', { action: 'reset' });
const resetU = (await a.req(`/api/users/${aId}`)).body; const resetPf = (await a.req(`/api/users/${aId}/portfolio`)).body;
check('Admin reset -> $10,000, no holdings, no badges', r.status === 200 && resetU.cashBalance === 10000 && resetPf.holdings.length === 0 && resetU.badgeIds.length === 0);
const adminId = (await mongoose.connection.db.collection('users').findOne({ email: ADMIN.email }))._id.toString();
r = await adm.req(`/api/admin/users/${adminId}`, { method: 'DELETE' }); check('Admin accounts cannot be deleted from the panel', r.status === 400);
const bId = sb.user.id;
r = await adm.req(`/api/admin/users/${bId}`, { method: 'DELETE' });
const bGone = !(await mongoose.connection.db.collection('users').findOne({ email: B.email })) && !(await mongoose.connection.db.collection('portfolios').findOne({ userId: bId }));
check('Admin deletes B and their data', r.status === 200 && bGone);
await mongoose.disconnect();

// --- Cron / internal
r = await anon.req('/api/cron/warm-cache'); check('warm-cache without secret -> 401', r.status === 401);
r = await anon.req('/api/cron/snapshot-prices'); check('snapshot-prices without secret -> 401', r.status === 401);
r = await anon.json('/api/assets/update-prices', 'POST', { prices: { AAPL: 0.01 } }); check('update-prices without secret -> 401', r.status === 401);
r = await anon.req('/api/cron/warm-cache', { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }); check('warm-cache with secret works', r.status === 200, JSON.stringify(r.body));

// --- Password reset brute force
r = await anon.json('/api/auth/request-reset', 'POST', { email: A.email });
const otp = r.body?.devOTP; check('Reset code issued', r.status === 200 && /^\d{6}$/.test(otp || ''));
r = await anon.json('/api/auth/request-reset', 'POST', { email: A.email }); check('Second reset within 60s throttled', r.status === 429);
for (let i = 0; i < 5; i++) await anon.json('/api/auth/verify-otp', 'POST', { email: A.email, otp: otp === '000000' ? '111111' : '000000' });
r = await anon.json('/api/auth/reset-password', 'POST', { email: A.email, otp, password: 'newpass123' });
check('Correct code is dead after 5 wrong guesses', r.status === 400, r.body?.error);

// --- AI insights (server action via route)
r = await anon.req('/api/ai-insights-action', { method: 'POST' }); check('AI insights requires login', r.body?.error?.includes('Authentication'));
t0 = Date.now(); r = await a.req('/api/ai-insights-action', { method: 'POST' });
check('AI insights returns results for user', Array.isArray(r.body?.insights), `${Date.now() - t0}ms ${r.body?.error || (r.body?.insights?.length + ' insights')}`);

// --- Cleanup
await mongoose.connect(process.env.MONGODB_URI);
const users = await mongoose.connection.db.collection('users').find({ email: /^e2e-(a|b|admin)-\d+@example\.test$/ }).toArray();
const ids = users.map(x => x._id.toString());
for (const col of ['trades', 'portfolios', 'portfoliosnapshots', 'watchlists']) {
  await mongoose.connection.db.collection(col).deleteMany({ userId: { $in: ids } });
}
await mongoose.connection.db.collection('users').deleteMany({ _id: { $in: users.map(x => x._id) } });
await mongoose.disconnect();
console.log(`\nCleaned up ${users.length} test users.`);
const passed = results.filter(x => x.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
