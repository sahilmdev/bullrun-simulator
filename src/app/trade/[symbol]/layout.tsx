import type { Metadata } from 'next';

export async function generateMetadata({ params }: { params: Promise<{ symbol: string }> }): Promise<Metadata> {
  return { title: `Trade ${(await params).symbol.toUpperCase().slice(0, 12)}` };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
