# New-Year-Archive

<img width="1501" height="676" alt="image" src="https://github.com/user-attachments/assets/6cfa0719-92da-4763-975a-00b08aca109a" />

A mobile-first exhibition wall portfolio built with **Vite**, **React**, **TypeScript**, **OGL**, **Lenis**, **Tailwind CSS v4**, and **Lucide Icons**. It automatically curates project entries from GitHub repositories (merged with manual entries) and presents **one liquid-glass card per page** over bespoke, scroll-reactive procedural WebGL brushstroke paintings. <br>
demo: https://new-year-archive.vercel.app/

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
- **Home Hero section:** Opens on a full-bleed procedural neon canyon alley (`#14f1d9`) with a single-line cyberpunk 3D light-bending `Orbitron` **`DEEPRAJ ARCHIVE`** title, concise intro, `Enter Archive`, and `GitHub` CTA. Clicking `Deepraj Archive 2026` in the header smoothly returns home; `ArcListRail` fades out on the hero to keep the landing view open.
- **One card per page:** Each entry renders inside its own `min-h-[100svh] xl:min-h-[145svh]` `<section>` (`max-w-3xl`, `min-h-[280px] sm:min-h-[360px]`), using `xl:sticky xl:top-0` on desktop while avoiding mobile sticky compositor jitter, followed by a closing **New Year 2027** finale page (`12` total views: Home + 10 builds + 2027).
- **Slow silver liquid-glass panels:**
  - Optical backdrop distortion using an SVG `#liquid-glass-refract` filter combining a slow base swell (`18s`), gentle drifting `feOffset`, a fine secondary random ripple pass (`feTurbulence` seed cycle), `feDisplacementMap` (`scale="56"`), and anisotropic directional water motion blur (`stdDeviation="4.2 1.8"`) for soft depth-of-field separation.
  - Silver-tinted glass finish (`saturate(62%) brightness(1.12) contrast(1.06)` desktop; lightweight `blur(5px) saturate(68%) brightness(1.08)` on mobile/touch), bright silver inner rim highlights, static prismatic bezel (`::after`), deeper drop shadow, and high-contrast `.plate-heading` / `.plate-copy` text shadows (`Orbitron`, `Space Grotesk`, `Inter`, `JetBrains Mono`).
  - Per-plate accent styling driven by `--plate-accent` (top prismatic hairline, index badge, glowing active border, and action pill); closing **2027** headline pops in luminous champagne gold (`#fef08a`).
- **Unified header & safe areas:** Minimal top bar across all screens (`Deepraj Archive 2026` on the left, `01 / 11` `tabular-nums` counter on archive/finale pages, hidden on the hero) with `viewport-fit=cover` and `env(safe-area-inset-*)` clearance.
- **SEO, social & accessibility:**
  - Complete metadata in `index.html` (canonical URL, description, author, keywords, Open Graph, Twitter/X card, mobile web-app tags, and `%BASE_URL%favicon.svg`).
  - Fetches `${import.meta.env.BASE_URL}archive.json` so subpath deployments (e.g., GitHub Pages) work cleanly.
  - Title overrides for cleaner headers (`Arcane Builder Copy` → `Arcane Builder`, `ewaste fastapi` → `E-Waste Detection API`).
  - Tags capped to 4 on narrow viewports (`hidden sm:inline-flex` beyond index 3).
  - Star count badge, `Live Demo` (`ArrowUpRight`), and `Source` (`Code2`) action pills with ≥ `44px` touch targets; closing finale includes `Back to Top` (returns to Home) and `GitHub`.
  - Respects `prefers-reduced-motion: reduce` for heavy transitions (vortex swirl, turbulence, stir, camera sway, hero 3D sheen) while keeping smooth page transitions and calm ambient life active.

### Semicircle Carousel Navigation (`src/components/ArcListRail.tsx`)
- True circular rotating domain carousel displaying short domain labels (`Home`, `Edge AI`, `WebGL`, `AI/ML`, `Systems`, `Web`, `2027`) synced continuously to scroll progress with zero React re-renders per frame.
- Uses pure GPU `translate3d(x, y, 0)` (with standalone CSS `translate` for centering, no `calc()` inside transforms), `visibility: hidden` culling on off-arc items, and only updates the currently visible rail (`>= 1280px` desktop or `< 1280px` mobile).
- **Desktop (`xl+`):** Compact vertical semicircle wheel anchored along the right side of the screen (card stays dead-center) with `ChevronUp` / `ChevronDown` dial arrows tucked inside the arc hub.
- **Mobile / Tablet (`< xl`):** Compact horizontal semicircle arch below the card with `ChevronLeft` / `ChevronRight` arrows inside the arc and safe-area clearance.
- **Frame-synced click & keyboard transitions:** Clicking any domain name, pressing the dial arrows, or using `ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight` runs a single `rAF` sine ease-in-out glide (`680–1100ms` mobile / `1700–2600ms` desktop) that updates `window.scrollTo`, `ArcListRail`, and the WebGL stage together in lockstep. Manual wheel/touch cancels immediately.

