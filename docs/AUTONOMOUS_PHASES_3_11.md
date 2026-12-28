# Autonomous development runbook — Phases 3–11

Owner: Ayush Rahul Bidwai (YushBytes). Authorization: continue the remaining engineering phases without waiting for a separate owner review after each phase. Work directly on main. The owner is unavailable overnight; this is not authorization to spend money, publish a store listing, create accounts, disclose secrets, change account permissions, or perform actions on other people's GitHub projects.

## Start and execution contract

1. Fetch origin/main, inspect the working tree and confirm the repository root. Preserve any unrelated local changes; do not reset, force push, or delete history. Start from the latest main (the approved Phase 2 state was f4d90964d5e236e9811f6bdd5537a8edc569f363 before this documentation change).
2. Read CLAUDE.md, ROADMAP.md, ARCHITECTURE.md, SECURITY_AND_PRIVACY.md, DEVELOPMENT_STANDARDS.md, DESIGN_SYSTEM.md and RECOMMENDATIONS.md. Inspect actual implementation and tests before planning; reuse the existing modules and avoid parallel replacement systems.
3. Execute Phases 3–11 in order. Each is a vertical slice: working UI, logic, integrations, storage, security and tests as actually needed. Do not force AI or a database into a feature which works better deterministically.
4. If a design/implementation choice is ambiguous, choose the smallest secure, maintainable approach consistent with the product and record the decision. Timebox failed approaches, investigate root causes, and choose documented fallbacks. Continue independent work when a dependency is unavailable.
5. Run the full repository checks before pushing each phase (extension format/lint/types/unit, production build, e2e build and browser tests, backend format/lint/types/tests with real PostgreSQL, dependency audit). Use targeted tests while developing. Keep the established three hosted CI jobs green and add jobs only when needed. Fix failing CI on main before more feature work; verify all jobs on the exact final SHA. Never weaken checks or use skips to manufacture a pass.
6. Use meaningful Conventional Commits directly on main, no routine feature branches/PRs. Verify remote SHA and hosted CI. Respect local attribution preferences; no automatic Claude co-author trailers or footers. Never rewrite historical commits. Keep each phase independently revertible.
7. Verify real public GitHub data and inspect every new surface in a browser, in both themes and at relevant sizes. Automated CI uses controlled test fixtures; never confuse those with real integration evidence. Test account isolation, signed-out fallback, permissions, rate limits, offline/stale behavior, and regressions. Inspect docked panel when browser support allows; note precise limits if not.
8. After every phase save a concise evidence report at docs/acceptance/phase-N.md: PASS/PARTIAL/FAIL, features, decisions, test counts, live evidence vs fixture evidence, screenshot paths, timings/request counts/bundle size, security, known limits, commit SHA and CI links. Update roadmap truthfully. Record final remote SHA and CI evidence in the next documentation update or consolidated report rather than creating self-referential commits.
9. Continue automatically after a PASS. If only an external owner action is missing, mark the phase READY/PARTIAL, with exact remaining gate and steps, and continue downstream engineering that does not depend on it. If a foundational security, correctness or build failure is unresolved, do not build on it or push broken code; fix it first, then continue unrelated work safely. Do not claim a phase or release is complete while required gates are outstanding.
10. Keep a durable checklist and leave a consolidated morning report in docs/acceptance/final-handoff.md. Resume from the last verified checkpoint if interrupted. No repeated full-repo reads, unnecessary refactors, speculative infrastructure, or lengthy interim prose. Scope, correctness, security and verification are not optional for token efficiency.

## Owner-only gates and boundaries

