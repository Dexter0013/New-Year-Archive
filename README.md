# New-Year-Archive

A mobile-first exhibition wall portfolio built with **Vite**, **React**, **TypeScript**, **OGL**, **Lenis**, and **Tailwind CSS v4**. It automatically curates project entries from GitHub repositories (merged with manual entries) and pairs each project plate with scroll-reactive WebGL lighting.

## Tech Stack

- **Framework:** React 19 + TypeScript + Vite 8
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **WebGL / Shaders:** OGL
- **Smooth Scrolling:** Lenis
- **Linting:** Oxlint
- **Automation:** Node.js sync script + GitHub Actions

## What's Implemented So Far

### Exhibition Wall UI (`src/App.tsx`)
- Fetches `${import.meta.env.BASE_URL}archive.json` so subpath deployments (such as GitHub Pages) work cleanly.
- Tracks the active project plate via a `requestAnimationFrame`-throttled `scroll`/`resize` listener that picks the single plate whose vertical center is closest to `40%` of the viewport height (clamping to the first/last plate at the scroll edges) and pushes accent/focus updates to the WebGL stage only when the winning plate changes.
- Applies display title overrides for cleaner plate headers (`Arcane Builder Copy` → `Arcane Builder`, `ewaste fastapi` → `E-Waste Detection API`).
- Drives active per-plate left accent borders via the `--plate-accent` CSS custom property.
- Caps visible tags to the first 4 on narrow viewports (`hidden sm:inline-flex` beyond index 3).
- Renders a sticky mobile header (`sticky top-0 z-20 sm:hidden`) showing the active domain and a `tabular-nums` index counter (`01 / 10`).
- Includes basic fetch error handling.

### Reactive WebGL Stage (`src/lib/stage.ts`)
- Fullscreen OGL shader driven by 6 uniforms: `uTime`, `uResolution`, `uAccent`, `uScroll`, `uVelocity`, and `uFocusY`.
- Two atmospheric light pools tinted directly by `uAccent` (no channel skew so warm accents match plate borders): a primary pool tracking the active plate's vertical center and a secondary pool drifting opposite to scroll progress.
- `setFocus()` accepts an optional `velocity` (`number | undefined`) so active-plate updates never overwrite Lenis's live scroll velocity.
- Clamped velocity warp (`clamp(uVelocity * 0.012, -0.14, 0.14)`) so fast flicks bend the pools without washing out text contrast.
- Exponential temporal smoothing using frame `dt` (`3.5` rate for accent color, `7.0` rate for scroll/velocity/focus), plus velocity decay back to `0`.
- Subtle fragment hash grain pass to reduce 8-bit banding on dark gradients.
- Integrates Lenis smooth scrolling with a passive native `scroll` fallback.
- Respects `prefers-reduced-motion: reduce` by disabling Lenis smoothing and snapping lerps immediately.
- Strict `destroy()` teardown: cancels `requestAnimationFrame`, removes `resize` and `scroll` listeners, detaches and destroys Lenis, calls `WEBGL_lose_context`, and removes the canvas.

### Styling & Layering (`src/index.css`)
- Tailwind CSS v4 enabled via `@import "tailwindcss";` with dark base defaults (`#06080e` background, `#f1f5f9` text) to prevent a white flash before WebGL mounts.
- Fixed layering order:
  1. `.wall-stage` (`fixed`, `inset: 0`, `z-index: 0`, `pointer-events: none`) — OGL canvas
  2. `.wall-vignette` (`fixed`, `inset: 0`, `z-index: 1`, `pointer-events: none`) — edge radial/linear darkening
  3. `<main>` (`relative z-10`) — exhibition plates and typography
  4. Mobile sticky header (`sticky top-0 z-20 sm:hidden`) — active domain and counter
- `.archive-plate` hover sheen tinted by `--plate-accent`, gated strictly behind `@media (hover: hover) and (pointer: fine)` with reduced-motion suppression (`@media (prefers-reduced-motion: reduce)` and `motion-reduce:transition-none`).

