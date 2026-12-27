import type { Browser } from 'wxt/browser';

/** Everything the installed manifest lets the extension reach without asking again. */
export function listAccess(manifest: Browser.runtime.ManifestV3): string[] {
  return [
    ...new Set([
      ...(manifest.permissions ?? []),
      ...(manifest.host_permissions ?? []),
      ...(manifest.content_scripts ?? []).flatMap((s) => s.matches ?? []),
    ]),
  ];
}