### Procedural WebGL Paintings & Brushstroke Engine (`src/lib/`)
- **7 bespoke procedural GLSL paintings (`src/lib/paintings.ts`):** Baked once at startup into offscreen color (`C`, `gl.LINEAR` for smooth underpaint) and flow/depth/size (`G`, `gl.NEAREST` for sharp depth/tangent edges) `RenderTarget`s. Uses spec-compliant GLSL ES 1.00 math (safe `ss()` handling reversed edges, guarded `pow()`/`atan()`/`log()`):
  - `0` **Edge AI (`#22d3ee`)** — *Luminous City & Swirling Sky*: Kaigan-style streamfunction cyan sky ribbons around a glowing ringed orb, bold nocturnal skyscrapers with amber/cyan windows, and perspective water reflections.
  - `1` **WebGL (`#f59e0b`)** — *Energy Wave & Center Computer*: polar spiral curling wave in indigo and molten amber framing a glowing center monitor, stand, and keyboard deck.
  - `2` **AI/ML (`#a855f7`)** — *Neural Vortex & Center Robot*: stream-function potential field around 7 glowing attention nodes behind a violet-lit robot bust with glowing eyes and chest core.
  - `3` **Systems (`#10b981`)** — *Monolith Mist*: 15 back-to-front vertical bus towers emerging from emerald-slate fog with emerald/amber signal registers.
  - `4` **Web (`#38bdf8`)** — *Horizon Currents & Center Folder*: twilight-to-dawn sky and water reflections anchored by a floating sapphire/sky-blue folder with peeking document sheets.
  - `5` **New Year 2027 (`#fbbf24`)** — *Starbursts & Reflections*: midnight sky and shimmering water reflections framing live animated firework bursts positioned above and beside the closing card.
  - `6` **Home Hero (`#14f1d9`)** — *Neon Canyon Alley*: towering dark teal canyon walls with glowing vertical neon signboards, luminous turquoise sky beams, wet reflective road with lane lines and headlights, and a lone hooded walker.
- **Brushstroke rendering (`src/lib/strokeShaders.ts`):**
  - Procedural 8-row brushstroke atlas (`512×512` desktop / `256×256` mobile) with bristle noise, dry-brush ends, pigment height, and mottling.
  - **20,000 × 3-segment curved strips** on desktop (**10,500 × 1-segment** fine `0.78×` strokes on mobile/touch) scattered evenly via plastic-constant R2 quasi-random coordinates across 3 painterly layers (broad underpaint → midtone → fine detail).
  - Dedicated trailing firework spark band (`aLayer = 3`: **1,800** desktop / **480** mobile) drawn last on top of all sky and water strokes on the **New Year 2027** finale — 4 staggered double-ring chrysanthemum bursts (`36` spokes each) with rising launch trails, gravity droop, and twinkling fades.
  - View-space Kaigan-minimal ambient wave sway, slow diagonal shine sweep, and glow twinkle on desktop (`uAmbientAmp = 0` on compact/mobile viewports to reduce motion while keeping New Year fireworks alive).
  - Living drift along each painting's baked flow tangent, staggered quintic morph, mid-transition vortex swirl, 3D curl turbulence, `-Z` camera dolly, and trailing color lag.
- **Interactive stage (`src/lib/stage.ts`):**
  - `48×27` spring-damped fluid curl stir field on desktop updated in-place via `gl.texSubImage2D` (skipped on mobile/touch and when idle).
  - Spring-damped long-press (`160ms`) 3D side-view orbit revealing the paintings' layered depth (ignores clicks on links/buttons/inputs).
  - Consistent framing across portrait mobile and wide desktop viewports (`p *= max(1.0, 0.92 / max(uAsp, 0.25))` + proportional `uSize`).
  - Dynamic compact mode (`isSmallScreen || asp < 0.85`): calm staggered cross-dissolve (no chaotic swirl/turbulence), shortened `3.2` dolly travel matching `100svh` mobile swipes, smooth Kaigan `4.2` morph rate, `dt` clamped to `0.033s`, adaptive DPR scaling paused mid-transition, `100lvh` URL-bar height-jitter guard, `webglcontextlost` handling, `document.hidden` pause, and full WebGL teardown in `destroy()`.
  - Atmospheric backdrop featuring a toned underpaint (`mix(uColorA, uColorB)`) preventing bare black gaps behind fine strokes, clamped velocity warp, subtle wavy sheen, synced firework flash blooms, and fragment hash grain against banding.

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
├── index.html                    # SEO/Open Graph meta tags, fonts, and #root mount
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
    ├── App.tsx                   # Fetches archive.json, Hero + 11 cards, synced scroll, SVG water filter
    ├── components/
    │   └── ArcListRail.tsx       # Semicircle rotating domain carousel + dial arrows
    └── lib/
        ├── paintings.ts          # 7 procedural GLSL paintings (color C + flow/depth G)
        ├── strokeShaders.ts      # 8-row brush atlas, wave/shine, instanced strokes & fireworks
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

- Add a dedicated `og:image` / `twitter:image` asset (e.g., `public/og-image.png`) for rich social link previews.
- Hide `Live Demo` in `src/App.tsx` when `entry.url === entry.repo` (currently true for `Direct Preference Optimization Case Studies`).
- Set `base` in `vite.config.ts` if deploying to a subpath (e.g., GitHub Pages).
- Remove empty `public/images/` directory if unused.

## License

[MIT](./LICENSE) © 2026 Deepraj Singha
