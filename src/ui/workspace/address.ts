import { browser } from 'wxt/browser';
import { NO_ISSUE_FILTERS, toIssueParams } from '@/lib/github/issues';

/** The address of a workspace page, for links from other parts of the extension. */
export const workspaceUrl = (path: string) =>
  browser.runtime.getURL(`/dashboard.html#${path}`);

export const researchPath = (name: string) =>
  `/repo?${new URLSearchParams({ name }).toString()}`;

export const issuePath = (repository: string, number: number) =>
  `/issue?${new URLSearchParams({ name: repository, number: String(number) }).toString()}`;

/** What someone needs to start on one issue, with its sources. */
export const planPath = (repository: string, number: number) =>
  `/plan?${new URLSearchParams({ name: repository, number: String(number) }).toString()}`;

/** What a pull request changes, and what is known about it. */
export const reviewPath = (repository: string, number: number) =>
  `/review?${new URLSearchParams({ name: repository, number: String(number) }).toString()}`;

export const activityPath = (login: string, period?: string) =>
  `/activity?${new URLSearchParams({ login, ...(period && { period }) }).toString()}`;

export const portfolioPath = (login: string, period: string) =>
  `/portfolio?${new URLSearchParams({ login, period }).toString()}`;

/** Issues for newcomers in one repository. */
export const repositoryIssuesPath = (repo: string) =>
  `/issues?${toIssueParams({
    ...NO_ISSUE_FILTERS,
    scope: 'repo',
    repo,
    labels: ['good first issue', 'help wanted'],
  }).toString()}`;
