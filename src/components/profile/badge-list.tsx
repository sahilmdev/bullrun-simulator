'use client';

import {
  Award,
  BookCheck,
  LucideProps,
  PocketKnife,
  TrendingUp,
  Library,
  Repeat,
  Gem,
  Bitcoin,
  Landmark,
  BrainCircuit,
  Rocket,
  Trophy,
  Flame,
  PieChart,
  Zap,
  Crown,
  Building2,
  Target,
  Wallet,
  BadgeDollarSign,
  Star,
  ZapOff,
  ShieldCheck,
  TrendingDown,
  Activity,
  BookOpen,
  GraduationCap,
  Lightbulb,
} from 'lucide-react';
import type { Badge } from '@/lib/types';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { Skeleton } from '../ui/skeleton';
import useSWR from 'swr';

interface BadgeListProps {
  userBadges: string[];
}


const iconMap: { [key: string]: React.FC<LucideProps> } = {
  PocketKnife,
  TrendingUp,
  BookCheck,
  Award,
  Library,
  Repeat,
  Gem,
  Bitcoin,
  Landmark,
  BrainCircuit,
  Rocket,
  Trophy,
  Flame,
  PieChart,
  Zap,
  Crown,
  Building2,
  Target,
  Wallet,
  BadgeDollarSign,
  Star,
  ZapOff,
  ShieldCheck,
  TrendingDown,
  Activity,
  BookOpen,
  GraduationCap,
  Lightbulb,
};

export function BadgeList({ userBadges }: BadgeListProps) {
  const { data: badges, isLoading } = useSWR<Badge[]>('/api/badges');

  if (isLoading) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>Your badges</CardTitle>
                <CardDescription>Achievements you've unlocked on your trading journey.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex flex-wrap gap-4">
                    {[...Array(4)].map((_, i) => (
                        <Skeleton key={i} className="h-28 w-28 rounded-lg" />
                    ))}
                </div>
            </CardContent>
        </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your badges</CardTitle>
        <CardDescription>
          Achievements you've unlocked on your trading journey.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {badges && badges.length > 0 ? (
          <TooltipProvider>
            <div className="flex flex-wrap gap-4">
              {badges.map((badge) => {
                const hasBadge = userBadges.includes(badge.id);
                const Icon = iconMap[badge.icon] || PocketKnife;
                
                const rarityColors: Record<string, string> = {
                  common: 'text-sky-700 dark:text-sky-400',
                  rare: 'text-emerald-700 dark:text-emerald-400',
                  epic: 'text-violet-700 dark:text-violet-400',
                  legendary: 'text-amber-700 dark:text-amber-400',
                };

                const rarityBg: Record<string, string> = {
                  common: 'bg-sky-500/10 border-sky-500/30',
                  rare: 'bg-emerald-500/10 border-emerald-500/30',
                  epic: 'bg-violet-500/10 border-violet-500/30',
                  legendary: 'bg-amber-500/10 border-amber-500/30',
                };

                return (
                  <Tooltip key={badge.id}>
                    <TooltipTrigger asChild>
                      <div
                        tabIndex={0}
                        className={cn(
                          'flex w-28 flex-col items-center gap-2 rounded-lg border p-4 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          hasBadge
                            ? cn(rarityBg[badge.rarity] || 'border-primary/50 bg-primary/10')
                            : 'border-dashed'
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-8 w-8',
                            hasBadge 
                              ? (rarityColors[badge.rarity] || 'text-primary') 
                              : 'text-muted-foreground'
                          )}
                        />
                        <span
                          className={cn(
                            'text-xs font-semibold',
                            hasBadge 
                              ? (rarityColors[badge.rarity] || 'text-primary') 
                              : 'text-muted-foreground'
                          )}
                        >
                          {badge.title}
                        </span>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={6} className="max-w-xs p-3 bg-popover border z-[100]">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold text-base text-foreground">{badge.title}</p>
                          <span className={cn(
                            "text-xs px-1.5 py-0.5 rounded-md border font-medium capitalize",
                            rarityBg[badge.rarity] || "bg-primary/10",
                            rarityColors[badge.rarity] || "text-primary"
                          )}>
                            {badge.rarity}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {badge.description}
                        </p>
                        {!hasBadge && (
                          <div className="mt-2 pt-2 border-t border-border">
                            <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                              <ZapOff className="h-3 w-3" /> Not earned yet
                            </p>
                          </div>
                        )}
                        {hasBadge && (
                          <div className="mt-2 pt-2 border-t border-border">
                            <p className="text-xs font-semibold text-gain flex items-center gap-1">
                              <ShieldCheck className="h-3 w-3" /> Achievement Unlocked
                            </p>
                          </div>
                        )}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
          </TooltipProvider>
        ) : (
          <p className="text-muted-foreground">
            No badges to show right now.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
