# Design system

Design quality is a requirement in every phase, not a final polish step.

## Direction

OpenSource Lens should look like a professional tool that someone paid for: monochrome, calm and dense with useful facts. The owner set this direction in Phase 2, and every later phase follows it.

- Neutral gray canvas, white rounded panels, strong black type, soft shadows.
- One black action per view. Everything else is a raised white button or plain text.
- Color belongs to data. The pastel accents never decorate a heading, button or background.
- Compact navigation and controlled spacing. Show more information before adding more space.
- No gradients, glass effects, decorative badges, oversized headings, 3D objects or stock illustrations.

## Identity: a lens over a dot grid

The logo is a commit on a branch, bent by a lens, as white lines on a black tile. The brand graphic (`LensField`) is a dot grid magnified by the same lens. The plain grid (`dots`) appears on the welcome page and behind the top of the workspace, where it fades out between the panels. Text never sits on the dots. Use the graphic only where someone starts something for the first time.

**Voice** is plain and specific. State what is known, and say when something is not.

## Tokens

`src/assets/theme.css` is the source of truth. Do not hard-code colors in components.

| Token                                     | Use                                                              |
| ----------------------------------------- | ---------------------------------------------------------------- |
| `canvas`                                  | Page background                                                  |
| `surface`                                 | Panels                                                           |
| `sunken`                                  | Fields, notices and quiet tags inside a panel                    |
| `raised`                                  | Buttons, menus and the selected tab                              |
| `ink`, `muted`                            | Main and secondary text. Both meet AA contrast on every surface. |
| `line`                                    | Dividers and loading shapes                                      |
| `action`, `on-action`                     | The main button, selected options, tooltips and toasts           |
| `rail`, `on-rail`                         | Workspace navigation, dark in both themes                        |
| `lilac`, `mint`, `amber`, `azure`, `rose` | Data only, always beside a text label                            |

- **Themes:** each token has a light and a dark value. Dark mode is not an inversion: panels get lighter as they come forward, shadows become edges, and the accents are tuned again. The system setting applies unless the user picks a theme.
- **Type:** Figtree (OFL-1.1), a geometric sans, bundled with the extension. Page titles are 26px, workspace panel titles 16 to 18px, popup and side panel titles 14px, body 13 to 14px. Numbers use tabular figures.
- **Data type:** the system monospace font, for versions, paths, identifiers and permissions.
- **Font override:** Chrome injects its own `body` font into extension pages, so `theme.css` sets ours outside any cascade layer. Every new page must import it.
- **Shape:** panels have an 18px radius (`rounded-panel`) and controls 10px (`rounded-control`).
- **Depth:** `shadow-panel`, `shadow-control`, `shadow-field` and `shadow-float`. Do not write other shadows.
- **Logo:** `Mark` in the interface, and `src/assets/mark.svg` for files. The toolbar button uses the simpler `mark-toolbar.svg`, because the full mark blurs at 16 to 20px.
- **Icons:** Lucide (ISC), outlined, 14 to 19px. An icon without text needs a label and a `Tooltip`.

## Surfaces

| Surface    | Purpose                             | Layout                                                 |
| ---------- | ----------------------------------- | ------------------------------------------------------ |
| Popup      | A quick answer or one action        | 380px wide, tabs, one column                           |
| Side panel | Work beside the current GitHub page | Fluid from 320px, same tabs as the popup, more detail  |
| Workspace  | Discovery, search, research, saved  | Dark navigation rail, content up to 72rem, side column |
| Welcome    | First run and connecting GitHub     | One panel and the brand graphic                        |

The popup and side panel share `Companion`. The options page is the workspace opened at Settings. Below 640px the rail becomes a bar across the top.

## Components

Shared components are in `src/ui`. Reuse them before adding another.

- **Panel, Section:** a lifted sheet for one group of information. Never put a panel inside a panel. Lists are rows in one panel; only recommendations use a grid of panels.
- **Button, LinkButton, IconButton:** `primary` once per view, `secondary` for the rest, `quiet` for minor actions.
- **Tabs:** a gray track with a raised white selection. Arrow keys move between tabs.
- **ChipInput, ChipOption, Select:** form controls. A selected option turns black and gains a check mark.
- **RepositoryItem:** one repository, in lists and grids.
- **Evidence:** one segment for each kind of match asked for, filled when proven, with the reasons in words. It is not a score.
- **Coverage:** one tile for each kind of match asked for, with how many recommendations meet it. It is also the key to the colors in Evidence.
- **Proportions:** shares of a whole, as one segmented bar with the values in text.
- **Bars:** one measure over time, as thin bars in one color, with its message in words for screen readers. Each bar names its time and value on hover. If part of the time was not loaded completely, say so below the chart. `WeekBars` is the version for commits.
- **Facts:** a label on the left, a value on the right, a line above.
- **Missing data:** write "Unavailable" when GitHub did not answer, and "Not found" or "None" when it answered that nothing exists. Never leave a blank or show zero instead.
- **Notice, EmptyState, Loading, toast:** what happened, then what to do next. Error wording is in `src/ui/format.ts`. A removal offers Undo in its toast.

## Behavior

- Provide loading, empty, error and success states. An error says what happened and what to do next.
- Every control works. Do not ship disabled teasers or invented numbers.
- Motion must explain a change, last 200ms or less, and respect `prefers-reduced-motion`. New content uses `animate-enter`; controls fade between states.
- Meet WCAG 2.2 AA. Everything works by keyboard with a visible focus ring, and color is never the only signal.

## Workflow for every phase

1. Research relevant references.
2. Select the patterns that fit the feature.
3. Build an original interface alongside the feature.
4. Inspect it in a real browser, in light and dark mode.
5. Verify responsiveness, accessibility and usability.
6. Fix defects before the phase is declared complete.

## References

Use these for patterns, interaction and quality. Do not copy proprietary interfaces or assets, and check the license before using any code.

- Components: [21st.dev](https://21st.dev/), [shadcn/ui](https://ui.shadcn.com/), [Radix UI](https://www.radix-ui.com/), [Motion](https://motion.dev/)
- Direction: the owner's Phase 2 references, a monochrome remote-control app with a popup and dashboard. Follow their quality and restraint, not their layout, brand or assets.
- Product craft: [Linear](https://linear.app/), [Vercel](https://vercel.com/), [Framer](https://www.framer.com/)
- Pattern libraries: [Mobbin](https://mobbin.com/), [SaaSFrame](https://www.saasframe.io/), [Awwwards](https://www.awwwards.com/)

These are references, not dependencies. A component library is added when a feature needs one.
