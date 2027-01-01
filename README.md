# New-Year-Archive

A mobile-first exhibition wall portfolio built with **Vite**, **React**, **TypeScript**, **OGL**, **Lenis**, **Tailwind CSS v4**, and **Lucide Icons**. It automatically curates project entries from GitHub repositories (merged with manual entries) and presents **one liquid-glass card per page** over bespoke, scroll-reactive procedural WebGL brushstroke paintings.

## Tech Stack

- **Framework:** React 19 + TypeScript + Vite 8
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`) + custom liquid-glass optical refraction CSS
- **WebGL / Shaders:** OGL (GLSL 100, WebGL1 & WebGL2 compatible)
- **Icons:** `lucide-react`
- **Scroll:** Native instant scroll + Lenis velocity tracking (`smoothWheel: false`) + CSS `scroll-snap-type: y proximity`
- **Linting:** Oxlint
- **Automation:** Node.js sync script + GitHub Actions

## What's Implemented

### Exhibition Wall UI (`src/App.tsx` & `src/index.css`)
- **One card per page:** Each entry renders inside its own `min-h-[145svh]` `<section>` with a `sticky` centered card (`max-w-3xl`, `min-h-[310px] sm:min-h-[360px]`), giving every WebGL transition full scroll runway.
- **Liquid-glass light-bending cards:**
  - Optical backdrop distortion using an SVG `#liquid-glass-refract` filter (`feTurbulence` → `feGaussianBlur` → `feDisplacementMap`) on Chromium browsers, with a clean `blur(10px) saturate(148%)` fallback on Safari/Firefox.
  - Masked prismatic rim light, internal pointer-tracking caustic glow, diagonal glass glint, and subtle 3D optical tilt — strictly gated behind `@media (hover: hover) and (pointer: fine)` with zero React re-renders per pointer move.
  - Per-plate accent styling driven by `--plate-accent` (top prismatic hairline, index badge, glowing active border, and action pill).
- **Unified header:** Same minimal top bar on small and large screens (`Archive Wall` on the left, `01 / 10` `tabular-nums` counter on the right).
- **Data & accessibility:**
  - Fetches `${import.meta.env.BASE_URL}archive.json` so subpath deployments (e.g., GitHub Pages) work cleanly.
  - Title overrides for cleaner headers (`Arcane Builder Copy` → `Arcane Builder`, `ewaste fastapi` → `E-Waste Detection API`).
  - Tags capped to 4 on narrow viewports (`hidden sm:inline-flex` beyond index 3).
  - Star count badge, `Live Demo` (`ArrowUpRight`), and `Source` (`Code2`) action pills with ≥ `44px` touch targets.
  - Respects `prefers-reduced-motion: reduce`.

### Semicircle Carousel Navigation (`src/components/ArcListRail.tsx`)
- True circular rotating domain carousel displaying short domain labels (`Edge AI`, `WebGL`, `AI/ML`, `Systems`, `Web`) synced continuously to scroll progress with zero React re-renders per frame.
- **Desktop (`lg+`):** Compact vertical semicircle wheel anchored along the right side of the screen (card stays dead-center) with `ChevronUp` / `ChevronDown` dial arrows tucked inside the arc hub.
- **Mobile / Tablet (`< lg`):** Compact horizontal semicircle arch below the card with `ChevronLeft` / `ChevronRight` arrows inside the arc.
- **Smooth click & keyboard transitions:** Clicking any domain name, pressing the dial arrows, or using `ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight` plays a slow, calm sine ease-in-out scroll (`1700–2600ms`) so the card, semicircle wheel, and WebGL brushstroke painting glide together. Clicking the active domain advances to the next entry. Manual wheel/touch cancels any active click transition immediately.

### Procedural WebGL Paintings & Brushstroke Engine (`src/lib/`)
- **5 bespoke procedural GLSL paintings (`src/lib/paintings.ts`):** Baked once at startup into offscreen color (`C`) and flow/depth/size (`G`) `RenderTarget`s (re-baked only when aspect ratio shifts significantly):
  - `0` **Edge AI (`#22d3ee`)** — *Microcontroller Core*: concentric silicon pulse rings, radial bus traces, copper micro-accents, glowing core, and outer edge nodes.
  - `1` **WebGL (`#f59e0b`)** — *Sculpted Energy Wave*: polar spiral curling wave in indigo, molten amber, and gold crest spray.
  - `2` **AI/ML (`#a855f7`)** — *Neural Vortex*: stream-function potential field curving around 7 glowing attention nodes over deep indigo ridges.
  - `3` **Systems (`#10b981`)** — *Monolith Mist*: 15 back-to-front vertical bus towers emerging from emerald-slate fog with emerald/amber signal registers.
  - `4` **Web (`#38bdf8`)** — *Horizon Currents*: twilight-to-dawn sky with distant skyline silhouette and shimmering water reflections.
