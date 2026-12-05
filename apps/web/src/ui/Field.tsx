import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { centsToDecimal, toCents } from '@listonce/shared';
import { cn } from './cn';

const control =
  'w-full min-h-11 rounded-sm border bg-surface-2 px-3 text-body text-text placeholder:text-muted transition-colors duration-150 focus:border-primary focus:outline-none focus-visible:outline-2 focus-visible:outline-focus';

interface FieldProps {
  label: string;
  helper?: ReactNode;
  error?: string;
  /** Show "12/80" under the field. */
  maxChars?: number;
  count?: number;
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
}
/** Label always visible; helper and error text are linked via aria-describedby. */
export function Field({ label, helper, error, maxChars, count, children }: FieldProps) {
  const id = useId();
  const helpId = `${id}-help`;
  const has = Boolean(helper || error || maxChars);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-small font-medium text-text">
        {label}
      </label>
      {children({ id, describedBy: has ? helpId : undefined, invalid: Boolean(error) })}
      {has && (
        <div id={helpId} className="flex justify-between gap-2 text-small">
          <span className={error ? 'text-danger' : 'text-muted'}>{error ?? helper}</span>
          {maxChars !== undefined && (
            <span className={cn('tabular', (count ?? 0) > maxChars ? 'text-danger' : 'text-muted')}>
              {count ?? 0}/{maxChars}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

type Common = { label: string; helper?: ReactNode; error?: string };

export const Input = forwardRef<
  HTMLInputElement,
  Common & InputHTMLAttributes<HTMLInputElement> & { maxChars?: number }
>(function Input({ label, helper, error, maxChars, className, ...rest }, ref) {
  return (
    <Field
      label={label}
      helper={helper}
      error={error}
      maxChars={maxChars}
      count={String(rest.value ?? '').length}
    >
      {({ id, describedBy, invalid }) => (
        <input
          ref={ref}
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={cn(control, invalid ? 'border-danger' : 'border-border', className)}
          {...rest}
        />
      )}
    </Field>
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  Common & TextareaHTMLAttributes<HTMLTextAreaElement> & { maxChars?: number }
>(function Textarea({ label, helper, error, maxChars, className, rows = 4, ...rest }, ref) {
  return (
    <Field
      label={label}
      helper={helper}
      error={error}
      maxChars={maxChars}
      count={String(rest.value ?? '').length}
    >
      {({ id, describedBy, invalid }) => (
        <textarea
          ref={ref}
          id={id}
          rows={rows}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={cn(control, 'py-2', invalid ? 'border-danger' : 'border-border', className)}
          {...rest}
        />
      )}
    </Field>
  );
});

export const Select = forwardRef<
  HTMLSelectElement,
  Common & SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }
>(function Select({ label, helper, error, options, className, ...rest }, ref) {
  return (
    <Field label={label} helper={helper} error={error}>
      {({ id, describedBy, invalid }) => (
        <select
          ref={ref}
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={cn(control, invalid ? 'border-danger' : 'border-border', className)}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
});

/** "$" prefix, decimal keypad, value in integer cents. */
export function MoneyInput({
  label,
  helper,
  error,
  cents,
  onCents,
  ...rest
}: Common & {
  cents: number | null;
  onCents: (c: number | null) => void;
  name?: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState(cents === null ? '' : centsToDecimal(cents));
  return (
    <Field label={label} helper={helper} error={error}>
      {({ id, describedBy, invalid }) => (
        <div
          className={cn(
            'flex items-center rounded-sm border bg-surface-2 focus-within:border-primary',
            invalid ? 'border-danger' : 'border-border',
          )}
        >
          <span aria-hidden className="pl-3 text-muted">
            $
          </span>
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className="tabular min-h-11 w-full bg-transparent px-2 text-body text-text focus:outline-none"
            value={text}
            onChange={(e) => {
              const v = e.target.value.replace(/[^0-9.,]/g, '');
              setText(v);
              onCents(v.trim() === '' ? null : toCents(v));
            }}
            onBlur={() => cents !== null && setText(centsToDecimal(cents))}
            {...rest}
          />
        </div>
      )}
    </Field>
  );
}
