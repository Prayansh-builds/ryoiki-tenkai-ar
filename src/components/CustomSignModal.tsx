import React, { useState } from 'react';
import { Check, Flame, Hand, Sparkles, Trash2, X } from 'lucide-react';
import { extractWristNormalizedVector } from '../vision/gestures';
import { CustomSign, DOMAIN_METADATA, DomainId, HandLandmarks } from '../types/domain';

const CANONICAL_DOMAINS: Exclude<DomainId, 'NONE'>[] = [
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

interface CustomSignModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveSign: (sign: CustomSign) => void;
  onDeleteSign: (id: string) => void;
  savedSigns: CustomSign[];
  getCurrentHands: () => HandLandmarks[];
}

export const CustomSignModal: React.FC<CustomSignModalProps> = ({
  isOpen,
  onClose,
  onSaveSign,
  onDeleteSign,
  savedSigns,
  getCurrentHands,
}) => {
  const [name, setName] = useState('');
  const [domainTheme, setDomainTheme] = useState<Exclude<DomainId, 'NONE'>>('UNLIMITED_VOID');
  const [handCount, setHandCount] = useState<1 | 2>(1);

  const [countdown, setCountdown] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleStartRecording = () => {
    if (!name.trim()) {
      setStatusMessage('Please enter a name for your custom hand sign.');
      return;
    }

    setStatusMessage('Hold your hand sign steady in front of the camera...');
    setCountdown(2);

    let remaining = 2;
    const interval = window.setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        setCountdown(remaining);
      } else {
        window.clearInterval(interval);
        setCountdown(null);
        captureSign();
      }
    }, 1000);
  };

  const captureSign = () => {
    const liveHands = getCurrentHands();

    if (liveHands.length < handCount) {
      setStatusMessage(
        `Failed to capture: Required ${handCount} hand(s), but detected ${liveHands.length}. Please raise your hands and retry.`
      );
      return;
    }

    let vector: number[] = [];
    if (handCount === 1) {
      vector = extractWristNormalizedVector(liveHands[0]);
    } else {
      vector = [
        ...extractWristNormalizedVector(liveHands[0]),
        ...extractWristNormalizedVector(liveHands[1]),
      ];
    }

    const newSign: CustomSign = {
      id: `sign-${Date.now()}`,
      name: name.trim(),
      domainTheme,
      vector,
      handCount,
    };

    onSaveSign(newSign);
    setName('');
    setStatusMessage(`Successfully recorded and saved custom sign "${newSign.name}"!`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md select-none overflow-y-auto">
      <div className="relative w-full max-w-lg rounded-3xl bg-[#09090f] border border-white/10 shadow-2xl p-6 text-neutral-200 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-purple-950/50 border border-purple-800/40 text-purple-300">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold font-sans text-white">
                Custom Hand-Sign Recorder
              </h2>
              <p className="text-[11px] text-neutral-400">
                Teach the engine your personal mudras to trigger any Domain
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/5 border border-white/10 text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="py-4 space-y-4">
          {/* Sign Name Input */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 font-sans">
              Sign Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. My Secret Mudra"
              maxLength={28}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/10 text-white placeholder-neutral-600 text-xs focus:outline-none focus:border-purple-500 font-mono"
            />
          </div>

          {/* Domain Theme Selector */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 font-sans">
              Domain Technique to Cast
            </label>
            <select
              value={domainTheme}
              onChange={(e) => setDomainTheme(e.target.value as Exclude<DomainId, 'NONE'>)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/10 text-white text-xs focus:outline-none focus:border-purple-500 font-mono"
            >
              {CANONICAL_DOMAINS.map((id) => (
                <option key={id} value={id} className="bg-[#09090f] text-white">
                  {DOMAIN_METADATA[id].kanji} - {DOMAIN_METADATA[id].name} ({DOMAIN_METADATA[id].character})
                </option>
              ))}
            </select>
          </div>

          {/* Hand Count Selector */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 font-sans">
              Hand Configuration
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setHandCount(1)}
                className={`flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  handCount === 1
                    ? 'bg-purple-950/50 border-purple-500 text-purple-200'
                    : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span>1 Hand Sign (63 floats)</span>
              </button>

              <button
                type="button"
                onClick={() => setHandCount(2)}
                className={`flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  handCount === 2
                    ? 'bg-purple-950/50 border-purple-500 text-purple-200'
                    : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white'
                }`}
              >
                <div className="flex -space-x-1">
                  <Hand className="w-3.5 h-3.5" />
                  <Hand className="w-3.5 h-3.5" />
                </div>
                <span>2 Hands Sign (126 floats)</span>
              </button>
            </div>
          </div>

          {/* Record Button & Countdown */}
          <div className="pt-2">
            <button
              type="button"
              disabled={countdown !== null}
              onClick={handleStartRecording}
              className="w-full py-3 rounded-xl font-bold font-sans text-xs uppercase tracking-wider bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-950/40 transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {countdown !== null ? (
                <>
                  <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  <span>Recording in {countdown}s... HOLD STEADY!</span>
                </>
              ) : (
                <>
                  <Flame className="w-4 h-4 text-purple-300" />
                  <span>Start 2-Second Capture</span>
                </>
              )}
            </button>

            {statusMessage && (
              <p className="text-[11px] font-mono text-center mt-2.5 text-neutral-300">
                {statusMessage}
              </p>
            )}
          </div>

          {/* Saved Custom Signs List */}
          <div className="pt-3 border-t border-white/10">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2 font-sans">
              Recorded Custom Signs ({savedSigns.length})
            </h3>

            {savedSigns.length > 0 ? (
              <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {savedSigns.map((sign) => {
                  const meta = DOMAIN_METADATA[sign.domainTheme];
                  return (
                    <li
                      key={sign.id}
                      className="flex items-center justify-between p-2 rounded-xl bg-white/[0.03] border border-white/5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <div>
                          <span className="font-semibold text-white">{sign.name}</span>
                          <span className="text-[10px] text-neutral-400 ml-2">
                            ({sign.handCount} hand{sign.handCount > 1 ? 's' : ''} &rarr; {meta.name})
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteSign(sign.id)}
                        className="p-1 rounded-lg text-neutral-400 hover:text-rose-400 hover:bg-rose-950/30 transition-colors"
                        title="Delete custom sign"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[11px] text-neutral-500 italic text-center py-2">
                No custom hand signs recorded yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomSignModal;
