'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { GUIDE_URL } from '@/components/shared/rule-book-button';
import { useTour } from '@/stores/tour';

/** Welcome pop-up, shown once per player on this device. */
export function TradingTutorial() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const userId = session?.user?.id;
  const [open, setOpen] = useState(false);
  const startTour = useTour((s) => s.start);

  useEffect(() => {
    // Anyone already reading the guide doesn't need to be pointed at it.
    if (!userId || pathname === GUIDE_URL) return;
    const key = `bullrun:welcomed:${userId}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
    setOpen(true);
  }, [userId, pathname]);

  return (
    <Dialog open={open && !!userId} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-wide text-2xl">Welcome to BullRun</DialogTitle>
          <DialogDescription className="text-base">
            Take a one-minute tour to see where everything is. The Rule Book covers the rest, and you can open it any time from the menu or your Profile page.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" asChild>
            <Link href={GUIDE_URL} onClick={() => setOpen(false)}>Open the Rule Book</Link>
          </Button>
          <Button onClick={() => { setOpen(false); startTour(); }}>Take the tour</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
