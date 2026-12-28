import { FolderGit2 } from 'lucide-react';
import { useState } from 'react';
import { LensError } from '@/lib/errors';
import { EMPTY_PROFILE, GOALS, type Goal, type Profile } from '@/lib/library';
import { send } from '@/lib/messages';
import { hasPreferences } from '@/lib/recommend';
import { CATEGORIES, LANGUAGES, TOPICS, type Category } from '@/lib/topics';
import { ChipInput, ChipOption, OptionGroup, toggle } from '../fields';
import { navigate } from '../hooks';
import { useLibrary } from '../library';
import { Button, ErrorNotice, Loading, Notice, Panel } from '../parts';
import { LevelPicker } from './Home';
import { parseLanguage, parseTopic } from './SearchPage';

export function Preferences({ connected }: { connected: boolean }) {
  const { library } = useLibrary();
  if (!library) {
    return (
      <Panel>
        <Loading label="Reading your preferences" rows={4} />
      </Panel>
    );
  }
  // A change made elsewhere, such as another account, starts the form again.
  return (
    <Form
      key={JSON.stringify(library.profile)}
      stored={library.profile}
      connected={connected}
    />
  );
}

function Form({
  stored,
  connected,
}: {
  stored: Profile | null;
  connected: boolean;
}) {
  const { setProfile, notify } = useLibrary();
  const [profile, setLocal] = useState(stored ?? EMPTY_PROFILE);
  const change = (part: Partial<Profile>) => {
    setLocal((last) => ({ ...last, ...part }));
  };
  const changed =
    JSON.stringify(profile) !== JSON.stringify(stored ?? EMPTY_PROFILE);

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void setProfile(profile).then((ok) => {
            if (!ok) return;
            notify({ text: 'Preferences saved' });
            if (hasPreferences(profile)) navigate('/');
          });
        }}
      >
        <Panel className="space-y-6 p-5">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <ChipInput
              label="Languages"
              values={profile.languages}
              onChange={(languages) => {
                change({ languages });
              }}
              suggestions={LANGUAGES}
              parse={parseLanguage}
              max={5}
              invalid="That does not look like a language name."
            />
            <ChipInput
              label="Skills and interests"
              values={profile.topics}
              onChange={(topics) => {
                change({ topics });
              }}
              suggestions={TOPICS}
              parse={parseTopic}
              max={15}
              invalid="Interests are GitHub topics: letters, numbers and hyphens."
            />
          </div>
          <OptionGroup legend="Kinds of project">
            {Object.entries(CATEGORIES).map(([key, { name }]) => (
              <ChipOption
                key={key}
                checked={profile.categories.includes(key as Category)}
                onChange={(on) => {
                  change({
                    categories: toggle(profile.categories, key as Category, on),
                  });
                }}
              >
                {name}
              </ChipOption>
            ))}
          </OptionGroup>
          <LevelPicker
            level={profile.level}
            onChange={(level) => {
              change({ level });
            }}
          />
          <OptionGroup legend="What you want to do">
            {Object.entries(GOALS).map(([key, name]) => (
              <ChipOption
                key={key}
                checked={profile.goals.includes(key as Goal)}
                onChange={(on) => {
                  change({ goals: toggle(profile.goals, key as Goal, on) });
                }}
              >
                {name}
              </ChipOption>
            ))}
          </OptionGroup>
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Button type="submit" look="primary" size="md" disabled={!changed}>
              Save preferences
            </Button>
            <Button
              look="quiet"
              size="md"
              disabled={stored === null}
              onClick={() => {
                void setProfile(null).then((ok) => {
                  if (!ok) return;
                  notify({
                    text: 'Preferences deleted',
                    ...(stored && { undo: () => void setProfile(stored) }),
                  });
                });
              }}
            >
              Delete preferences
            </Button>
          </div>
        </Panel>
      </form>
      <aside className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
        {connected && (
          <SuggestPanel
            onUse={(suggestion) => {
              const merge = (own: string[], more: string[], max: number) =>
                [...new Set([...own, ...more])].slice(0, max);
              setLocal((last) => ({
                ...last,
                languages: merge(last.languages, suggestion.languages, 5),
                topics: merge(last.topics, suggestion.topics, 15),
              }));
            }}
          />
        )}
        <Panel className="p-4 text-[13px] leading-relaxed">
          <h2 className="text-base font-semibold">How these are used</h2>
          <ul className="mt-2 space-y-2 text-muted">
            <li>
              Languages, interests and kinds of project decide what is looked up
              and what counts as a match.
            </li>
            <li>
              Experience decides between good first issues, help wanted issues,
              or both.
            </li>
            <li>
              Goals limit the results to very active or smaller projects, or ask
              for a kind of issue.
            </li>
            <li>
              They stay in this browser. GitHub sees only the resulting
              searches.
            </li>
          </ul>
        </Panel>
      </aside>
    </div>
  );
}

/** Nothing is read from the account until this button is pressed, and nothing is kept until Save. */
function SuggestPanel({
  onUse,
}: {
  onUse: (found: { languages: string[]; topics: string[] }) => void;
}) {
  const [state, setState] = useState<
    'idle' | 'busy' | LensError | { found: number }
  >('idle');
  return (
    <Panel className="p-4 text-[13px] leading-relaxed">
      <h2 className="text-base font-semibold">Suggest from my GitHub</h2>
      <p className="mt-1 text-muted">
        With your permission, this reads the languages and topics of your public
        repositories once and adds them to this form. Nothing is kept unless you
        save.
      </p>
      <Button
        className="mt-3"
        disabled={state === 'busy'}
        onClick={() => {
          setState('busy');
          send({ type: 'discover.suggest' }).then(
            (suggestion) => {
              onUse(suggestion);
              setState({
                found: suggestion.languages.length + suggestion.topics.length,
              });
            },
            (reason: unknown) => {
              setState(LensError.from(reason));
            },
          );
        }}
      >
        <FolderGit2 aria-hidden="true" className="size-3.5" />
        {state === 'busy' ? 'Reading' : 'Read my public repositories'}
      </Button>
      {typeof state === 'object' && (
        <div className="mt-3">
          {state instanceof LensError ? (
            <ErrorNotice error={state} />
          ) : state.found > 0 ? (
            <Notice title="Added to the form">
              Remove anything that does not fit, then save.
            </Notice>
          ) : (
            <Notice title="Nothing to suggest">
              Your public repositories list no languages or topics.
            </Notice>
          )}
        </div>
      )}
    </Panel>
  );
}