### Automated Archive Sync (`scripts/sync-archive.mjs` & `.github/workflows/sync.yml`)
- Queries the GitHub GraphQL API for public repositories belonging to `Dexter0013` filtered by the `archive` topic.
- Merges GitHub entries with `manual-entries.json`, sorts descending by `year`, and writes `public/archive.json` (currently **10 entries**).
- Infers project domains and accent colors from repository topics:

| Domain | Accent Color | Matching Topics |
| --- | --- | --- |
| `Edge AI` | `#22d3ee` | `tinyml`, `esp32`, `sdn`, `edge-ai` |
| `WebGL` | `#f59e0b` | `threejs`, `webgl`, `shader`, `game` |
| `AI/ML` | `#a855f7` | `ai`, `ml`, `computer-vision`, `pytorch`, `yolo`, `machine-learning`, `dpo`, `preference-optimization`, `vlm` |
| `Systems` | `#10b981` | `c`, `cpp`, `compiler`, `systems` |
| `Web` | `#38bdf8` | Default fallback |

- Runs automatically via GitHub Actions daily (`0 0 * * *`) or manually via `workflow_dispatch`, committing updated `public/archive.json` changes with `github-actions[bot]`.

### Project Guidelines & Build Fixes
- Added project rules in `boundaries.md` covering domain mapping, asset fetching, layering, shader/motion rules, plate interactions, and folder layout.
- Installed `ogl`, `lenis`, `tailwindcss`, and `@tailwindcss/vite`, registered `tailwindcss()` in `vite.config.ts`, and removed conflicting default Vite template CSS from `src/index.css`.
- Verified `scripts/sync-archive.mjs`, `src/App.tsx`, `src/lib/stage.ts`, and `src/index.css` align with `boundaries.md`.

## Project Structure

```text
New-Year-Archive/
├── .env                          # Local GITHUB_TOKEN (gitignored; never committed)
├── .github/
│   └── workflows/
│       └── sync.yml              # Daily GitHub Actions archive sync
├── boundaries.md                 # Project architecture and interaction guidelines
├── index.html                    # Root HTML shell and #root mount
├── manual-entries.json           # Manually curated archive entries
├── package.json                  # Dependencies and npm scripts
├── vite.config.ts                # React + Tailwind v4 Vite plugins
├── public/
│   └── archive.json              # Generated exhibition registry (10 entries)
├── scripts/
│   └── sync-archive.mjs          # GitHub sync + manual merge + domain/accent inference
└── src/
    ├── main.tsx                  # React root entry, imports ./index.css
    ├── index.css                 # Tailwind v4 import, dark defaults, stage/vignette, plate sheen
    ├── lib/
    │   └── stage.ts              # OGL shader, Lenis controller, lerps, WebGL cleanup
    └── App.tsx                   # Fetches archive.json, mounts stage, tracks active plate on scroll, renders wall
```

## Local Development

```powershell
# Install dependencies
npm install

# Start the dev server
npm run dev

# Sync public/archive.json using a local .env containing GITHUB_TOKEN
node --env-file=.env scripts/sync-archive.mjs

# Type-check and build for production
npm run build

# Preview the production build
npm run preview

# Lint with Oxlint
npm run lint
```

> **Note:** Running `node scripts/sync-archive.mjs` without `--env-file=.env` (or `GITHUB_TOKEN` exported in the environment) will only include entries from `manual-entries.json`.

## Remaining / Optional Cleanup

- Configure `base` in `vite.config.ts` if deploying under a subpath (e.g., GitHub Pages).
- Update `<title>` and favicon/metadata in `index.html` as needed.
- Remove unused Vite starter files (`src/App.css` and `src/assets/{hero.png,react.svg,vite.svg}`) when ready.

## License

[MIT](./LICENSE) © 2026 Deepraj Singha
