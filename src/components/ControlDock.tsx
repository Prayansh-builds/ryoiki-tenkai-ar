import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Grid,
  Hand,
  Mic,
  MicOff,
  Sliders,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Wand2,
  Zap,
} from 'lucide-react';
import { CinematicQuality, DOMAIN_METADATA, DomainId, GestureMatch } from '../types/domain';

const ALL_CANONICAL_DOMAINS: DomainId[] = [
  'UNLIMITED_VOID',
  'MALEVOLENT_SHRINE',
  'CHIMERA_SHADOW',
  'IDLE_DEATH_GAMBLE',
  'COFFIN_IRON_MOUNTAIN',
  'SELF_EMBODIMENT_PERFECTION',
  'WOMB_PROFUSION',
  'AUTHENTIC_MUTUAL_LOVE',
  'DEADLY_SENTENCING',
  'HORIZON_CAPTIVATING_SKANDHA',
  'TIME_CELL_MOON_PALACE',
  'THREEFOLD_AFFLICTION',
  'SOUL_SANCTUARY',
];

interface ControlDockProps {
  activeDomain: DomainId;
  onSelectDomain: (domain: DomainId) => void;
  onTriggerBlackFlash: () => void;
  onTriggerClash: () => void;
  onExportManga: () => void;
  onOpenCustomSignModal: () => void;
  onToggleDebugHud: () => void;
  showDebugHud: boolean;
  onToggleMute: () => void;
  isMuted: boolean;
  onToggleVoice: () => void;
  voiceEnabled: boolean;
  voiceSupported: boolean;
  isChantPrimed: boolean;
  lastTranscript: string;
  isClashActive: boolean;
  cinematicQuality: CinematicQuality;
  onToggleCinematicQuality: () => void;
  faceMorphEnabled: boolean;
  onToggleFaceMorph: () => void;
  gojoBlindfoldEnabled: boolean;
  onToggleGojoBlindfold: () => void;
  latestMatches: GestureMatch[];
  chargeProgress: number;
  chargingDomain: DomainId;
}

