import * as v from 'valibot';

/** Only the fields the interface shows. Valibot drops everything else before it is cached. */

const GitHubUrl = v.pipe(v.string(), v.startsWith('https://github.com/'));
const Avatar = v.pipe(
  v.string(),
  v.startsWith('https://avatars.githubusercontent.com/'),
);
const Count = v.pipe(v.number(), v.integer(), v.minValue(0));
const Time = v.pipe(v.string(), v.isoTimestamp());

const Actor = v.object({
  login: v.string(),
  avatar_url: Avatar,
  html_url: GitHubUrl,
  type: v.string(),
});

const Labels = v.array(
  v.pipe(
    v.union([v.string(), v.object({ name: v.nullish(v.string(), '') })]),
    v.transform((label) => (typeof label === 'string' ? label : label.name)),
  ),
);

/** What a list or a saved entry needs to know about a repository. */
export const RepositorySummary = v.object({
  id: Count,
  full_name: v.string(),
  description: v.nullable(v.string()),
  html_url: GitHubUrl,
  owner: v.object({ login: v.string(), avatar_url: Avatar }),
  language: v.nullable(v.string()),
  license: v.nullable(
    v.object({ spdx_id: v.nullable(v.string()), name: v.string() }),
  ),
  topics: v.optional(v.array(v.string()), []),
  stargazers_count: Count,
  forks_count: Count,
  open_issues_count: Count,
  archived: v.boolean(),
  pushed_at: v.nullable(Time),
});
export type RepositorySummary = v.InferOutput<typeof RepositorySummary>;

export const SearchResults = v.object({
  total_count: Count,
  incomplete_results: v.boolean(),
  items: v.array(RepositorySummary),
});

export const Repository = v.object({
  ...RepositorySummary.entries,
  owner: Actor,
  has_issues: v.boolean(),
  fork: v.boolean(),
  created_at: Time,
  /** Missing in copies saved by an earlier version. */
  default_branch: v.optional(v.string(), 'HEAD'),
  size: v.optional(Count),
  parent: v.nullish(v.object({ full_name: v.string() }), null),
});

export const Languages = v.record(v.string(), Count);

const CommunityFile = v.nullish(
  v.object({ html_url: v.nullable(GitHubUrl) }),
  null,
);
export const Community = v.object({
  files: v.object({
    contributing: CommunityFile,
    code_of_conduct_file: CommunityFile,
    issue_template: CommunityFile,
    pull_request_template: CommunityFile,
  }),
});

/** Pull request lists are requested only to count them. */
export const PullRequestIds = v.array(v.object({ number: Count }));

/** A file's contents. GitHub leaves them out when the file is over 1 MB. */
export const File = v.object({
  path: v.string(),
  html_url: GitHubUrl,
  size: Count,
  encoding: v.string(),
  content: v.string(),
});

/** What a folder holds. */
export const Folder = v.array(
  v.object({ name: v.string(), type: v.string(), html_url: GitHubUrl }),
);

export const Releases = v.array(
  v.object({
    tag_name: v.string(),
    name: v.nullable(v.string()),
    html_url: GitHubUrl,
    prerelease: v.boolean(),
    published_at: v.nullable(Time),
  }),
);

/** Commits in each of the past 52 weeks, oldest first. */
export const Participation = v.object({ all: v.array(Count) });

export const ClosedPullRequests = v.array(
  v.object({
    number: Count,
    created_at: Time,
    closed_at: v.nullable(Time),
    merged_at: v.nullable(Time),
    author_association: v.string(),
    user: v.nullable(v.object({ type: v.string() })),
  }),
);

/** What a list needs to know about an issue. */
export const IssueSummary = v.object({
  id: Count,
  number: Count,
  title: v.string(),
  html_url: GitHubUrl,
  state: v.picklist(['open', 'closed']),
  labels: Labels,
  assignees: v.array(v.object({ login: v.string() })),
  comments: Count,
  created_at: Time,
  updated_at: Time,
});
export type IssueSummary = v.InferOutput<typeof IssueSummary>;

export const IssueResults = v.object({
  total_count: Count,
  incomplete_results: v.boolean(),
  items: v.array(IssueSummary),
});

const NOT_READ =
  /(?:^|\/)(?:node_modules|vendor|third_party|dist|\.git\w*)\/|\.(?:png|jpe?g|gif|svg|ico|webp|pdf|lock|map|snap|csv|woff2?|ttf|mp4|zip|bin)$/i;
/** The names of a repository's files, without those nobody edits by hand. */
export const Tree = v.pipe(
  v.object({
    tree: v.array(v.object({ path: v.string(), type: v.string() })),
    truncated: v.boolean(),
  }),
  v.transform(({ tree, truncated }) => ({
    tree: tree.filter((f) => f.type === 'blob' && !NOT_READ.test(f.path)),
    truncated,
  })),
);

