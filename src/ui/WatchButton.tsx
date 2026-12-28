import { Bell, BellRing } from 'lucide-react';
import { keyOf, type WatchTarget } from '@/lib/github/changes';
import { useLibrary } from './library';
import { Button } from './parts';

/** Adds something to the list that the Inbox reports on, or takes it off. */
export function WatchButton({ target }: { target: WatchTarget }) {
  const { watching, run } = useLibrary();
  const key = keyOf(target);
  const watched = watching?.items.some((i) => keyOf(i) === key) ?? false;
  const Icon = watched ? BellRing : Bell;
  const add = () =>
    void run(
      { type: 'watch.add', target },
      { text: 'Watching. Changes appear in your Inbox when it is checked.' },
    );
  return (
    <Button
      aria-pressed={watched}
      disabled={!watching}
      onClick={() => {
        if (watched)
          void run(
            { type: 'watch.remove', key },
            { text: 'No longer watching', undo: add },
          );
        else add();
      }}
    >
      <Icon
        aria-hidden="true"
        className={`size-4 ${watched ? 'fill-current' : ''}`}
      />
      {watched ? 'Watching' : 'Watch'}
    </Button>
  );
}
