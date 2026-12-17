'use client';

import { useSession } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { useTour } from '@/stores/tour';

/** Only players can take the tour: it runs on their own pages. */
export function TourButton() {
  const { data: session } = useSession();
  const start = useTour((s) => s.start);
  if (!session?.user || session.user.role === 'admin') return null;
  return <Button onClick={start}>Take the tour</Button>;
}
