import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  Layers,
  Mic,
  MicOff,
  SlidersHorizontal,
  Swords,
  XCircle,
  Zap,
} from 'lucide-react';
import { DOMAIN_METADATA, EngineSnapshot } from '../types/domain';

interface DebugHudProps {
  snapshot: EngineSnapshot;
  onToggleInvertMask: () => void;
  onToggleVoice?: () => void;
  onTriggerClash?: () => void;
  className?: string;
}

export const DebugHud: React.FC<DebugHudProps> = ({
  snapshot,
  onToggleInvertMask,
  onToggleVoice,
  onTriggerClash,
  className = '',
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  const topMatch = snapshot.latestMatches.length > 0 ? snapshot.latestMatches[0] : null;
  const isCharging = snapshot.chargingDomain !== 'NONE';
  const targetDomain = isCharging ? snapshot.chargingDomain : (topMatch?.domainId || 'NONE');
  const domainMeta = DOMAIN_METADATA[targetDomain] || DOMAIN_METADATA.NONE;

  const getFpsColor = (fps: number) => {
    if (fps >= 50) return 'text-emerald-400 bg-emerald-950/40 border-emerald-500/30';
    if (fps >= 30) return 'text-amber-400 bg-amber-950/40 border-amber-500/30';
    return 'text-rose-400 bg-rose-950/40 border-rose-500/30';
  };

  return (
    <aside
      className={`fixed top-4 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] select-none backdrop-blur-md bg-black/85 border border-white/10 rounded-2xl shadow-2xl transition-all duration-200 overflow-hidden text-xs font-mono text-neutral-200 ${className}`}
      aria-label="Vision Debug HUD"
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 bg-white/[0.02]">
        <div className="flex items-center gap-2">
          <div
            className={`w-2 h-2 rounded-full ${
              snapshot.cameraReady ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
            }`}
          />
          <span className="font-semibold tracking-wider text-neutral-300 font-sans uppercase text-[11px]">
            Domain Engine HUD
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* FPS Badge */}
          <span
            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${getFpsColor(
              snapshot.fps
            )}`}
          >
            {Math.round(snapshot.fps)} FPS
          </span>

          {/* Collapse Toggle */}
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="p-1 rounded-md text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            title={isCollapsed ? 'Expand HUD' : 'Collapse HUD'}
          >
            {isCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div className="p-3.5 space-y-3.5">
          {/* Domain Clash Active Alert Banner */}
          {snapshot.isClashActive && (
            <div className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/60 to-rose-950/60 border border-purple-500/50 animate-pulse">
              <div className="flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5 text-xs font-bold text-white uppercase font-sans">
                  <Swords className="w-3.5 h-3.5 text-yellow-400" />
                  <span>Domain Clash!</span>
                </span>
                <span className="text-[10px] font-mono text-purple-300">
                  {Math.round((1 - snapshot.clashRatio) * 100)}% / {Math.round(snapshot.clashRatio * 100)}%
                </span>
              </div>
              <div className="text-[10px] text-neutral-300 flex justify-between font-serif">
                <span className="text-cyan-400">
                  {DOMAIN_METADATA[snapshot.clashDomainLeft || 'UNLIMITED_VOID'].kanji}
                </span>
                <span className="text-rose-400">
                  {DOMAIN_METADATA[snapshot.clashDomainRight || 'MALEVOLENT_SHRINE'].kanji}
                </span>
              </div>
            </div>
          )}

          {/* Active / Charging Domain Card */}
          <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] uppercase tracking-wider text-neutral-400">
                {snapshot.activeDomain !== 'NONE' ? 'Active Territory' : 'Sign Target'}
              </span>
              <span
                className="font-serif font-bold text-xs"
                style={{ color: domainMeta.accentColor }}
              >
                {domainMeta.kanji}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-sans font-bold text-sm tracking-wide text-white truncate max-w-[180px]">
                {domainMeta.name}
              </span>
              <span className="text-[10px] text-neutral-400">
                {topMatch ? `${Math.round(topMatch.confidence * 100)}% Match` : 'No Signal'}
              </span>
            </div>

            {/* SVG Arc Domain Charge Ring */}
            <div className="mt-3 flex items-center gap-3">
              {/* Ring */}
              <div className="relative shrink-0">
                <svg width="64" height="64" viewBox="0 0 64 64" aria-label={`Expansion charge ${Math.round(snapshot.chargeProgress * 100)}%`}>
                  {/* Background track */}
                  <circle
                    cx="32" cy="32" r="26"
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="6"
                  />
                  {/* Charged arc — strokeDasharray driven by chargeProgress */}
                  <circle
                    cx="32" cy="32" r="26"
                    fill="none"
                    stroke="url(#chargeGrad)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${Math.min(1, snapshot.chargeProgress) * 163.4} 163.4`}
                    strokeDashoffset="40.85"
                    style={{ transition: 'stroke-dasharray 80ms ease-out' }}
                  />
                  <defs>
                    <linearGradient id="chargeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#a855f7" />
                      <stop offset="50%" stopColor="#6366f1" />
                      <stop offset="100%" stopColor="#38bdf8" />
                    </linearGradient>
                  </defs>
                </svg>
                {/* Percentage label centered in ring */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-[11px] font-bold text-white tabular-nums">
                    {Math.round(snapshot.chargeProgress * 100)}
                    <span className="text-[8px] text-neutral-400">%</span>
                  </span>
                </div>
              </div>
              {/* Label column */}
              <div className="flex flex-col gap-0.5">
                <span className="flex items-center gap-1 text-[10px] text-neutral-400">
                  <Zap className="w-3 h-3 text-purple-400" />
                  <span>Expansion Charge</span>
                </span>
                <span className="text-[10px] font-mono text-neutral-500">
                  {snapshot.chargingDomain !== 'NONE'
                    ? `Charging: ${DOMAIN_METADATA[snapshot.chargingDomain]?.name ?? snapshot.chargingDomain}`
                    : snapshot.activeDomain !== 'NONE'
                    ? `Active: ${DOMAIN_METADATA[snapshot.activeDomain]?.name ?? ''}`
                    : 'Standby'}
                </span>
                {snapshot.chargeProgress >= 0.98 && (
                  <span className="text-[10px] font-bold text-cyan-300 animate-pulse">⚡ DOMAIN READY!</span>
                )}
              </div>
            </div>
          </div>

          {/* Live Criteria Checklist */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-400 font-sans">
              <span className="flex items-center gap-1">
                <Activity className="w-3 h-3 text-neutral-400" />
                <span>Sign Criteria Checklist</span>
              </span>
              {topMatch && (
                <span className="text-neutral-500">
                  {topMatch.criteria.filter((c) => c.passed).length}/{topMatch.criteria.length} passed
                </span>
              )}
            </div>

            {topMatch && topMatch.criteria.length > 0 ? (
              <ul className="space-y-1 bg-black/40 rounded-xl p-2 border border-white/5">
                {topMatch.criteria.map((criterion, index) => (
                  <li
                    key={`${criterion.label}-${index}`}
                    className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-[11px] transition-colors ${
                      criterion.passed
                        ? 'bg-emerald-950/20 text-emerald-300'
                        : 'bg-rose-950/20 text-rose-300/80'
                    }`}
                  >
                    <span className="truncate pr-1">{criterion.label}</span>
                    {criterion.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-3 text-center rounded-xl bg-white/[0.02] border border-white/5 text-neutral-500 text-[11px]">
                Raise hands to detect Mudra sign
              </div>
            )}
          </div>

          {/* Voice Command & Transcript Status */}
          <div className="p-2 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] text-neutral-300">
                {snapshot.voiceEnabled ? (
                  <Mic className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                ) : (
                  <MicOff className="w-3.5 h-3.5 text-neutral-500" />
                )}
                <span>Voice Commands</span>
              </span>
              <button
                type="button"
                onClick={onToggleVoice}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                  snapshot.voiceEnabled
                    ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/40'
                    : 'bg-white/5 text-neutral-400 border-white/10 hover:text-white'
                }`}
              >
                {snapshot.voiceEnabled ? 'ACTIVE' : 'START MIC'}
              </button>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-white/5">
              <span className="flex items-center gap-1.5 text-[11px] text-neutral-300">
                <Swords className="w-3.5 h-3.5 text-yellow-400" />
                <span>Domain Clash</span>
              </span>
              <button
                type="button"
                onClick={onTriggerClash}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                  snapshot.isClashActive
                    ? 'bg-yellow-950/40 text-yellow-300 border-yellow-500/40'
                    : 'bg-white/5 text-neutral-400 border-white/10 hover:text-white'
                }`}
              >
                {snapshot.isClashActive ? 'CLASHING' : 'TEST CLASH'}
              </button>
            </div>

            {snapshot.isChantPrimed && (
              <div className="text-[10px] text-purple-300 font-semibold px-2 py-1 rounded bg-purple-950/40 border border-purple-500/40 animate-pulse text-center">
                ✨ Chant Primed! Speak Domain Name...
              </div>
            )}

            {snapshot.lastTranscript && (
              <div className="text-[10px] text-neutral-400 truncate font-mono bg-black/40 px-2 py-0.5 rounded">
                &ldquo;{snapshot.lastTranscript}&rdquo;
              </div>
            )}
          </div>

          {/* Controls & Modifiers */}
          <div className="pt-2 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="invert-mask-toggle"
                className="flex items-center gap-1.5 cursor-pointer text-[11px] text-neutral-300 hover:text-white"
              >
                <Layers className="w-3.5 h-3.5 text-purple-400" />
                <span>Invert Segmentation Mask</span>
              </label>
              <button
                id="invert-mask-toggle"
                type="button"
                onClick={onToggleInvertMask}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  snapshot.invertMask ? 'bg-purple-600' : 'bg-neutral-700'
                }`}
                aria-pressed={snapshot.invertMask}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                    snapshot.invertMask ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Quick Engine Telemetry */}
            <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px] text-neutral-400">
              <div className="flex items-center gap-1 px-2 py-1 rounded bg-white/[0.02] border border-white/5">
                <SlidersHorizontal className="w-3 h-3 text-neutral-400" />
                <span className="truncate">
                  {snapshot.simulationMode ? 'Sim Mode' : 'Live Camera'}
                </span>
              </div>
              <div className="flex items-center gap-1 px-2 py-1 rounded bg-white/[0.02] border border-white/5">
                <Flame
                  className={`w-3 h-3 ${
                    snapshot.isBlackFlash ? 'text-rose-500 animate-pulse' : 'text-neutral-500'
                  }`}
                />
                <span className="truncate">
                  {snapshot.isBlackFlash ? 'Black Flash!' : 'Standard CE'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};

export default DebugHud;
