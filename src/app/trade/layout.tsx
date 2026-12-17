import type { Metadata } from 'next';

export const metadata: Metadata = { title: { default: 'Trade', template: '%s · BullRun' } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
