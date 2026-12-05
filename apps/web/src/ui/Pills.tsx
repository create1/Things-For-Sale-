import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from './cn';

export type Status =
  | 'live'
  | 'queued'
  | 'publishing'
  | 'error'
  | 'ended'
  | 'manual'
  | 'needs_removal'
  | 'sold'
  | 'pending'
  | 'draft'
  | 'ready';

const STATUS: Record<
  Status,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary' }
> = {
  live: { label: 'Live', tone: 'success' },
  queued: { label: 'Queued', tone: 'neutral' },
  publishing: { label: 'Publishing', tone: 'primary' },
  error: { label: 'Error', tone: 'danger' },
  ended: { label: 'Ended', tone: 'neutral' },
  manual: { label: 'Manual', tone: 'info' },
  needs_removal: { label: 'Needs removal', tone: 'warning' },
  sold: { label: 'Sold', tone: 'success' },
  pending: { label: 'Pending', tone: 'warning' },
  draft: { label: 'Draft', tone: 'neutral' },
  ready: { label: 'Ready', tone: 'primary' },
};
/** 12% tint of the status color as background, status color as text (spec §11.3). */
const TONE = {
  success: 'text-success bg-success/12',
  warning: 'text-warning bg-warning/12',
  danger: 'text-danger bg-danger/12',
  info: 'text-info bg-info/12',
  primary: 'text-primary bg-primary/12',
  neutral: 'text-muted bg-surface-2',
} as const;

export function StatusPill({ status, label }: { status: Status; label?: string }) {
  const s = STATUS[status];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm px-2 py-0.5 text-micro font-medium',
        TONE[s.tone],
      )}
    >
      {label ?? s.label}
    </span>
  );
}

export const MONOGRAMS: Record<string, string> = {
  ebay: 'EB',
  facebook: 'FB',
  craigslist: 'CL',
  offerup: 'OU',
  mercari: 'MC',
  poshmark: 'PM',
  depop: 'DP',
  etsy: 'ET',
  shopify: 'SH',
  reverb: 'RV',
  nextdoor: 'ND',
  fake: 'TM',
};
const DOT: Record<string, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
  primary: 'bg-primary',
  neutral: 'bg-muted',
};

/** Neutral pill with a 2-letter monogram, no logos. */
export function PlatformPill({
  platform,
  name,
  auto,
  status,
}: {
  platform: string;
  name: string;
  auto: boolean;
  status?: Status;
}) {
  const tone = status ? STATUS[status].tone : null;
  return (
    <span className="inline-flex items-center gap-2 rounded-sm bg-surface-2 py-1 pr-2 pl-1 text-small text-text">
      <span
        aria-hidden
        className="grid size-6 place-items-center rounded-sm bg-surface text-micro font-bold"
      >
        {MONOGRAMS[platform] ?? platform.slice(0, 2).toUpperCase()}
      </span>
      <span>{name}</span>
      <span className="text-micro text-muted">{auto ? 'Auto' : 'Manual'}</span>
      {tone && (
        <>
          <span aria-hidden className={cn('size-2 rounded-full', DOT[tone])} />
          <span className="sr-only">{STATUS[status!].label}</span>
        </>
      )}
    </span>
  );
}

export function Chip({
  selected,
  onRemove,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
  onRemove?: () => void;
  children: ReactNode;
}) {
  if (onRemove)
    return (
      <span className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border bg-surface pl-3 text-small">
        {children}
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${typeof children === 'string' ? children : ''}`.trim()}
          className="grid size-9 place-items-center rounded-full hover:bg-surface-2"
        >
          <X aria-hidden className="size-4" />
        </button>
      </span>
    );
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'inline-flex min-h-11 items-center rounded-full border px-4 text-small font-medium transition-colors duration-150 lg:min-h-9',
        selected
          ? 'border-primary bg-primary/12 text-primary'
          : 'border-border bg-surface text-text hover:bg-surface-2',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
