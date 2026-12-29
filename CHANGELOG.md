# Changelog

Versions are packaged but not published. See the [release guide](docs/release/RELEASE.md).

## Unreleased

- Service: changing address within one IPv6 network no longer avoids the rate limits. The extension did not change.

## 0.7.2

- The toolbar icon is simpler, so that it stays readable at its small size. The logo elsewhere is the same.

**Upgrading from 0.7.1:** nothing to do. The service did not change.

## 0.7.1

- AI cost limits: a daily and a monthly limit in dollars, reserved before each request, besides the limits on requests. The default model is now Claude Haiku 5.5.
- When the AI model declines a request, no other model is asked.
- Fixed: questions to the AI could be longer than the service accepts, above all in scripts such as Chinese. They are now fitted, and the page says what is left out.
- Fixed: the production proxy refused large questions.
- Fixed: leaving a page right after **Watch** could miss changes until the next check.
- Saved opens on Issues when only issues are saved.
- The minimum Chrome version is 159, the oldest that was tested.

**Upgrading from 0.7.0:** the service adds one database table by itself. If you set `LENS_AI_MODEL`, also set `LENS_AI_INPUT_PRICE` and `LENS_AI_OUTPUT_PRICE`.

## 0.7.0

Help with a contribution itself, and with what comes after it.

- Plan: what you need to start on an issue, with its sources, commands and a draft you can edit.
- Optional AI explanation of an issue, with the lines behind each statement. It sends public text to the provider that the page names, only when you press the button.
- Review: what a pull request touches, its checks, reviews and changes, with room for your own notes.
- Portfolio: a text about public contributions to edit and save, with its sources, limits and possible next steps.
- Inbox: watch repositories, issues and pull requests, and see what changed. Automatic checks and browser notifications are off until you turn them on.

- Long lists open in parts. A full list of 500 saved repositories opens in 0.3 seconds instead of 1.0.
- Fixed: after many large pages, the browser's storage for saved copies could fill up, and new pages then failed to load.
- Fixed: a GitHub token whose encryption key was removed no longer stops the service from cleaning up others.

**New permissions:** `alarms`, which shows no warning, and `notifications`, which the browser asks about only when you turn notifications on.

**Upgrading from 0.6.0:** nothing to do in the extension. Saved data is kept. The service adds one database table by itself when it starts. Update the service before the extension: an older service does not know the pages that Plan and Review need.

## 0.6.0

The first complete version for contributors.

- Recommendations and search for repositories, with a reason for every match.
- Research: what a repository is, asks for and does, with a source for every statement.
- Issues: open issues matched to you, and whether each is free to take.
- Activity: public contributions over a chosen period, with goals and an export.
- Saved repositories and issues, a popup, a side panel, and light and dark themes.
- Optional GitHub sign-in through a service that keeps the token away from the browser.

**Upgrading from 0.1.0:** nothing to do. Saved repositories and preferences are kept.
