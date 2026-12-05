import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { queryClient } from './lib/queryClient';
import { router } from './router';
import { ToastProvider } from './ui';
import { setUnauthorizedHandler } from './lib/api';
import './styles/tokens.css';

const theme = localStorage.getItem('theme');
if (theme === 'light' || theme === 'dark') document.documentElement.classList.add(theme);

setUnauthorizedHandler(() => {
  queryClient.removeQueries({ queryKey: ['auth'] });
  if (!['/login', '/setup'].includes(location.pathname))
    void router.navigate({ to: '/login', search: { redirect: location.pathname } });
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void import('workbox-window').then(({ Workbox }) => void new Workbox('/sw.js').register());
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
