/**
 * Creates (or promotes) an admin account.
 *
 *   npm run create-admin -- admin@bullrun.com
 *   npm run create-admin -- someone@example.com --promote   (turn an existing player into an admin)
 *
 * You'll be asked for the password (typing is hidden). It is hashed here and
 * only the hash is stored. If the email already exists, that account becomes
 * an admin and its password is replaced.
 *
 * Uses MONGODB_URI from .env.local, or from the environment if already set
 * (e.g. to point at a different database).
 */
import dotenv from 'dotenv';
import path from 'path';
import readline from 'readline';

dotenv.config({ path: path.join(process.cwd(), '.env.local') });

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    let muted = false;
    out._writeToOutput = (s: string) => {
      if (!muted) out.output.write(s);
      else if (s.includes('\n') || s.includes('\r')) out.output.write('\n');
      else out.output.write('*');
    };
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
    muted = true;
  });
}

async function main() {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('Usage: npm run create-admin -- <email>');
    process.exit(1);
  }

  const { validatePassword } = await import('../lib/password');
  const password = process.env.ADMIN_PASSWORD || (await askHidden(`Password for ${email}: `));
  const pwError = validatePassword(password);
  if (pwError) {
    console.error(pwError);
    process.exit(1);
  }
  if (!process.env.ADMIN_PASSWORD) {
    const again = await askHidden('Repeat password: ');
    if (again !== password) {
      console.error('Passwords do not match');
      process.exit(1);
    }
  }

  // bcryptjs is CommonJS: under tsx's dynamic import its functions sit on `default`.
  const bcryptMod = await import('bcryptjs');
  const hash = (bcryptMod.hash ?? (bcryptMod as unknown as { default: typeof bcryptMod }).default.hash) as typeof bcryptMod.hash;
  const { default: connectToDatabase } = await import('../lib/mongodb');
  const { UserModel } = await import('../lib/models/schemas');
  const mongoose = (await import('mongoose')).default;

  await connectToDatabase();
  const hashed = await hash(password, 12);
  const existing = await UserModel.findOne({ email });

  if (existing && existing.role !== 'admin' && !process.argv.includes('--promote')) {
    console.error(
      `${email} is an existing player account. Re-run with --promote to make it an admin\n` +
        '(its password will be replaced; its portfolio and history are kept).'
    );
    await mongoose.disconnect();
    process.exit(1);
  }

  if (existing) {
    await UserModel.updateOne({ _id: existing._id }, { $set: { role: 'admin', password: hashed } });
    console.log(`Updated ${email}: now an admin, password replaced.`);
  } else {
    await UserModel.create({
      email,
      password: hashed,
      fullName: 'Admin',
      role: 'admin',
      cashBalance: 0,
      balanceHistory: [],
      badgeIds: [],
      watchlist: [],
    });
    console.log(`Created admin account ${email}.`);
  }

  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
