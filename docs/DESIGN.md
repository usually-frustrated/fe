# fe Docs Visual Direction

## Identity
Editorial technical schematic for `fe`, a source-first microfrontend platform.
Warm paper surfaces and crisp rules separate prose from interactive canvases.

## Palette
- `--bg: #fcfcf9` (dark `#0a0a09`), `--article-bg: #f8f8f6` (dark `#141413`)
- `--ink: #0a0a0a` (dark `#f5f5f3`), `--mid: #4a4a48` (dark `#a1a19a`)
- `--rule: #d1d1cc` (dark `#333330`), `--accent: #4338ca` (dark `#818cf8`)
- Semantic diagram and card borders: `--card-a: #f59e0b` (SDK/delivery),
  `--card-b: #3b82f6` (platform/triggers), `--card-c: #10b981` (config/active),
  `--card-d: #f43f5e` (tutorials/notes).
- Light-mode small text uses darkened `--card-*-text` tokens (`#b45309`,
  `#1d4ed8`, `#047857`, `#be123c`) to meet WCAG AA 4.5:1 on `#fcfcf9`.

## Typography
- `system-ui, sans-serif` for headings and prose (zero font-download cost).
- `ui-monospace, monospace` for specifiers, CLI commands, and code blocks.

## Dot-Grid, Rhythm, and Motion
- **Dot-grid reason (R-07)**: `20px`/`22px` `--dot` radial grids mark spatial
  canvas surfaces (`.hero.dot-grid`, `.float-graph`, `/map/` viewport) only.
- **Rhythm (RHYTHM 2)**: Split hero (prose + 2x2 grid), node graph, 3-step
  delivery strip, code comparisons, specification tables, and topic matrix.
- **Motion (MOTION 2)**: 20s logo spin and 7s-10s `fe-float` node drift convey
  live runtime composition; all motion stops under `prefers-reduced-motion: reduce`.
