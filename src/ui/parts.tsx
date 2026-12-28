import type { ComponentProps, ReactNode } from 'react';
import type { LensError } from '@/lib/errors';
import { explainError, formatAgo, formatDay } from './format';
import { useNow } from './hooks';

/** A commit on a branch, bent by a lens. */
export function Mark({
  className,
  fine = false,
}: {
  className?: string;
  /** Thin lines, for large sizes. */
  fine?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <g stroke="currentColor" strokeWidth={fine ? 0.12 : 2.4}>
        <circle cx="12" cy="12" r="9.5" />
        <path d="M2.5 12H12l6.7 6.7" />
      </g>
      <circle cx="12" cy="12" r={fine ? 0.5 : 3.8} className="fill-accent" />
    </svg>
  );
}

export function Button({
  primary = false,
  className = '',
  ...props
}: ComponentProps<'button'> & { primary?: boolean }) {
  const look = primary
    ? 'bg-accent text-on-accent hover:opacity-90'
    : 'border border-muted hover:bg-wash';
  return (
    <button
      type="button"
      className={`inline-flex min-h-9 cursor-pointer items-center justify-center rounded-md px-3.5 py-1.5 text-sm font-medium transition-[background-color,opacity] duration-150 disabled:cursor-default disabled:opacity-60 ${look} ${className}`}
      {...props}
    />
  );
}

const TEXT_ACTION =
  'cursor-pointer rounded-sm font-medium text-accent underline decoration-line underline-offset-4 transition-colors duration-150 hover:decoration-accent';

export function TextButton(props: ComponentProps<'button'>) {
  return <button type="button" className={TEXT_ACTION} {...props} />;
}

export function TextLink(props: ComponentProps<'a'>) {
  return (
    <a target="_blank" rel="noreferrer" className={TEXT_ACTION} {...props} />
  );
}

export function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-7">
      <h2 className="mb-1.5 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function Facts({ children }: { children: ReactNode }) {
  return <dl className="grid gap-x-10 text-sm @xl:grid-cols-2">{children}</dl>;
}

export function Fact({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-6 border-t border-line py-2">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right wrap-break-word tabular-nums">
        {children}
      </dd>
    </div>
  );
}

export function Unavailable() {
  return <span className="text-muted">Unavailable</span>;
}

export function Ago({ time }: { time: string | number }) {
  const now = useNow();
  const date = new Date(time);
  return (
    <time dateTime={date.toISOString()} title={date.toLocaleString()}>
      {formatAgo(date.getTime(), now)}
    </time>
  );
}

export function Day({ time }: { time: string }) {
  return <time dateTime={time}>{formatDay(time)}</time>;
}

export function Notice({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div role="status" className="rounded-md bg-wash px-3.5 py-3 text-sm">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-0.5 text-muted">{children}</div>}
    </div>
  );
}

export function ErrorNotice({ error }: { error: LensError }) {
  const { title, advice } = explainError(error);
  return <Notice title={title}>{advice}</Notice>;
}

export function Loading({ label }: { label: string }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="animate-pulse space-y-3">
        <div className="h-3.5 w-24 rounded-sm bg-wash" />
        <div className="h-6 w-3/5 rounded-sm bg-wash" />
        <div className="h-3.5 w-full rounded-sm bg-wash" />
        <div className="mt-7 h-3.5 w-full rounded-sm bg-wash" />
        <div className="h-3.5 w-full rounded-sm bg-wash" />
        <div className="h-3.5 w-4/5 rounded-sm bg-wash" />
      </div>
    </div>
  );
}