export const ControlDock: React.FC<ControlDockProps> = ({
  activeDomain,
  onSelectDomain,
  onTriggerBlackFlash,
  onTriggerClash,
  onExportManga,
  onOpenCustomSignModal,
  onToggleDebugHud,
  showDebugHud,
  onToggleMute,
  isMuted,
  onToggleVoice,
  voiceEnabled,
  voiceSupported,
  isChantPrimed,
  lastTranscript,
  isClashActive,
  cinematicQuality,
  onToggleCinematicQuality,
  faceMorphEnabled,
  onToggleFaceMorph,
  gojoBlindfoldEnabled,
  onToggleGojoBlindfold,
  latestMatches,
  chargeProgress,
  chargingDomain,
}) => {
  const [isGridOpen, setIsGridOpen] = useState(false);
  const [isDimmed, setIsDimmed] = useState(false);
  const dimTimerRef = useRef<number | null>(null);

  // Auto-dimming behavior after 3.5s of mouse inactivity
  useEffect(() => {
    const resetDim = () => {
      setIsDimmed(false);
      if (dimTimerRef.current !== null) {
        window.clearTimeout(dimTimerRef.current);
      }
      dimTimerRef.current = window.setTimeout(() => {
        if (!isGridOpen) {
          setIsDimmed(true);
        }
      }, 3500);
    };

    window.addEventListener('mousemove', resetDim);
    window.addEventListener('touchstart', resetDim);
    resetDim();

    return () => {
      window.removeEventListener('mousemove', resetDim);
      window.removeEventListener('touchstart', resetDim);
      if (dimTimerRef.current !== null) {
        window.clearTimeout(dimTimerRef.current);
      }
    };
  }, [isGridOpen]);

  const activeMeta = DOMAIN_METADATA[activeDomain];
  const topMatch = latestMatches.length > 0 ? latestMatches[0] : null;
  const topMatchMeta = topMatch ? DOMAIN_METADATA[topMatch.domainId] : null;
  const isChargingTop = Boolean(topMatch && chargingDomain === topMatch.domainId && chargeProgress > 0);
  const topMatchPct = topMatch
    ? isChargingTop
      ? Math.round(chargeProgress * 100)
      : Math.round(topMatch.confidence * 100)
    : 0;

  return (
    <div
      className={`fixed bottom-0 left-0 right-0 z-40 flex flex-col items-center transition-opacity duration-300 select-none ${
        isDimmed && !isGridOpen ? 'opacity-35 hover:opacity-100' : 'opacity-100'
      }`}
      style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
    >
      {/* Floating Live Hand-Sign Match Hint Badge above Dock */}
      {topMatch && topMatchMeta && (
        <div className="mb-2 px-3 py-1 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-[11px] font-mono text-neutral-200 shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${isChargingTop ? 'animate-ping' : ''}`}
            style={{ backgroundColor: topMatchMeta.accentColor }}
          />
          <span className="font-sans font-semibold text-white truncate max-w-[190px]">
            {topMatchMeta.name}
          </span>
          <span
            className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/10"
            style={{ color: topMatchMeta.accentColor }}
          >
            {isChargingTop ? `Charge ${topMatchPct}%` : `${topMatchPct}%`}
          </span>
        </div>
      )}

      {/* Floating Live Transcript Pill above Dock */}
      {lastTranscript && (
        <div className="mb-2 px-3 py-1 rounded-full bg-black/80 backdrop-blur-md border border-white/10 text-[11px] font-mono text-neutral-300 shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <div
            className={`w-2 h-2 rounded-full ${
              isChantPrimed
                ? 'bg-rose-500 animate-ping'
                : voiceEnabled
                ? 'bg-emerald-400 animate-pulse'
                : 'bg-neutral-500'
            }`}
          />
          <span className="truncate max-w-[280px]">&ldquo;{lastTranscript}&rdquo;</span>
          {isChantPrimed && (
            <span className="text-[9px] font-bold uppercase text-purple-300 bg-purple-950/60 px-1.5 py-0.5 rounded border border-purple-500/40">
              Chant Primed
            </span>
          )}
        </div>
      )}

      {/* Grid Popover Listing All 13 Domains */}
      {isGridOpen && (
        <div className="mb-3 w-[92vw] max-w-2xl rounded-3xl bg-[#08080e]/95 backdrop-blur-xl border border-white/15 p-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
            <span className="font-sans font-bold text-xs uppercase tracking-wider text-neutral-300">
              Canonical Jujutsu Kaisen Domains (13)
            </span>
            <span className="text-[10px] font-mono text-neutral-500">
              Press [1-9, Q, W, E, R] or click to cast
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-[50vh] overflow-y-auto pr-1">
            {ALL_CANONICAL_DOMAINS.map((id) => {
              const meta = DOMAIN_METADATA[id];
              const isCurrent = activeDomain === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onSelectDomain(id);
                    setIsGridOpen(false);
                  }}
                  className={`flex flex-col p-2.5 rounded-2xl text-left border transition-all ${
                    isCurrent
                      ? 'shadow-lg'
                      : 'bg-white/[0.03] border-white/10 text-neutral-300 hover:bg-white/[0.08]'
                  }`}
                  style={{
                    borderColor: isCurrent ? meta.accentColor : undefined,
                    backgroundColor: isCurrent ? `${meta.accentColor}25` : undefined,
                    boxShadow: isCurrent ? `0 0 15px ${meta.accentColor}44` : undefined,
                  }}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className="font-serif font-black text-xs"
                      style={{ color: isCurrent ? meta.accentColor : '#ffffff' }}
                    >
                      {meta.kanji}
                    </span>
                    <span className="text-[9px] font-mono font-bold px-1 rounded bg-white/10 text-neutral-400 uppercase">
                      [{meta.shortcutKey}]
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-neutral-200 truncate">
                    {meta.name}
                  </span>
                  <span className="text-[10px] text-neutral-400 truncate">
                    {meta.character}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Glassmorphic Dock Container */}
      <nav
        aria-label="Main Application Controls"
        className="flex items-center gap-1.5 p-2 rounded-2xl bg-black/60 backdrop-blur-xl border border-white/10 shadow-2xl overflow-x-auto max-w-[100vw]"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {/* Domains (13) Popover Button */}
        <button
          type="button"
          onClick={() => setIsGridOpen((prev) => !prev)}
          className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold border transition-all min-h-[44px] shrink-0 ${
            isGridOpen
              ? 'bg-purple-950/60 border-purple-500 text-purple-200'
              : 'bg-white/5 border-white/10 text-neutral-300 hover:text-white hover:bg-white/10'
          }`}
          title="Open All 13 Domains Popover"
        >
          <Grid className="w-3.5 h-3.5 text-purple-400" />
          <span className="font-sans">Domains (13)</span>
          <ChevronUp className={`w-3 h-3 transition-transform ${isGridOpen ? 'rotate-180' : ''}`} />
        </button>

        {/* Active Domain Quick Pill (if active) */}
        {activeDomain !== 'NONE' && (
          <div
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold"
            style={{
              borderColor: activeMeta.accentColor,
              backgroundColor: `${activeMeta.accentColor}18`,
              color: activeMeta.accentColor,
            }}
          >
            <span className="font-serif">{activeMeta.kanji}</span>
            <span className="text-[11px] text-neutral-200 truncate max-w-[100px]">
              {activeMeta.character}
            </span>
          </div>
        )}

        <div className="h-5 w-px bg-white/15 mx-0.5 shrink-0" />

        {/* Voice Command Button – hidden on iOS Safari where SpeechRecognition is unsupported */}
        {voiceSupported && (
          <button
            type="button"
            onClick={onToggleVoice}
            className={`relative flex items-center gap-1 px-2.5 py-2.5 rounded-xl text-xs font-semibold border transition-all min-h-[44px] shrink-0 ${
              voiceEnabled
                ? isChantPrimed
                  ? 'bg-rose-950/60 border-rose-500 text-rose-300 animate-pulse'
                  : 'bg-emerald-950/50 border-emerald-500 text-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.3)]'
                : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white hover:bg-white/10'
            }`}
            title="Toggle Hands-Free Voice Commands [V]"
          >
            {voiceEnabled ? (
              <Mic className={`w-3.5 h-3.5 ${isChantPrimed ? 'text-rose-400' : 'text-emerald-400'}`} />
            ) : (
              <MicOff className="w-3.5 h-3.5" />
            )}
            <span className="hidden md:inline">Voice</span>
          </button>
        )}

        {/* Black Flash Trigger Button */}
        <button
          type="button"
          onClick={onTriggerBlackFlash}
          className="flex items-center gap-1 px-2.5 py-2.5 rounded-xl text-xs font-semibold bg-rose-950/40 border border-rose-800/60 text-rose-300 hover:bg-rose-900/40 transition-colors min-h-[44px] shrink-0"
          title="Trigger Black Flash [B]"
        >
          <Zap className="w-3.5 h-3.5 text-rose-400" />
          <span className="hidden md:inline">Black Flash</span>
        </button>

        {/* Domain Clash Button */}
        <button
          type="button"
          onClick={onTriggerClash}
          className={`flex items-center gap-1 px-2.5 py-2.5 rounded-xl text-xs font-semibold border transition-all min-h-[44px] shrink-0 ${
            isClashActive
              ? 'bg-yellow-950/60 border-yellow-500 text-yellow-300 animate-pulse'
              : 'bg-white/5 border-white/10 text-neutral-300 hover:text-white hover:bg-white/10'
          }`}
          title="Toggle Two-Player Domain Clash [C]"
        >
          <Swords className="w-3.5 h-3.5 text-yellow-400" />
          <span className="hidden md:inline">Clash</span>
        </button>

        {/* Manga Freeze-Frame Export Button */}
        <button
          type="button"
          onClick={onExportManga}
          className="flex items-center gap-1 px-2.5 py-2.5 rounded-xl text-xs font-semibold bg-white/5 border border-white/10 text-neutral-300 hover:text-white hover:bg-white/10 transition-colors min-h-[44px] shrink-0"
          title="Export B&W Manga Freeze-Frame PNG [M]"
        >
          <Download className="w-3.5 h-3.5 text-cyan-400" />
          <span className="hidden lg:inline">Manga</span>
        </button>

        {/* Custom Sign Recorder Button */}
        <button
          type="button"
          onClick={onOpenCustomSignModal}
          className="flex items-center gap-1 px-2.5 py-2.5 rounded-xl text-xs font-semibold bg-white/5 border border-white/10 text-neutral-300 hover:text-white hover:bg-white/10 transition-colors min-h-[44px] shrink-0"
          title="Record Custom Hand Sign"
        >
          <Hand className="w-3.5 h-3.5 text-indigo-400" />
          <span className="hidden lg:inline">Custom</span>
        </button>

        {/* Cinematic FX Quality Toggle (Ultra / Balanced) */}
        <button
          type="button"
          onClick={onToggleCinematicQuality}
          className={`flex items-center gap-1 px-2.5 py-2.5 rounded-xl text-xs font-semibold border transition-all min-h-[44px] shrink-0 ${
            cinematicQuality === 'ULTRA'
              ? 'bg-fuchsia-950/40 border-fuchsia-500/60 text-fuchsia-300 shadow-[0_0_10px_rgba(217,70,239,0.2)]'
              : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white hover:bg-white/10'
          }`}
          title={`Cinematic FX Quality: ${cinematicQuality === 'ULTRA' ? 'Ultra' : 'Balanced'}`}
        >
          <Sparkles className={`w-3.5 h-3.5 ${cinematicQuality === 'ULTRA' ? 'text-fuchsia-400' : 'text-neutral-400'}`} />
          <span className="hidden lg:inline">
            FX: {cinematicQuality === 'ULTRA' ? 'Ultra' : 'Balanced'}
          </span>
        </button>

        {/* Face Morph Toggle */}
        <button
          type="button"
          onClick={onToggleFaceMorph}
          className={`flex items-center gap-1 px-2.5 py-2.5 rounded-xl text-xs font-semibold border transition-all min-h-[44px] shrink-0 ${
            faceMorphEnabled
              ? 'bg-sky-950/40 border-sky-500/60 text-sky-300 shadow-[0_0_10px_rgba(56,189,248,0.2)]'
              : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white hover:bg-white/10'
          }`}
          title={`Face Morph: ${faceMorphEnabled ? 'ON' : 'OFF'}`}
        >
          <Eye className={`w-3.5 h-3.5 ${faceMorphEnabled ? 'text-sky-400' : 'text-neutral-400'}`} />
          <span className="hidden lg:inline">Face Morph</span>
        </button>

        {/* Gojo Blindfold Toggle (only when Unlimited Void is active) */}
        {activeDomain === 'UNLIMITED_VOID' && (
          <button
            type="button"
            onClick={onToggleGojoBlindfold}
            className={`flex items-center gap-1 px-2.5 py-2.5 rounded-xl text-xs font-semibold border transition-all min-h-[44px] shrink-0 ${
              gojoBlindfoldEnabled
                ? 'bg-slate-900/80 border-sky-400/60 text-sky-200 shadow-[0_0_10px_rgba(56,189,248,0.25)]'
                : 'bg-sky-950/40 border-cyan-400/60 text-cyan-300'
            }`}
            title={`Gojo Blindfold: ${gojoBlindfoldEnabled ? 'ON (Masked)' : 'OFF (Six Eyes)'}`}
          >
            {gojoBlindfoldEnabled ? (
              <EyeOff className="w-3.5 h-3.5 text-sky-300" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-cyan-300" />
            )}
            <span className="whitespace-nowrap">
              Blindfold: {gojoBlindfoldEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
        )}

        {/* Dispel Button */}
        <button
          type="button"
          onClick={() => onSelectDomain('NONE')}
          className="flex items-center gap-1 px-2.5 py-2.5 rounded-xl text-xs font-semibold bg-white/5 border border-white/10 text-neutral-400 hover:text-white hover:bg-white/10 transition-colors min-h-[44px] shrink-0"
          title="Dispel Active Domain [0 / Esc]"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Dispel</span>
        </button>

        <div className="h-5 w-px bg-white/15 mx-0.5 shrink-0" />

        {/* Audio Mute Toggle Button */}
        <button
          type="button"
          onClick={onToggleMute}
          className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-neutral-400 hover:text-white hover:bg-white/10 transition-colors min-h-[44px] min-w-[44px] shrink-0"
          title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
        >
          {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-neutral-300" />}
        </button>

        {/* Debug HUD Toggle */}
        <button
          type="button"
          onClick={onToggleDebugHud}
          className={`p-2.5 rounded-xl border transition-colors min-h-[44px] min-w-[44px] shrink-0 ${
            showDebugHud
              ? 'bg-purple-950/50 border-purple-500 text-purple-300'
              : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white hover:bg-white/10'
          }`}
          title="Toggle Debug HUD"
        >
          <Sliders className="w-3.5 h-3.5" />
        </button>
      </nav>
    </div>
  );
};

export default ControlDock;
