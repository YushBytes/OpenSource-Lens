# Toolbar icon, version 0.7.2

2026-12-28. **Result: the pinned icon was hard to read and is now simpler. Nothing is published.** This is a separate build from [the accepted 0.7.1 build](pre-release.md). The owner has not judged it yet.

## Problem

Chromium draws the pinned icon at 16 pixels, or 20 at the 125% scaling common on laptops. At that size only about one gray pixel separated the ring, the dot and the two arms, and the left arm became a smear.

## Change

The toolbar button has its own icon, `toolbar-16.png` and `toolbar-32.png`, drawn from `src/assets/mark-toolbar.svg`. Chromium uses the 32 pixel file for every scale above 100%.

- The left arm is gone. The ring, the dot and the lower right arm stay.
- The ring is wider, from a radius of 9.25 to 10.5 in a square of 32, which opens the gap around the dot. Its line is slightly thicker, from 2.75 to 3.
- The rounded square and its colors are the same.

The logo in the popup, the side panel and the workspace, and the icons for the store and the extensions page, did not change. Neither did any behavior or permission.

## Evidence

Taken from the real toolbar of Chromium 161 with the icon pinned. The left column is the actual size, and the right column is the same pixels enlarged.

![The icon before and after, in light and dark, at 100% and 125%](images/toolbar-icon-0.7.2.png)

| Check                                                                   | Result                                                             |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------ |
| A mouse click on the pinned button, sent by a script, in light and dark | The popup opened both times                                        |
| Local checks                                                            | 206 unit, 67 browser and 124 service tests, and all other checks   |
| Package                                                                 | `opensource-lens-0.7.2-local.zip`, 654,792 bytes unpacked          |
| Package SHA-256                                                         | `71a100bb9d40589b5ba6ecd0d4a04ba69b6fc03bb7a0bed995dafb8bfe2eaa5a` |

The build is the commit that added this file. Its hosted checks are on that commit in GitHub.
