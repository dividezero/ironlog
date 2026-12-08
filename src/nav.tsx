import { createContext, useContext } from 'react';
import type { FinishSummary } from './db/repo';

export type Route =
  | { name: 'home'; summary?: FinishSummary[]; sessionId?: string }
  | { name: 'history' }
  | { name: 'progress' }
  | { name: 'settings' }
  | { name: 'workout'; sessionId: string }
  | { name: 'session'; sessionId: string }
  | { name: 'setup' };

export type TabName = 'home' | 'history' | 'progress' | 'settings';
export const TABS: { name: TabName; label: string }[] = [
  { name: 'home', label: 'Today' },
  { name: 'history', label: 'History' },
  { name: 'progress', label: 'Progress' },
  { name: 'settings', label: 'Settings' },
];

export interface Nav {
  route: Route;
  go: (route: Route) => void;
  back: () => void;
}

export const NavContext = createContext<Nav | null>(null);

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error('useNav outside NavContext');
  return nav;
}
