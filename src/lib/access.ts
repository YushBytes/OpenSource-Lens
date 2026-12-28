import type { Browser } from 'wxt/browser';

/** Everything the installed manifest lets the extension reach, now or after asking. */
export function listAccess(manifest: Browser.runtime.ManifestV3): string[] {
  return [
    ...new Set([
      ...(manifest.permissions ?? []),
      ...(manifest.optional_permissions ?? []),
      ...(manifest.host_permissions ?? []),
      ...(manifest.content_scripts ?? []).flatMap((s) => s.matches ?? []),
    ]),
  ];
}
