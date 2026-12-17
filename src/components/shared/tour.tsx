'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTour } from '@/stores/tour';

/** Each step points at an element marked data-tour="<target>" on the given page. */
const STEPS: { path: string; target: string; title: string; body: string }[] = [
  {
    path: '/',
    target: 'portfolio-value',
    title: 'What your account is worth',
    body: 'Your cash plus everything you own, at live prices. The line underneath is your profit from trading.',
  },
  {
    path: '/',
    target: 'cash',
    title: 'Your practice cash',
    body: 'This is what you can spend. None of it is real money, and Add funds gives you more whenever you need it.',
  },
  {
    path: '/trade',
    target: 'search',
    title: 'Find something to buy',
    body: 'Search by name or symbol, or switch between stocks and crypto. Select a row to open its chart.',
  },
  {
    path: '/trade/AAPL',
    target: 'watch',
    title: 'Not ready to buy?',
    body: 'Select the star to keep an asset on your watchlist and follow its price from the dashboard.',
  },
  {
    path: '/trade/AAPL',
    target: 'order',
    title: 'Place your order',
    body: 'Type how many you want and review the order. Nothing is bought until you confirm. Use the Sell tab when you want out.',
  },
];

const GAP = 12;
const PAD = 8;

export function Tour() {
  const { step, goTo, stop } = useTour();
  const router = useRouter();
  const pathname = usePathname();
  const cardRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [cardStyle, setCardStyle] = useState<React.CSSProperties>({});

  const current = step === null ? null : STEPS[step];

  useEffect(() => {
    if (current && pathname !== current.path) router.push(current.path);
    // Only when the step changes: the user may still press the browser's Back button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  // Load the upcoming pages early so Next feels instant.
  useEffect(() => {
    if (step === 0) new Set(STEPS.map((s) => s.path)).forEach((path) => router.prefetch(path));
  }, [step, router]);

  // Follow the target every frame: pages load, scroll and resize underneath the tour.
  useEffect(() => {
    if (!current) return;
    setRect(null);
    let frame = 0;
    let scrolledTo: Element | null = null;
    const track = () => {
      const el = document.querySelector(`[data-tour="${current.target}"]`);
      if (el && el !== scrolledTo) {
        el.scrollIntoView({ block: window.innerWidth < 768 ? 'start' : 'center' });
        scrolledTo = el;
      }
      const next = el?.getBoundingClientRect() ?? null;
      setRect((prev) =>
        prev && next && prev.x === next.x && prev.y === next.y && prev.width === next.width && prev.height === next.height ? prev : next
      );
      frame = requestAnimationFrame(track);
    };
    track();
    return () => cancelAnimationFrame(frame);
  }, [current]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const { innerWidth: vw, innerHeight: vh } = window;
    const { offsetWidth: w, offsetHeight: h } = card;
    const clamp = (v: number, max: number) => Math.max(16, Math.min(v, max));
    if (!rect) {
      setCardStyle({ left: (vw - w) / 2, top: (vh - h) / 2 });
      return;
    }
    const centredX = clamp(rect.left + rect.width / 2 - w / 2, vw - w - 16);
    const below = rect.bottom + PAD + GAP;
    const above = rect.top - PAD - GAP - h;
    if (below + h <= vh - 16) setCardStyle({ left: centredX, top: below });
    else if (above >= 16) setCardStyle({ left: centredX, top: above });
    else if (rect.left - PAD - GAP - w >= 16) setCardStyle({ left: rect.left - PAD - GAP - w, top: clamp(rect.top, vh - h - 16) });
    else setCardStyle({ left: centredX, top: rect.top > vh - rect.bottom ? 16 : vh - h - 16 });
  }, [rect, step]);

  if (step === null || !current) return null;
  const isLast = step === STEPS.length - 1;

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && stop()}>
      <DialogPrimitive.Portal>
        {/* One element draws both the highlight and the dimming around it. */}
        {rect ? (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-50 rounded-xl ring-2 ring-primary transition-all duration-200"
            style={{
              left: rect.left - PAD,
              top: rect.top - PAD,
              width: rect.width + PAD * 2,
              height: rect.height + PAD * 2,
              boxShadow: '0 0 0 2px hsl(var(--primary)), 0 0 0 9999px rgb(0 0 0 / 0.6)',
            }}
          />
        ) : (
          <div aria-hidden="true" className="fixed inset-0 z-50 bg-black/60" />
        )}
        <DialogPrimitive.Content
          ref={cardRef}
          style={cardStyle}
          // A stray click on the dimmed page shouldn't end the tour; Esc and X do.
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border bg-card p-5 text-card-foreground shadow-lg focus:outline-none"
        >
          <div aria-live="polite">
            <DialogPrimitive.Title className="pr-8 text-base font-semibold">{current.title}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">{current.body}</DialogPrimitive.Description>
          </div>
          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="text-sm tabular-nums text-muted-foreground">{step + 1} of {STEPS.length}</span>
            <div className="flex gap-2">
              {step > 0 && <Button variant="outline" size="sm" onClick={() => goTo(step - 1)}>Back</Button>}
              <Button size="sm" onClick={() => (isLast ? stop() : goTo(step + 1))}>{isLast ? 'Finish' : 'Next'}</Button>
            </div>
          </div>
          <DialogPrimitive.Close aria-label="End tour" className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
