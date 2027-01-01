import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Code2, FolderGit2, GitCommitHorizontal, Star } from 'lucide-react';
import { ArcListRail, type ArcListRailHandle } from './components/ArcListRail';
import { mountWallStage, type StageHandle } from './lib/stage';

export interface ArchiveStats {
  year: number;
  commits: number;
  reposCreated: number;
  totalContributions?: number;
}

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

const HERO_ID = 'home';
const HERO_ACCENT = '#14f1d9';
const HERO_SCENE = 6;

const FINALE_ID = 'new-year-2027';
const FINALE_ACCENT = '#fbbf24';
const FINALE_SCENE = 5;

export function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const wallRef = useRef<StageHandle | null>(null);
  const arcRailRef = useRef<ArcListRailHandle | null>(null);
  const [entries, setEntries] = useState<ArchiveEntry[]>([]);
  const [stats, setStats] = useState<ArchiveStats | null>(null);
  const [activeId, setActiveId] = useState<string | null>(HERO_ID);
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
            { scene: HERO_SCENE, accent: HERO_ACCENT },
            ...data.map((item) => ({
              scene: DOMAIN_SCENE_INDEX[item.domain] ?? 4,
              accent: item.accentColor,
            })),
            { scene: FINALE_SCENE, accent: FINALE_ACCENT },
          ]);
          setActiveId(HERO_ID);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load archive');
      });

    fetch(`${import.meta.env.BASE_URL}stats.json`)
      .then((res) => (res.ok ? (res.json() as Promise<ArchiveStats>) : null))
      .then((data) => {
        if (!cancelled && data) setStats(data);
      })
      .catch(() => {
        // Optional stats — silently omit if missing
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

    // Precompute exact start/target section indices so carousel & WebGL sync cleanly with zero layout thrash
    const allSections = Array.from(document.querySelectorAll<HTMLElement>('[data-entry-id]'));
    const targetIdx = allSections.indexOf(el);
    const focusLine = window.innerHeight * 0.5;
    let startIdx = 0;
    for (let i = 0; i < allSections.length - 1; i++) {
      const rA = allSections[i].getBoundingClientRect();
      const rB = allSections[i + 1].getBoundingClientRect();
      const cA = rA.top + rA.height * 0.5;
      const cB = rB.top + rB.height * 0.5;
      if (focusLine >= cA && focusLine <= cB) {
        startIdx = i + (focusLine - cA) / Math.max(cB - cA, 1);
        break;
      }
      if (focusLine > cB) startIdx = i + 1;
    }

    const isCompact = window.innerWidth < 1280;
    const duration = isCompact
      ? Math.min(1100, Math.max(680, Math.abs(delta) * 0.85))
      : Math.min(2600, Math.max(1700, Math.abs(delta) * 0.9));

    let startTime: number | null = null;

    const step = (now: number) => {
      if (startTime === null) startTime = now;
      const t = Math.min(1, Math.max(0, (now - startTime) / duration));
      // Smooth sine ease-in-out — silky start, steady mid-glide, soft stop
      const eased = -(Math.cos(Math.PI * t) - 1) / 2;
      const nextY = startY + delta * eased;

      window.scrollTo({ top: nextY, behavior: 'instant' });

      if (targetIdx >= 0) {
        const progress = startIdx + (targetIdx - startIdx) * eased;
        arcRailRef.current?.setProgress(progress);
        wallRef.current?.setPlateProgress(progress, maxScroll > 0 ? nextY / maxScroll : 0, 0.5);
      }

      if (t < 1) {
        scrollAnimRef.current = window.requestAnimationFrame(step);
      } else {
        scrollAnimRef.current = 0;
      }
    };

    scrollAnimRef.current = window.requestAnimationFrame(step);
  };

  const pageIds = useMemo(
    () => (entries.length > 0 ? [HERO_ID, ...entries.map((e) => e.id), FINALE_ID] : []),
    [entries],
  );
  const activeIndex = pageIds.indexOf(activeId ?? '');
  const safeIndex = activeIndex >= 0 ? activeIndex : 0;
  const isHeroActive = activeId === HERO_ID || entries.length === 0;
  const isFinaleActive = activeId === FINALE_ID;
  const activeEntry = safeIndex >= 1 && safeIndex <= entries.length ? entries[safeIndex - 1] : undefined;
  const activeAccent = isHeroActive
    ? HERO_ACCENT
    : isFinaleActive
      ? FINALE_ACCENT
      : activeEntry?.accentColor ?? '#38bdf8';
  const counterLabel = isHeroActive
    ? 'HOME'
    : `${String(safeIndex).padStart(2, '0')} / ${String(entries.length + 1).padStart(2, '0')}`;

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
    () =>
      entries.length > 0
        ? [
            {
              id: HERO_ID,
              label: 'Home',
              indexLabel: '00',
              accentColor: HERO_ACCENT,
            },
            ...entries.map((entry, idx) => ({
              id: entry.id,
              label: entry.domain,
              indexLabel: String(idx + 1).padStart(2, '0'),
              accentColor: entry.accentColor,
            })),
            {
              id: FINALE_ID,
              label: '2027',
              indexLabel: String(entries.length + 1).padStart(2, '0'),
              accentColor: FINALE_ACCENT,
            },
          ]
        : [],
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
            x="-6%"
            y="-6%"
            width="112%"
            height="112%"
            filterUnits="objectBoundingBox"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.011 0.020"
              numOctaves="3"
              seed="7"
              result="noise"
            >
              <animate
                attributeName="baseFrequency"
                values="0.011 0.020;0.014 0.024;0.011 0.020"
                dur="18s"
                calcMode="linear"
                repeatCount="indefinite"
              />
            </feTurbulence>
            <feOffset in="noise" dx="0" dy="0" result="shiftedNoise">
              <animate
                attributeName="dx"
                values="-8;8;-8"
                dur="16s"
                repeatCount="indefinite"
              />
              <animate
                attributeName="dy"
                values="-4;4;-4"
                dur="20s"
                repeatCount="indefinite"
              />
            </feOffset>
            {/* Fine secondary layer creating small random water ripples over the slow swell */}
            <feTurbulence
              type="turbulence"
              baseFrequency="0.055 0.075"
              numOctaves="2"
              seed="23"
              result="ripples"
            >
              <animate
                attributeName="seed"
                values="23;29;37;41;23"
                dur="11s"
                calcMode="discrete"
                repeatCount="indefinite"
              />
              <animate
                attributeName="baseFrequency"
                values="0.055 0.075;0.068 0.088;0.052 0.070;0.055 0.075"
                dur="13s"
                repeatCount="indefinite"
              />
            </feTurbulence>
            <feGaussianBlur in="ripples" stdDeviation="1.4" result="softRipples" />
            <feGaussianBlur in="shiftedNoise" stdDeviation="1.8" result="softNoise" />
            <feBlend in="softNoise" in2="softRipples" mode="overlay" result="combinedNoise" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="combinedNoise"
              scale="56"
              xChannelSelector="R"
              yChannelSelector="G"
              result="warped"
            />
            {/* Slow silver-tinted motion blur + soft depth-of-field falloff */}
            <feGaussianBlur in="warped" stdDeviation="4.2 1.8" />
          </filter>
        </defs>
      </svg>

      {/* Unified minimal header across small and large screens */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between border-b border-white/10 bg-[#06080e]/85 px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 sm:border-b-0 sm:bg-transparent sm:px-8 sm:pt-[max(1.5rem,env(safe-area-inset-top))] sm:pb-6">
        <button
          type="button"
          onClick={() => jumpToEntry(HERO_ID)}
          className="pointer-events-auto cursor-pointer whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.08em] text-slate-300 transition-colors hover:text-white sm:text-[11px] sm:tracking-[0.28em]"
        >
          Deepraj's Top 10 Repo 2026
        </button>

        {entries.length > 0 && !isHeroActive && (
          <span className="pointer-events-auto whitespace-nowrap font-mono text-[11px] tabular-nums text-slate-300 sm:rounded-full sm:border sm:border-white/12 sm:bg-[#06080e]/80 sm:px-3.5 sm:py-1.5">
            {counterLabel}
          </span>
        )}
      </header>

      {/* Rotating curved Arc List ribbon rail synced continuously to scroll (hidden on Home hero for open framing) */}
      <div
        className={`xl:transition-opacity xl:duration-500 motion-reduce:transition-none ${
          isHeroActive ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <ArcListRail
          ref={arcRailRef}
          items={arcItems}
          activeIndex={safeIndex}
          onSelect={jumpToEntry}
          onPrev={goPrev}
          onNext={goNext}
        />
      </div>

      {/* One showcase card per tall viewport band so Kaigan stroke transitions have full runway */}
      <main className="relative z-10 w-full">
        {error && (
          <div className="flex min-h-[100svh] items-center justify-center">
            <p className="rounded-xl border border-rose-500/30 bg-[#080c15]/90 px-5 py-4 text-sm text-rose-300">
              Failed to load archive.json: {error}
            </p>
          </div>
        )}

        {/* Home Hero section — central launch hub branching out into each archive domain */}
        {entries.length > 0 && (
          <section
            key={HERO_ID}
            data-entry-id={HERO_ID}
            className="relative min-h-[100svh] snap-center xl:min-h-[120svh]"
          >
            <div className="flex min-h-[100svh] flex-col items-center justify-center px-3 pt-[max(4.5rem,calc(env(safe-area-inset-top)+3.5rem))] pb-[max(2rem,env(safe-area-inset-bottom))] text-center sm:px-8 xl:sticky xl:top-0">
              <div className="relative flex w-full max-w-7xl flex-col items-center px-1 py-6 sm:px-8 sm:py-10">
                <h1 className="hero-title whitespace-nowrap text-[clamp(1.52rem,5.6vw,4.75rem)] leading-[1.06] font-black">
                  <span className="hero-glass-text">Deepraj</span>{' '}
                  <span className="hero-glass-accent">Archive</span>
                </h1>

                <p className="plate-copy mt-4 max-w-md text-base leading-relaxed font-medium text-teal-50 sm:mt-5 sm:max-w-xl sm:text-lg">
                  A year of Edge AI, WebGL shaders, AI/ML, and web engineering, branching out over
                  living procedural brushstrokes.
                </p>

                {stats && (
                  <div className="mt-6 inline-grid grid-cols-2 items-center divide-x divide-teal-200/20 rounded-2xl border border-teal-200/25 bg-[#041418]/75 font-mono text-teal-50 shadow-md sm:inline-flex sm:grid-cols-none sm:items-center sm:gap-x-6 sm:divide-x-0 sm:rounded-full sm:px-6 sm:py-2.5 sm:text-[13px]">
                    <div className="flex flex-col items-center gap-0.5 px-5 py-2.5 sm:flex-row sm:gap-2 sm:p-0">
                      <span className="inline-flex items-center gap-1.5 text-base font-semibold tabular-nums text-white sm:text-[13px]">
                        <GitCommitHorizontal className="h-4 w-4 text-[#14f1d9]" aria-hidden="true" />
                        {stats.commits.toLocaleString()}
                      </span>
                      <span className="text-[11px] uppercase tracking-wider text-teal-100/75 sm:text-[13px] sm:normal-case sm:tracking-normal sm:text-teal-100/80">
                        commits · {stats.year}
                      </span>
                    </div>
                    <span className="hidden h-3.5 w-px bg-teal-200/25 sm:inline-block" aria-hidden="true" />
                    <div className="flex flex-col items-center gap-0.5 px-5 py-2.5 sm:flex-row sm:gap-2 sm:p-0">
                      <span className="inline-flex items-center gap-1.5 text-base font-semibold tabular-nums text-white sm:text-[13px]">
                        <FolderGit2 className="h-4 w-4 text-[#14f1d9]" aria-hidden="true" />
                        {stats.reposCreated.toLocaleString()}
                      </span>
                      <span className="text-[11px] uppercase tracking-wider text-teal-100/75 sm:text-[13px] sm:normal-case sm:tracking-normal sm:text-teal-100/80">
                        repos created
                      </span>
                    </div>
                  </div>
                )}

                <div className="mt-7 flex flex-wrap items-center justify-center gap-3 sm:mt-8">
                  <button
                    type="button"
                    onClick={() => jumpToEntry(entries[0].id)}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-teal-200/70 bg-[#14f1d9]/20 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#14f1d9]/32"
                  >
                    Enter Archive
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <a
                    href="https://github.com/Dexter0013"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-teal-100/30 bg-[#041418]/78 px-5 text-[15px] font-medium text-white shadow-md transition-colors hover:border-teal-100/60 hover:bg-[#072229]/90"
                  >
                    GitHub
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                </div>
              </div>
            </div>
          </section>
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
              className="relative min-h-[100svh] snap-center xl:min-h-[145svh]"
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
            className="relative min-h-[100svh] snap-center xl:min-h-[145svh]"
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
                    <span
                      className="font-extrabold"
                      style={{
                        color: '#fef08a',
                        textShadow: '0 2px 14px rgba(0, 0, 0, 0.65), 0 0 24px rgba(254, 240, 138, 0.6)',
                      }}
                    >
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
                      onClick={() => jumpToEntry(HERO_ID)}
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
