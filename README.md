# New-Year-Archive

<img width="1498" height="688" alt="image" src="https://github.com/user-attachments/assets/f152181c-8ed9-48c2-a2aa-8eaeb579becb" />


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

- **Home Hero & Exhibition Wall (`src/App.tsx`, `src/index.css`):** Full-screen neon canyon hero (`DEEPRAJ ARCHIVE`), followed by 10 project cards (one per page) and a closing **New Year 2027** finale (`12` views total), with safe-area support and SEO/Open Graph meta tags in `index.html`.
- **Silver Liquid-Glass Panels:** Translucent cards with an animated SVG water-refraction filter (slow swell, subtle random ripples, directional silver motion blur, and depth-of-field shadows), per-domain `--plate-accent` trims, and crisp high-contrast typography.
- **Semicircle Carousel Navigation (`src/components/ArcListRail.tsx`):** Rotating domain arc (`xl+` right wheel / `< xl` bottom arch) with dial arrows, keyboard arrow support, and smooth frame-synced scroll transitions.
- **Procedural WebGL Paintings (`src/lib/`):** 7 bespoke GLSL brushstroke scenes — **Home Hero** (neon canyon alley), **Edge AI** (swirling city), **WebGL** (wave & computer), **AI/ML** (neural vortex & robot), **Systems** (monolith mist), **Web** (horizon & folder), and **New Year 2027** (live animated firework bursts).
- **Interactive & Mobile-Tuned Stage (`src/lib/stage.ts`):** Pointer curl stir and long-press 3D orbit on desktop, adaptive resolution scaling, toned underpaint for gap-free strokes, calm low-motion transitions on smaller screens, and full WebGL cleanup.
- **Automated Archive Sync (`scripts/sync-archive.mjs`, `.github/workflows/sync.yml`):** Daily GitHub Actions workflow merges public `Dexter0013` repos (topic `archive`) with `manual-entries.json` into `public/archive.json`:

| Domain | Accent Color | Matching Topics |
| --- | --- | --- |
| `Edge AI` | `#22d3ee` | `tinyml`, `esp32`, `sdn`, `edge-ai` |
| `WebGL` | `#f59e0b` | `threejs`, `webgl`, `shader`, `game` |
| `AI/ML` | `#a855f7` | `ai`, `ml`, `computer-vision`, `pytorch`, `yolo`, `machine-learning`, `dpo`, `preference-optimization`, `vlm` |
| `Systems` | `#10b981` | `c`, `cpp`, `compiler`, `systems` |
| `Web` | `#38bdf8` | Default fallback |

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
