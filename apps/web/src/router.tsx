import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
} from '@tanstack/react-router';

const rootRoute = createRootRoute({ component: () => <Outlet /> });
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => (
    <main className="p-6">
      <h1 className="text-h1 font-bold">ListOnce</h1>
      <p className="text-muted">List once, sell everywhere.</p>
    </main>
  ),
});

const uiRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/_ui',
  component: lazyRouteComponent(() => import('./routes/UiGallery'), 'UiGallery'),
});

export const routeTree = rootRoute.addChildren(
  import.meta.env.DEV ? [indexRoute, uiRoute] : [indexRoute],
);
export const router = createRouter({ routeTree, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
