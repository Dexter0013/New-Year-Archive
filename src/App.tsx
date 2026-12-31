import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createWallStage, type WallStage } from './lib/stage';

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

const TITLE_OVERRIDES: Record<string, string> = {
  'Arcane Builder Copy': 'Arcane Builder',
  'ewaste fastapi': 'E-Waste Detection API',
};

export function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const wallRef = useRef<WallStage | null>(null);
  const [entries, setEntries] = useState<ArchiveEntry[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const wall = createWallStage(el);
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
        if (data[0]) {
          setActiveId(data[0].id);
          wallRef.current?.setAccent(data[0].accentColor);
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
    const plates = Array.from(document.querySelectorAll<HTMLElement>('[data-entry-id]'));
    if (!plates.length) return;

    let rafId = 0;
    let lastActiveId: string | null = null;

    const updateActivePlate = () => {
      rafId = 0;
      const vh = Math.max(1, window.innerHeight);
      const scrollY = window.scrollY;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      const focusLine = vh * 0.4;

      let bestPlate = plates[0];
      if (scrollY <= 8) {
        bestPlate = plates[0];
      } else if (scrollY + vh >= document.documentElement.scrollHeight - 8) {
        bestPlate = plates[plates.length - 1];
      } else {
        let bestDist = Infinity;
        for (const plate of plates) {
          const rect = plate.getBoundingClientRect();
          const centerY = rect.top + rect.height * 0.5;
          const dist = Math.abs(centerY - focusLine);
          if (dist < bestDist) {
            bestDist = dist;
            bestPlate = plate;
          }
        }
      }

      const bestRect = bestPlate.getBoundingClientRect();
      const focusY = (bestRect.top + bestRect.height * 0.5) / vh;
      wallRef.current?.setFocus(scrollY / maxScroll, undefined, focusY);

      const id = bestPlate.dataset.entryId;
      if (!id || id === lastActiveId) return;

      const match = entries.find((item) => item.id === id);
      if (match) {
        lastActiveId = match.id;
        setActiveId(match.id);
        wallRef.current?.setAccent(match.accentColor);
      }
    };

    const scheduleUpdate = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateActivePlate);
    };

    updateActivePlate();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [entries]);

  const activeIndex = entries.findIndex((e) => e.id === activeId);
  const activeEntry = activeIndex >= 0 ? entries[activeIndex] : entries[0];

  return (
    <div className="relative min-h-screen text-slate-100">
      <div ref={stageRef} className="wall-stage" aria-hidden="true" />
      <div className="wall-vignette" aria-hidden="true" />

      {activeEntry && (
        <div className="sticky top-0 z-20 border-b border-white/10 bg-slate-950/70 backdrop-blur-md sm:hidden">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-2.5 text-xs text-slate-300">
            <span>{activeEntry.domain}</span>
            <span className="tabular-nums">
              {String((activeIndex >= 0 ? activeIndex : 0) + 1).padStart(2, '0')} / {String(entries.length).padStart(2, '0')}
            </span>
          </div>
        </div>
      )}

      <main className="relative z-10 mx-auto max-w-4xl px-5 py-16">
        <header className="mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-slate-400">Archive Wall</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Selected Builds &amp; Experiments
          </h1>
        </header>

        {error && <p className="text-sm text-rose-400">Failed to load archive.json: {error}</p>}

        <ol className="space-y-8">
          {entries.map((entry, idx) => {
            const isActive = entry.id === activeId;
            const displayTitle = TITLE_OVERRIDES[entry.title] ?? entry.title;
            const plateStyle = { '--plate-accent': entry.accentColor } as CSSProperties;

            return (
              <li
                key={entry.id}
                data-entry-id={entry.id}
                style={plateStyle}
                className={`archive-plate rounded-2xl border-y border-r border-l-4 p-6 backdrop-blur-md transition-colors duration-300 motion-reduce:transition-none ${
                  isActive
                    ? 'border-y-slate-200/35 border-r-slate-200/35 border-l-[var(--plate-accent)] bg-slate-950/75'
                    : 'border-y-white/10 border-r-white/10 border-l-white/25 bg-slate-950/55'
                }`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-xl font-medium">
                    <span className="mr-3 font-mono text-xs text-slate-400">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {displayTitle}
                  </h2>
                  <span className="text-xs text-slate-400">
                    {entry.domain} · {entry.year}
                  </span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-slate-300">{entry.summary}</p>

                {entry.tags && entry.tags.length > 0 && (
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {entry.tags.map((tag, tagIdx) => (
                      <li
                        key={tag}
                        className={`rounded-full border border-white/10 px-2.5 py-0.5 text-xs text-slate-300 ${
                          tagIdx >= 4 ? 'hidden sm:inline-flex' : ''
                        }`}
                      >
                        {tag}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-5 flex items-center gap-3 text-sm">
                  {entry.url && (
                    <a
                      href={entry.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-10 items-center rounded-full border border-white/20 bg-white/10 px-4 font-medium text-white hover:bg-white/20"
                    >
                      Live
                    </a>
                  )}
                  {entry.repo && (
                    <a
                      href={entry.repo}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-10 items-center px-2 underline decoration-white/30 underline-offset-4 hover:decoration-white"
                    >
                      Repository
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </main>
    </div>
  );
}

export default App;