/** Issues and pull requests of one person. */
export const ActivityResults = v.object({
  total_count: Count,
  incomplete_results: v.boolean(),
  items: v.array(
    v.object({
      id: Count,
      title: v.string(),
      html_url: GitHubUrl,
      state: v.picklist(['open', 'closed']),
      draft: v.optional(v.boolean(), false),
      created_at: Time,
      pull_request: v.nullish(v.object({ merged_at: v.nullish(Time) })),
    }),
  ),
});
export const ActivityRepositories = v.object({
  items: v.array(
    v.object({
      id: Count,
      full_name: v.string(),
      fork: v.boolean(),
      language: v.nullable(v.string()),
      topics: v.optional(v.array(v.string()), []),
    }),
  ),
});

const Conversation = {
  number: Count,
  title: v.string(),
  html_url: GitHubUrl,
  state: v.picklist(['open', 'closed']),
  user: v.nullable(Actor),
  author_association: v.string(),
  labels: Labels,
  assignees: v.array(Actor),
  milestone: v.nullable(v.object({ title: v.string() })),
  comments: Count,
  locked: v.boolean(),
  created_at: Time,
  updated_at: Time,
  closed_at: v.nullable(Time),
};

export const Issue = v.object({
  ...Conversation,
  id: Count,
  body: v.nullish(v.string(), null),
  state_reason: v.nullish(v.string(), null),
});

/** Events and comments of an issue. Which fields are present depends on the kind of event. */
export const Timeline = v.array(
  v.object({
    event: v.optional(v.string()),
    created_at: v.nullish(Time),
    html_url: v.nullish(v.string()),
    author_association: v.nullish(v.string()),
    user: v.nullish(v.object({ login: v.string() })),
    body: v.nullish(v.string()),
    source: v.nullish(
      v.object({
        issue: v.nullish(
          v.object({
            title: v.string(),
            html_url: GitHubUrl,
            state: v.picklist(['open', 'closed']),
            pull_request: v.nullish(v.object({ merged_at: v.nullish(Time) })),
          }),
        ),
      }),
    ),
  }),
);

export const PullRequest = v.object({
  ...Conversation,
  draft: v.boolean(),
  merged_at: v.nullable(Time),
  body: v.nullish(v.string(), null),
  /** `null` while GitHub is still working it out. */
  mergeable: v.nullish(v.boolean(), null),
  base: v.object({ ref: v.string() }),
  head: v.object({
    ref: v.string(),
    sha: v.pipe(v.string(), v.regex(/^[0-9a-f]{40}$/)),
  }),
  requested_reviewers: v.array(v.object({ login: v.string() })),
  review_comments: Count,
  commits: Count,
  additions: Count,
  deletions: Count,
  changed_files: Count,
});

export const Profile = v.object({
  ...Actor.entries,
  id: Count,
  name: v.nullable(v.string()),
  bio: v.nullish(v.string(), null),
  company: v.nullish(v.string(), null),
  location: v.nullish(v.string(), null),
  public_repos: Count,
  followers: Count,
  created_at: Time,
});

export const ProfileRepositories = v.array(
  v.object({
    full_name: v.string(),
    html_url: GitHubUrl,
    description: v.nullable(v.string()),
    pushed_at: v.nullable(Time),
    fork: v.boolean(),
    language: v.nullable(v.string()),
    topics: v.optional(v.array(v.string()), []),
  }),
);

export const Events = v.array(
  v.object({
    type: v.nullable(v.string()),
    created_at: v.nullable(Time),
    repo: v.object({ name: v.string() }),
    payload: v.object({ action: v.optional(v.string()) }),
  }),
);

const MAX_PATCH = 12_000;
/** The files of a pull request. Long patches are cut, which `readPatch` notices. */
export const ChangedFiles = v.array(
  v.object({
    filename: v.string(),
    previous_filename: v.nullish(v.string(), null),
    status: v.string(),
    additions: Count,
    deletions: Count,
    patch: v.nullish(
      v.pipe(
        v.string(),
        v.transform((text) =>
          text.length > MAX_PATCH
            ? text.slice(0, text.lastIndexOf('\n', MAX_PATCH))
            : text,
        ),
      ),
      null,
    ),
  }),
);

export const PullCommits = v.array(
  v.object({
    sha: v.string(),
    html_url: GitHubUrl,
    commit: v.object({
      message: v.pipe(
        v.string(),
        v.transform((text) => text.split('\n')[0]?.slice(0, 200) ?? ''),
      ),
    }),
  }),
);

export const Reviews = v.array(
  v.object({
    user: v.nullish(v.object({ login: v.string(), type: v.string() }), null),
    state: v.string(),
    html_url: GitHubUrl,
    author_association: v.string(),
    commit_id: v.nullish(v.string(), null),
    submitted_at: v.nullish(Time, null),
  }),
);

export const CheckRuns = v.object({
  total_count: Count,
  check_runs: v.array(
    v.object({
      name: v.string(),
      status: v.string(),
      conclusion: v.nullable(v.string()),
      html_url: v.nullish(v.string(), null),
    }),
  ),
});

/** Results from services that use GitHub's older way to report. */
export const CommitStatus = v.object({
  total_count: Count,
  statuses: v.array(
    v.object({
      context: v.string(),
      state: v.string(),
      target_url: v.nullish(v.string(), null),
    }),
  ),
});
