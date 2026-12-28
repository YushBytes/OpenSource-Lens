import { Search as SearchIcon } from 'lucide-react';
import { useState } from 'react';

export function SearchBox({
  initial = '',
  label,
  onSearch,
}: {
  initial?: string;
  label: string;
  onSearch: (text: string) => void;
}) {
  const [text, setText] = useState(initial);
  return (
    <form
      role="search"
      aria-label={label}
      className="relative min-w-0 flex-1 sm:w-72"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(text.trim());
      }}
    >
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
      />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        maxLength={150}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
        className="min-h-10 w-full rounded-control bg-raised pr-3 pl-9 text-sm shadow-control"
      />
    </form>
  );
}
