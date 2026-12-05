import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import * as D from '@radix-ui/react-dialog';
import * as T from '@radix-ui/react-toast';
import * as Tb from '@radix-ui/react-tabs';
import * as Sw from '@radix-ui/react-switch';
import * as Dm from '@radix-ui/react-dropdown-menu';
import * as Pp from '@radix-ui/react-popover';
import { X } from 'lucide-react';
import { cn } from './cn';
import { Button, IconButton } from './Button';

const overlay = 'fixed inset-0 z-40 bg-black/40 data-[state=open]:animate-in';

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className={overlay} />
        <D.Content className="fixed top-1/2 left-1/2 z-50 flex w-[min(92vw,480px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-lg bg-surface p-6 shadow-e3">
          <D.Title className="text-h2 font-semibold">{title}</D.Title>
          {description ? (
            <D.Description className="text-body text-muted">{description}</D.Description>
          ) : (
            <D.Description className="sr-only">{title}</D.Description>
          )}
          {children}
          {footer && (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Confirm dialog. `typeToConfirm` is only for delete-with-history (spec §11.3). */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  typeToConfirm,
  onConfirm,
  loading,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  destructive?: boolean;
  typeToConfirm?: string;
  onConfirm: () => void;
  loading?: boolean;
}) {
  const [typed, setTyped] = useState('');
  const blocked =
    Boolean(typeToConfirm) && typed.trim().toLowerCase() !== typeToConfirm!.toLowerCase();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setTyped('');
        onOpenChange(o);
      }}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            disabled={blocked}
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {typeToConfirm && (
        <label className="flex flex-col gap-1 text-small">
          Type <strong>{typeToConfirm}</strong> to confirm
          <input
            className="min-h-11 rounded-sm border border-border bg-surface-2 px-3 text-body"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
          />
        </label>
      )}
    </Dialog>
  );
}

