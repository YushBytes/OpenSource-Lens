import { useState } from 'react';
import { formatCount } from '../format';
import { useLibrary } from '../library';
import { Ago, EmptyState, Loading, Panel, Select } from '../parts';
import { NothingSaved, RepositoryItem, SavedElsewhere } from '../Repositories';

const SORTS = {
  saved: 'Recently saved',
  name: 'Name',
  stars: 'Most stars',
  pushed: 'Last push',
};

export function Saved({ guest }: { guest: boolean }) {
  const { library } = useLibrary();
  const [text, setText] = useState('');
  const [language, setLanguage] = useState('');
  const [sort, setSort] = useState<keyof typeof SORTS>('saved');
  if (!library) {
    return (
      <Panel>
        <Loading label="Reading saved repositories" rows={5} />
      </Panel>
    );
  }
  const { saved } = library;
  const languages = [
    ...new Set(saved.flatMap((s) => s.repository.language ?? [])),
  ].sort();
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = saved
    .filter(({ repository: r }) => {
      const content = [r.full_name, r.description, ...r.topics]
        .join(' ')
        .toLowerCase();
      return (
        words.every((word) => content.includes(word)) &&
        (!language || r.language === language)
      );
    })
    .sort((a, b) => {
      const [x, y] = [a.repository, b.repository];
      switch (sort) {
        case 'saved':
          return b.savedAt - a.savedAt;
        case 'name':
          return x.full_name.localeCompare(y.full_name);
        case 'stars':
          return y.stargazers_count - x.stargazers_count;
        case 'pushed':
          return (y.pushed_at ?? '').localeCompare(x.pushed_at ?? '');
      }
    });

  return (
    <div className="space-y-4">
      <SavedElsewhere guest={guest} />
      {saved.length === 0 ? (
        <Panel>
          <NothingSaved />
        </Panel>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="search"
              aria-label="Search saved repositories"
              placeholder="Search saved repositories"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
              }}
              className="min-h-9 max-w-xs flex-1 rounded-control bg-raised px-3 text-sm shadow-control"
            />
            <Select
              aria-label="Language"
              value={language}
              onChange={(event) => {
                setLanguage(event.target.value);
              }}
            >
              <option value="">All languages</option>
              {languages.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </Select>
            <Select
              aria-label="Sort by"
              value={sort}
              onChange={(event) => {
                setSort(event.target.value as keyof typeof SORTS);
              }}
            >
              {Object.entries(SORTS).map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </Select>
            <p
              role="status"
              className="ml-auto bg-canvas pl-3 text-[13px] text-muted"
            >
              {formatCount(shown.length)} of {formatCount(saved.length)}
            </p>
          </div>
          <Panel>
            <h2 className="sr-only">Your collection</h2>
            {shown.length === 0 ? (
              <EmptyState title="No saved repository matches">
                Try fewer words or another language.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {shown.map(({ repository, savedAt }) => (
                  <li key={repository.id}>
                    <RepositoryItem repository={repository}>
                      <p className="text-xs text-muted">
                        Saved <Ago time={savedAt} />. Details may have changed
                        since.
                      </p>
                    </RepositoryItem>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
