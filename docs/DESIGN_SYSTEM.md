# Design system

Design quality is a requirement in every phase, not a final polish step.

## Identity: a refracted commit

The logo is a commit on a branch line, seen through a lens. The line changes direction at the commit, as light does when it passes through glass.

- **Neutrals** are cool grays, like glass.
- **Accent** is magenta, the tint of an anti-reflective lens coating. It stays distinct from the green, blue, purple and red that GitHub uses for status.
- **Voice** is plain and specific. State what is known, and say when something is not.

## Tokens

`src/assets/theme.css` is the source of truth. Do not hard-code colors in components.

| Token     | Use                                                     |
| --------- | ------------------------------------------------------- |
| `surface` | Page background                                         |
| `wash`    | Quiet background for notices and loading shapes         |
| `ink`     | Main text                                               |
| `muted`   | Secondary text. Still meets AA contrast.                |
| `line`    | Dividers. Decorative only, never the only control edge. |
| `accent`  | Links, focus rings and the one primary action           |

`on-accent` is the text color on an accent background. Each token has a light and a dark value. The interface follows the system setting unless the user picks a theme.

- **Interface type:** Instrument Sans (OFL-1.1), bundled with the extension.
- **Font override:** Chrome injects its own `body` font into extension pages, so `theme.css` sets ours outside any cascade layer. Every new page must import it.
- **Data type:** the system monospace font, for versions, paths, identifiers and permissions.
- **Spacing:** Tailwind's 4px scale. Separate groups with space first, then a line. Use a card only for an object the user can act on as a unit.

## Surfaces

| Surface    | Purpose                              | Layout                               |
| ---------- | ------------------------------------ | ------------------------------------ |
| Popup      | A quick answer or one action         | 360px wide, one column               |
| Side panel | Work beside the current GitHub page  | Fluid from 320px, one column         |
| Dashboard  | Comparison and tracking across repos | Full page, layout set by the feature |
| Settings   | Account, theme and data controls     | Full tab, label beside content       |
| Welcome    | First run and connecting GitHub      | Full tab, one decision               |

The dashboard does not exist yet. Design each surface for its own task; do not stretch one layout across all three.

## Patterns

Shared components are in `src/ui`.

- **Facts:** a label on the left, a value on the right, a line above. Use one for each verified data point.
- **Missing data:** write "Unavailable" when GitHub did not answer, and "Not found" or "None" when it answered that nothing exists. Never leave a blank or show zero instead.
- **Notice:** a short title saying what happened, then what to do next. All error wording is in `src/ui/format.ts`.
- **Proportions:** one thin bar led by the accent, with the same values in text.
- **Actions:** one accent button per view. Other actions are outlined buttons or underlined text.
- **State:** always in words. A dot beside it only repeats the meaning.

## Behavior

- Provide loading, empty, error and success states. An error says what happened and what to do next.
- Every control works. Do not ship disabled teasers or invented numbers.
- Motion must explain a change, last 200ms or less, and respect `prefers-reduced-motion`.
- Meet WCAG 2.2 AA. Everything works by keyboard with a visible focus ring, and color is never the only signal.

Avoid excessive gradients, glassmorphism, decorative badges, unnecessary cards and generic dashboard grids.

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
- Product craft: [Linear](https://linear.app/), [Vercel](https://vercel.com/), [Framer](https://www.framer.com/)
- Pattern libraries: [Mobbin](https://mobbin.com/), [SaaSFrame](https://www.saasframe.io/), [Awwwards](https://www.awwwards.com/)

These are references, not dependencies. A component library is added when a feature needs one.
