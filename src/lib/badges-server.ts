import { BadgeModel, PortfolioModel, TradeModel, UserModel } from '@/lib/models/schemas';
import { adjustBalance } from '@/lib/ledger';
import { cached } from '@/lib/memo-cache';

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
    UserModel.findById(userId, { badgeIds: 1, portfolioValue: 1, maxPortfolioValue: 1, totalReturn: 1, cashEarned: 1 }).lean(),
    cached('badges-full', 10 * 60_000, () => BadgeModel.find({}).lean()),
    TradeModel.find({ userId }, { totalAmount: 1, assetType: 1 }).lean(),
    PortfolioModel.findOne({ userId, mode: 'simulated' }, { holdings: 1 }).lean(),
  ]);
  if (!user || allBadges.length === 0) return [];

  const earned = new Set(user.badgeIds || []);
  const holdings = portfolio?.holdings || [];
  const maxValue = user.maxPortfolioValue || 0;

  const conditions: Record<string, boolean> = {
    first_trade: trades.length > 0,
    active_trader: trades.length >= 10,
    high_roller: trades.some((t) => t.totalAmount > 10000),
    crypto_pioneer: trades.some((t) => t.assetType === 'crypto'),
    stock_specialist: trades.some((t) => t.assetType === 'stock'),
    diversifier: holdings.length >= 5,
    dollar_millionaire: (user.portfolioValue || 0) >= 1_000_000,
    megawhale: trades.some((t) => t.totalAmount >= 50000),
    cash_collector: (user.cashEarned || 0) >= 100000,
    profit_master: (user.totalReturn || 0) >= 50000,
    comeback_kid: maxValue >= 10000 && (user.portfolioValue || 0) >= maxValue * 0.5 && (user.totalReturn || 0) > 0,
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
