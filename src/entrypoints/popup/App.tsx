import type { Browser } from 'wxt/browser';
import { listAccess } from '@/lib/access';

const REPO_URL = 'https://github.com/YushBytes/OpenSource-Lens';

export function App({ manifest }: { manifest: Browser.runtime.ManifestV3 }) {
  const access = listAccess(manifest);

  return (
    <main className="w-90 px-5 pt-4 pb-5">
      <header className="flex items-center gap-2.5">
        <img src="/icon/48.png" alt="" className="size-6" />
        <h1 className="text-sm font-semibold">OpenSource Lens</h1>
        <span className="ml-auto font-mono text-xs text-muted">
          v{manifest.version}
        </span>
      </header>

      <p className="mt-7 text-xl leading-snug font-medium tracking-tight text-balance">
        The foundation is in place. Features come next.
      </p>
      <p className="mt-2 text-sm leading-relaxed text-pretty text-muted">
        This development build does not read GitHub pages yet.
      </p>

      <section
        aria-labelledby="access"
        className="mt-6 border-t border-line pt-3"
      >
        <h2 id="access" className="text-xs font-medium text-muted">
          Browser access requested
        </h2>
        {access.length === 0 ? (
          <p className="mt-1 text-sm">None</p>
        ) : (
          <ul className="mt-1 font-mono text-xs leading-relaxed break-all">
            {access.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </section>

      <nav aria-label="Project" className="mt-6 flex gap-5 text-sm">
        <ProjectLink href={`${REPO_URL}/blob/main/docs/ROADMAP.md`}>
          Read the roadmap
        </ProjectLink>
        <ProjectLink href={REPO_URL}>View source</ProjectLink>
      </nav>
    </main>
  );
}

function ProjectLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="rounded-sm py-1 font-medium text-accent underline decoration-line underline-offset-4 transition-colors hover:decoration-accent"
    >
      {children}
    </a>
  );
}
