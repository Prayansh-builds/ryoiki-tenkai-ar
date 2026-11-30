import {
  CinematicQuality,
  CustomSign,
  DOMAIN_METADATA,
  DomainId,
  EngineSnapshot,
  FaceData,
  HandLandmarks,
} from '../types/domain';
import { domainVoiceMixer } from '../audio/domainVoice';
import { soundEngine, SoundEngine } from '../audio/soundEngine';
import { VoiceAction, VoiceCommandsController } from '../audio/voiceCommands';
import { DomainRenderer } from '../render/domains';
import { ParticleSystem } from '../render/particles';
import { evaluateAllGestures, GestureHysteresisEngine } from '../vision/gestures';
import { MediaPipeVision, visionEngine } from '../vision/mediapipe';

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const LEFT_EYELID_LOOP = [362, 385, 387, 263, 373, 380];
const RIGHT_EYELID_LOOP = [33, 160, 158, 133, 153, 144];

export interface ArEngineOptions {
  canvas: HTMLCanvasElement;
  video: HTMLVideoElement;
  onSnapshot?: (snapshot: EngineSnapshot) => void;
  customSigns?: CustomSign[];
}

export class ArEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly video: HTMLVideoElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly onSnapshot?: (snapshot: EngineSnapshot) => void;

  // Offscreen buffer holding the last valid mirrored object-fit: cover video frame
  private readonly videoBufferCanvas: HTMLCanvasElement;
  private readonly videoBufferCtx: CanvasRenderingContext2D;
  private hasValidVideoFrame = false;

  private readonly vision: MediaPipeVision;
  private readonly domainRenderer: DomainRenderer;
  private readonly particles: ParticleSystem;
  private readonly hysteresis: GestureHysteresisEngine;
  private readonly sound: SoundEngine;
  private readonly voiceController: VoiceCommandsController;

  private customSigns: CustomSign[] = [];

  // Loop & timing
  private isRunning = false;
  private animFrameId: number | null = null;
  private lastFrameTime = 0;
  private frameCount = 0;
  private currentFps = 60;
  private lastFpsCalcTime = 0;

  // FPS Watchdog: halve particles if frame time > 45ms for 1.5s
  private slowFrameDurationMs = 0;

  // React state throttling (~10 Hz)
  private lastSnapshotTime = 0;
  private readonly SNAPSHOT_INTERVAL_MS = 100;

  // Voice & Audio State
  private micLevel = 0;
  private micActive = false;
  private voiceEnabled = false;
  private voiceSupported = false;
  private isChantPrimed = false;
  private lastTranscript = '';

  // Quality & Face FX Controls (Face FX OFF by default)
  private cinematicQuality: CinematicQuality = 'BALANCED';
  private faceMorphEnabled = false;

  // Mobile detection & AI throttling (max 10 FPS = 100ms)
  private readonly isMobile: boolean;
  private isInferring = false;
  private lastHandInferenceTime = 0;
  private lastFaceInferenceTime = 0;
  private readonly INFERENCE_INTERVAL_MS = 100;

  // Engine State
  private cameraReady = false;
  private simulationMode = false;
  private invertMask = false;
  private showLandmarks = true;
  private isBlackFlash = false;
  private blackFlashTimer = 0;
  private lastBlackFlashTriggerTime = 0;

  // Domain State & Sound tracking
  private prevActiveDomain: DomainId = 'NONE';
  private prevChargeProgress = 0;

  // Two-Player Domain Clash
  private isClashActive = false;
  private clashRatio = 0.5;
  private clashDomainLeft: DomainId = 'UNLIMITED_VOID';
  private clashDomainRight: DomainId = 'MALEVOLENT_SHRINE';

  // Vision tracking results (raw MediaPipe [0..1] top-left coords)
  private prevHandTips: { x: number; y: number }[] = [];
  private latestRawHands: HandLandmarks[] = [];
  private latestRawFace: FaceData | null = null;

  constructor(options: ArEngineOptions) {
    this.canvas = options.canvas;
    this.video = options.video;
    this.onSnapshot = options.onSnapshot;
    this.customSigns = options.customSigns || [];

    this.isMobile =
      window.innerWidth < 768 ||
      navigator.maxTouchPoints > 0 ||
      /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Failed to acquire 2D canvas context');
    this.ctx = ctx;

    this.videoBufferCanvas = document.createElement('canvas');
    this.videoBufferCanvas.width = this.canvas.width || 640;
    this.videoBufferCanvas.height = this.canvas.height || 480;
    const vbCtx = this.videoBufferCanvas.getContext('2d', { alpha: false });
    if (!vbCtx) throw new Error('Failed to create video buffer context');
    this.videoBufferCtx = vbCtx;

    this.vision = visionEngine;
    this.domainRenderer = new DomainRenderer();
    this.particles = new ParticleSystem();
    this.hysteresis = new GestureHysteresisEngine();
    this.sound = soundEngine;

    this.voiceController = new VoiceCommandsController({
      onAction: this.handleVoiceAction,
      onTranscript: (t) => {
        this.lastTranscript = t;
        this.pushSnapshot(false);
      },
      onChantPrimedChange: (primed) => {
        this.isChantPrimed = primed;
        this.pushSnapshot(true);
      },
      onStatusChange: (enabled, supported) => {
        this.voiceEnabled = enabled;
        this.voiceSupported = supported;
        this.pushSnapshot(true);
      },
    });

    const status = this.voiceController.getStatus();
    this.voiceSupported = status.isSupported;
    this.voiceEnabled = status.isEnabled;
  }

  public async init(): Promise<void> {
    try {
      await this.vision.initialize({ mobileMode: this.isMobile, maxHands: 1 });
      await this.setupCamera();
      if (!this.micActive) {
        const micOk = await this.sound.initMicrophone();
        this.micActive = micOk;
      }
      const audioCtx = this.sound.getAudioContext();
      if (audioCtx) {
        domainVoiceMixer.init(audioCtx);
      }
    } catch (err) {
      console.warn('Vision init failed, falling back to Simulation Mode:', err);
      this.simulationMode = true;
      this.cameraReady = false;
    }
    this.pushSnapshot(true);
  }

  private async setupCamera(): Promise<void> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.simulationMode = true;
      return;
    }

    const mobileConstraints: MediaStreamConstraints = {
      video: {
        facingMode: 'user',
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 30, max: 30 },
      },
      audio: false,
    };

    const desktopConstraints: MediaStreamConstraints = {
      video: {
        facingMode: 'user',
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30, max: 30 },
      },
      audio: true,
    };

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia(
        this.isMobile ? mobileConstraints : desktopConstraints
      );
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } catch (camErr) {
        console.warn('Webcam permission denied or unavailable:', camErr);
        this.cameraReady = false;
        this.simulationMode = true;
        return;
      }
    }

    if (!stream) {
      this.cameraReady = false;
      this.simulationMode = true;
      return;
    }

    this.video.srcObject = stream;

    await new Promise<void>((resolve) => {
      const checkReady = () => {
        if (this.video.readyState >= 2 && this.video.videoWidth > 0) {
          resolve();
        } else {
          this.video.addEventListener('canplay', checkReady, { once: true });
        }
      };
      this.video.onloadedmetadata = () => {
        this.video.play().catch(() => {});
        checkReady();
      };
    });

    this.cameraReady = true;
    this.simulationMode = false;

    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length > 0) {
      const micOk = await this.sound.initMicrophone(stream);
      this.micActive = micOk;
    } else if (!this.isMobile) {
      const micOk = await this.sound.initMicrophone();
      this.micActive = micOk;
    }
  }

  public start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastFrameTime = performance.now();
    this.lastFpsCalcTime = this.lastFrameTime;
    this.frameCount = 0;
    this.loop(this.lastFrameTime);
  }

  public stop(): void {
    this.isRunning = false;
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  public async unlockAudio(): Promise<boolean> {
    const ok = await this.sound.unlock();
    const audioCtx = this.sound.getAudioContext();
    if (audioCtx) {
      domainVoiceMixer.init(audioCtx);
      await domainVoiceMixer.unlock();
    }
    return ok;
  }

  public toggleVoice(): boolean {
    this.unlockAudio();
    return this.voiceController.toggle();
  }

  public toggleCinematicQuality(): CinematicQuality {
    this.cinematicQuality = this.cinematicQuality === 'ULTRA' ? 'BALANCED' : 'ULTRA';
    this.pushSnapshot(true);
    return this.cinematicQuality;
  }

  public toggleFaceMorph(): boolean {
    this.faceMorphEnabled = !this.faceMorphEnabled;
    if (!this.faceMorphEnabled) {
      this.latestRawFace = null;
    }
    this.pushSnapshot(true);
    return this.faceMorphEnabled;
  }

  public triggerDomainByVoice(domainId: DomainId): void {
    this.unlockAudio();
    this.forceActiveDomain(domainId);
  }

  public triggerBlackFlash(): void {
    const now = performance.now();
    if (now - this.lastBlackFlashTriggerTime < 800) return;
    this.lastBlackFlashTriggerTime = now;

    this.isBlackFlash = true;
    this.blackFlashTimer = 0.55;
    this.domainRenderer.triggerScreenShake(32);
    this.sound.playBlackFlash();

    const cx = this.canvas.width / 2;
    const cy = this.canvas.height / 2;

    this.particles.emitShockwave(cx, cy, Math.max(this.canvas.width, this.canvas.height) * 0.72, '#dc2626');
    this.particles.emitShockwave(cx, cy, Math.max(this.canvas.width, this.canvas.height) * 0.45, '#000000');
    setTimeout(() => {
      this.particles.emitShockwave(cx, cy, Math.max(this.canvas.width, this.canvas.height) * 0.58, '#ef4444');
    }, 80);

    for (let b = 0; b < 10; b++) {
      const angle = (b * Math.PI * 2) / 10 + (Math.random() - 0.5) * 0.35;
      const dist = 220 + Math.random() * 380;
      this.particles.emitBlackFlashLightning(
        cx,
        cy,
        cx + Math.cos(angle) * dist,
        cy + Math.sin(angle) * dist
      );
    }
    this.pushSnapshot(true);
  }

  public triggerClashDemo(): void {
    this.isClashActive = !this.isClashActive;
    if (this.isClashActive) {
      this.clashDomainLeft = 'UNLIMITED_VOID';
      this.clashDomainRight = 'MALEVOLENT_SHRINE';
      this.clashRatio = 0.5;
      this.domainRenderer.triggerScreenShake(20);
      this.sound.playDomainSoundscape('UNLIMITED_VOID');
      domainVoiceMixer.playDomainActivation('UNLIMITED_VOID');
    }
    this.pushSnapshot(true);
  }

  public toggleInvertMask(): void {
    this.invertMask = !this.invertMask;
    this.pushSnapshot(true);
  }

  public toggleSimulationMode(): void {
    this.simulationMode = !this.simulationMode;
    this.pushSnapshot(true);
  }

  public toggleLandmarks(): void {
    this.showLandmarks = !this.showLandmarks;
  }

  public setCustomSigns(signs: CustomSign[]): void {
    this.customSigns = signs;
  }

  public getCurrentHands(): HandLandmarks[] {
    return this.getMirroredNormalizedHands();
  }

  public toggleMute(): boolean {
    const next = !this.sound.isAudioMuted();
    this.sound.setMute(next);
    return next;
  }

  public isAudioMuted(): boolean {
    return this.sound.isAudioMuted();
  }

  public forceActiveDomain(domain: DomainId): void {
    this.isClashActive = false;
    this.hysteresis.setActiveDomain(domain);
    if (domain !== 'NONE') {
      this.domainRenderer.triggerScreenShake(18);
      this.sound.playDomainSoundscape(domain);
      domainVoiceMixer.playDomainActivation(domain);
    }
    this.pushSnapshot(true);
  }

  private handleVoiceAction = (action: VoiceAction): void => {
    switch (action.type) {
      case 'DOMAIN':
        this.triggerDomainByVoice(action.domainId);
        break;
      case 'BLACK_FLASH':
        this.triggerBlackFlash();
        break;
      case 'DOMAIN_CLASH':
        this.triggerClashDemo();
        break;
      case 'DISPEL':
        this.forceActiveDomain('NONE');
        break;
      case 'CHANT_PRIMED':
        this.pushSnapshot(true);
        break;
    }
  };

  /**
   * Computes exact object-fit: cover rectangle for the video inside the canvas.
   */
  private getVideoCoverRect(
    canvasWidth: number,
    canvasHeight: number
  ): { drawX: number; drawY: number; drawW: number; drawH: number } {
    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;
    if (vw <= 0 || vh <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
      return { drawX: 0, drawY: 0, drawW: canvasWidth, drawH: canvasHeight };
    }
    const scale = Math.max(canvasWidth / vw, canvasHeight / vh);
    const drawW = vw * scale;
    const drawH = vh * scale;
    return {
      drawX: (canvasWidth - drawW) * 0.5,
      drawY: (canvasHeight - drawH) * 0.5,
      drawW,
      drawH,
    };
  }

  /**
   * Single shared coordinate transform:
   * Maps raw MediaPipe normalized [0..1] top-left landmarks to exact mirrored canvas pixel coordinates.
   */
  private videoNormToCanvasPx(normX: number, normY: number): { x: number; y: number } {
    const { drawX, drawY, drawW, drawH } = this.getVideoCoverRect(
      this.canvas.width,
      this.canvas.height
    );
    return {
      x: drawX + (1 - normX) * drawW,
      y: drawY + normY * drawH,
    };
  }

  private getMirroredNormalizedHands(): HandLandmarks[] {
    return this.latestRawHands.map((hand) =>
      hand.map((lm) => ({
        x: 1 - lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility,
      }))
    );
  }

  /**
   * Main 60 FPS Render & Simulation Loop
   */
  private loop = (now: number): void => {
    if (!this.isRunning) return;

    const frameTimeMs = now - this.lastFrameTime;
    const dt = Math.min(frameTimeMs / 1000, 0.1);
    this.lastFrameTime = now;

    // 1. FPS Calculation & Lightweight Watchdog
    this.frameCount++;
    if (now - this.lastFpsCalcTime >= 500) {
      this.currentFps = (this.frameCount * 1000) / (now - this.lastFpsCalcTime);
      this.frameCount = 0;
      this.lastFpsCalcTime = now;
    }

    if (frameTimeMs > 45) {
      this.slowFrameDurationMs += frameTimeMs;
      if (this.slowFrameDurationMs >= 1500) {
        this.particles.halveParticleBudget();
        this.slowFrameDurationMs = 0;
      }
    } else {
      this.slowFrameDurationMs = Math.max(0, this.slowFrameDurationMs - frameTimeMs * 0.5);
    }

    // 2. Poll Audio / Mic Metrics
    this.micLevel = this.sound.updateVocalMetrics();

    const width = this.canvas.width;
    const height = this.canvas.height;

    if (this.videoBufferCanvas.width !== width || this.videoBufferCanvas.height !== height) {
      this.videoBufferCanvas.width = width;
      this.videoBufferCanvas.height = height;
    }

    // 3. Gesture Evaluation & Temporal Hysteresis
    const mirroredHands = this.getMirroredNormalizedHands();
    const matches = evaluateAllGestures(mirroredHands, this.customSigns);
    const topMatch = matches.length > 0 ? matches[0] : null;
    const { chargeProgress, chargingDomain, activeDomain } = this.hysteresis.update(topMatch, now);

    // 4. Throttled Vision Inference (max 10 FPS; hand inference paused while Domain is active)
    if (this.cameraReady && !this.simulationMode && this.video.readyState >= 2 && this.video.videoWidth > 0) {
      this.triggerAsyncVision(now, activeDomain);
    }

    this.sound.updateChargeHum(chargeProgress);

    if (activeDomain !== this.prevActiveDomain && activeDomain !== 'NONE') {
      this.domainRenderer.triggerScreenShake(20);
      this.sound.playDomainSoundscape(activeDomain);
      domainVoiceMixer.playDomainActivation(activeDomain);
    }
    this.prevActiveDomain = activeDomain;

    // 5. Vocal-Peak Black Flash Timing check
    const vocalPeakTime = this.sound.getLastVocalPeakTime();
    if (
      chargeProgress >= 0.98 &&
      this.prevChargeProgress < 0.98 &&
      Math.abs(now - vocalPeakTime) <= 350
    ) {
      this.triggerBlackFlash();
    }
    this.prevChargeProgress = chargeProgress;

    // 6. Fingertip Physics & Domain Particles
    this.updateFingertipPhysics(this.latestRawHands, chargeProgress, activeDomain);
    this.particles.update(dt);
    this.domainRenderer.update(
      dt,
      this.isClashActive ? this.clashDomainLeft : activeDomain,
      this.particles,
      width,
      height
    );

    // 7. Render Clean 2D Frame (Zero Black Flashes, Single Coordinate System)
    this.renderFrame(width, height, activeDomain, chargingDomain, chargeProgress, now * 0.001);

    // 8. Throttled Snapshot Push to React (~10 Hz)
    if (now - this.lastSnapshotTime >= this.SNAPSHOT_INTERVAL_MS) {
      this.lastSnapshotTime = now;
      this.pushSnapshot(false, matches);
    }

    this.animFrameId = requestAnimationFrame(this.loop);
  };

  /**
   * Throttled asynchronous vision loop (max 10 FPS = 100ms) protected by isInferring mutex.
   * Pauses hand inference when a Domain is active so all 13 Domain animations stay locked at 60 FPS.
   * FaceLandmarker only runs when Face FX is explicitly toggled ON.
   */
  private triggerAsyncVision(now: number, activeDomain: DomainId): void {
    if (
      this.isInferring ||
      !this.cameraReady ||
      this.simulationMode ||
      this.video.readyState < 2 ||
      this.video.videoWidth === 0
    ) {
      return;
    }

    const shouldInferHand =
      activeDomain === 'NONE' && now - this.lastHandInferenceTime >= this.INFERENCE_INTERVAL_MS;
    const shouldInferFace =
      this.faceMorphEnabled && now - this.lastFaceInferenceTime >= this.INFERENCE_INTERVAL_MS;

    if (!shouldInferHand && !shouldInferFace) return;

    this.isInferring = true;

    setTimeout(() => {
      try {
        if (!this.isRunning || this.video.readyState < 2 || this.video.videoWidth === 0) return;
        const vNow = performance.now();

        if (shouldInferHand) {
          this.latestRawHands = this.vision.detectHands(this.video, vNow);
          this.lastHandInferenceTime = vNow;
        } else if (shouldInferFace) {
          this.latestRawFace = this.vision.detectFace(this.video, vNow);
          this.lastFaceInferenceTime = vNow;
        }
      } catch (err) {
        console.warn('Async vision detection error:', err);
      } finally {
        this.isInferring = false;
      }
    }, 0);
  }

  private renderFrame(
    width: number,
    height: number,
    activeDomain: DomainId,
    chargingDomain: DomainId,
    chargeProgress: number,
    time: number
  ): void {
    const ctx = this.ctx;
    ctx.save();

    if (this.domainRenderer.screenShake.intensity > 0) {
      ctx.translate(this.domainRenderer.screenShake.x, this.domainRenderer.screenShake.y);
    }

    // 1. Update retained video frame buffer ONLY when ready (eliminates black flashes)
    if (this.cameraReady && !this.simulationMode) {
      if (this.video.readyState >= 2 && this.video.videoWidth > 0) {
        const { drawX, drawY, drawW, drawH } = this.getVideoCoverRect(width, height);
        const vb = this.videoBufferCtx;
        vb.save();
        vb.fillStyle = '#050508';
        vb.fillRect(0, 0, width, height);
        vb.translate(width, 0);
        vb.scale(-1, 1);
        vb.drawImage(this.video, drawX, drawY, drawW, drawH);
        vb.restore();
        this.hasValidVideoFrame = true;
      }

      if (this.hasValidVideoFrame) {
        ctx.drawImage(this.videoBufferCanvas, 0, 0);
      } else {
        ctx.fillStyle = '#050508';
        ctx.fillRect(0, 0, width, height);
      }
    } else {
      ctx.fillStyle = '#050508';
      ctx.fillRect(0, 0, width, height);
    }

    // 2. Domain Background & Foreground
    if (this.isClashActive) {
      const splitX = width * this.clashRatio;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, height);
      ctx.clip();
      ctx.globalAlpha = 0.45;
      this.domainRenderer.renderBackground(ctx, width, height, this.clashDomainLeft, time);
      ctx.globalAlpha = 1.0;
      this.domainRenderer.renderForeground(ctx, width, height, this.clashDomainLeft, time);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, 0, width - splitX, height);
      ctx.clip();
      ctx.globalAlpha = 0.45;
      this.domainRenderer.renderBackground(ctx, width, height, this.clashDomainRight, time);
      ctx.globalAlpha = 1.0;
      this.domainRenderer.renderForeground(ctx, width, height, this.clashDomainRight, time);
      ctx.restore();

      this.domainRenderer.renderClashBarrier(
        ctx,
        width,
        height,
        this.clashRatio,
        time,
        this.clashDomainLeft,
        this.clashDomainRight
      );
    } else if (activeDomain !== 'NONE') {
      ctx.save();
      ctx.globalAlpha = this.simulationMode ? 1.0 : 0.42;
      this.domainRenderer.renderBackground(ctx, width, height, activeDomain, time);
      ctx.restore();

      if (this.simulationMode) {
        this.domainRenderer.renderSimulationSilhouette(ctx, width, height, activeDomain, time);
      }
      this.domainRenderer.renderForeground(ctx, width, height, activeDomain, time);
    }

    // 3. Optional 2D Eye Glow (only when Face FX is explicitly toggled ON)
    if (this.faceMorphEnabled && this.latestRawFace && !this.simulationMode) {
      this.drawEyeGlow(ctx, this.latestRawFace, activeDomain);
    }

    // 4. Particles
    this.particles.draw(ctx);

    // 5. Hand Landmarks Skeleton & Charge Ring (mapped via videoNormToCanvasPx)
    if (this.showLandmarks && this.latestRawHands.length > 0 && activeDomain === 'NONE') {
      this.renderLandmarkSkeletons(ctx, this.latestRawHands, activeDomain);
    }

    const currentChargeDomain = chargingDomain !== 'NONE' ? chargingDomain : activeDomain;
    if (chargeProgress > 0 && currentChargeDomain !== 'NONE' && this.latestRawHands.length > 0) {
      const center = this.videoNormToCanvasPx(
        this.latestRawHands[0][9].x,
        this.latestRawHands[0][9].y
      );
      this.domainRenderer.renderChargeRing(
        ctx,
        center,
        chargeProgress,
        currentChargeDomain,
        this.micLevel,
        time
      );
    }

    ctx.restore();
  }

  /**
   * Draws clean 2D radial iris glow clipped strictly inside the eyelid landmark loops.
   * Skips drawing when blinking.
   */
  private drawEyeGlow(
    ctx: CanvasRenderingContext2D,
    face: FaceData,
    activeDomain: DomainId
  ): void {
    const lms = face.landmarks;
    if (!lms || lms.length < 478) return;

    const meta = DOMAIN_METADATA[activeDomain];
    const accentColor = meta && activeDomain !== 'NONE' ? meta.accentColor : '#38bdf8';

    const eyes = [
      {
        irisIdx: 473,
        cornerA: 362,
        cornerB: 263,
        upper: [385, 387],
        lower: [373, 380],
        loop: LEFT_EYELID_LOOP,
      },
      {
        irisIdx: 468,
        cornerA: 33,
        cornerB: 133,
        upper: [160, 158],
        lower: [144, 153],
        loop: RIGHT_EYELID_LOOP,
      },
    ];

    for (const eye of eyes) {
      const cA = this.videoNormToCanvasPx(lms[eye.cornerA].x, lms[eye.cornerA].y);
      const cB = this.videoNormToCanvasPx(lms[eye.cornerB].x, lms[eye.cornerB].y);
      const eyeWidth = Math.hypot(cA.x - cB.x, cA.y - cB.y);
      if (eyeWidth < 6) continue;

      // Blink check from upper vs lower lid opening ratio
      const u0 = this.videoNormToCanvasPx(lms[eye.upper[0]].x, lms[eye.upper[0]].y);
      const u1 = this.videoNormToCanvasPx(lms[eye.upper[1]].x, lms[eye.upper[1]].y);
      const l0 = this.videoNormToCanvasPx(lms[eye.lower[0]].x, lms[eye.lower[0]].y);
      const l1 = this.videoNormToCanvasPx(lms[eye.lower[1]].x, lms[eye.lower[1]].y);
      const eyeHeight = (Math.hypot(u0.x - l0.x, u0.y - l0.y) + Math.hypot(u1.x - l1.x, u1.y - l1.y)) * 0.5;
      if (eyeHeight / eyeWidth < 0.14) continue;

      const irisCenter = this.videoNormToCanvasPx(lms[eye.irisIdx].x, lms[eye.irisIdx].y);
      const radius = eyeWidth * 0.22;

      ctx.save();

      // Clip strictly inside the closed eyelid loop
      ctx.beginPath();
      for (let i = 0; i < eye.loop.length; i++) {
        const pt = this.videoNormToCanvasPx(lms[eye.loop[i]].x, lms[eye.loop[i]].y);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.clip();

      // Subtle radial iris gradient
      const grad = ctx.createRadialGradient(
        irisCenter.x,
        irisCenter.y,
        radius * 0.2,
        irisCenter.x,
        irisCenter.y,
        radius
      );
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, accentColor);
      grad.addColorStop(0.85, `${accentColor}cc`);
      grad.addColorStop(1, 'rgba(5, 5, 12, 0.9)');

      ctx.globalAlpha = 0.85;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(irisCenter.x, irisCenter.y, radius, 0, Math.PI * 2);
      ctx.fill();

      // Dark pupil center
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#050508';
      ctx.beginPath();
      ctx.arc(irisCenter.x, irisCenter.y, radius * 0.34, 0, Math.PI * 2);
      ctx.fill();

      // Small white catchlight dot
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(
        irisCenter.x + radius * 0.28,
        irisCenter.y - radius * 0.28,
        Math.max(1.2, radius * 0.14),
        0,
        Math.PI * 2
      );
      ctx.fill();

      ctx.restore();
    }
  }

  private renderLandmarkSkeletons(
    ctx: CanvasRenderingContext2D,
    rawHands: HandLandmarks[],
    domain: DomainId
  ): void {
    ctx.save();
    const meta = DOMAIN_METADATA[domain];
    const glowColor = meta ? meta.accentColor : 'rgba(168, 85, 247, 0.75)';

    for (const hand of rawHands) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2;

      for (const [i, j] of HAND_CONNECTIONS) {
        if (!hand[i] || !hand[j]) continue;
        const p1 = this.videoNormToCanvasPx(hand[i].x, hand[i].y);
        const p2 = this.videoNormToCanvasPx(hand[j].x, hand[j].y);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < hand.length; k++) {
        const pt = this.videoNormToCanvasPx(hand[k].x, hand[k].y);
        const isTip = k === 4 || k === 8 || k === 12 || k === 16 || k === 20;

        ctx.beginPath();
        ctx.fillStyle = glowColor;
        ctx.globalAlpha = 0.55;
        ctx.arc(pt.x, pt.y, isTip ? 8 : 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.fillStyle = isTip ? '#ffffff' : glowColor;
        ctx.globalAlpha = 0.95;
        ctx.arc(pt.x, pt.y, isTip ? 4 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private updateFingertipPhysics(
    rawHands: HandLandmarks[],
    chargeProgress: number,
    activeDomain: DomainId
  ): void {
    const currentTips: { x: number; y: number }[] = [];

    for (const hand of rawHands) {
      for (const tipIdx of [4, 8, 12, 16, 20]) {
        currentTips.push(this.videoNormToCanvasPx(hand[tipIdx].x, hand[tipIdx].y));
      }
    }

    if (this.prevHandTips.length === currentTips.length) {
      let maxVelocity = 0;
      let fastestPoint: { x: number; y: number } | null = null;

      for (let i = 0; i < currentTips.length; i++) {
        const cur = currentTips[i];
        const prev = this.prevHandTips[i];
        const vx = cur.x - prev.x;
        const vy = cur.y - prev.y;
        const speed = Math.hypot(vx, vy);

        if (speed > maxVelocity) {
          maxVelocity = speed;
          fastestPoint = cur;
        }

        if (speed > 5) {
          const meta = DOMAIN_METADATA[activeDomain];
          const color = activeDomain !== 'NONE' ? meta.accentColor : '#38bdf8';
          const glow = activeDomain !== 'NONE' ? `${meta.accentColor}88` : '#4338ca';
          this.particles.emitFingertipTrail(cur.x, cur.y, vx, vy, color, glow);
        }
      }

      if ((chargeProgress > 0.05 || activeDomain !== 'NONE') && currentTips.length > 0 && Math.random() < 0.65) {
        const randomTip = currentTips[Math.floor(Math.random() * currentTips.length)];
        const targetD = activeDomain !== 'NONE' ? activeDomain : 'UNLIMITED_VOID';
        const meta = DOMAIN_METADATA[targetD];
        const color = meta ? meta.accentColor : '#38bdf8';
        this.particles.emitFingertipTrail(
          randomTip.x,
          randomTip.y,
          (Math.random() - 0.5) * 6,
          -(Math.random() * 8 + 4),
          color,
          '#1e1b4b'
        );
      }

      if (maxVelocity > 65 && (chargeProgress > 0.5 || activeDomain !== 'NONE') && fastestPoint) {
        this.triggerBlackFlash();
      }
    }

    if (this.isBlackFlash) {
      this.blackFlashTimer -= 0.016;
      if (this.blackFlashTimer <= 0) {
        this.isBlackFlash = false;
      }
    }

    this.prevHandTips = currentTips;
  }

  private pushSnapshot(_immediate = false, latestMatches = evaluateAllGestures([])): void {
    if (!this.onSnapshot) return;
    const { chargeProgress, chargingDomain, activeDomain } = this.hysteresis.getSnapshot();

    const snapshot: EngineSnapshot = {
      activeDomain,
      chargeProgress,
      chargingDomain,
      isBlackFlash: this.isBlackFlash,
      isClashActive: this.isClashActive,
      clashRatio: this.clashRatio,
      clashDomainLeft: this.clashDomainLeft,
      clashDomainRight: this.clashDomainRight,
      fps: this.currentFps,
      cameraReady: this.cameraReady,
      simulationMode: this.simulationMode,
      micActive: this.micActive,
      invertMask: this.invertMask,
      voiceEnabled: this.voiceEnabled,
      voiceSupported: this.voiceSupported,
      isChantPrimed: this.isChantPrimed,
      lastTranscript: this.lastTranscript,
      latestMatches,
      cinematicQuality: this.cinematicQuality,
      faceMorphEnabled: this.faceMorphEnabled,
      faceData: this.latestRawFace,
    };

    this.onSnapshot(snapshot);
  }

  public destroy(): void {
    this.stop();
    this.voiceController.destroy();
    this.sound.destroy();
    domainVoiceMixer.destroy();
    if (this.video.srcObject) {
      const stream = this.video.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      this.video.srcObject = null;
    }
    this.vision.close();
  }
}