- Use the existing local GitHub App configuration only if present and authorized. Never print or commit .env, tokens, client secrets, encryption keys, screenshots containing credentials, or private content. Never prompt for passwords, bypass login, request broader GitHub permissions, or reuse another account. If the live sign-in expires, finish controlled integration tests and guest live checks, then list the exact signed-in checks for the owner.
- No paid hosting, new subscriptions, API purchases, cloud resources that can incur charges, external deployment/publication, Chrome Web Store submissions, developer registration, legal attestations, new provider account setup, or public release publication while the owner is away. Build release artifacts and deployment configuration locally and supply manual instructions. Release gates remain open until verified.
- Do not use existing secret-bearing local configuration for an unapproved third-party AI provider. Use configured, explicitly authorized provider credentials only for bounded user-triggered tests. Otherwise finish the real adapter, local deterministic fallback, fixture contract/evaluation and setup guide; mark live provider validation outstanding. A mock is not a production AI integration.
- Do not automatically create issues, comments, reviews, PRs, stars, follows, messages or contributions on GitHub on users' behalf. Open relevant links or produce drafts for a human to review. Never use private-repository access or data in this run.
- Preserve original Phase 2 monochrome design: Figtree, neutral gray canvas, rounded surfaces, dark rail, black primary actions, pastel accents only for data, thoughtful light/dark themes. Reuse tokens and components; no cloned reference product, decorative filler, remote code, telemetry, arbitrary scores or fake metrics. Every control works.

## Phase 3 — Repository intelligence

Outcome: a repository-specific research workspace, with useful context in the popup and side panel and deeper analysis in the full workspace.

- Fetch and validate public repo facts, branch/default branch, languages, license, topics, README and contribution docs (CONTRIBUTING, CODE_OF_CONDUCT, relevant issue/PR templates when accessible), releases, recent activity, issue and PR summaries, and contribution entry points. Discover files via bounded documented APIs rather than assuming paths; handle forks, archives, empty, renamed, inaccessible, and large repos. Link evidence to exact GitHub pages/refs and show retrieval time.
- Explain repository purpose using sourced README excerpts or clearly labeled deterministic summaries; provide repository activity, maintenance and contributor-welcome evidence without unsupported claims about project health, friendliness or quality. Use explicit missing/partial states and bounded time windows; show counts only when they are supported and define them.
- Provide language proportions, recent activity/release timeline, contribution requirements/checklist, and links to issue search and source. Do not call stars quality, classify maintainers without verified evidence, or promise that an issue is available merely because of a label.
- Extend only the existing read-only GitHub client/proxy allowlist, with validated params, endpoint-specific response schemas, cache keys, timeouts, dedupe and rate-limit budgets. Bound content size, sanitize Markdown and never execute repository content.
- Acceptance: live public repositories across different sizes/languages, archived/empty/missing-doc fixtures, fork/rename handling, reliable source links, request budget & caching, both themes, keyboard and side panel; no regression in discovery/saved.

## Phase 4 — Intelligent issue matching

Outcome: discover realistic contribution candidates based on explicit preferences and verifiable issue information.

- Search and browse open issues excluding PRs, filter repository/language/topic where supported, issue labels, creation/update age, assignment and current status. Validate query syntax, pagination, search caps and separate search limits. Offer search across saved/recommended repositories as well as a single repository.
- Rank deterministically using preference fit, documented contribution labels, issue recency and available signals; define the terms, show why each match appears, and distinguish unknown difficulty/availability from inferred suggestions. Do not scrape or claim a maintainer will accept a contribution.
- Provide issue details, relevant contribution instructions, checklist and original source links, save/bookmark/ignore controls and editable preferences. No posting or assignment automation.
- Where useful, support optional bounded evidence-grounded AI assistance for issue comprehension or skill matching through a provider-agnostic interface, with schema-validated output, sources, consent, deterministic fallback and prompt-injection tests. If provider credentials are unavailable, keep the core complete and record the live AI gate; never make matching depend on a paid provider.
- Acceptance: diverse live searches, issue-vs-PR exclusion, closed/assigned/missing labels, duplicates, deterministic ordering across reloads, rate-limit/empty/error paths, account isolation, citation correctness, UI and regressions.

## Phase 5 — Contribution tracking

Outcome: users understand their own public contribution history and progress, not artificial GitHub rankings.

- Build a public activity/contribution dashboard using documented GitHub APIs and authorized reads. Provide explicit username lookup in guest mode, consent-based connected-account view, PRs opened/merged/closed, issues opened and public review/activity signals where supported; distinguish authored vs merged vs reviewed and clarify time windows.
- Show unique repositories contributed to for each supported contribution type and period using stable repository identity/deduplication. Distinguish owned repositories, forks and contributions to others. Avoid claiming a complete lifetime total: document search/GraphQL/API visibility, pagination, time-window and private-contribution limitations.
- Provide drill-down by repository/activity type, timelines, source links, optional local goals/tracked items and export of user-requested public data; protect account-isolated local data and clear/delete controls. No automated engagement or comparison/ranking of people.
- Acceptance: real public profile examples, empty/new accounts, duplicate activity, cross-account isolation, date boundary/timezone, renamed repositories, missing coverage, rate limits and source verification. Show current data timestamps and useful partial states.

