import React, { useEffect, useRef, useState } from 'react';
import { CameraOff, X } from 'lucide-react';
import { ControlDock } from './components/ControlDock';
import { CustomSignModal } from './components/CustomSignModal';
import { DebugHud } from './components/DebugHud';
import { DomainBanner } from './components/DomainBanner';
import { EntryOverlay } from './components/EntryOverlay';
import { ArEngine } from './engine/ArEngine';
import { exportMangaFreezeFrame } from './render/mangaExport';
import { CustomSign, DOMAIN_METADATA, DomainId, EngineSnapshot } from './types/domain';

const DEFAULT_SNAPSHOT: EngineSnapshot = {
  activeDomain: 'NONE',
  chargeProgress: 0,
  chargingDomain: 'NONE',
  isBlackFlash: false,
  isClashActive: false,
  clashRatio: 0.5,
  fps: 60,
  cameraReady: false,
  simulationMode: false,
  micActive: false,
  invertMask: false,
  voiceEnabled: false,
  voiceSupported: false,
  isChantPrimed: false,
  lastTranscript: '',
  latestMatches: [],
  cinematicQuality: 'ULTRA',
  faceMorphEnabled: false,
  gojoBlindfoldEnabled: true,
  faceData: null,
};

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

export const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const engineRef = useRef<ArEngine | null>(null);

  const [hasEntered, setHasEntered] = useState<boolean>(false);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [snapshot, setSnapshot] = useState<EngineSnapshot>(DEFAULT_SNAPSHOT);
  const [showDebugHud, setShowDebugHud] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isCustomSignModalOpen, setIsCustomSignModalOpen] = useState<boolean>(false);
  const [freezeFramePreviewUrl, setFreezeFramePreviewUrl] = useState<string | null>(null);
  const [cameraNoticeDismissed, setCameraNoticeDismissed] = useState<boolean>(false);

  // Domain activation sweep-flash overlay state
  const [sweepFlashColor, setSweepFlashColor] = useState<string>('#ffffff');
  const [sweepFlashKey, setSweepFlashKey] = useState<number>(0);
  const [sweepFlashVisible, setSweepFlashVisible] = useState<boolean>(false);
  const prevActiveDomainRef = useRef<DomainId>('NONE');

  // Load custom signs from localStorage
  const [customSigns, setCustomSigns] = useState<CustomSign[]>(() => {
    try {
      const stored = localStorage.getItem('ryoiki_custom_signs');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const resizeCanvas = () => {
      const isMobile =
        window.innerWidth < 768 ||
        navigator.maxTouchPoints > 0 ||
        /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      let w = Math.round(window.innerWidth * dpr);
      let h = Math.round(window.innerHeight * dpr);
      const maxDim = isMobile ? 720 : 1280;
      const largest = Math.max(w, h);
      if (largest > maxDim) {
        const scale = maxDim / largest;
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      canvas.width = w;
      canvas.height = h;
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const engine = new ArEngine({
      canvas,
      video,
      onSnapshot: (snap) => setSnapshot(snap),
      customSigns,
    });
    engineRef.current = engine;

    // Register PWA Service Worker for offline caching
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // SW registration is non-critical; silently ignore failures
      });
    }

    engine.init().then(() => {
      setIsInitializing(false);
      engine.start();
    });

    // Global keyboard shortcuts
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      engine.unlockAudio();
      const key = e.key.toUpperCase();

      for (const d of ALL_CANONICAL_DOMAINS) {
        if (DOMAIN_METADATA[d].shortcutKey === key) {
          engine.forceActiveDomain(d);
          return;
        }
      }

      if (key === 'B') {
        engine.triggerBlackFlash();
      } else if (key === 'C') {
        engine.triggerClashDemo();
      } else if (key === 'M') {
        triggerMangaExport();
      } else if (key === 'V') {
        engine.toggleVoice();
      } else if (key === '0' || e.key === 'Escape') {
        engine.forceActiveDomain('NONE');
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    // Resume AudioContext on any pointerdown/touchstart for mobile reliability
    const handlePointerResume = () => {
      engineRef.current?.unlockAudio();
    };
    window.addEventListener('touchstart', handlePointerResume, { capture: true, passive: true });
    window.addEventListener('pointerdown', handlePointerResume, { capture: true, passive: true });

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('touchstart', handlePointerResume, { capture: true });
      window.removeEventListener('pointerdown', handlePointerResume, { capture: true });
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Sync custom signs with engine
  useEffect(() => {
    engineRef.current?.setCustomSigns(customSigns);
    try {
      localStorage.setItem('ryoiki_custom_signs', JSON.stringify(customSigns));
    } catch {
      // Storage quota or sandboxed
    }
  }, [customSigns]);

  // Domain activation sweep-flash: fires once per new domain activation
  useEffect(() => {
    const prev = prevActiveDomainRef.current;
    const curr = snapshot.activeDomain;
    if (curr !== 'NONE' && curr !== prev) {
      const color = DOMAIN_METADATA[curr]?.accentColor ?? '#ffffff';
      setSweepFlashColor(color);
      setSweepFlashKey((k) => k + 1);
      setSweepFlashVisible(true);
      // Hide after animation completes (550ms)
      window.setTimeout(() => setSweepFlashVisible(false), 580);
    }
    prevActiveDomainRef.current = curr;
  }, [snapshot.activeDomain]);

  const handleEnterRealm = async () => {
    if (engineRef.current) {
      await engineRef.current.unlockAudio();
      // Only auto-start voice if SpeechRecognition is supported (not iOS Safari)
      if (snapshot.voiceSupported) {
        engineRef.current.toggleVoice();
      }
    }
    setHasEntered(true);
  };

  const handleSelectDomain = (domain: DomainId) => {
    engineRef.current?.unlockAudio();
    engineRef.current?.activateDomain(domain);
  };

  const handleTriggerBlackFlash = () => {
    engineRef.current?.unlockAudio();
    engineRef.current?.triggerBlackFlash();
  };

  const handleTriggerClash = () => {
    engineRef.current?.unlockAudio();
    engineRef.current?.triggerClashDemo();
  };

  const handleToggleVoice = () => {
    engineRef.current?.unlockAudio();
    engineRef.current?.toggleVoice();
  };

  const handleToggleInvertMask = () => {
    engineRef.current?.toggleInvertMask();
  };

  const handleToggleMute = () => {
    if (engineRef.current) {
      const nextMuted = engineRef.current.toggleMute();
      setIsMuted(nextMuted);
    }
  };

  const triggerMangaExport = async () => {
    if (!canvasRef.current) return;
    try {
      const dataUrl = await exportMangaFreezeFrame({
        sourceCanvas: canvasRef.current,
        activeDomain: snapshot.activeDomain,
        center: { x: 0.5, y: 0.45 },
      });

      // 1.5-second freeze-frame flash preview
      setFreezeFramePreviewUrl(dataUrl);
      window.setTimeout(() => {
        setFreezeFramePreviewUrl(null);
      }, 1500);
    } catch (err) {
      console.warn('Manga Export failed:', err);
    }
  };

  const handleSaveCustomSign = (newSign: CustomSign) => {
    setCustomSigns((prev) => [newSign, ...prev]);
  };

  const handleDeleteCustomSign = (id: string) => {
    setCustomSigns((prev) => prev.filter((s) => s.id !== id));
  };

  const handleGetCurrentHands = () => {
    return engineRef.current?.getCurrentHands() || [];
  };

  return (
    <div
      onClick={() => engineRef.current?.unlockAudio()}
      className="relative w-screen overflow-hidden bg-[#050508] select-none"
      style={{ height: '100dvh', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {/* Hidden processing video element */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="fixed -top-[9999px] -left-[9999px] opacity-0 pointer-events-none"
      />

      {/* Main Full-Bleed Composited 60 FPS Canvas (No CSS scaleX(-1) applied) */}
      <canvas
        ref={canvasRef}
        className="w-full h-full block touch-none"
      />

      {/* 1.5s Manga Freeze-Frame Flash Overlay */}
      {freezeFramePreviewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/90 animate-in fade-in duration-75">
          <img
            src={freezeFramePreviewUrl}
            alt="Manga Freeze Frame Preview"
            className="max-h-[90vh] max-w-[90vw] object-contain shadow-2xl border-4 border-black"
          />
        </div>
      )}

      {/* Domain Activation Sweep-Flash Overlay (fires once per new domain) */}
      {sweepFlashVisible && (
        <div
          key={sweepFlashKey}
          aria-hidden="true"
          className="domain-flash-sweep fixed inset-0 z-40 pointer-events-none"
          style={{ backgroundColor: sweepFlashColor, opacity: 0 }}
        />
      )}

      {/* Entry Overlay before user enters */}
      {!hasEntered && (
        <EntryOverlay onEnter={handleEnterRealm} isLoading={isInitializing} />
      )}

      {/* Top Domain Announcement Banner */}
      <DomainBanner
        activeDomain={snapshot.activeDomain}
        isClashActive={snapshot.isClashActive}
        clashDomainLeft={snapshot.clashDomainLeft}
        clashDomainRight={snapshot.clashDomainRight}
        onDispel={() => handleSelectDomain('NONE')}
      />

      {/* Camera-less Simulation Mode Dismissible Toast */}
      {hasEntered && snapshot.simulationMode && !cameraNoticeDismissed && (
        <div className="fixed top-20 left-4 z-30 flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-black/85 backdrop-blur-md border border-amber-500/30 text-amber-300 text-xs shadow-xl animate-in fade-in slide-in-from-top-2 duration-200">
          <CameraOff className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Camera unavailable — Simulation Mode active with stylized cursed silhouette.</span>
          <button
            type="button"
            onClick={() => setCameraNoticeDismissed(true)}
            className="ml-1 p-0.5 rounded text-neutral-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Live Debug HUD */}
      {showDebugHud && (
        <DebugHud
          snapshot={snapshot}
          onToggleInvertMask={handleToggleInvertMask}
          onToggleVoice={handleToggleVoice}
          onTriggerClash={handleTriggerClash}
        />
      )}

      {/* Glassmorphic Control Dock */}
      {hasEntered && (
        <ControlDock
          activeDomain={snapshot.activeDomain}
          onSelectDomain={handleSelectDomain}
          onTriggerBlackFlash={handleTriggerBlackFlash}
          onTriggerClash={handleTriggerClash}
          onExportManga={triggerMangaExport}
          onOpenCustomSignModal={() => setIsCustomSignModalOpen(true)}
          onToggleDebugHud={() => setShowDebugHud((prev) => !prev)}
          showDebugHud={showDebugHud}
          onToggleMute={handleToggleMute}
          isMuted={isMuted}
          onToggleVoice={handleToggleVoice}
          voiceEnabled={snapshot.voiceEnabled}
          voiceSupported={snapshot.voiceSupported}
          isChantPrimed={snapshot.isChantPrimed}
          lastTranscript={snapshot.lastTranscript}
          isClashActive={snapshot.isClashActive}
          cinematicQuality={snapshot.cinematicQuality}
          onToggleCinematicQuality={() => engineRef.current?.toggleCinematicQuality()}
          faceMorphEnabled={snapshot.faceMorphEnabled}
          onToggleFaceMorph={() => engineRef.current?.toggleFaceMorph()}
          gojoBlindfoldEnabled={snapshot.gojoBlindfoldEnabled}
          onToggleGojoBlindfold={() => engineRef.current?.toggleGojoBlindfold()}
          latestMatches={snapshot.latestMatches}
          chargeProgress={snapshot.chargeProgress}
          chargingDomain={snapshot.chargingDomain}
        />
      )}

      {/* Custom Sign Recorder Modal */}
      <CustomSignModal
        isOpen={isCustomSignModalOpen}
        onClose={() => setIsCustomSignModalOpen(false)}
        onSaveSign={handleSaveCustomSign}
        onDeleteSign={handleDeleteCustomSign}
        savedSigns={customSigns}
        getCurrentHands={handleGetCurrentHands}
      />
    </div>
  );
};

export default App;
