import { useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  CheckSquare,
  Home,
  Inbox,
  LayoutGrid,
  Link2,
  LogOut,
  Menu,
  Plus,
  Settings,
} from 'lucide-react';
import { connectEvents } from '../lib/sse';
import { Banner, Button } from '../ui';
import { useLogout } from '../features/auth/auth';

type NavItem = { to: string; label: string; icon: ReactNode };
const SIDEBAR: (NavItem | 'sep')[] = [
  { to: '/', label: 'Home', icon: <Home /> },
  { to: '/items', label: 'Items', icon: <LayoutGrid /> },
  { to: '/inbox', label: 'Inbox', icon: <Inbox /> },
  { to: '/tasks', label: 'Tasks', icon: <CheckSquare /> },
  { to: '/analytics', label: 'Analytics', icon: <BarChart3 /> },
  'sep',
  { to: '/settings/connections', label: 'Connections', icon: <Link2 /> },
  { to: '/settings', label: 'Settings', icon: <Settings /> },
  { to: '/activity', label: 'Activity', icon: <Activity /> },
];
const TABS: NavItem[] = [
  { to: '/', label: 'Home', icon: <Home /> },
  { to: '/items', label: 'Items', icon: <LayoutGrid /> },
  { to: '/items/new', label: 'Add', icon: <Plus /> },
  { to: '/inbox', label: 'Inbox', icon: <Inbox /> },
  { to: '/more', label: 'More', icon: <Menu /> },
];

function useOnline() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export function Shell() {
  const qc = useQueryClient();
  const online = useOnline();
  const logout = useLogout();
  useEffect(() => (typeof EventSource === 'undefined' ? undefined : connectEvents(qc)), [qc]);

  return (
    <div className="min-h-dvh bg-bg lg:grid lg:grid-cols-[240px_1fr]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:p-3"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-1 border-r border-border bg-surface p-3 lg:flex">
        <div className="flex items-center gap-2 px-3 py-4">
          <img src="/icons/icon.svg" alt="" className="size-7" />
          <span className="text-h2 font-bold">ListOnce</span>
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
          {SIDEBAR.map((n, i) =>
            n === 'sep' ? (
              <hr key={i} className="my-2 border-border" />
            ) : (
              <Link
                key={n.to}
                to={n.to}
                activeOptions={{ exact: n.to === '/' || n.to === '/settings' }}
                className="flex min-h-11 items-center gap-3 rounded-md px-3 text-body text-muted hover:bg-surface-2 [&_svg]:size-5"
                activeProps={{
                  className: '!bg-surface-2 !text-text font-semibold',
                  'aria-current': 'page',
                }}
              >
                {n.icon}
                {n.label}
              </Link>
            ),
          )}
        </nav>
        <Button
          variant="ghost"
          icon={<LogOut aria-hidden className="size-5" />}
          className="justify-start"
          onClick={() =>
            logout.mutate(undefined, { onSettled: () => (window.location.href = '/login') })
          }
        >
          Log out
        </Button>
      </aside>

      <div className="flex min-h-dvh flex-col pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-0">
        {!online && (
          <div className="p-3">
            <Banner tone="info">You’re offline. Changes will sync when you’re back.</Banner>
          </div>
        )}
        <main id="main" className="flex-1 px-4 py-4 lg:px-6 lg:py-6">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {TABS.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            activeOptions={{ exact: t.to === '/' || t.to === '/items' }}
            className="flex min-h-16 flex-col items-center justify-center gap-0.5 text-micro text-muted [&_svg]:size-6"
            activeProps={{ className: '!text-primary', 'aria-current': 'page' }}
          >
            {t.to === '/items/new' ? (
              <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-fg">
                {t.icon}
              </span>
            ) : (
              t.icon
            )}
            <span className={t.to === '/items/new' ? 'sr-only' : undefined}>{t.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function MorePage() {
  const logout = useLogout();
  const items = SIDEBAR.filter(
    (n): n is NavItem => n !== 'sep' && !['/', '/items', '/inbox'].includes(n.to),
  );
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-h1 font-bold">More</h1>
      <nav className="divide-y divide-border rounded-md border border-border bg-surface">
        {items.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className="flex min-h-14 items-center gap-3 px-4 text-body [&_svg]:size-5 [&_svg]:text-muted"
          >
            {n.icon}
            {n.label}
          </Link>
        ))}
        <button
          type="button"
          className="flex min-h-14 w-full items-center gap-3 px-4 text-body text-danger"
          onClick={() =>
            logout.mutate(undefined, { onSettled: () => (window.location.href = '/login') })
          }
        >
          <LogOut aria-hidden className="size-5" />
          Log out
        </button>
      </nav>
    </div>
  );
}

export function Placeholder({
  title,
  note = 'Coming in the next build phase.',
}: {
  title: string;
  note?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-h1 font-bold">{title}</h1>
      <p className="text-muted">{note}</p>
    </div>
  );
}
