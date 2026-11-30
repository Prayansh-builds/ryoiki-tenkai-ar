import { CustomSign, DOMAIN_METADATA, DomainId, EngineSnapshot, HandLandmarks } from '../types/domain';
import { soundEngine, SoundEngine } from '../audio/soundEngine';
import { VoiceAction, VoiceCommandsController } from '../audio/voiceCommands';
import { Compositor } from '../render/compositor';
import { DomainRenderer } from '../render/domains';
import { ParticleSystem } from '../render/particles';
import { evaluateAllGestures, GestureHysteresisEngine } from '../vision/gestures';
import { MediaPipeVision, visionEngine } from '../vision/mediapipe';

export interface ArEngineOptions {
  canvas: HTMLCanvasElement;
  video: HTMLVideoElement;
  onSnapshot?: (snapshot: EngineSnapshot) => void;
  customSigns?: CustomSign[];
}

export class ArEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly video: HTMLVideoElement;
  private readonly onSnapshot?: (snapshot: EngineSnapshot) => void;

  private readonly vision: MediaPipeVision;
  private readonly compositor: Compositor;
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

  // Hand tracking history for velocity calculation
  private prevHandTips: { x: number; y: number }[] = [];
  private latestHands: HandLandmarks[] = [];
  private isVisionProcessing = false;

  constructor(options: ArEngineOptions) {
    this.canvas = options.canvas;
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Failed to acquire 2D context from canvas');
    this.ctx = ctx;
    this.video = options.video;
    this.onSnapshot = options.onSnapshot;
    this.customSigns = options.customSigns || [];

    this.vision = visionEngine;
    this.compositor = new Compositor();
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
      await this.vision.initialize();
      await this.setupCamera();
      if (!this.micActive) {
        const micOk = await this.sound.initMicrophone();
        this.micActive = micOk;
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

    let stream: MediaStream | null = null;
    try {
      // 1. Try simplified unified video + audio request (laptop-friendly)
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch {
      try {
        // 2. Fallback to video-only if audio/microphone is blocked or unavailable
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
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
      this.video.onloadedmetadata = () => {
        this.video.play().catch(() => {});
        resolve();
      };
    });

    this.cameraReady = true;
    this.simulationMode = false;

    // Use existing audio track directly if present
    const micOk = await this.sound.initMicrophone(stream);
    this.micActive = micOk;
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
    return await this.sound.unlock();
  }

  public toggleVoice(): boolean {
    this.sound.unlock();
    return this.voiceController.toggle();
  }

  public triggerDomainByVoice(domainId: DomainId): void {
    this.sound.unlock();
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

    // Expanding dark-red & crimson distortion shockwave rings
    this.particles.emitShockwave(cx, cy, Math.max(this.canvas.width, this.canvas.height) * 0.72, '#dc2626');
    this.particles.emitShockwave(cx, cy, Math.max(this.canvas.width, this.canvas.height) * 0.45, '#000000');
    setTimeout(() => {
      this.particles.emitShockwave(cx, cy, Math.max(this.canvas.width, this.canvas.height) * 0.58, '#ef4444');
    }, 80);

    // Radial Black Flash jagged branching lightning strikes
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
    return this.latestHands;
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
      this.domainRenderer.triggerScreenShake(16);
      this.sound.playDomainSoundscape(domain);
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
        // If hand sign is already held during chant, trigger immediately
        this.pushSnapshot(true);
        break;
    }
  };

  private loop = (now: number): void => {
    if (!this.isRunning) return;

    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.1);
    this.lastFrameTime = now;

    // 1. FPS Calculation
    this.frameCount++;
    if (now - this.lastFpsCalcTime >= 500) {
      this.currentFps = (this.frameCount * 1000) / (now - this.lastFpsCalcTime);
      this.frameCount = 0;
      this.lastFpsCalcTime = now;
    }

    // 2. Poll Audio / Mic Metrics
    this.micLevel = this.sound.updateVocalMetrics();

    // 3. Vision Detection & Segmentation (Decoupled & Asynchronous outside rAF)
    if (this.cameraReady && !this.simulationMode && this.video.readyState >= 2) {
      this.compositor.updateWebcamFrame(this.video);
      this.triggerAsyncVision();
    }
    const hands = this.latestHands;
    const width = this.canvas.width;
    const height = this.canvas.height;

    // 4. Two-Player Domain Clash Evaluation
    this.evaluateTwoPlayerClash(hands);

    // 5. Gesture Evaluation & Temporal Hysteresis
    const matches = evaluateAllGestures(hands, this.customSigns);
    const topMatch = matches.length > 0 ? matches[0] : null;

    const { chargeProgress, chargingDomain, activeDomain } = this.hysteresis.update(topMatch, now);

    // Update continuous procedural Charge Hum
    this.sound.updateChargeHum(chargeProgress);

    // Play domain soundscape immediately upon domain activation transition
    if (activeDomain !== this.prevActiveDomain && activeDomain !== 'NONE') {
      this.domainRenderer.triggerScreenShake(18);
      this.sound.playDomainSoundscape(activeDomain);
    }
    this.prevActiveDomain = activeDomain;

    // 6. Vocal-Peak Black Flash Timing check:
    // When Charge Ring hits 100% (chargeProgress >= 0.98) and a vocal peak occurs within ±350ms
    const vocalPeakTime = this.sound.getLastVocalPeakTime();
    if (
      chargeProgress >= 0.98 &&
      this.prevChargeProgress < 0.98 &&
      Math.abs(now - vocalPeakTime) <= 350
    ) {
      this.triggerBlackFlash();
    }
    this.prevChargeProgress = chargeProgress;

    // 7. Fingertip Velocity Tracking, Cursed Trails, and Black Flash
    this.updateFingertipPhysics(hands, width, height, chargeProgress, activeDomain);

    // 8. Update Particle Pool & Domain Animations
    this.particles.update(dt);
    this.domainRenderer.update(
      dt,
      this.isClashActive ? this.clashDomainLeft : activeDomain,
      this.particles,
      width,
      height
    );

    // 9. Composite All Layers
    this.compositor.composite(
      this.ctx,
      width,
      height,
      activeDomain,
      chargingDomain,
      chargeProgress,
      now * 0.001,
      this.domainRenderer,
      this.particles,
      hands,
      this.micLevel,
      this.simulationMode,
      this.showLandmarks,
      this.isClashActive,
      this.clashRatio,
      this.clashDomainLeft,
      this.clashDomainRight
    );

    // 10. Throttled Snapshot Push to React (~10 Hz)
    if (now - this.lastSnapshotTime >= this.SNAPSHOT_INTERVAL_MS) {
      this.lastSnapshotTime = now;
      this.pushSnapshot(false, matches);
    }

    this.animFrameId = requestAnimationFrame(this.loop);
  };

  /**
   * Two-Player Clash Detection:
   * Triggers when Left player (x < 0.5) and Right player (x >= 0.5) simultaneously
   * hold two different valid domain signs.
   */
  private evaluateTwoPlayerClash(hands: HandLandmarks[]): void {
    if (hands.length < 2) return;

    const leftHands = hands.filter((h) => h[0].x < 0.48);
    const rightHands = hands.filter((h) => h[0].x >= 0.52);

    if (leftHands.length > 0 && rightHands.length > 0) {
      const leftMatches = evaluateAllGestures(leftHands, this.customSigns);
      const rightMatches = evaluateAllGestures(rightHands, this.customSigns);

      const validLeft = leftMatches.find((m) => m.confidence >= 0.72 && m.domainId !== 'NONE');
      const validRight = rightMatches.find((m) => m.confidence >= 0.72 && m.domainId !== 'NONE');

      if (validLeft && validRight && validLeft.domainId !== validRight.domainId) {
        if (!this.isClashActive) {
          this.isClashActive = true;
          this.domainRenderer.triggerScreenShake(22);
          this.sound.playDomainSoundscape(validLeft.domainId);
        }
        this.clashDomainLeft = validLeft.domainId;
        this.clashDomainRight = validRight.domainId;

        // Dynamic barrier position based on average hand positions
        const avgLeftX = leftHands.reduce((acc, h) => acc + h[9].x, 0) / leftHands.length;
        const avgRightX = rightHands.reduce((acc, h) => acc + h[9].x, 0) / rightHands.length;
        const targetRatio = (avgLeftX + avgRightX) / 2;
        this.clashRatio = Math.max(0.25, Math.min(0.75, targetRatio));
      }
    }
  }

  /**
   * Asynchronous decoupled vision detection loop.
   * Runs outside requestAnimationFrame so rendering stays pinned at 60 FPS.
   */
  private triggerAsyncVision(): void {
    if (this.isVisionProcessing || !this.cameraReady || this.simulationMode || this.video.readyState < 2) {
      return;
    }
    this.isVisionProcessing = true;

    setTimeout(() => {
      try {
        if (!this.isRunning || this.video.readyState < 2) return;
        const vNow = performance.now();

        // 1. Hand tracking
        const hands = this.vision.detectHands(this.video, vNow);
        this.latestHands = hands;

        // 2. Selfie segmentation
        const segResult = this.vision.segment(this.video, vNow);
        if (segResult?.confidenceMasks && segResult.confidenceMasks.length > 0) {
          this.compositor.updateSegmentationMask(segResult.confidenceMasks[0], this.invertMask);
        }
      } catch (err) {
        console.warn('Async vision detection error:', err);
      } finally {
        this.isVisionProcessing = false;
      }
    }, 0);
  }

  private updateFingertipPhysics(
    hands: HandLandmarks[],
    width: number,
    height: number,
    chargeProgress: number,
    activeDomain: DomainId
  ): void {
    const currentTips: { x: number; y: number }[] = [];

    for (const hand of hands) {
      for (const tipIdx of [4, 8, 12, 16, 20]) {
        currentTips.push({
          x: hand[tipIdx].x * width,
          y: hand[tipIdx].y * height,
        });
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

      // Continuous rising cursed energy flame wisps from hands when charging or active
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
    };

    this.onSnapshot(snapshot);
  }

  public destroy(): void {
    this.stop();
    this.voiceController.destroy();
    this.sound.destroy();
    if (this.video.srcObject) {
      const stream = this.video.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      this.video.srcObject = null;
    }
    this.vision.close();
  }
}