/** Bottom sheet on mobile, side sheet from 1024 px. */
export function Sheet({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className={overlay} />
        <D.Content
          className={cn(
            'fixed z-50 flex flex-col bg-surface shadow-e3 transition-transform duration-[220ms] ease-out',
            'inset-x-0 bottom-0 max-h-[90dvh] rounded-t-lg pb-[env(safe-area-inset-bottom)]',
            'lg:inset-y-0 lg:right-0 lg:left-auto lg:max-h-none lg:w-[420px] lg:rounded-none lg:rounded-l-lg',
          )}
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-2">
            <D.Title className="text-h2 font-semibold">{title}</D.Title>
            <D.Description className="sr-only">{title}</D.Description>
            <D.Close asChild>
              <IconButton aria-label="Close">
                <X aria-hidden />
              </IconButton>
            </D.Close>
          </div>
          <div className="overflow-y-auto p-4">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

// ── Toasts ──
export interface ToastInput {
  tone?: 'success' | 'info' | 'error';
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}
const ToastCtx = createContext<(t: ToastInput) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<(ToastInput & { id: number })[]>([]);
  const push = useCallback(
    (t: ToastInput) => setToasts((all) => [...all, { ...t, id: Date.now() + Math.random() }]),
    [],
  );
  return (
    <ToastCtx.Provider value={push}>
      <T.Provider duration={5000} swipeDirection="down">
        {children}
        {toasts.map((t) => (
          <T.Root
            key={t.id}
            type={t.tone === 'error' ? 'foreground' : 'background'}
            onOpenChange={(o) => !o && setToasts((all) => all.filter((x) => x.id !== t.id))}
            className={cn(
              'flex items-start gap-3 rounded-md border bg-surface p-4 shadow-e2',
              t.tone === 'error'
                ? 'border-danger'
                : t.tone === 'success'
                  ? 'border-success'
                  : 'border-border',
            )}
          >
            <div className="flex-1">
              <T.Title className="text-body font-semibold">{t.title}</T.Title>
              {t.description && (
                <T.Description className="text-small text-muted">{t.description}</T.Description>
              )}
            </div>
            {t.action && (
              <T.Action altText={t.action.label} asChild>
                <Button variant="ghost" size="sm" onClick={t.action.onClick}>
                  {t.action.label}
                </Button>
              </T.Action>
            )}
            <T.Close
              aria-label="Dismiss"
              className="grid size-11 place-items-center rounded-md hover:bg-surface-2"
            >
              <X aria-hidden className="size-4" />
            </T.Close>
          </T.Root>
        ))}
        <T.Viewport className="fixed inset-x-0 bottom-20 z-50 mx-auto flex w-[min(96vw,420px)] flex-col gap-2 outline-none lg:right-6 lg:bottom-6 lg:left-auto lg:mx-0" />
      </T.Provider>
    </ToastCtx.Provider>
  );
}

// ── Tabs / Switch / Menu / Popover ──
export function Tabs({
  tabs,
  value,
  onValueChange,
  label,
}: {
  tabs: { value: string; label: string; content: ReactNode }[];
  value?: string;
  onValueChange?: (v: string) => void;
  label: string;
}) {
  return (
    <Tb.Root
      value={value}
      defaultValue={value ? undefined : tabs[0]?.value}
      onValueChange={onValueChange}
    >
      <Tb.List aria-label={label} className="flex gap-1 border-b border-border">
        {tabs.map((t) => (
          <Tb.Trigger
            key={t.value}
            value={t.value}
            className="min-h-11 border-b-2 border-transparent px-4 text-body font-medium text-muted data-[state=active]:border-primary data-[state=active]:text-text"
          >
            {t.label}
          </Tb.Trigger>
        ))}
      </Tb.List>
      {tabs.map((t) => (
        <Tb.Content key={t.value} value={t.value} className="pt-4">
          {t.content}
        </Tb.Content>
      ))}
    </Tb.Root>
  );
}

export function Switch({
  label,
  checked,
  onCheckedChange,
  description,
}: {
  label: string;
  checked: boolean;
  onCheckedChange: (c: boolean) => void;
  description?: string;
}) {
  const id = `sw-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <label htmlFor={id} className="flex flex-col">
        <span className="text-body">{label}</span>
        {description && <span className="text-small text-muted">{description}</span>}
      </label>
      <Sw.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="relative h-7 w-12 shrink-0 rounded-full bg-border transition-colors duration-150 data-[state=checked]:bg-primary"
      >
        <Sw.Thumb className="block size-6 translate-x-0.5 rounded-full bg-white shadow-e1 transition-transform duration-150 data-[state=checked]:translate-x-[22px]" />
      </Sw.Root>
    </div>
  );
}

export function Menu({
  trigger,
  items,
}: {
  trigger: ReactNode;
  items: { label: string; onSelect: () => void; danger?: boolean }[];
}) {
  return (
    <Dm.Root>
      <Dm.Trigger asChild>{trigger}</Dm.Trigger>
      <Dm.Portal>
        <Dm.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-48 rounded-md border border-border bg-surface p-1 shadow-e2"
        >
          {items.map((i) => (
            <Dm.Item
              key={i.label}
              onSelect={i.onSelect}
              className={cn(
                'flex min-h-11 cursor-pointer items-center rounded-sm px-3 text-body outline-none data-[highlighted]:bg-surface-2',
                i.danger && 'text-danger',
              )}
            >
              {i.label}
            </Dm.Item>
          ))}
        </Dm.Content>
      </Dm.Portal>
    </Dm.Root>
  );
}

export function Popover({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  return (
    <Pp.Root>
      <Pp.Trigger asChild>{trigger}</Pp.Trigger>
      <Pp.Portal>
        <Pp.Content
          sideOffset={4}
          className="z-50 max-w-xs rounded-md border border-border bg-surface p-4 shadow-e2"
        >
          {children}
        </Pp.Content>
      </Pp.Portal>
    </Pp.Root>
  );
}
