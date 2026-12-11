import { BadgeModel, PortfolioModel, TradeModel, UserModel } from '@/lib/models/schemas';
import { adjustBalance } from '@/lib/ledger';
import { cached } from '@/lib/memo-cache';
import { currentPrices, valuePortfolio } from '@/lib/snapshots';

export const BADGE_REWARDS: Record<string, number> = {
  legendary: 5000,
  epic: 2500,
  rare: 1000,
  common: 500,
};

export interface AwardedBadge {
  id: string;
  title: string;
  reward: number;
}

/**
 * Server-side badge evaluation. Each award is a single conditional update
 * (`badgeIds` must not already contain the id), so a badge and its cash reward
 * can only ever be granted once, even under concurrent calls.
 */
export async function checkAndAwardBadges(userId: string): Promise<AwardedBadge[]> {
  const [user, allBadges, trades, portfolio] = await Promise.all([
    UserModel.findById(userId, { badgeIds: 1, portfolioValue: 1, maxPortfolioValue: 1, cashBalance: 1, cashEarned: 1, loginStreak: 1, netContributions: 1, lowestProfitPercent: 1 }).lean(),
    cached('badges-full', 10 * 60_000, () => BadgeModel.find({}).lean().exec()),
    TradeModel.find({ userId }, { totalAmount: 1, assetType: 1 }).lean(),
    PortfolioModel.findOne({ userId, mode: 'simulated' }, { holdings: 1 }).lean(),
  ]);
  if (!user || allBadges.length === 0) return [];

  const earned = new Set(user.badgeIds || []);
  const holdings = portfolio?.holdings || [];
  const prices = await currentPrices().catch(() => ({} as Record<string, number>));
  const { totalValue } = valuePortfolio(user.cashBalance ?? 0, holdings, prices);
  const contributed = user.netContributions ?? 10000;
  const profit = totalValue - contributed;
  const profitPercent = contributed > 0 ? (profit / contributed) * 100 : 0;
  const lowestPercent = Math.min(user.lowestProfitPercent ?? 0, profitPercent);
  if (lowestPercent < (user.lowestProfitPercent ?? 0)) {
    await UserModel.updateOne({ _id: userId }, { $min: { lowestProfitPercent: lowestPercent } });
  }

  const conditions: Record<string, boolean> = {
    first_trade: trades.length > 0,
    active_trader: trades.length >= 10,
    high_roller: trades.some((t) => t.totalAmount > 10000),
    crypto_pioneer: trades.some((t) => t.assetType === 'crypto'),
    stock_specialist: trades.some((t) => t.assetType === 'stock'),
    diversifier: holdings.length >= 5,
    dollar_millionaire: totalValue >= 1_000_000,
    megawhale: trades.some((t) => t.totalAmount >= 50000),
    cash_collector: (user.cashEarned || 0) >= 100000,
    // Profit = portfolio value - money put in (start, deposits, bonuses, rewards).
    profit_target: profit >= 20000,
    profit_master: profit >= 50000,
    streak_badge: (user.loginStreak || 0) >= 5,
    // Was down 50% or more at some point, and is back in profit now.
    comeback_kid: lowestPercent <= -50 && profit > 0,
  };

  const awarded: AwardedBadge[] = [];
  for (const badge of allBadges) {
    if (earned.has(badge.id) || !conditions[badge.id]) continue;
    const reward = BADGE_REWARDS[badge.rarity] ?? BADGE_REWARDS.common;
    const res = await adjustBalance({
      userId,
      amount: reward,
      type: 'achievement',
      description: `Achievement Unlocked: ${badge.title}`,
      reference: badge.id,
      extraFilter: { badgeIds: { $ne: badge.id } },
      extraInc: { cashEarned: reward },
      addBadgeId: badge.id,
    });
    if (res) awarded.push({ id: badge.id, title: badge.title, reward });
  }
  return awarded;
}
