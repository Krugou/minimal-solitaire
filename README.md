# Minimal Solitaire

A clean, tactile Klondike Solitaire for desktop and mobile.

**Play: https://krugou.github.io/minimal-solitaire/**

- Draw 1 or Draw 3, with standard, Vegas or no scoring
- Drag cards, or tap: a card with one possible move goes there, otherwise its options light up. Double-tap sends it to the foundation.
- Unlimited undo, restart and auto-complete
- Slate, emerald and black tables
- English and Finnish, following your browser's language until you choose one
- Your game, settings and record are saved in the browser

Shortcuts: `Space` draw, `U` or `Ctrl+Z` undo, `R` restart, `N` new game, `M` sound, `S` settings.

## Development

Needs Node 22.18 or newer.

```sh
npm install
npm run dev
npm test
npm run build
```

Pushes to `main` deploy to GitHub Pages.
