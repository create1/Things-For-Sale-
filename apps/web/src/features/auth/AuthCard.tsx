import type { ReactNode } from 'react';

export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-4">
      <div className="w-full max-w-[480px] rounded-lg border border-border bg-surface p-6 shadow-e2 sm:p-8">
        <div className="mb-6 flex items-center gap-2">
          <img src="/icons/icon.svg" alt="" className="size-8" />
          <span className="text-h2 font-bold">ListOnce</span>
        </div>
        <h1 className="text-h1 font-bold">{title}</h1>
        {subtitle && <p className="mt-1 text-body text-muted">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}
