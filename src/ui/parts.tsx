import { ChevronDown, type LucideIcon } from 'lucide-react';
import {
  useId,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { LensError } from '@/lib/errors';
import type { Block } from '@/lib/markdown';
import { explainError, formatAgo, formatCount, formatDay } from './format';
import { useNow } from './hooks';

/** A commit on a branch, bent by a lens. */
export function Mark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      strokeLinecap="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect width="32" height="32" rx="9" className="fill-action" />
      <g className="stroke-on-action" strokeWidth="2.75">
        <circle cx="16" cy="16" r="9.25" />
        <path d="M6.75 16H16l6.5 6.5" />
      </g>
      <circle cx="16" cy="16" r="3.6" className="fill-on-action" />
    </svg>
  );
}

const CONTROL =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap transition-[background-color,color,box-shadow,transform,opacity] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-55';
const LOOKS = {
  primary: 'bg-action text-on-action shadow-control hover:opacity-85',
  secondary: 'bg-raised shadow-control hover:bg-sunken',
  quiet: 'text-muted hover:bg-sunken hover:text-ink',
};
const SIZES = {
  sm: 'min-h-8 px-3 text-[13px]',
  md: 'min-h-10 px-4 text-sm',
  icon: 'size-8',
};

interface Look {
  look?: keyof typeof LOOKS;
  size?: keyof typeof SIZES;
}

export function Button({
  look = 'secondary',
  size = 'sm',
  className = '',
  ...props
}: ComponentProps<'button'> & Look) {
  return (
    <button
      type="button"
      className={`${CONTROL} ${LOOKS[look]} ${SIZES[size]} ${className}`}
      {...props}
    />
  );
}

export function LinkButton({
  look = 'secondary',
  size = 'sm',
  className = '',
  ...props
}: ComponentProps<'a'> & Look) {
  return (
    <a
      className={`${CONTROL} ${LOOKS[look]} ${SIZES[size]} ${className}`}
      {...props}
    />
  );
}