## Phase 6 — Public MVP release preparation

Outcome: store-ready MVP covering Phases 0–5, without pretending that it has been published.

- Perform end-to-end regression, security/dependency/privacy audit and permission review, install/update/uninstall/first-run tests, manual Chrome checks where available, performance and error recovery. Verify a clean-clone production build with documented supported browsers.
- Prepare versioned extension ZIP, checksums, reproducible packaging, release notes, license/third-party inventory, accurate README and screenshots, privacy policy and data-flow/permission declarations. Prepare a clearly labeled store listing draft (title, description, category, screenshots/icons and reviewer test steps). No marketing claims not supported by evidence.
- Prepare production configuration for the auth service: HTTPS, explicit extension ID/origin, secure cookies/session handling, encrypted secret injection, migrations, readiness/health, backup/restore, deploy/rollback/runbook, minimal hosting/cost options and documented configuration of a production GitHub App. Verify locally; do not provision or pay for hosting. Explain that authenticated public users need a reachable production service rather than localhost.
- Create release packaging/validation automation, not an auto-publish workflow with live secrets. Provide step-by-step Chrome Web Store developer registration and one-time fee, upload, privacy disclosures, review and future update automation instructions. Owner must perform/approve registration/payment, production deployment and store submission. Store status remains NOT PUBLISHED.
- Acceptance: artifact installs and all checks pass; release candidate is READY only if engineering gates pass, with real publication and production deployment separately pending. Continue phases 7–11 locally without publishing.

## Phase 7 — AI contribution mentor

Outcome: a practical, source-grounded mentor for understanding an issue/repository and preparing a contribution.

- Implement provider-independent backend interface, strictly validated request/response contracts, bounded input/context and output, timeouts, cancellations, concurrency and usage limits, model/version provenance and clear errors. Use an actual supported provider adapter based on official docs; configure from environment, not bundled credentials. No mandatory paid subscription; useful non-AI fallback.
- Retrieve relevant public repo docs and bounded source snippets through existing approved APIs, tie sources to repository/ref/path/line ranges or issue/review URL, and distinguish fetched vs omitted evidence. Implement context selection and citation validation; protect against prompt injection, unsafe markup and malicious URLs. Do not pass tokens, execute code, grant model tools, or send data without clear user consent indicating provider and payload.
- Mentor capabilities: explain issue in plain language, relevant prerequisites, contribution requirements, investigation steps, likely relevant files only when evidenced, local setup/check commands only when sourced, tests to consider, unanswered questions, and draft contribution plan. Give uncertainty and avoid fabricating source paths, commands or maintainer intent. Provide copyable drafts, never auto-submit.
- Add a coherent workspace and contextual panel interaction: source viewer, evidence links, request controls, cancel/retry, consent, usage display only when measured, fallback, clear history and optional local history with explicit retention.
- Acceptance: known public repos/issues plus unseen examples, curated evaluation for factual grounding and valid citations, unsupported/malicious input, unavailable provider, timeouts, account isolation, cache invalidation and cost caps. Record actual provider/model, latency and quality if live calls are authorized; otherwise mark only live AI acceptance pending.

## Phase 8 — Pull request intelligence

Outcome: understand real public PR changes and prepare thoughtful review notes without automating reviews.

- Fetch PR metadata, status, merged/draft state, linked issues where known, changed files, commits and available public checks/review information via documented APIs. Bound diff/file counts/bytes and pagination; disclose truncation, binary files, missing patches and API coverage.
- Provide change overview grouped by file and type, diff/source links, test/change evidence, review status and a human-readable review checklist. Avoid declaring vulnerabilities or correctness without evidence or calling a PR approved based on incomplete status.
- Optional AI mode reuses Phase 7 adapter for change summaries and potential review concerns grounded in exact file/line/PR evidence. Clearly distinguish possible concerns from confirmed findings. Treat diff/comments as untrusted, no code execution or automatic writes, no private diffs. Draft notes are user-controlled.
- Acceptance: open/merged/draft PRs, huge and binary changes, unavailable checks, malicious diff content, citation and truncation tests, fallback when AI unavailable, rate limits, guest/connected paths, responsive UI.

