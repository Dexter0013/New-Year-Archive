import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowUpRight, Code2, Star } from 'lucide-react';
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
          wallRef.current?.setStops(
            data.map((item) => ({
              scene: DOMAIN_SCENE_INDEX[item.domain] ?? 4,
              accent: item.accentColor,
            })),
          );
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
      let bestSec = sections[0];

      if (scrollY <= 8 || focusLine <= centers[0]) {
        bestSec = sections[0];
        plateFloat = 0;
      } else if (scrollY + vh >= docH - 8 || focusLine >= centers[centers.length - 1]) {
        bestSec = sections[sections.length - 1];
        plateFloat = sections.length - 1;
      } else {
        let bestDist = Infinity;
        for (let i = 0; i < sections.length; i++) {
          const dist = Math.abs(centers[i] - focusLine);
          if (dist < bestDist) {
            bestDist = dist;
            bestSec = sections[i];
          }
          if (i < sections.length - 1 && focusLine >= centers[i] && focusLine <= centers[i + 1]) {
            const span = Math.max(centers[i + 1] - centers[i], 1);
            plateFloat = i + (focusLine - centers[i]) / span;
          }
        }
      }

      const bestRect = bestSec.getBoundingClientRect();
      const focusY = (bestRect.top + bestRect.height * 0.5) / vh;
      wallRef.current?.setPlateProgress(plateFloat, scrollY / maxScroll, focusY);
      arcRailRef.current?.setProgress(plateFloat);

      const id = bestSec.dataset.entryId;
      if (!id || id === lastActiveId) return;

      const match = entries.find((item) => item.id === id);
      if (match) {
        lastActiveId = match.id;
        setActiveId(match.id);
      }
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

  const finePointerRef = useRef(false);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    finePointerRef.current = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const handlePlatePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!finePointerRef.current) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const nx = x / Math.max(rect.width, 1);
    const ny = y / Math.max(rect.height, 1);
    el.style.setProperty('--mx', `${x.toFixed(1)}px`);
    el.style.setProperty('--my', `${y.toFixed(1)}px`);
    if (!reducedMotionRef.current) {
      el.style.setProperty('--ry', `${((nx - 0.5) * 5.2).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${((0.5 - ny) * 4.4).toFixed(2)}deg`);
    }
  };

  const handlePlatePointerLeave = (e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '25%');
  };

  const activeIndex = entries.findIndex((e) => e.id === activeId);
  const safeIndex = activeIndex >= 0 ? activeIndex : 0;
  const activeEntry = entries[safeIndex];
  const counterLabel = `${String(safeIndex + 1).padStart(2, '0')} / ${String(entries.length).padStart(2, '0')}`;

  const goPrev = () => {
    if (!entries.length) return;
    const prevIdx = (safeIndex - 1 + entries.length) % entries.length;
    jumpToEntry(entries[prevIdx].id);
  };

  const goNext = () => {
    if (!entries.length) return;
    const nextIdx = (safeIndex + 1) % entries.length;
    jumpToEntry(entries[nextIdx].id);
  };

  useEffect(() => {
    if (!entries.length) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        const idx = entries.findIndex((item) => item.id === activeId);
        const cur = idx >= 0 ? idx : 0;
        jumpToEntry(entries[(cur + 1) % entries.length].id);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const idx = entries.findIndex((item) => item.id === activeId);
        const cur = idx >= 0 ? idx : 0;
        jumpToEntry(entries[(cur - 1 + entries.length) % entries.length].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entries, activeId]);

  const arcItems = useMemo(
    () =>
      entries.map((entry, idx) => ({
        id: entry.id,
        label: entry.domain,
        indexLabel: String(idx + 1).padStart(2, '0'),
        accentColor: entry.accentColor,
      })),
    [entries],
  );

  return (
    <div
      className="relative min-h-screen text-slate-100"
      style={{ '--active-accent': activeEntry?.accentColor ?? '#38bdf8' } as CSSProperties}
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
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between border-b border-white/10 bg-[#06080e]/85 px-5 py-3.5 sm:border-b-0 sm:bg-transparent sm:px-8 sm:py-6">
        <span className="pointer-events-auto font-mono text-[11px] uppercase tracking-[0.28em] text-slate-300">
          Archive Wall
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
              className="relative min-h-[145svh] snap-center"
            >
              <div className="sticky top-0 flex min-h-[100svh] items-center justify-center px-5 pt-20 pb-24 lg:py-20">
                <article
                  style={plateStyle}
                  onPointerMove={handlePlatePointerMove}
                  onPointerLeave={handlePlatePointerLeave}
                  className={`archive-plate flex min-h-[310px] w-full max-w-3xl flex-col rounded-3xl sm:min-h-[360px] ${
                    isActive ? 'border-white/25 opacity-100' : 'border-white/10 opacity-60'
                  }`}
                >
                  <div className="glass-refract" aria-hidden="true" />
                  <div className="glass-glint" aria-hidden="true" />
                  {/* Top prismatic accent hairline */}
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
                      <span className="font-mono text-[11px] uppercase tracking-wider text-slate-300">
                        {entry.domain}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-slate-400">
                      {typeof entry.stars === 'number' && entry.stars > 0 && (
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <Star className="h-3.5 w-3.5 text-amber-400/90" />
                          {entry.stars}
                        </span>
                      )}
                      <span>{entry.year}</span>
                    </div>
                  </div>

                  <h2 className="mt-6 text-2xl font-semibold tracking-tight text-white sm:text-3xl md:text-[2.1rem]">
                    {displayTitle}
                  </h2>

                  <p className="mt-4 text-[15px] leading-relaxed text-slate-300/90 sm:text-base">
                    {entry.summary}
                  </p>

                  {entry.tags && entry.tags.length > 0 && (
                    <ul className="mt-6 mb-8 flex flex-wrap gap-2">
                      {entry.tags.map((tag, tagIdx) => (
                        <li
                          key={tag}
                          className={`rounded-md border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-xs text-slate-300 ${
                            tagIdx >= 4 ? 'hidden sm:inline-flex' : ''
                          }`}
                        >
                          {tag}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-white/10 pt-6 text-sm sm:pt-7">
                    {entry.url && (
                      <a
                        href={entry.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-11 items-center gap-2 rounded-full border px-5 font-medium text-white transition-colors hover:brightness-110 motion-reduce:transition-none"
                        style={{
                          borderColor: entry.accentColor,
                          backgroundColor: `${entry.accentColor}26`,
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
                        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-5 font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white motion-reduce:transition-none"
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
      </main>
    </div>
  );
}

export default App;
