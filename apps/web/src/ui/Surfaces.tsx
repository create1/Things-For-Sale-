import { useState, type ReactNode } from 'react';
import { AlertTriangle, Check, ChevronRight, Copy, Info, XCircle } from 'lucide-react';
import { formatCents } from '@listonce/shared';
import { cn } from './cn';
import { Button } from './Button';
import { MONOGRAMS } from './Pills';

export function Card({
  className,
  children,
  as: As = 'div',
}: {
  className?: string;
  children: ReactNode;
  as?: 'div' | 'section' | 'article' | 'li';
}) {
  return (
    <As className={cn('rounded-md border border-border bg-surface shadow-e1', className)}>
      {children}
    </As>
  );
}

/** Item card: photo 4:3, 2-line title, price, platform dots. */
export function ItemCard({
  title,
  priceCents,
  photoUrl,
  platforms,
  href,
}: {
  title: string;
  priceCents: number;
  photoUrl?: string;
  platforms: { id: string; live: boolean }[];
  href?: string;
}) {
  const body = (
    <>
      <div className="aspect-[4/3] overflow-hidden rounded-t-md bg-surface-2">
        {photoUrl && (
          <img src={photoUrl} alt="" className="size-full object-cover" loading="lazy" />
        )}
      </div>
      <div className="flex flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-body font-medium">{title}</h3>
        <span className="tabular text-h2 font-semibold">{formatCents(priceCents)}</span>
        <ul className="flex flex-wrap gap-1" aria-label="Platforms">
          {platforms.map((p) => (
            <li
              key={p.id}
              className={cn(
                'rounded-sm px-1.5 text-micro font-bold',
                p.live ? 'bg-success/12 text-success' : 'bg-surface-2 text-muted',
              )}
            >
              {MONOGRAMS[p.id] ?? p.id}
              <span className="sr-only">{p.live ? ' live' : ' not listed'}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
  return (
    <Card as="article">
      {href ? (
        <a href={href} className="block rounded-md">
          {body}
        </a>
      ) : (
        body
      )}
    </Card>
  );
}

export function EmptyState({
  icon,
  text,
  action,
}: {
  icon: ReactNode;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-12 text-center">
      <div aria-hidden className="text-muted [&_svg]:size-10">
        {icon}
      </div>
      <p className="max-w-sm text-body text-muted">{text}</p>
      {action}
    </div>
  );
}

export function Skeleton({
  className,
  variant = 'row',
}: {
  className?: string;
  variant?: 'row' | 'card' | 'bubble';
}) {
  const shape = {
    row: 'h-14 w-full rounded-md',
    card: 'aspect-[4/5] w-full rounded-md',
    bubble: 'h-12 w-2/3 rounded-lg',
  }[variant];
  return <div aria-hidden className={cn('animate-pulse bg-surface-2', shape, className)} />;
}

export function Banner({
  tone,
  children,
  action,
}: {
  tone: 'warning' | 'info' | 'danger';
  children: ReactNode;
  action?: ReactNode;
}) {
  const Icon = tone === 'warning' ? AlertTriangle : tone === 'danger' ? XCircle : Info;
  return (
    <div
      role={tone === 'info' ? 'status' : 'alert'}
      className={cn(
        'flex items-center gap-3 rounded-md px-4 py-3 text-small',
        {
          warning: 'bg-warning/12 text-warning',
          info: 'bg-info/12 text-info',
          danger: 'bg-danger/12 text-danger',
        }[tone],
      )}
    >
      <Icon aria-hidden className="size-5 shrink-0" />
      <div className="flex-1 text-text">{children}</div>
      {action}
    </div>
  );
}

export function MessageBubble({
  direction,
  body,
  at,
  status,
  auto,
  onRetry,
}: {
  direction: 'in' | 'out';
  body: string;
  at: string;
  status?: 'sending' | 'sent' | 'failed';
  auto?: boolean;
  onRetry?: () => void;
}) {
  const out = direction === 'out';
  return (
    <div className={cn('flex flex-col gap-1', out ? 'items-end' : 'items-start')}>
      <div
        className={cn(
          'max-w-[80%] whitespace-pre-wrap rounded-lg px-3 py-2 text-body',
          out ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-text',
        )}
      >
        {body}
      </div>
      <div className="flex items-center gap-2 text-micro text-muted">
        {auto && <span className="font-medium">Auto</span>}
        <time>{at}</time>
        {status === 'sending' && <span>Sending…</span>}
        {status === 'sent' && <span>Sent</span>}
        {status === 'failed' && (
          <span className="flex items-center gap-1 text-danger">
            Not sent
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-11 px-2 font-semibold underline"
              >
                Retry
              </button>
            )}
          </span>
        )}
      </div>
    </div>
  );
}

export function CopyField({
  label,
  value,
  onCopied,
}: {
  label: string;
  value: string;
  onCopied?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-start gap-3 rounded-md border border-border bg-surface p-3">
      <div className="min-w-0 flex-1">
        <div className="text-micro font-medium text-muted">{label}</div>
        <div className="line-clamp-2 text-body break-words">{value}</div>
      </div>
      <Button
        variant="secondary"
        size="sm"
        aria-label={`Copy ${label}`}
        icon={
          copied ? (
            <Check aria-hidden className="size-4" />
          ) : (
            <Copy aria-hidden className="size-4" />
          )
        }
        onClick={async () => {
          await navigator.clipboard?.writeText(value);
          setCopied(true);
          onCopied?.();
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  );
}

export function AttentionRow({
  icon,
  text,
  count,
  action,
  href,
}: {
  icon: ReactNode;
  text: string;
  count?: number;
  action?: ReactNode;
  href?: string;
}) {
  const inner = (
    <>
      <span aria-hidden className="text-muted [&_svg]:size-5">
        {icon}
      </span>
      <span className="flex-1 text-body">{text}</span>
      {count !== undefined && (
        <span className="tabular rounded-full bg-surface-2 px-2 text-small font-semibold">
          {count}
        </span>
      )}
      {!action && <ChevronRight aria-hidden className="size-5 text-muted" />}
    </>
  );
  return (
    <div className="flex min-h-14 items-center gap-3 px-4">
      {href ? (
        <a href={href} className="flex flex-1 items-center gap-3 self-stretch">
          {inner}
        </a>
      ) : (
        inner
      )}
      {action}
    </div>
  );
}

export function Stat({
  label,
  value,
  delta,
}: {
  label: string;
  value: string;
  delta?: { text: string; positive: boolean };
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-small text-muted">{label}</span>
      <span className="tabular text-display font-bold">{value}</span>
      {delta && (
        <span
          className={cn('text-small font-medium', delta.positive ? 'text-success' : 'text-danger')}
        >
          {delta.text}
        </span>
      )}
    </div>
  );
}
