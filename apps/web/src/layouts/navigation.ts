import { Bot, Dumbbell, House, TrendingUp, UserRound, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that also mark this item active. */
  also?: string[];
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Home', icon: House },
  {
    to: '/workout',
    label: 'Workout',
    icon: Dumbbell,
    also: ['/routines', '/exercises', '/history'],
  },
  { to: '/progress', label: 'Progress', icon: TrendingUp, also: ['/records'] },
  { to: '/coach', label: 'AI Coach', icon: Bot },
  { to: '/profile', label: 'Profile', icon: UserRound },
];

/** Whether a nav item is active for a pathname (beyond NavLink's own matching). */
export const matchesAlso = (also: string[] | undefined, pathname: string) =>
  !!also?.some((p) => pathname === p || pathname.startsWith(`${p}/`));
