# Agent instructions

## Shipping changes

- **Always push all completed changes directly to the `main` branch.** Do not leave finished work on a side branch or uncommitted.
- **Ensure changes build cleanly and deploy automatically to GitHub Pages.** Before pushing, run:

  ```sh
  npm test
  npm run build
  ```

- Every push to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes the site. After pushing, confirm the run succeeded (`gh run watch`) and fix it straight away if it did not.
- Live site: https://krugou.github.io/minimal-solitaire/

## Project

Klondike Solitaire in Vite, TypeScript, HTML and CSS. Keep it free of frameworks, runtime dependencies and external assets (images, fonts, audio).

| File | Role |
| --- | --- |
| `src/engine.ts` | Pure game rules, scoring and the auto-complete planner. No DOM. |
| `src/main.ts` | Layout, rendering, tap and drag input, dialogs, clock. |
| `src/cards.ts` | Card markup and suit vectors. |
| `src/sound.ts` | Synthesised Web Audio effects. |
| `src/storage.ts` | `localStorage` saves, validated on load. |
| `test/engine.test.ts` | Rules tests, run with Node's built-in test runner. |

- Rule changes belong in `engine.ts` with a test. Engine functions return a new state and never mutate their input, because undo relies on it.
- Keep `base: './'` in `vite.config.ts`; the site is served from a subpath.
- Check layout changes at phone portrait, phone landscape and desktop sizes.
