import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const GUIDE_URL = '/guide';

export function RuleBookButton() {
  return (
    <Button variant="ghost" size="icon" className="h-10 w-10" asChild>
      <Link href={GUIDE_URL} aria-label="Rule Book"><BookOpen className="h-5 w-5" /></Link>
    </Button>
  );
}
