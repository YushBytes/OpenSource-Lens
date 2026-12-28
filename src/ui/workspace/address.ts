import { browser } from 'wxt/browser';

/** The address of a workspace page, for links from other parts of the extension. */
export const workspaceUrl = (path: string) =>
  browser.runtime.getURL(`/dashboard.html#${path}`);

export const researchPath = (name: string) =>
  `/repo?${new URLSearchParams({ name }).toString()}`;
