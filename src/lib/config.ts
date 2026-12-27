/** Where the sign-in service runs. Set WXT_API_URL when building for a deployed service. */
export const API_URL = import.meta.env.WXT_API_URL ?? 'http://localhost:8321';

export const GITHUB_API_URL =
  import.meta.env.WXT_GITHUB_API_URL ?? 'https://api.github.com';

export const REPOSITORY_URL = 'https://github.com/YushBytes/OpenSource-Lens';

/** Where a user removes this extension's access from their GitHub account. */
export const GITHUB_AUTHORIZATIONS_URL =
  'https://github.com/settings/apps/authorizations';
