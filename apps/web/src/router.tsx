import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';
import { authQuery } from './features/auth/auth';
import { LoginPage } from './features/auth/LoginPage';
import { SetupPage } from './features/auth/SetupPage';
import { MorePage, Placeholder, Shell } from './app/Shell';
import { queryClient } from './lib/queryClient';

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => <Outlet />,
});

const setupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/setup',
  beforeLoad: async ({ context }) => {
    const s = await context.queryClient.ensureQueryData(authQuery);
    if (!s.setupRequired) throw redirect({ to: s.user ? '/' : '/login' });
  },
  component: SetupPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: (s: Record<string, unknown>) => ({
    redirect: typeof s.redirect === 'string' ? s.redirect : undefined,
  }),
  beforeLoad: async ({ context }) => {
    const s = await context.queryClient.ensureQueryData(authQuery);
    if (s.setupRequired) throw redirect({ to: '/setup' });
    if (s.user) throw redirect({ to: '/' });
  },
  component: function Login() {
    const { redirect: to } = loginRoute.useSearch();
    return <LoginPage redirect={to} />;
  },
});

/** Everything behind sign-in renders inside the shell. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: async ({ context, location }) => {
    const s = await context.queryClient.ensureQueryData(authQuery);
    if (s.setupRequired) throw redirect({ to: '/setup' });
    if (!s.user)
      throw redirect({
        to: '/login',
        search: { redirect: location.href === '/' ? undefined : location.href },
      });
  },
  component: Shell,
});

const page = (path: string, title: string) =>
  createRoute({
    getParentRoute: () => appRoute,
    path,
    component: () => <Placeholder title={title} />,
  });

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  component: () => (
    <Placeholder title="Home" note="Your attention list and today’s numbers will live here." />
  ),
});
const connectionsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings/connections',
  validateSearch: (s: Record<string, unknown>) => ({ onboarding: s.onboarding ? 1 : undefined }),
  component: () => (
    <Placeholder
      title="Connect where you sell"
      note="Platform connections arrive with the eBay phase. Manual platforms need no setup."
    />
  ),
});
const moreRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/more',
  component: MorePage,
});
const uiRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/_ui',
  component: lazyRouteComponent(() => import('./routes/UiGallery'), 'UiGallery'),
});

const appChildren = [
  homeRoute,
  page('/items', 'Items'),
  page('/items/new', 'Add an item'),
  page('/inbox', 'Inbox'),
  page('/tasks', 'Tasks'),
  page('/analytics', 'Analytics'),
  page('/settings', 'Settings'),
  connectionsRoute,
  page('/activity', 'Activity'),
  moreRoute,
];

export const routeTree = rootRoute.addChildren([
  setupRoute,
  loginRoute,
  appRoute.addChildren(appChildren),
  ...(import.meta.env.DEV ? [uiRoute] : []),
]);

export function makeRouter(
  qc: QueryClient = queryClient,
  history?: Parameters<typeof createRouter>[0]['history'],
) {
  return createRouter({
    routeTree,
    context: { queryClient: qc },
    defaultPreload: 'intent',
    history,
  });
}
export const router = makeRouter();

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
