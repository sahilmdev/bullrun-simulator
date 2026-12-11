'use client';

import type { useToast } from '@/hooks/use-toast';

type Toast = ReturnType<typeof useToast>['toast'];

export interface AwardedBadge {
  id: string;
  title: string;
  reward: number;
}

export function showBadgeToasts(awarded: AwardedBadge[], toast: Toast) {
  for (const b of awarded) {
    toast({
      title: '🎉 Achievement Unlocked!',
      description: `You've earned the "${b.title}" badge and a $${b.reward.toLocaleString()} reward!`,
      duration: 7000,
    });
  }
}

/**
 * Asks the server to evaluate badges. All checks and cash rewards happen
 * server-side (see src/lib/badges-server.ts); the client only shows toasts.
 */
export async function checkAndAwardBadges(userId: string, toast: Toast): Promise<string[]> {
  if (!userId) return [];
  try {
    const res = await fetch(`/api/users/${encodeURIComponent(userId)}/check-badges`, { method: 'POST' });
    if (!res.ok) return [];
    const { awarded = [] } = (await res.json()) as { awarded?: AwardedBadge[] };
    showBadgeToasts(awarded, toast);
    return awarded.map((b) => b.id);
  } catch (error) {
    console.error('Badge check failed:', error);
    return [];
  }
}
