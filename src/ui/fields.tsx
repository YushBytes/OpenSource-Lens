import { Check, X } from 'lucide-react';
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { FIELD } from './parts';

export function Label({
  children,
  hint,
}: {
  children: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <span className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
      <span className="font-semibold">{children}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </span>
  );
}

/** A list of short values. Type to filter the suggestions, or enter something of your own. */
export function ChipInput({
  label,
  values,
  onChange,
  suggestions,
  parse,
  max,
  invalid,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  suggestions: readonly string[];
  /** Returns the value to store, or `null` when the text cannot be used. */
  parse: (text: string) => string | null;
  max: number;
  invalid: string;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [problem, setProblem] = useState<string | null>(null);
  const typed = text.trim().toLowerCase();
  const matches = suggestions
    .filter((s) => !values.includes(s) && s.toLowerCase().includes(typed))
    .sort(
      (a, b) =>
        Number(b.toLowerCase().startsWith(typed)) -
        Number(a.toLowerCase().startsWith(typed)),
    )
    .slice(0, 7);
  const full = values.length >= max;
  const listed = open && !full && matches.length > 0;

  const add = (candidate: string) => {
    const known = suggestions.find(
      (s) => s.toLowerCase() === candidate.trim().toLowerCase(),
    );
    const value = known ?? parse(candidate);
    if (value === null) {
      setProblem(invalid);
      return;
    }
    if (!values.includes(value)) onChange([...values, value]);
    setText('');
    setActive(-1);
    setOpen(false);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((n) => (n + step + matches.length) % (matches.length || 1));
    } else if (event.key === 'Enter' || (event.key === ',' && text)) {
      const choice = listed ? matches[active] : undefined;
      if (!choice && !text.trim()) return;
      event.preventDefault();
      add(choice ?? text);
    } else if (event.key === 'Escape' && listed) {
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === 'Backspace' && !text) {
      onChange(values.slice(0, -1));
    }
  };

  return (
    <div className="relative">
      <label htmlFor={id}>
        <Label hint={`${String(values.length)} of ${String(max)}`}>
          {label}
        </Label>
      </label>
      <div className={`${FIELD} flex min-h-10 flex-wrap gap-1 p-1.25`}>
        {values.map((value) => (
          <span
            key={value}
            className="flex animate-enter items-center gap-0.5 rounded-[7px] bg-raised pl-2 text-[13px] font-medium shadow-control"
          >
            {value}
            <button
              type="button"
              aria-label={`Remove ${value}`}
              onClick={() => {
                onChange(values.filter((v) => v !== value));
              }}
              className="grid size-6.5 cursor-pointer place-items-center rounded-[7px] text-muted transition-colors duration-150 hover:text-ink"
            >
              <X aria-hidden="true" className="size-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          role="combobox"
          autoComplete="off"
          aria-expanded={listed}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={
            listed && active >= 0 ? `${id}-${String(active)}` : undefined
          }
          aria-describedby={problem ? `${id}-problem` : undefined}
          aria-invalid={problem !== null}
          disabled={full}
          value={text}
          placeholder={
            full ? '' : values.length ? 'Add another' : 'Type to add'
          }
          onChange={(event) => {
            setText(event.target.value);
            setProblem(null);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => {
            setOpen(true);
          }}
          onClick={() => {
            setOpen(true);
          }}
          onBlur={() => {
            setOpen(false);
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
          className="min-h-7.5 min-w-24 flex-1 bg-transparent px-1.5 text-[13px] outline-none disabled:min-w-0"
        />
      </div>
      {listed && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute inset-x-0 top-full z-30 mt-1.5 animate-enter rounded-xl bg-raised p-1 shadow-float"
        >
          {matches.map((match, index) => (
            <li
              key={match}
              id={`${id}-${String(index)}`}
              role="option"
              aria-selected={index === active}
              // Keeps focus in the text box, which would otherwise close the list first.
              onMouseDown={(event) => {
                event.preventDefault();
                add(match);
              }}
              onMouseEnter={() => {
                setActive(index);
              }}
              className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[13px] ${index === active ? 'bg-ink/7' : ''}`}
            >
              {match}
            </li>
          ))}
        </ul>
      )}
      {problem && (
        <p id={`${id}-problem`} role="alert" className="mt-1.5 text-xs">
          {problem}
        </p>
      )}
    </div>
  );
}

/** On or off, or one of several. Looks like a chip and behaves like a native control. */
export function ChipOption({
  type = 'checkbox',
  name,
  checked,
  onChange,
  children,
}: {
  type?: 'checkbox' | 'radio';
  name?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="relative inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-control bg-raised px-3 text-[13px] font-medium shadow-control transition-[background-color,color] duration-150 select-none hover:bg-sunken has-checked:bg-action has-checked:text-on-action has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
      {checked && <Check aria-hidden="true" className="size-3.5" />}
      {children}
    </label>
  );
}

export function OptionGroup({
  legend,
  hint,
  children,
}: {
  legend: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <fieldset>
      <legend className="w-full">
        <Label hint={hint}>{legend}</Label>
      </legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </fieldset>
  );
}

export const toggle = <T,>(list: T[], item: T, on: boolean) =>
  on ? [...list, item] : list.filter((other) => other !== item);
