import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/shared/page-header';
import shots from './shots.json';
import { TourButton } from './tour-button';

export const metadata: Metadata = {
  title: 'Rule Book',
  description: 'How BullRun works: practice cash, placing orders, your portfolio, watchlist, history and badges.',
};

type Shot = keyof typeof shots;

interface Section {
  id: string;
  title: string;
  intro: string;
  steps: [action: string, detail: string][];
  shots: { name: Shot; alt: string }[];
  link: { href: string; label: string };
}

const SECTIONS: Section[] = [
  {
    id: 'start',
    title: 'Getting started',
    intro: 'BullRun uses real market prices and pretend money. You can’t lose anything real.',
    steps: [
      ['Sign up with your email', 'It only takes a name, an email and a password. You start with $10,000 in practice cash.'],
      ['Claim your daily bonus', 'When the bonus shows on your dashboard, select Claim $1,000. A new one unlocks every day at midnight UTC.'],
      ['Add funds if you run low', 'Select Add funds next to your cash to add up to $100,000 at a time. Money you add never counts as profit.'],
    ],
    shots: [{ name: 'dashboard', alt: 'Dashboard showing the daily bonus, portfolio value, cash and holdings' }],
    link: { href: '/', label: 'Go to Dashboard' },
  },
  {
    id: 'find',
    title: 'Finding stocks and crypto',
    intro: 'The Trade page lists everything you can buy, with its price and how much it moved today.',
    steps: [
      ['Search by name or symbol', 'Type “Apple” or “AAPL”. Both work.'],
      ['Narrow the list', 'Use All, Stocks or Crypto to see one type at a time.'],
      ['Open an asset', 'Select its row to see the chart and place an order.'],
    ],
    shots: [{ name: 'market', alt: 'Trade page with the search box, the stocks and crypto filter and the price list' }],
    link: { href: '/trade', label: 'Go to Trade' },
  },
  {
    id: 'trade',
    title: 'Buying and selling',
    intro: 'Orders are filled straight away at the live price. You can buy with the cash you have and sell what you own.',
    steps: [
      ['Check the chart', 'Switch between 6 hours and all time to see how the price has moved.'],
      ['Enter a quantity', 'Fractions are fine, so you can buy 0.5 of a share or 0.01 of a Bitcoin. The estimated total updates as you type.'],
      ['Review, then confirm', 'Select Review buy order, check the details and confirm. Nothing is bought before that.'],
      ['Sell when you’re ready', 'Open the Sell tab and enter how many to sell, or choose Sell all.'],
    ],
    shots: [
      { name: 'order', alt: 'Apple page with the price chart and the buy form filled in' },
      { name: 'confirm', alt: 'Confirmation box listing the asset, quantity, price and estimated total' },
    ],
    link: { href: '/trade/AAPL', label: 'Try it with Apple' },
  },
  {
    id: 'portfolio',
    title: 'Your portfolio and AI insights',
    intro: 'Portfolio shows what you own, what it’s worth now and how you’re doing.',
    steps: [
      ['Read your total profit', 'It counts trading only. Starting cash, deposits, bonuses and badge rewards are left out.'],
      ['See how your money is spread', 'The value chart shows your account over time, and Allocation shows how much sits in each asset.'],
      ['Ask for AI insights', 'On the dashboard, select Analyze portfolio for a short review of your holdings. It’s for practice, not financial advice.'],
    ],
    shots: [{ name: 'portfolio', alt: 'Portfolio page with total value, cash, holdings, total profit and charts' }],
    link: { href: '/portfolio', label: 'Go to Portfolio' },
  },
  {
    id: 'watchlist',
    title: 'Watchlist and comparing assets',
    intro: 'Keep an eye on assets you haven’t bought yet.',
    steps: [
      ['Star an asset', 'Select the star on the Trade page or on the asset’s own page. Select it again to remove it.'],
      ['Pick two or three to compare', 'On the Watchlist page, select the circle next to each one.'],
      ['Select Compare', 'You’ll see their price, today’s change, market cap and chart side by side.'],
    ],
    shots: [{ name: 'compare', alt: 'Apple and Bitcoin compared side by side' }],
    link: { href: '/watchlist', label: 'Go to Watchlist' },
  },
  {
    id: 'history',
    title: 'History and balance',
    intro: 'Every change to your cash is recorded, so you can always see where it went.',
    steps: [
      ['Browse your history', 'It lists trades, deposits, daily bonuses and badge rewards, newest first.'],
      ['Filter it', 'Use the buttons at the top to show one kind at a time.'],
      ['Check “Cash after”', 'This column shows your balance right after each entry. Phones hide it to save space.'],
    ],
    shots: [{ name: 'history', alt: 'History page listing trades, a bonus, a deposit and a badge reward' }],
    link: { href: '/history', label: 'Go to History' },
  },
  {
    id: 'profile',
    title: 'Profile, badges and security',
    intro: 'Your details, the badges you’ve earned and your settings are all on one page.',
    steps: [
      ['Earn badges', 'Each badge pays a cash reward. Hover over one, or tab to it, to see how to earn it.'],
      ['Make it yours', 'Change your name, picture and light or dark theme.'],
      ['Change your password', 'Under Security, select Change password and we’ll email you a 6-digit code.'],
      ['Log out', 'The button is under Security too.'],
    ],
    shots: [{ name: 'badges', alt: 'Badge collection with earned badges in colour and the rest outlined' }],
    link: { href: '/profile', label: 'Go to Profile' },
  },
];

export default function GuidePage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Rule Book" subtitle="Everything you can do in BullRun, and how to do it.">
        <TourButton />
      </PageHeader>

      <div className="grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-12">
        <nav aria-label="Rule Book sections" className="lg:sticky lg:top-8 lg:self-start">
          <ul className="flex flex-col border-l">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="block rounded-r-md py-2 pl-4 text-sm text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-col gap-16">
          {SECTIONS.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-8">
              <h2 id={`${s.id}-title`} className="text-2xl font-semibold">{s.title}</h2>
              <p className="mt-2 max-w-prose text-muted-foreground">{s.intro}</p>
              <ol className="mt-6 flex max-w-prose flex-col gap-4">
                {s.steps.map(([action, detail], n) => (
                  <li key={action} className="flex gap-3">
                    <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold tabular-nums text-primary">{n + 1}</span>
                    <div>
                      <p className="font-semibold">{action}</p>
                      <p className="text-muted-foreground">{detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-6 flex flex-col items-start gap-4">
                {s.shots.map((shot) => <Screenshot key={shot.name} {...shot} />)}
                <Button variant="outline" asChild>
                  <Link href={s.link.href}>{s.link.label} <ArrowRight /></Link>
                </Button>
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Matches the reader's theme. The hidden one is lazy, so browsers don't download it. */
function Screenshot({ name, alt }: { name: Shot; alt: string }) {
  const { width, height } = shots[name];
  const shared = { width, height, sizes: '(min-width: 1024px) 800px, 100vw', loading: 'lazy' as const };
  const style = { maxWidth: `min(100%, ${width / 2}px)` };
  const className = 'h-auto w-full rounded-xl border shadow-card';
  return (
    <>
      <Image {...shared} src={`/guide/${name}-light.webp`} alt={alt} style={style} className={`${className} dark:hidden`} />
      <Image {...shared} src={`/guide/${name}-dark.webp`} alt={alt} style={style} className={`${className} hidden dark:block`} />
    </>
  );
}