/** Names an icon on hover and on keyboard focus. The icon's own label is what is announced. */
export function Tooltip({
  text,
  side = 'bottom',
  children,
}: {
  text: string;
  side?: 'bottom' | 'right' | 'left';
  children: ReactNode;
}) {
  const place = {
    bottom: 'top-full right-0 mt-1.5',
    // The rail is a bar across the top on narrow screens, where only below has room.
    right:
      'top-full right-0 mt-1.5 sm:top-1/2 sm:right-auto sm:left-full sm:mt-0 sm:ml-2.5 sm:-translate-y-1/2',
    left: 'top-1/2 right-full mr-2 -translate-y-1/2',
  }[side];
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute z-40 rounded-lg ${side === 'right' ? 'max-sm:hidden' : ''} bg-action px-2 py-1 text-xs font-medium whitespace-nowrap text-on-action opacity-0 transition-opacity delay-200 duration-150 group-has-[:focus-visible]/tip:opacity-100 group-has-[:hover]/tip:opacity-100 ${place}`}
      >
        {text}
      </span>
    </span>
  );
}

export function IconButton({
  icon: Icon,
  label,
  side,
  className = '',
  ...props
}: ComponentProps<'button'> & {
  icon: LucideIcon;
  label: string;
  side?: 'bottom' | 'right' | 'left';
}) {
  return (
    <Tooltip text={label} {...(side && { side })}>
      <button
        type="button"
        aria-label={label}
        className={`${CONTROL} ${LOOKS.quiet} size-8 ${className}`}
        {...props}
      >
        <Icon aria-hidden="true" className="size-4" />
      </button>
    </Tooltip>
  );
}

const TEXT_ACTION =
  'cursor-pointer rounded-sm font-medium underline decoration-ink/25 underline-offset-[3px] transition-colors duration-150 hover:decoration-ink';

export function TextButton(props: ComponentProps<'button'>) {
  return <button type="button" className={TEXT_ACTION} {...props} />;
}

export function TextLink(props: ComponentProps<'a'>) {
  return (
    <a target="_blank" rel="noreferrer" className={TEXT_ACTION} {...props} />
  );
}

/** A lifted sheet for one group of information. Never put one inside another. */
export function Panel({ className = '', ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={`rounded-panel bg-surface shadow-panel ${className}`}
      {...props}
    />
  );
}

export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Panel className="px-4 pt-3.5 pb-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </Panel>
  );
}

export function Facts({ children }: { children: ReactNode }) {
  return (
    <dl className="grid gap-x-8 text-[13px] @xl:grid-cols-2">{children}</dl>
  );
}

export function Fact({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-6 border-t border-line py-1.75">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-medium wrap-break-word tabular-nums">
        {children}
      </dd>
    </div>
  );
}

export function Unavailable() {
  return <span className="font-normal text-muted">Unavailable</span>;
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
    <div
      role="status"
      className="animate-enter rounded-control bg-sunken px-3.5 py-3 text-[13px] leading-relaxed shadow-field"
    >
      <p className="font-semibold">{title}</p>
      {children && <div className="text-muted">{children}</div>}
    </div>
  );
}

export function ErrorNotice({ error }: { error: LensError }) {
  const { title, advice } = explainError(error);
  return <Notice title={title}>{advice}</Notice>;
}

/** Says why a place is empty and offers the way to fill it. */
export function EmptyState({
  title,
  level: Title = 'h2',
  children,
  action,
}: {
  title: string;
  level?: 'h1' | 'h2';
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex animate-enter flex-col items-start gap-4 p-5">
      <div className="max-w-prose">
        <Title className="text-lg leading-snug font-semibold tracking-tight text-balance">
          {title}
        </Title>
        <p className="mt-1 text-sm leading-relaxed text-pretty text-muted">
          {children}
        </p>
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

const LIST_STEP = 50;

/** A list of rows. A long one grows on request, because hundreds of rows at once are slow to open. */
export function RowList({ children }: { children: ReactElement[] }) {
  const [count, setCount] = useState(LIST_STEP);
  const hidden = children.length - count;
  return (
    <>
      <ul className="divide-y divide-line">{children.slice(0, count)}</ul>
      {hidden > 0 && (
        <div className="border-t border-line p-4">
          <Button
            onClick={() => {
              setCount(count + LIST_STEP);
            }}
          >
            Show {Math.min(hidden, LIST_STEP)} more
          </Button>
        </div>
      )}
    </>
  );
}

export function Loading({ label, rows = 1 }: { label: string; rows?: number }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="divide-y divide-line">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="animate-pulse space-y-2.5 p-4">
            <div className="h-4 w-2/5 rounded-md bg-line" />
            <div className="h-3 w-full rounded-md bg-line" />
            <div className="h-3 w-3/5 rounded-md bg-line" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Tabs that swap the content below them. Arrow keys move between them. */
export function Tabs<T extends string>({
  label,
  tabs,
  selected,
  onSelect,
  className = '',
  children,
}: {
  label: string;
  tabs: Record<T, string>;
  selected: T;
  onSelect: (tab: T) => void;
  /** For the row of tabs. */
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const names = Object.keys(tabs) as T[];
  const move = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = names.indexOf(selected) + step + names.length;
    const next = names[index % names.length];
    if (!next) return;
    onSelect(next);
    list.current?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
  };
  return (
    <>
      <div
        ref={list}
        role="tablist"
        aria-label={label}
        onKeyDown={move}
        className={`flex gap-0.5 rounded-xl bg-line/70 p-0.75 ${className}`}
      >
        {names.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`${id}-${name}`}
            data-tab={name}
            aria-selected={name === selected}
            aria-controls={`${id}-panel`}
            tabIndex={name === selected ? 0 : -1}
            onClick={() => {
              onSelect(name);
            }}
            className={`min-h-7.5 flex-1 cursor-pointer rounded-[0.5625rem] px-2 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-150 ${
              name === selected
                ? 'bg-raised shadow-control'
                : 'text-muted hover:text-ink'
            }`}
          >
            {tabs[name]}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-${selected}`}
      >
        {children}
      </div>
    </>
  );
}

export const FIELD =
  'w-full rounded-control bg-sunken text-sm shadow-field transition-[background-color,box-shadow] duration-150 hover:bg-surface focus-within:bg-surface';

export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return (
    <span className={`relative inline-flex ${className}`}>
      <select
        className="min-h-8 w-full cursor-pointer appearance-none rounded-control bg-raised pr-8 pl-3 text-[13px] font-medium shadow-control"
        {...props}
      />
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted"
      />
    </span>
  );
}

const PALETTE = ['bg-lilac', 'bg-mint', 'bg-amber', 'bg-azure', 'bg-rose'];

