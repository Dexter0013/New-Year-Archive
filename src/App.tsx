import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowUp, ArrowUpRight, Code2, Star } from 'lucide-react';
import { ArcListRail, type ArcListRailHandle } from './components/ArcListRail';
import { mountWallStage, type StageHandle } from './lib/stage';

export interface ArchiveEntry {
  id: string;
  title: string;
  year: number;
  domain: string;
  accentColor: string;
  summary: string;
  url: string;
  repo: string;
  stars?: number;
  tags?: string[];
}

const DOMAIN_SCENE_INDEX: Record<string, number> = {
  'Edge AI': 0,
  WebGL: 1,
  'AI/ML': 2,
  Systems: 3,
  Web: 4,
};

const TITLE_OVERRIDES: Record<string, string> = {
  'Arcane Builder Copy': 'Arcane Builder',
  'ewaste fastapi': 'E-Waste Detection API',
};

const FINALE_ID = 'new-year-2027';
const FINALE_ACCENT = '#fbbf24';
const FINALE_SCENE = 5;

export function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const wallRef = useRef<StageHandle | null>(null);
  const arcRailRef = useRef<ArcListRailHandle | null>(null);
  const [entries, setEntries] = useState<ArchiveEntry[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const wall = mountWallStage(el);
    wallRef.current = wall;

    return () => {
      wall.destroy();
      wallRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}archive.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ArchiveEntry[]>;
      })
      .then((data) => {
        if (cancelled) return;
        setEntries(data);
        if (data.length > 0) {
          wallRef.current?.setStops([
            ...data.map((item) => ({
              scene: DOMAIN_SCENE_INDEX[item.domain] ?? 4,
              accent: item.accentColor,
            })),
            { scene: FINALE_SCENE, accent: FINALE_ACCENT },
          ]);
          setActiveId(data[0].id);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load archive');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!entries.length) return;
    // Measure non-sticky <section> wrappers so plateFloat advances monotonically across each page band
    const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-entry-id]'));
    if (!sections.length) return;

    let lastActiveId: string | null = null;
    let lastScrollY = -1;
    let lastVh = -1;
    let lastDocH = -1;

    const updateActivePlate = () => {
      const vh = Math.max(1, window.innerHeight);
      const scrollY = window.scrollY;
      const docH = document.documentElement.scrollHeight;
      if (scrollY === lastScrollY && vh === lastVh && docH === lastDocH) return;
      lastScrollY = scrollY;
      lastVh = vh;
      lastDocH = docH;

      const maxScroll = Math.max(1, docH - vh);
      const focusLine = vh * 0.5;

      const centers = sections.map((sec) => {
        const rect = sec.getBoundingClientRect();
        return rect.top + rect.height * 0.5;
      });

      let plateFloat = 0;

      if (scrollY <= 8 || focusLine <= centers[0]) {
        plateFloat = 0;
      } else if (scrollY + vh >= docH - 8 || focusLine >= centers[centers.length - 1]) {
        plateFloat = sections.length - 1;
      } else {
        for (let i = 0; i < sections.length - 1; i++) {
          if (focusLine >= centers[i] && focusLine <= centers[i + 1]) {
            const span = Math.max(centers[i + 1] - centers[i], 1);
            plateFloat = i + (focusLine - centers[i]) / span;
            break;
          }
        }
      }

      const bestIdx = Math.min(sections.length - 1, Math.max(0, Math.round(plateFloat)));
      const bestSec = sections[bestIdx];

      const bestRect = bestSec.getBoundingClientRect();
      const focusY = (bestRect.top + bestRect.height * 0.5) / vh;
      wallRef.current?.setPlateProgress(plateFloat, scrollY / maxScroll, focusY);
      arcRailRef.current?.setProgress(plateFloat);

      const id = bestSec.dataset.entryId;
      if (!id || id === lastActiveId) return;

      lastActiveId = id;
      setActiveId(id);
    };

    const wall = wallRef.current;
    wall?.setSyncCallback(updateActivePlate);
    updateActivePlate();
    window.addEventListener('scroll', updateActivePlate, { passive: true });
    window.addEventListener('resize', updateActivePlate, { passive: true });

    return () => {
      wall?.setSyncCallback(null);
      window.removeEventListener('scroll', updateActivePlate);
      window.removeEventListener('resize', updateActivePlate);
    };
  }, [entries]);

  const scrollAnimRef = useRef(0);

  const cancelScrollAnim = () => {
    if (scrollAnimRef.current) {
      window.cancelAnimationFrame(scrollAnimRef.current);
      scrollAnimRef.current = 0;
    }
    document.documentElement.style.scrollSnapType = '';
  };

  useEffect(() => {
    window.addEventListener('wheel', cancelScrollAnim, { passive: true });
    window.addEventListener('touchstart', cancelScrollAnim, { passive: true });
    return () => {
      cancelScrollAnim();
      window.removeEventListener('wheel', cancelScrollAnim);
      window.removeEventListener('touchstart', cancelScrollAnim);
    };
  }, []);

  const jumpToEntry = (id: string) => {
    const el = document.querySelector<HTMLElement>(`[data-entry-id="${id}"]`);
    if (!el) return;

    cancelScrollAnim();

    const rect = el.getBoundingClientRect();
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const targetY = Math.max(
      0,
      Math.min(maxScroll, window.scrollY + rect.top + (rect.height - window.innerHeight) * 0.5),
    );

    const startY = window.scrollY;
    const delta = targetY - startY;
    if (Math.abs(delta) < 2) return;

    // On compact/touch screens use native compositor smooth scroll to avoid JS rAF scroll jitter
    if (window.innerWidth < 1280) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    // Always play a smooth eased scroll through the Kaigan brushstroke transition on click/arrow press
    document.documentElement.style.scrollSnapType = 'none';
    const duration = Math.min(2600, Math.max(1700, Math.abs(delta) * 0.9));
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Smooth sine ease-in-out feels calmer and more cinematic across the brushstroke morph
      const eased = -(Math.cos(Math.PI * t) - 1) / 2;
      window.scrollTo({ top: startY + delta * eased, behavior: 'instant' });
      if (t < 1) {
        scrollAnimRef.current = window.requestAnimationFrame(step);
      } else {
        scrollAnimRef.current = 0;
        document.documentElement.style.scrollSnapType = '';
      }
    };

    scrollAnimRef.current = window.requestAnimationFrame(step);
  };

  const pageIds = useMemo(
    () => [...entries.map((e) => e.id), ...(entries.length > 0 ? [FINALE_ID] : [])],
    [entries],
  );
  const activeIndex = pageIds.indexOf(activeId ?? '');
  const safeIndex = activeIndex >= 0 ? activeIndex : 0;
  const activeEntry = entries[safeIndex];
  const isFinaleActive = activeId === FINALE_ID;
  const activeAccent = isFinaleActive ? FINALE_ACCENT : activeEntry?.accentColor ?? '#38bdf8';
  const counterLabel = `${String(safeIndex + 1).padStart(2, '0')} / ${String(pageIds.length).padStart(2, '0')}`;

  const goPrev = () => {
    if (!pageIds.length) return;
    const prevIdx = (safeIndex - 1 + pageIds.length) % pageIds.length;
    jumpToEntry(pageIds[prevIdx]);
  };

  const goNext = () => {
    if (!pageIds.length) return;
    const nextIdx = (safeIndex + 1) % pageIds.length;
    jumpToEntry(pageIds[nextIdx]);
  };

  useEffect(() => {
    if (!pageIds.length) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        const idx = pageIds.indexOf(activeId ?? '');
        const cur = idx >= 0 ? idx : 0;
        jumpToEntry(pageIds[(cur + 1) % pageIds.length]);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const idx = pageIds.indexOf(activeId ?? '');
        const cur = idx >= 0 ? idx : 0;
        jumpToEntry(pageIds[(cur - 1 + pageIds.length) % pageIds.length]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pageIds, activeId]);

  const arcItems = useMemo(
    () => [
      ...entries.map((entry, idx) => ({
        id: entry.id,
        label: entry.domain,
        indexLabel: String(idx + 1).padStart(2, '0'),
        accentColor: entry.accentColor,
      })),
      ...(entries.length > 0
        ? [
            {
              id: FINALE_ID,
              label: '2027',
              indexLabel: String(entries.length + 1).padStart(2, '0'),
              accentColor: FINALE_ACCENT,
            },
          ]
        : []),
    ],
    [entries],
  );

  return (
    <div
      className="relative min-h-screen text-slate-100"
      style={{ '--active-accent': activeAccent } as CSSProperties}
    >
      <div ref={stageRef} className="wall-stage" aria-hidden="true" />
      <div className="wall-vignette" aria-hidden="true" />

      {/* Hidden SVG refraction filter used by .glass-refract to bend background brushstrokes */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
      >
        <defs>
          <filter
            id="liquid-glass-refract"
            x="-10%"
            y="-10%"
            width="120%"
            height="120%"
            filterUnits="objectBoundingBox"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.018"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feGaussianBlur in="noise" stdDeviation="2.2" result="softNoise" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="softNoise"
              scale="28"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Unified minimal header across small and large screens */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between border-b border-white/10 bg-[#06080e]/85 px-5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 sm:border-b-0 sm:bg-transparent sm:px-8 sm:pt-[max(1.5rem,env(safe-area-inset-top))] sm:pb-6">
        <span className="pointer-events-auto font-mono text-[11px] uppercase tracking-[0.28em] text-slate-300">
          Deepraj Archive 2026
        </span>

        {entries.length > 0 && (
          <span className="pointer-events-auto font-mono text-[11px] tabular-nums text-slate-300 sm:rounded-full sm:border sm:border-white/12 sm:bg-[#06080e]/80 sm:px-3.5 sm:py-1.5">
            {counterLabel}
          </span>
        )}
      </header>

      {/* Rotating curved Arc List ribbon rail synced continuously to scroll */}
      <ArcListRail
        ref={arcRailRef}
        items={arcItems}
        activeIndex={safeIndex}
        onSelect={jumpToEntry}
        onPrev={goPrev}
        onNext={goNext}
      />

      {/* One showcase card per tall viewport band so Kaigan stroke transitions have full runway */}
      <main className="relative z-10 w-full">
        {error && (
          <div className="flex min-h-[100svh] items-center justify-center">
            <p className="rounded-xl border border-rose-500/30 bg-[#080c15]/90 px-5 py-4 text-sm text-rose-300">
              Failed to load archive.json: {error}
            </p>
          </div>
        )}

        {entries.map((entry, idx) => {
          const isActive = entry.id === activeEntry?.id;
          const displayTitle = TITLE_OVERRIDES[entry.title] ?? entry.title;
          const indexLabel = String(idx + 1).padStart(2, '0');
          const plateStyle = { '--plate-accent': entry.accentColor } as CSSProperties;

          return (
            <section
              key={entry.id}
              data-entry-id={entry.id}
              className="relative min-h-[100svh] snap-center snap-always xl:min-h-[145svh]"
            >
              <div className="flex min-h-[100svh] items-center justify-center px-4 pt-20 pb-[max(7rem,calc(env(safe-area-inset-bottom)+6.5rem))] sm:px-5 xl:sticky xl:top-0 xl:py-20">
                <article
                  style={plateStyle}
                  className={`archive-plate flex min-h-[280px] w-full max-w-3xl flex-col rounded-3xl sm:min-h-[360px] ${
                    isActive ? 'border-white/25 opacity-100' : 'border-white/10 opacity-60'
                  }`}
                >
                  <div className="glass-refract" aria-hidden="true" />
                  <div
                    aria-hidden="true"
                    className="relative z-10 h-[2px] w-full"
                    style={{
                      background: `linear-gradient(90deg, ${entry.accentColor}, rgba(255,255,255,0.55) 28%, ${entry.accentColor}33 58%, transparent)`,
                    }}
                  />

                  <div className="relative z-10 flex flex-1 flex-col p-7 sm:p-10 md:p-12">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums"
                          style={{
                            borderColor: `${entry.accentColor}55`,
                            backgroundColor: `${entry.accentColor}16`,
                            color: entry.accentColor,
                          }}
                        >
                          {indexLabel}
                        </span>
                        <span className="font-mono text-[11px] uppercase tracking-wider text-slate-200">
                          {entry.domain}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-slate-200">
                        {typeof entry.stars === 'number' && entry.stars > 0 && (
                          <span className="inline-flex items-center gap-1 text-slate-100">
                            <Star className="h-3.5 w-3.5 text-amber-400" />
                            {entry.stars}
                          </span>
                        )}
                        <span>{entry.year}</span>
                      </div>
                    </div>

                    <h2 className="plate-heading mt-6 text-2xl font-bold tracking-[-0.025em] text-white sm:text-3xl md:text-[2.25rem]">
                      {displayTitle}
                    </h2>

                    <p className="plate-copy mt-4 text-[15px] leading-relaxed text-slate-100/95 sm:text-base">
                      {entry.summary}
                    </p>

                    {entry.tags && entry.tags.length > 0 && (
                      <ul className="mt-6 mb-8 flex flex-wrap gap-2">
                        {entry.tags.map((tag, tagIdx) => (
                          <li
                            key={tag}
                            className={`rounded-md border border-white/18 bg-black/28 px-3 py-1 font-mono text-xs font-medium text-slate-100 ${
                              tagIdx >= 4 ? 'hidden sm:inline-flex' : ''
                            }`}
                          >
                            {tag}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-white/14 pt-6 text-sm sm:pt-7">
                      {entry.url && (
                        <a
                          href={entry.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-11 items-center gap-2 rounded-full border px-5 font-semibold text-white shadow-md transition-colors hover:brightness-115 motion-reduce:transition-none"
                          style={{
                            borderColor: entry.accentColor,
                            backgroundColor: `${entry.accentColor}38`,
                          }}
                        >
                          Live Demo
                          <ArrowUpRight className="h-4 w-4" />
                        </a>
                      )}
                      {entry.repo && (
                        <a
                          href={entry.repo}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/22 bg-black/28 px-5 font-medium text-white transition-colors hover:border-white/45 hover:bg-black/40 motion-reduce:transition-none"
                        >
                          <Code2 className="h-4 w-4" />
                          Source
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              </div>
            </section>
          );
        })}

        {entries.length > 0 && (
          <section
            key={FINALE_ID}
            data-entry-id={FINALE_ID}
            className="relative min-h-[100svh] snap-center snap-always xl:min-h-[145svh]"
          >
            <div className="flex min-h-[100svh] items-center justify-center px-4 pt-20 pb-[max(7rem,calc(env(safe-area-inset-bottom)+6.5rem))] sm:px-5 xl:sticky xl:top-0 xl:py-20">
              <article
                style={{ '--plate-accent': FINALE_ACCENT } as CSSProperties}
                className={`archive-plate flex min-h-[280px] w-full max-w-3xl flex-col rounded-3xl sm:min-h-[360px] ${
                  isFinaleActive ? 'border-amber-200/35 opacity-100' : 'border-white/10 opacity-60'
                }`}
              >
                <div className="glass-refract" aria-hidden="true" />
                <div
                  aria-hidden="true"
                  className="relative z-10 h-[2px] w-full"
                  style={{
                    background:
                      'linear-gradient(90deg, #fbbf24, rgba(255,255,255,0.7) 35%, rgba(244,114,182,0.45) 68%, transparent)',
                  }}
                />

                <div className="relative z-10 flex flex-1 flex-col p-7 sm:p-10 md:p-12">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums"
                        style={{
                          borderColor: `${FINALE_ACCENT}66`,
                          backgroundColor: `${FINALE_ACCENT}1f`,
                          color: FINALE_ACCENT,
                        }}
                      >
                        {String(entries.length + 1).padStart(2, '0')}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-amber-200/90">
                        New Year Archive
                      </span>
                    </div>

                    <span className="font-mono text-[11px] tabular-nums text-amber-200/75">
                      2026 → 2027
                    </span>
                  </div>

                  <h2 className="plate-heading mt-6 text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl md:text-[2.75rem]">
                    Happy New Year{' '}
                    <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-rose-300 bg-clip-text text-transparent">
                      2027
                    </span>
                  </h2>

                  <p className="plate-copy mt-4 mb-8 max-w-xl text-[15px] leading-relaxed text-slate-100/95 sm:text-base">
                    {entries.length} builds archived from the year behind. Here&apos;s to shipping bolder
                    experiments, sharper systems, and brighter canvases in the year ahead.
                  </p>

                  <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-white/14 pt-6 text-sm sm:pt-7">
                    <button
                      type="button"
                      onClick={() => jumpToEntry(entries[0].id)}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-amber-300 bg-amber-400/25 px-5 font-semibold text-white transition-colors hover:bg-amber-400/35"
                    >
                      <ArrowUp className="h-4 w-4" />
                      Back to Top
                    </button>
                    <a
                      href="https://github.com/Dexter0013"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/22 bg-black/28 px-5 font-medium text-white transition-colors hover:border-white/45 hover:bg-black/40"
                    >
                      GitHub
                      <ArrowUpRight className="h-4 w-4" />
                    </a>
                  </div>
                </div>
              </article>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