- **Brushstroke rendering (`src/lib/strokeShaders.ts`):**
  - Procedural 8-row brushstroke atlas (`512×512`) with bristle noise, dry-brush ends, pigment height, and mottling.
  - **20,000 instanced multi-segment curved strips** (3 segments) scattered evenly via plastic-constant R2 quasi-random coordinates across 3 painterly layers (broad underpaint → midtone → fine detail).
  - Living drift along each painting's baked flow tangent, staggered quintic morph, mid-transition vortex swirl, 3D curl turbulence, `-Z` camera dolly, and trailing color lag.
- **Interactive stage (`src/lib/stage.ts`):**
  - `48×27` spring-damped fluid curl stir field updated in-place via `gl.texSubImage2D`.
  - Spring-damped long-press (`160ms`) 3D side-view orbit revealing the paintings' layered depth (ignores clicks on links/buttons/inputs).
  - Consistent framing across portrait mobile and wide desktop viewports (`p *= max(1.0, 0.92 / max(uAsp, 0.25))` + proportional `uSize`).
  - Adaptive DPR resolution scaling (drops resolution only, never stroke count).
  - Full WebGL teardown in `destroy()` (cancels `requestAnimationFrame`, removes listeners, destroys Lenis, deletes all `RenderTarget`s and textures, calls `WEBGL_lose_context`, detaches canvas).
  - Atmospheric backdrop keeping all 6 uniforms (`uTime`, `uResolution`, `uAccent`, `uScroll`, `uVelocity`, `uFocusY`), clamped velocity warp, exponential smoothing (`3.5` accent / `7.0` motion), and fragment hash grain against banding.

### Automated Archive Sync (`scripts/sync-archive.mjs` & `.github/workflows/sync.yml`)
- Queries the GitHub GraphQL API for public repositories belonging to `Dexter0013` filtered by the `archive` topic.
- Merges GitHub entries with `manual-entries.json`, sorts descending by `year`, and writes `public/archive.json` (currently **10 entries**).
- Domain-to-accent inference:

| Domain | Accent Color | Matching Topics |
| --- | --- | --- |
| `Edge AI` | `#22d3ee` | `tinyml`, `esp32`, `sdn`, `edge-ai` |
| `WebGL` | `#f59e0b` | `threejs`, `webgl`, `shader`, `game` |
| `AI/ML` | `#a855f7` | `ai`, `ml`, `computer-vision`, `pytorch`, `yolo`, `machine-learning`, `dpo`, `preference-optimization`, `vlm` |
| `Systems` | `#10b981` | `c`, `cpp`, `compiler`, `systems` |
| `Web` | `#38bdf8` | Default fallback |

- Runs daily via GitHub Actions (`0 0 * * *`) or manually via `workflow_dispatch`, committing updated `public/archive.json` with `github-actions[bot]`.

## Project Structure

```text
New-Year-Archive/
├── .env                          # Local GITHUB_TOKEN (gitignored; never committed)
├── .github/
│   └── workflows/
│       └── sync.yml              # Daily GitHub Actions archive sync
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
    ├── index.css                 # Tailwind v4, dark defaults, vignette, liquid-glass styles
    ├── App.tsx                   # Fetches archive.json, one-card-per-page layout, scroll sync, SVG filter
    ├── components/
    │   └── ArcListRail.tsx       # Semicircle rotating domain carousel + dial arrows
    └── lib/
        ├── paintings.ts          # 5 procedural GLSL domain paintings (color C + flow/depth G)
        ├── strokeShaders.ts      # 8-row brush atlas + instanced brushstroke morph shaders
        └── stage.ts              # OGL renderer, bake pipeline, stir field, dolly/orbit, cleanup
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

## Remaining Cleanup / Polish

- Delete or `.gitignore` the untracked `kaigan-main/` reference folder before committing.
- Remove unused leftover files (`src/components/ScratchCard.tsx`, `src/App.css`, `src/assets/`, `public/icons.svg`).
- Hide `Live Demo` in `src/App.tsx` when `entry.url === entry.repo` (currently true for `Direct Preference Optimization Case Studies`).
- Update `<title>`, meta description, `theme-color`, and relative favicon path in `index.html`.
- Set `base` in `vite.config.ts` if deploying to a subpath (e.g., GitHub Pages).

## License

[MIT](./LICENSE) © 2026 Deepraj Singha