## Phase 9 — Open-source career intelligence

Outcome: help users understand their own contribution portfolio and plan learning, without opaque readiness scores.

- Use Phase 5 public contribution evidence and explicit preferences to summarize languages/topics, repository categories, contribution types and date ranges. Show provenance, gaps and data limitations; distinguish evidence of activity from skill proficiency, employment likelihood or organization membership.
- Provide personalized learning goals, contribution milestones and suggested repositories/issues linked to existing discovery/matching. Optional evidence-grounded AI drafts for portfolio summaries, resume bullets and interview reflection; never invent achievements, maintainer roles or metrics. User reviews all language before export.
- Provide a portfolio report/export preview with configurable time window, sections and source references; local-only by default. No public leaderboards, cross-user comparisons, inferred sensitive attributes or fabricated job guarantees.
- Acceptance: sparse/dense public histories, incomplete data, different goals, export accuracy, accessibility, privacy, offline data and regression tests.

## Phase 10 — Notifications and retention

Outcome: useful, user-controlled reminders without surveillance, spam or excessive polling.

- Add explicit opt-in watchlists for saved repositories/issues/PRs and supported changes (status, relevant releases or matching issues) using documented read-only sources. Provide in-app inbox, read/unread, mute, clear, expiry, quiet hours/settings and optional browser notification permission at point of use. No notifications by default or third-party tracking.
- Use MV3-compatible scheduling only when needed, durable bounded state, deduplication based on source event identity, backoff/jitter, rate-limit awareness, refresh on demand, and clear behavior when browser/service is offline or closed. No continuous background polling, unnecessary permissions or promise of immediate delivery.
- Provide notification deep links, timestamp/sources, onboarding and controls to disable completely and remove stored data. Account switches must stop and isolate account-specific watchers.
- Acceptance: fake clock and lifecycle coverage, restart/suspend, scheduling permission denial, dedupe, quiet hours/timezone, missing sources, rate limits, opt-out and no notifications when disabled; test live read-only refresh when practical.

## Phase 11 — Scalability and full release readiness

Outcome: maintainable, verified, store-ready full product with a documented production path and honest external gates.

- Audit system end-to-end: performance, bundle budgets, API request growth, memory/storage bounds, worker lifecycle, cancellation, caching, observability with no sensitive logs, database indexes/migrations/cleanup and backup/restore. Benchmark representative cold/warm and constrained scenarios; compare with earlier acceptance reports. Harden bottlenecks without speculative microservices.
- Review auth and proxy allowlists, rate limiting (including multi-worker behavior if production deployment requires it), secret management, CSP, dependency/SBOM/licensing, prompt injection/output validation and data retention. Verify no new privileges, no remote code and account isolation. Test failures and rollback.
- Validate all feature workflows across actual supported Chromium versions/surfaces, light/dark themes, keyboard and accessibility. Additional browser builds only if genuinely supported/tested; otherwise list them as unsupported, not silently shipped.
- Prepare clean production configuration, deployment docs, versioned ZIP/checksum, store listing updates, reviewer instructions, release notes/migration notes, architecture diagram, user guide, contributor guide, troubleshooting and security reporting. Provide cost estimates/options only with documented assumptions; owner approves spend/deployment/publication.
- Run complete local checks from clean clone and verify all hosted CI jobs on final main SHA. Produce final handoff with completed vs partial phases, exact release gates (production GitHub App/service, provider live eval if needed, store registration/fee/review), how to start app, artifacts locations and smoke-test checklist. Do not claim that the extension is live publicly until owner actually publishes and verifies it.

## Morning handoff

Leave the latest stable main pushed, with no uncommitted secrets or unrelated changes, a runnable local build and documented service start/stop instructions. Consolidate remaining owner actions by priority; include exact commands/links (not secret values), phase verdicts, and clear distinction between engineering readiness and real external publication. If interrupted, record completed work and the precise next task rather than declaring success.
