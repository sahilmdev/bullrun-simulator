'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import useSWR from 'swr';
import { LogOut, User } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { BullRunLogo } from '@/components/icons';
import { RuleBookButton } from '@/components/shared/rule-book-button';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { NAV_ITEMS } from '@/lib/constants';
import { cn } from '@/lib/utils';

/** Name shown next to an icon-only control on hover or keyboard focus. */
function RailTip({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute left-14 z-10 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
      {children}
    </span>
  );
}

/** Icon rail on desktop, bottom tab bar on phones. */
export function CollapsibleSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const { data: userData } = useSWR(session?.user?.id ? `/api/users/${session.user.id}` : null);

  const name: string = userData?.fullName || session?.user?.name || '';
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));
  const handleLogout = async () => {
    await signOut({ redirect: false });
    router.push('/login');
  };

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-20 flex-col items-center gap-4 border-r bg-card py-6 md:flex">
        <Link href="/" aria-label="BullRun home" className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
          <BullRunLogo className="h-6 w-6" />
        </Link>

        <nav aria-label="Main" className="flex flex-1 flex-col gap-2 pt-2">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.title}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                )}
              >
                {item.icon}
                <RailTip>{item.title}</RailTip>
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-col gap-2 border-t pt-4">
          <div className="group relative flex items-center"><RuleBookButton /><RailTip>Rule Book</RailTip></div>
          <div className="group relative flex items-center"><ThemeToggle /><RailTip>Theme</RailTip></div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button aria-label="Account menu" className="group relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={userData?.avatar || session?.user?.image || ''} alt="" />
                  <AvatarFallback className="bg-secondary text-sm font-medium">{(name || session?.user?.email || '?').charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                <RailTip>Account</RailTip>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="right" align="end" className="ml-2 w-56">
              <DropdownMenuLabel className="font-normal">
                <p className="truncate text-sm font-medium">{name}</p>
                <p className="truncate text-xs text-muted-foreground">{session?.user?.email}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild className="cursor-pointer">
                <Link href="/profile"><User className="mr-2 h-4 w-4" />Profile</Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-destructive focus:text-destructive">
                <LogOut className="mr-2 h-4 w-4" />Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Phones: bottom tab bar instead of the side rail */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {[...NAV_ITEMS, { title: 'Profile', href: '/profile', icon: <User size={20} /> }].map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-14 min-w-0 flex-auto flex-col items-center justify-center gap-1 px-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                active ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              {item.icon}
              <span className="max-w-full truncate">{item.title}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
