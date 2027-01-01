import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

export interface ArcListItem {
  id: string;
  label: string;
  indexLabel: string;
  accentColor: string;
}

export interface ArcListRailHandle {
  setProgress: (progress: number) => void;
}

interface ArcListRailProps {
  items: ArcListItem[];
  activeIndex: number;
  onSelect: (id: string) => void;
  onPrev: () => void;
  onNext: () => void;
}

// Dramatic true circular arc geometry shared between items and guide ring
const D_RADIUS = 165;
const D_ANGLE_DEG = 24;

const M_RADIUS = 132;
const M_ANGLE_DEG = 26;

export const ArcListRail = forwardRef<ArcListRailHandle, ArcListRailProps>(
  function ArcListRail({ items, activeIndex, onSelect, onPrev, onNext }, ref) {
    const desktopItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const mobileItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const progressRef = useRef(activeIndex);
    const reducedMotionRef = useRef(false);

    useEffect(() => {
      reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }, []);

    const applyArc = (progress: number) => {
      progressRef.current = progress;
      const reduced = reducedMotionRef.current;
      const isDesktop = window.innerWidth >= 1280;

      if (isDesktop) {
        // Desktop (xl+): "(" semicircle rotating tangentially beside the card
        desktopItemRefs.current.forEach((el, i) => {
          if (!el) return;
          const offset = i - progress;
          const dist = Math.abs(offset);

          if (dist > 3.25) {
            el.style.opacity = '0';
            el.style.visibility = 'hidden';
            el.style.pointerEvents = 'none';
            return;
          }

          const rad = offset * ((D_ANGLE_DEG * Math.PI) / 180);
          const x = (1 - Math.cos(rad)) * D_RADIUS;
          const y = Math.sin(rad) * D_RADIUS;
          const rot = -offset * 22;
          const scale = Math.max(0.68, 1 - dist * 0.11);
          const opacity = Math.max(0, 1 - dist * 0.29);
          const blur = reduced ? 0 : Math.min(2, Math.max(0, (dist - 0.7) * 0.8));

          el.style.visibility = 'visible';
          el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
          el.style.opacity = opacity.toFixed(3);
          el.style.filter = blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : 'none';
          el.style.pointerEvents = opacity > 0.15 ? 'auto' : 'none';
        });
      } else {
        // Mobile / Tablet (< xl): pure GPU translate3d (no calc(), no filter, no wasted desktop loop)
        mobileItemRefs.current.forEach((el, i) => {
          if (!el) return;
          const offset = i - progress;
          const dist = Math.abs(offset);

          if (dist > 2.25) {
            el.style.opacity = '0';
            el.style.visibility = 'hidden';
            el.style.pointerEvents = 'none';
            return;
          }

          const rad = offset * ((M_ANGLE_DEG * Math.PI) / 180);
          const x = Math.sin(rad) * M_RADIUS;
          const y = (1 - Math.cos(rad)) * M_RADIUS;
          const rot = offset * 24;
          const scale = Math.max(0.72, 1 - dist * 0.12);
          const opacity = Math.max(0, 1 - dist * 0.36);

          el.style.visibility = 'visible';
          el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
          el.style.opacity = opacity.toFixed(3);
          el.style.pointerEvents = opacity > 0.15 ? 'auto' : 'none';
        });
      }
    };

    useImperativeHandle(ref, () => ({
      setProgress(progress: number) {
        applyArc(progress);
      },
    }));

    useEffect(() => {
      applyArc(progressRef.current);
    }, [items.length, activeIndex]);

    useEffect(() => {
      const onResize = () => applyArc(progressRef.current);
      window.addEventListener('resize', onResize, { passive: true });
      return () => window.removeEventListener('resize', onResize);
    }, []);

    if (items.length === 0) return null;

    const handleItemClick = (index: number) => {
      const targetIndex =
        index === activeIndex ? (activeIndex + 1) % items.length : index;
      const target = items[targetIndex];
      if (target) onSelect(target.id);
    };

    return (
      <>
        {/* Desktop (xl+, >= 1280px): True semicircle rotating wheel along the right side of the card */}
        <nav
          aria-label="Archive domains carousel"
          className="pointer-events-none fixed top-1/2 left-[min(calc(100%-210px),calc(50%+520px))] z-20 hidden h-[380px] w-52 -translate-y-1/2 xl:block"
        >
          {/* Exact D_RADIUS semicircle guide ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -left-3 -translate-y-1/2 rounded-full border border-white/15"
            style={{
              width: D_RADIUS * 2,
              height: D_RADIUS * 2,
              maskImage: 'linear-gradient(to right, black 18%, transparent 56%)',
              WebkitMaskImage: 'linear-gradient(to right, black 18%, transparent 56%)',
            }}
          />

          {/* Rotary dial arrows tucked right inside the semicircle hub */}
          <div className="pointer-events-auto absolute top-1/2 left-[104px] z-10 flex -translate-y-1/2 flex-col items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous project"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/18 bg-[#06080e]/80 text-slate-200 transition-colors hover:border-white/45 hover:bg-white/10 hover:text-white"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next project"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/18 bg-[#06080e]/80 text-slate-200 transition-colors hover:border-white/45 hover:bg-white/10 hover:text-white"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>

          <div className="relative h-full w-full">
            {items.map((item, i) => {
              const isActive = i === activeIndex;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    desktopItemRefs.current[i] = el;
                  }}
                  type="button"
                  aria-label={
                    isActive
                      ? `${item.label} (click for next)`
                      : `Jump to ${item.indexLabel}: ${item.label}`
                  }
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => handleItemClick(i)}
                  className="font-display absolute top-1/2 left-0 origin-left cursor-pointer whitespace-nowrap text-left text-lg font-semibold tracking-tight will-change-transform"
                  style={{
                    translate: '0 -50%',
                    color: isActive ? '#ffffff' : 'rgba(226, 232, 240, 0.52)',
                    textShadow: isActive ? `0 0 28px ${item.accentColor}88` : 'none',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Mobile / Tablet (< xl, < 1280px): True semicircle rotating arch below the card (zero overlap on 1024px tablets) */}
        <nav
          aria-label="Archive domains carousel"
          className="pointer-events-none fixed inset-x-0 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-20 flex h-24 items-start justify-center xl:hidden"
        >
          {/* Exact M_RADIUS semicircle guide ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 rounded-full border border-white/15"
            style={{
              width: M_RADIUS * 2,
              height: M_RADIUS * 2,
              maskImage: 'linear-gradient(to bottom, black 14%, transparent 40%)',
              WebkitMaskImage: 'linear-gradient(to bottom, black 14%, transparent 40%)',
            }}
          />

          {/* Compact dial arrows tucked inside the lower semicircle arch */}
          <div className="pointer-events-auto absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-3">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous project"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/18 bg-[#06080e]/85 text-slate-200 transition-colors hover:border-white/45 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next project"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/18 bg-[#06080e]/85 text-slate-200 transition-colors hover:border-white/45 hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="relative h-full w-full max-w-xs">
            {items.map((item, i) => {
              const isActive = i === activeIndex;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    mobileItemRefs.current[i] = el;
                  }}
                  type="button"
                  aria-label={
                    isActive
                      ? `${item.label} (tap for next)`
                      : `Jump to ${item.indexLabel}: ${item.label}`
                  }
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => handleItemClick(i)}
                  className="font-display absolute top-2.5 left-1/2 origin-center cursor-pointer whitespace-nowrap text-xs font-semibold tracking-tight will-change-transform"
                  style={{
                    translate: '-50% 0',
                    color: isActive ? '#ffffff' : 'rgba(226, 232, 240, 0.52)',
                    textShadow: isActive ? `0 0 22px ${item.accentColor}88` : 'none',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      </>
    );
  },
);