/** Shares of a whole. The text carries the values; the colors only link it to the bar. */
export function Proportions({ parts }: { parts: [string, number][] }) {
  const sorted = [...parts].sort(([, a], [, b]) => b - a);
  const total = sorted.reduce((sum, [, size]) => sum + size, 0);
  const top = sorted.slice(0, 4);
  const rest = sorted.slice(4).reduce((sum, [, size]) => sum + size, 0);
  if (rest > 0) top.push(['Other', rest]);
  return (
    <>
      <div aria-hidden="true" className="flex h-3 gap-0.5">
        {top.map(([name, size], index) => (
          <div
            key={name}
            className={`min-w-1 rounded-[3px] ${PALETTE[index] ?? ''}`}
            style={{ flexGrow: size }}
          />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
        {top.map(([name, size], index) => {
          const percent = (size / total) * 100;
          return (
            <li key={name} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`size-2 rounded-[3px] ${PALETTE[index] ?? ''}`}
              />
              {name}
              <span className="text-muted tabular-nums">
                {percent > 0 && percent < 1 ? 'under 1' : Math.round(percent)}%
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** A dot grid seen through a lens: the product's name, drawn. */
export function LensField({ className = '' }: { className?: string }) {
  const lens = { x: 300, y: 300, r: 190 };
  const dots = [];
  for (let x = 10; x < 600; x += 20) {
    for (let y = 10; y < 600; y += 20) {
      const dx = x - lens.x;
      const dy = y - lens.y;
      const d = Math.hypot(dx, dy) / lens.r;
      if (d >= 1) continue;
      // Points move outwards and grow, most of all near the center.
      const pull = 1 + 0.85 * (1 - d) ** 1.4;
      const px = lens.x + dx * pull;
      const py = lens.y + dy * pull;
      if (Math.hypot(px - lens.x, py - lens.y) > lens.r - 6) continue;
      dots.push(
        <circle
          key={`${String(x)} ${String(y)}`}
          cx={px.toFixed(1)}
          cy={py.toFixed(1)}
          r={(1.5 + 2.1 * (1 - d)).toFixed(2)}
          className="fill-ink"
        />,
      );
    }
  }
  return (
    <svg viewBox="104 104 392 392" aria-hidden="true" className={className}>
      <circle cx={lens.x} cy={lens.y} r={lens.r} className="fill-surface" />
      {dots}
      <circle
        cx={lens.x}
        cy={lens.y}
        r={lens.r}
        fill="none"
        strokeWidth="9"
        className="stroke-ink"
      />
    </svg>
  );
}

/** One measure over time, as thin bars. Each bar names its time and value on hover. */
export function Bars({
  bars,
  label,
  axis,
}: {
  bars: { name: string; count: number }[];
  /** Says in words what the chart shows. */
  label: string;
  /** Names below the start, the middle and the end. */
  axis: string[];
}) {
  const most = Math.max(...bars.map((bar) => bar.count), 1);
  return (
    <div>
      <div
        role="img"
        aria-label={label}
        className="flex h-24 items-stretch border-b border-line"
      >
        {bars.map(({ name, count }, index) => (
          <div
            key={index}
            className="group/bar relative flex min-w-0 flex-1 items-end px-px"
          >
            <div
              className="mx-auto w-full max-w-8 rounded-t-[3px] bg-azure transition-opacity duration-150 group-hover/bar:opacity-65"
              style={{
                height: `${String((count / most) * 100)}%`,
                minHeight: count > 0 ? 2 : 0,
              }}
            />
            <span
              className={`pointer-events-none absolute bottom-full z-10 mb-1.5 rounded-lg bg-action px-2 py-1 text-xs font-medium whitespace-nowrap text-on-action tabular-nums opacity-0 group-hover/bar:opacity-100 ${index < bars.length / 2 ? 'left-0' : 'right-0'}`}
            >
              {name}: {formatCount(count)}
            </span>
          </div>
        ))}
      </div>
      <p
        aria-hidden="true"
        className="mt-1.5 flex justify-between text-xs text-muted"
      >
        {axis.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </p>
    </div>
  );
}

/** Commits in each of the past weeks, oldest first. */
export function WeekBars({ weeks }: { weeks: number[] }) {
  const total = weeks.reduce((sum, n) => sum + n, 0);
  return (
    <Bars
      label={`${formatCount(total)} commits in ${String(weeks.length)} weeks. The busiest week had ${formatCount(Math.max(...weeks, 0))}.`}
      bars={weeks.map((count, index) => {
        const ago = weeks.length - 1 - index;
        return {
          count,
          name:
            ago === 0
              ? 'This week'
              : ago === 1
                ? 'Last week'
                : `${String(ago)} weeks ago`,
        };
      })}
      axis={['A year ago', '6 months ago', 'Now']}
    />
  );
}

/** A document as plain text: no markup, image, link or script in it can take effect. */
export function DocumentText({ blocks }: { blocks: Block[] }) {
  return (
    <div className="max-w-prose space-y-2.5 text-sm leading-relaxed wrap-anywhere">
      {blocks.map(({ kind, text, line }, index) =>
        kind === 'heading' ? (
          <h3 key={index} className="pt-1.5 text-sm font-semibold">
            {text}
          </h3>
        ) : kind === 'code' ? (
          <pre
            key={index}
            tabIndex={0}
            aria-label={`Code from line ${String(line)}`}
            className="max-h-72 overflow-auto rounded-control bg-sunken p-3 font-mono text-xs leading-relaxed whitespace-pre shadow-field"
          >
            {text}
          </pre>
        ) : (
          <p key={index}>{text}</p>
        ),
      )}
    </div>
  );
}
