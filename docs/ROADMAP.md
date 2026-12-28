# Roadmap

Each phase is a vertical slice. It ships the interface, logic, storage, integrations, security and tests that its features need. For the owner-authorized autonomous run, follow [Phases 3–11 execution instructions](AUTONOMOUS_PHASES_3_11.md). Proceed after verified engineering gates without per-phase owner approval; external publication, credentials and paid services remain owner-only.

| Phase | Outcome                                  | Status                    |
| ----- | ---------------------------------------- | ------------------------- |
| 0     | Repository and engineering foundation    | Complete                  |
| 1     | Browser extension and GitHub integration | Complete                  |
| 2     | Open-source discovery engine             | Complete                  |
| 3     | Repository intelligence                  | Complete                  |
| 4     | Intelligent issue matching               | Complete                  |
| 5     | Contribution tracking                    | Complete                  |
| 6     | Public MVP release                       | Ready, not published      |
| 7     | AI contribution mentor                   | Built, AI not live-tested |
| 8     | Pull request intelligence                | Built, AI not live-tested |
| 9     | Open-source career intelligence          | Not started               |
| 10    | Notifications and retention              | Not started               |
| 11    | Scalability and full release             | Not started               |

"Ready, not published" means that the engineering is verified and only owner actions remain. They are listed in the [release guide](release/RELEASE.md).

"Built, AI not live-tested" means that everything is built and tested against a stand-in for the AI provider. No provider account was authorized, so answers from a real model have not been judged.

Evidence for each phase is in [acceptance reports](acceptance/).

## A phase is complete when

- Its features work end to end with real data.
- Its interface has been inspected in a real browser and meets the [design system](DESIGN_SYSTEM.md).
- New permissions, stored data and network destinations are documented in [Security and privacy](SECURITY_AND_PRIVACY.md).
- All checks pass locally and in CI on the final commit.
