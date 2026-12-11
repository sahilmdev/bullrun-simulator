import type { ClientSession, Types } from 'mongoose';
import { UserModel } from '@/lib/models/schemas';

export type LedgerType = 'initial' | 'trade' | 'achievement' | 'daily-bonus' | 'manual-add';

const MAX_HISTORY = 500;

/**
 * Atomically adjusts a user's cash balance and appends a balance-history entry
 * whose `balanceAfter` is computed inside MongoDB, so concurrent requests can't
 * overwrite each other. `extraFilter` lets callers add conditions (e.g. "bonus
 * not yet claimed today"); returns null if the filter didn't match.
 */
export async function adjustBalance(opts: {
  userId: Types.ObjectId | string;
  amount: number;
  type: LedgerType;
  description: string;
  reference?: string;
  extraFilter?: Record<string, unknown>;
  extraSet?: Record<string, unknown>;
  extraInc?: Record<string, number>;
  addBadgeId?: string;
  session?: ClientSession;
}) {
  const { userId, amount, type, description, reference, extraFilter = {}, extraSet = {}, extraInc = {}, addBadgeId, session } = opts;
  const now = new Date();
  // Anything that isn't a trade (deposits, bonuses, rewards, admin changes)
  // moves the contribution total, so profit = value - contributions.
  const allInc: Record<string, number> =
    type === 'trade' ? extraInc : { ...extraInc, netContributions: (extraInc.netContributions ?? 0) + amount };
  const incs = Object.fromEntries(
    Object.entries(allInc).map(([k, v]) => [
      k,
      { $add: [{ $ifNull: ['$' + k, k === 'netContributions' ? 10000 : 0] }, v] },
    ])
  );

  const pipeline = [
    {
      $set: {
        cashBalance: { $add: [{ $ifNull: ['$cashBalance', 0] }, amount] },
        ...incs,
        ...extraSet,
        ...(addBadgeId ? { badgeIds: { $concatArrays: [{ $ifNull: ['$badgeIds', []] }, [addBadgeId]] } } : {}),
      },
    },
    {
      $set: {
        balanceHistory: {
          $slice: [
            {
              $concatArrays: [
                { $ifNull: ['$balanceHistory', []] },
                [{ type, amount, description, reference, balanceAfter: '$cashBalance', createdAt: now }],
              ],
            },
            -MAX_HISTORY,
          ],
        },
        updatedAt: now,
      },
    },
  ];

  return UserModel.findOneAndUpdate({ _id: userId, ...extraFilter }, pipeline as any, {
    new: true,
    session,
    projection: { password: 0, balanceHistory: 0 },
  }).lean();
}
