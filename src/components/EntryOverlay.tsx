import React from 'react';
import { Camera, Eye, Mic, Sparkles, Volume2 } from 'lucide-react';

interface EntryOverlayProps {
  onEnter: () => void;
  isLoading: boolean;
}

export const EntryOverlay: React.FC<EntryOverlayProps> = ({ onEnter, isLoading }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050508]/95 backdrop-blur-xl select-none overflow-y-auto">
      {/* Background ambient lighting */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-950/40 via-indigo-950/20 to-transparent pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center max-w-xl w-full text-center py-8">
        {/* Subtitle Badge */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-wider uppercase bg-white/5 border border-white/10 text-purple-400 mb-4 shadow-[0_0_15px_rgba(168,85,247,0.25)]">
          <Sparkles className="w-3.5 h-3.5 animate-spin text-purple-300" />
          <span>Interactive AR Experience</span>
        </div>

        {/* Japanese Title */}
        <h1 className="text-5xl sm:text-7xl font-black font-serif tracking-tight bg-gradient-to-b from-white via-neutral-100 to-neutral-400 bg-clip-text text-transparent mb-2">
          領域展開
        </h1>

        {/* English Title */}
        <h2 className="text-xl sm:text-2xl font-bold tracking-[0.25em] text-neutral-300 font-sans uppercase mb-4">
          RYŌIKI TENKAI AR
        </h2>

        {/* Pitch / Summary */}
        <p className="text-sm sm:text-base text-neutral-400 font-normal leading-relaxed max-w-md mb-6">
          High-performance Jujutsu Kaisen Domain Expansion AR featuring all 13 canonical Domains, neural hand-sign recognition, procedural audio synthesis, and hands-free voice chanting.
        </p>

        {/* Quick Guide Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-md text-left mb-8">
          <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-start gap-3">
            <div className="p-2 rounded-xl bg-purple-950/50 border border-purple-800/50 text-purple-300 shrink-0">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-white uppercase font-sans">Hand Signs</h3>
              <p className="text-[11px] text-neutral-400 leading-normal mt-0.5">
                Hold canonical mudras to fill your Expansion Charge ring (or use keyboard hotkeys 1–9, Q, W, E, R).
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-start gap-3">
            <div className="p-2 rounded-xl bg-cyan-950/50 border border-cyan-800/50 text-cyan-300 shrink-0">
              <Mic className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-white uppercase font-sans">Voice Chanting</h3>
              <p className="text-[11px] text-neutral-400 leading-normal mt-0.5">
                Chant &ldquo;Domain Expansion: Unlimited Void&rdquo; or say character names for zero-touch casting.
              </p>
            </div>
          </div>
        </div>

        {/* Simulation Mode notice */}
        <div className="flex items-center gap-2 text-[11px] text-neutral-400 mb-8 bg-black/40 px-3 py-1.5 rounded-full border border-white/5">
          <Camera className="w-3.5 h-3.5 text-neutral-400" />
          <span>Webcam optional — Simulation Mode runs fully without camera</span>
        </div>

        {/* Enter Button */}
        <button
          type="button"
          disabled={isLoading}
          onClick={onEnter}
          className="relative group px-8 py-4 rounded-2xl font-bold font-sans text-sm tracking-wider uppercase bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-500 text-white shadow-[0_0_30px_rgba(99,102,241,0.5)] hover:shadow-[0_0_45px_rgba(168,85,247,0.7)] transition-all transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            {isLoading ? (
              <>
                <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                <span>Entering Realm...</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-purple-200" />
                <span>ENTER CURSED REALM</span>
              </>
            )}
          </div>
        </button>

        {/* Disclaimer */}
        <p className="text-[10px] text-neutral-600 mt-4">
          Audio synthesizer will unlock upon entry. Best experienced with headphones.
        </p>
      </div>
    </div>
  );
};

export default EntryOverlay;
