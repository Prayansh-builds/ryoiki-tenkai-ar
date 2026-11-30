import React, { useEffect, useRef, useState } from 'react';
import { DOMAIN_METADATA, DomainId } from '../types/domain';

interface DomainBannerProps {
  activeDomain: DomainId;
  isClashActive?: boolean;
  clashDomainLeft?: DomainId;
  clashDomainRight?: DomainId;
  onDispel?: () => void;
}

/**
 * Animated Domain announcement banner.
 * - Single-domain mode: staggered kanji → name → character reveal on each new activation.
 * - Clash mode: compact VS badge with both domain kanji.
 * - Dispel button always present.
 */
export const DomainBanner: React.FC<DomainBannerProps> = ({
  activeDomain,
  isClashActive = false,
  clashDomainLeft = 'UNLIMITED_VOID',
  clashDomainRight = 'MALEVOLENT_SHRINE',
  onDispel,
}) => {
  // Animate-in state: driven by activeDomain changes
  const [visible, setVisible] = useState(false);
  const [animKey, setAnimKey] = useState(0);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    // Clear any pending hide timer
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }

    if (activeDomain !== 'NONE' || isClashActive) {
      setVisible(true);
      setAnimKey((k) => k + 1);
    } else {
      // Fade out before hiding
      hideTimerRef.current = window.setTimeout(() => {
        setVisible(false);
      }, 350);
    }

    return () => {
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    };
  }, [activeDomain, isClashActive]);

  if (!visible && activeDomain === 'NONE' && !isClashActive) {
    return null;
  }

  // ── CLASH MODE ──────────────────────────────────────────────────────────
  if (isClashActive) {
    const metaL = DOMAIN_METADATA[clashDomainLeft] ?? DOMAIN_METADATA.UNLIMITED_VOID;
    const metaR = DOMAIN_METADATA[clashDomainRight] ?? DOMAIN_METADATA.MALEVOLENT_SHRINE;

    return (
      <aside
        key={`clash-${animKey}`}
        aria-label="Domain Clash Status"
        aria-live="polite"
        className="fixed top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-black/85 backdrop-blur-md border border-purple-500/50 shadow-[0_0_30px_rgba(168,85,247,0.35)] select-none"
        style={{ animation: 'domainSweepIn 0.25s cubic-bezier(0.16,1,0.3,1) both' }}
      >
        {/* Left Domain */}
        <div className="flex items-center gap-2">
          <span className="font-serif font-black text-sm" style={{ color: metaL.accentColor }}>
            {metaL.kanji}
          </span>
          <span className="text-xs font-bold text-white uppercase hidden sm:inline">{metaL.character}</span>
        </div>

        {/* VS Badge */}
        <span className="text-xs font-mono font-bold text-yellow-400 bg-yellow-950/60 px-2 py-0.5 rounded border border-yellow-500/40 animate-pulse shrink-0">
          VS
        </span>

        {/* Right Domain */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-white uppercase hidden sm:inline">{metaR.character}</span>
          <span className="font-serif font-black text-sm" style={{ color: metaR.accentColor }}>
            {metaR.kanji}
          </span>
        </div>

        {onDispel && (
          <button
            type="button"
            onClick={onDispel}
            aria-label="Dispel Domain Clash"
            className="ml-2 text-[10px] font-mono text-neutral-400 hover:text-white px-1.5 py-0.5 rounded bg-white/5 border border-white/10 hover:bg-white/10 transition-colors focus-visible:ring-1 focus-visible:ring-white/50 focus-visible:outline-none"
          >
            Dispel
          </button>
        )}
      </aside>
    );
  }

  // ── SINGLE DOMAIN MODE ──────────────────────────────────────────────────
  if (activeDomain === 'NONE') return null;

  const meta = DOMAIN_METADATA[activeDomain];

  return (
    <aside
      key={`domain-${activeDomain}-${animKey}`}
      aria-label={`Active Domain: ${meta.name}`}
      aria-live="assertive"
      className="fixed top-4 left-4 z-30 flex items-center gap-3.5 px-4 py-2.5 rounded-2xl bg-black/85 backdrop-blur-md border border-white/10 shadow-2xl select-none max-w-[calc(100vw-5rem)]"
      style={{ animation: 'domainSweepIn 0.3s cubic-bezier(0.16,1,0.3,1) both' }}
    >
      {/* Pulsing accent dot */}
      <div
        className="w-2.5 h-2.5 rounded-full shrink-0"
        style={{
          backgroundColor: meta.accentColor,
          animation: 'accentPing 1.2s ease-in-out infinite',
          boxShadow: `0 0 8px ${meta.accentColor}`,
        }}
        aria-hidden="true"
      />

      {/* Text stack with staggered reveal */}
      <div className="flex flex-col overflow-hidden">
        {/* Row 1: Kanji + name */}
        <div
          className="flex items-baseline gap-2 flex-wrap"
          style={{ animation: 'slideInLeft 0.35s 0.05s cubic-bezier(0.16,1,0.3,1) both' }}
        >
          <span
            className="font-serif font-black text-base text-white tracking-wide"
            aria-label={`Kanji: ${meta.kanji}`}
          >
            {meta.kanji}
          </span>
          <span className="text-xs font-bold text-neutral-200 truncate max-w-[180px]">
            {meta.name}
          </span>
        </div>

        {/* Row 2: Character badge + gesture hint */}
        <div
          className="flex items-center gap-2 mt-0.5"
          style={{ animation: 'slideInLeft 0.35s 0.12s cubic-bezier(0.16,1,0.3,1) both' }}
        >
          <span
            className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded border shrink-0"
            style={{
              color: meta.accentColor,
              borderColor: `${meta.accentColor}55`,
              backgroundColor: `${meta.accentColor}18`,
            }}
          >
            {meta.character}
          </span>
          <p className="text-[11px] text-neutral-400 font-sans truncate">
            {meta.gestureHint}
          </p>
        </div>
      </div>

      {/* Dispel button */}
      {onDispel && (
        <button
          type="button"
          onClick={onDispel}
          aria-label="Dispel active domain"
          className="ml-auto text-[10px] font-mono text-neutral-400 hover:text-white px-2 py-1 rounded bg-white/5 border border-white/10 hover:bg-white/10 shrink-0 transition-colors focus-visible:ring-1 focus-visible:ring-white/50 focus-visible:outline-none"
          title="Dispel active domain [0]"
        >
          Dispel
        </button>
      )}
    </aside>
  );
};

export default DomainBanner;
