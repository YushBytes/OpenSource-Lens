import { describe, expect, it } from 'vitest';
import { listAccess } from './access';

const base = { manifest_version: 3, name: 'x', version: '1' } as const;

describe('listAccess', () => {
  it('is empty when the manifest requests nothing', () => {
    expect(listAccess(base)).toEqual([]);
  });

  it('reports permissions, hosts and content script matches once each', () => {
    expect(
      listAccess({
        ...base,
        permissions: ['storage'],
        host_permissions: ['https://api.github.com/*'],
        content_scripts: [
          { matches: ['https://github.com/*', 'https://api.github.com/*'] },
        ],
      }),
    ).toEqual(['storage', 'https://api.github.com/*', 'https://github.com/*']);
  });
});
