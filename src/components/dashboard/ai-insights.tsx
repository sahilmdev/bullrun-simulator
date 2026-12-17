'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { 
  Wand2, 
  Loader2, 
  CheckCircle2, 
  TrendingUp, 
  AlertTriangle, 
  PieChart, 
  Zap, 
  Target, 
  ArrowDownRight,
  TrendingDown,
  Activity,
  Lightbulb,
  ShieldAlert,
  LucideIcon
} from 'lucide-react';
import { useSession } from 'next-auth/react';
import { cn } from '@/lib/utils';

interface InsightPoint {
  type: 'opportunity' | 'risk' | 'diversification' | 'performance';
  text: string;
  icon: string;
}

const iconMap: Record<string, LucideIcon> = {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  PieChart,
  Zap,
  Target,
  ArrowDownRight,
  Activity,
  Lightbulb,
  ShieldAlert
};

const typeStyles = {
  opportunity: 'text-gain',
  risk: 'text-loss',
  diversification: 'text-primary',
  performance: 'text-primary',
};

export function AiInsights() {
  const [insights, setInsights] = useState<InsightPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: session } = useSession();

  const handleGetInsights = async () => {
    setLoading(true);
    setError(null);
    setInsights([]);

    if (!session?.user) {
        setError('You must be logged in to get insights.');
        setLoading(false);
        return;
    }

    try {
        const response = await fetch('/api/ai-insights-action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Network response was not ok');
        }

        const result = await response.json();
        
        setLoading(false);

        if ('error' in result) {
            setError(result.error);
        } else {
            setInsights(result.insights);
        }

    } catch (e) {
        setLoading(false);
        setError(e instanceof Error ? e.message : 'An error occurred while fetching insights.');
    }
  };

  return (
    <Card >
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wand2 className="h-5 w-5 text-primary" />
          AI insights
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Get a short AI review of your holdings against today&apos;s market. For practice only, not financial advice.
          </p>
          
          <Button
            onClick={handleGetInsights}
            disabled={loading}
            className="w-full"
          >
            {loading ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Zap />
            )}
            {loading ? 'Analyzing...' : 'Analyze portfolio'}
          </Button>

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-loss/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {insights.length > 0 && (
            <ul className="divide-y">
              {insights.map((insight, idx) => {
                const Icon = iconMap[insight.icon] || Activity;
                return (
                  <li key={idx} className="flex items-start gap-3 py-3">
                    <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', typeStyles[insight.type])} aria-hidden="true" />
                    <p className="text-sm">{insight.text}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
