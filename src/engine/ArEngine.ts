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
import { WebGLCompositeRenderer } from '../render/webglComposite';
import { WebGLFaceVfxRenderer } from '../render/webglFaceVfx';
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

export interface ArEngineOptions {
  canvas: HTMLCanvasElement;
  video: HTMLVideoElement;
  onSnapshot?: (snapshot: EngineSnapshot) => void;
  customSigns?: CustomSign[];
}

export class ArEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly video: HTMLVideoElement;
  private readonly onSnapshot?: (snapshot: EngineSnapshot) => void;

  private gl: WebGL2RenderingContext | null = null;
  private fallback2dCtx: CanvasRenderingContext2D | null = null;

  // WebGL Renderers
  private compositeRenderer: WebGLCompositeRenderer | null = null;
  private faceVfxRenderer: WebGLFaceVfxRenderer | null = null;

  // Offscreen 2D art canvases
  private readonly bgCanvas: HTMLCanvasElement;
  private readonly bgCtx: CanvasRenderingContext2D;
  private readonly overlayCanvas: HTMLCanvasElement;
  private readonly overlayCtx: CanvasRenderingContext2D;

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

  // Quality & Face Morphing Controls
  private cinematicQuality: CinematicQuality = 'ULTRA';
  private faceMorphEnabled = false; // Default OFF – enabled only when a Domain is active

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

  // Vision tracking results (Decoupled ~28 FPS)
  private prevHandTips: { x: number; y: number }[] = [];
  private latestHands: HandLandmarks[] = [];
  private latestFace: FaceData | null = null;
  private isVisionProcessing = false;

  // Mobile detection & AI throttling
  private readonly isMobile: boolean;
  private lastHandInferenceTime = 0;
  private lastFaceInferenceTime = 0;
  private inferenceRoundRobin = 0; // 0 = hands turn, 1 = face turn
  private readonly MOBILE_INFERENCE_INTERVAL_MS = 66; // ~15 FPS cap on mobile

  constructor(options: ArEngineOptions) {
    this.canvas = options.canvas;
    this.video = options.video;
    this.onSnapshot = options.onSnapshot;
    this.customSigns = options.customSigns || [];

    // Detect mobile viewport or touch device
    this.isMobile =
      window.innerWidth < 768 ||
      navigator.maxTouchPoints > 0 ||
      /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

    if (this.isMobile) {
      this.cinematicQuality = 'BALANCED'; // Disable multi-pass bloom on mobile
    }

    // Attempt WebGL2 Context initialization with high-performance flags
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });

    if (gl) {
      this.gl = gl;
      this.compositeRenderer = new WebGLCompositeRenderer(gl);
      this.faceVfxRenderer = new WebGLFaceVfxRenderer(gl);
    } else {
      console.warn('WebGL2 unavailable, falling back to 2D canvas context');
      const ctx = this.canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('Failed to acquire canvas context');
      this.fallback2dCtx = ctx;
    }

    // Offscreen 2D Art Canvases (Background and Overlay layers)
    // On mobile: use 720×1280 (portrait) offscreen canvases at half resolution
    const offW = this.isMobile ? 720 : 1280;
    const offH = this.isMobile ? 1280 : 720;

    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = offW;
    this.bgCanvas.height = offH;
    const bgCtx = this.bgCanvas.getContext('2d', { alpha: false });
    if (!bgCtx) throw new Error('Failed to create background offscreen context');
    this.bgCtx = bgCtx;

    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.width = offW;
    this.overlayCanvas.height = offH;
    const ovCtx = this.overlayCanvas.getContext('2d', { alpha: true });
    if (!ovCtx) throw new Error('Failed to create overlay offscreen context');
    this.overlayCtx = ovCtx;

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
      await this.vision.initialize({ mobileMode: this.isMobile });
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

    // Mobile-optimised constraints: cap to 640x480@30fps to avoid 4K raw frames
    const mobileConstraints: MediaStreamConstraints = {
      video: {
        facingMode: 'user',
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 30, max: 30 },
      },
      audio: false,
    };

    // Desktop fallback also tries to get audio for voice commands
    const desktopConstraints: MediaStreamConstraints = {
      video: true,
      audio: true,
    };

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia(
        this.isMobile ? mobileConstraints : desktopConstraints
      );
    } catch {
      try {
        // Retry without audio on desktop, or with relaxed video on mobile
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

    // Wait for readyState >= 2 AND videoWidth > 0 before proceeding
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

    // Reuse video stream's audio track if available; otherwise init mic separately
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length > 0) {
      const micOk = await this.sound.initMicrophone(stream);
      this.micActive = micOk;
    } else {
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

    // Trigger MAPPA impact frames and chromatic shock
    if (this.compositeRenderer) {
      this.compositeRenderer.triggerImpactFrames();
    }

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
      this.domainRenderer.triggerScreenShake(18);
      this.sound.playDomainSoundscape(domain);
      domainVoiceMixer.playDomainActivation(domain);
      if (this.compositeRenderer) {
        this.compositeRenderer.triggerImpactFrames();
      }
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
   * Main 60 FPS Render & Simulation Loop
   */
  private loop = (now: number): void => {
    if (!this.isRunning) return;

    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.1);
    const frameTimeMs = now - this.lastFrameTime;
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

    // 3. Vision Detection & Segmentation (Decoupled async loop ~28 FPS)
    if (this.cameraReady && !this.simulationMode && this.video.readyState >= 2) {
      this.triggerAsyncVision();
    }

    const hands = this.latestHands;
    const width = this.canvas.width;
    const height = this.canvas.height;

    // Sync offscreen dimensions
    if (this.bgCanvas.width !== width || this.bgCanvas.height !== height) {
      this.bgCanvas.width = width;
      this.bgCanvas.height = height;
      this.overlayCanvas.width = width;
      this.overlayCanvas.height = height;
    }

    // 4. Two-Player Domain Clash Evaluation
    this.evaluateTwoPlayerClash(hands);

    // 5. Gesture Evaluation & Temporal Hysteresis
    const matches = evaluateAllGestures(hands, this.customSigns);
    const topMatch = matches.length > 0 ? matches[0] : null;
    const { chargeProgress, chargingDomain, activeDomain } = this.hysteresis.update(topMatch, now);

    this.sound.updateChargeHum(chargeProgress);

    // Play domain activation voice line + soundscape upon domain transition
    if (activeDomain !== this.prevActiveDomain && activeDomain !== 'NONE') {
      this.domainRenderer.triggerScreenShake(20);
      this.sound.playDomainSoundscape(activeDomain);
      domainVoiceMixer.playDomainActivation(activeDomain);
      if (this.compositeRenderer) {
        this.compositeRenderer.triggerImpactFrames();
      }
    }
    this.prevActiveDomain = activeDomain;

    // 6. Vocal-Peak Black Flash Timing check
    const vocalPeakTime = this.sound.getLastVocalPeakTime();
    if (
      chargeProgress >= 0.98 &&
      this.prevChargeProgress < 0.98 &&
      Math.abs(now - vocalPeakTime) <= 350
    ) {
      this.triggerBlackFlash();
    }
    this.prevChargeProgress = chargeProgress;

    // 7. Fingertip Physics & Particles
    this.updateFingertipPhysics(hands, width, height, chargeProgress, activeDomain);
    this.particles.update(dt);
    this.domainRenderer.update(
      dt,
      this.isClashActive ? this.clashDomainLeft : activeDomain,
      this.particles,
      width,
      height
    );

    // 8. Render Offscreen 2D Art Layers (Background & Overlays)
    this.render2dBackground(width, height, activeDomain, now * 0.001);
    this.render2dOverlays(width, height, activeDomain, chargingDomain, chargeProgress, hands, now * 0.001);

    // 9. WebGL2 GPU Face Mesh VFX & Film-Grade Post Compositing
    if (this.gl && this.compositeRenderer) {
      // Adaptive Quality Guard
      this.compositeRenderer.updateAdaptiveQuality(frameTimeMs);

      // Compute object-fit: cover scale & center-crop offsets for portrait/landscape alignment
      const cover = this.computeCoverTransform(width, height);
      const coverScale: [number, number] = [cover.scaleX, cover.scaleY];
      const coverOffset: [number, number] = [cover.offsetX, cover.offsetY];
      const hasMask = !this.isMobile;

      // Upload webcam frame to GPU only when ready (keep previous valid frame otherwise)
      if (
        this.cameraReady &&
        !this.simulationMode &&
        this.video.readyState >= 2 &&
        this.video.videoWidth > 0
      ) {
        this.compositeRenderer.uploadWebcam(this.video);
      }

      // Upload offscreen 2D art layers to GPU textures
      this.compositeRenderer.uploadCanvasTexture(this.bgCanvas, 'DOMAIN_BG');
      this.compositeRenderer.uploadCanvasTexture(this.overlayCanvas, 'OVERLAY');

      // Render 3D Face Mesh & Eye VFX to face FBO
      if (this.faceVfxRenderer && this.compositeRenderer.faceVfxFbo) {
        const gl = this.gl;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.compositeRenderer.faceVfxFbo);
        gl.viewport(0, 0, width, height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        // Auto-enable Face FX when domain is active; keep OFF on standby
        const shouldRunFaceVfx = this.faceMorphEnabled || activeDomain !== 'NONE';
        if (shouldRunFaceVfx && this.latestFace) {
          this.faceVfxRenderer.updateLandmarks(this.latestFace);
          this.faceVfxRenderer.render(
            width,
            height,
            this.compositeRenderer.webcamTex!,
            this.compositeRenderer.hairMaskTex!,
            activeDomain,
            activeDomain !== 'NONE' ? 1.0 : chargeProgress,
            now * 0.001,
            this.latestFace,
            coverScale,
            coverOffset,
            hasMask
          );
        }
      }

      // Run Film-Grade Composite, Volumetric Light Wrap, Bloom, and Post-Processing Pass
      const headX = this.latestFace ? this.latestFace.headX : 0;
      const headY = this.latestFace ? this.latestFace.headY : 0;
      const ultraQuality = this.isMobile ? false : this.cinematicQuality === 'ULTRA';

      this.compositeRenderer.compositeAndPostProcess(
        this.canvas,
        this.isClashActive ? this.clashDomainLeft : activeDomain,
        activeDomain !== 'NONE' ? 1.0 : chargeProgress,
        now * 0.001,
        headX,
        headY,
        this.simulationMode,
        ultraQuality,
        dt,
        coverScale,
        coverOffset,
        hasMask
      );
    } else if (this.fallback2dCtx) {
      // 2D Fallback
      this.fallback2dCtx.drawImage(this.bgCanvas, 0, 0);
      this.fallback2dCtx.drawImage(this.overlayCanvas, 0, 0);
    }

    // 10. Throttled Snapshot Push to React (~10 Hz)
    if (now - this.lastSnapshotTime >= this.SNAPSHOT_INTERVAL_MS) {
      this.lastSnapshotTime = now;
      this.pushSnapshot(false, matches);
    }

    this.animFrameId = requestAnimationFrame(this.loop);
  };

  /**
   * Decoupled asynchronous vision loop.
   * On mobile: alternating round-robin at ~15 FPS with isInferring mutex.
   * On desktop: runs both hand + face + seg every available frame.
   */
  private triggerAsyncVision(): void {
    if (this.isVisionProcessing || !this.cameraReady || this.simulationMode || this.video.readyState < 2 || this.video.videoWidth === 0) {
      return;
    }
    this.isVisionProcessing = true;

    setTimeout(() => {
      try {
        if (!this.isRunning || this.video.readyState < 2 || this.video.videoWidth === 0) return;
        const vNow = performance.now();

        if (this.isMobile) {
          // ---- MOBILE: alternating round-robin, capped at ~15 FPS ----
          if (this.inferenceRoundRobin === 0) {
            // Hands turn
            if (vNow - this.lastHandInferenceTime >= this.MOBILE_INFERENCE_INTERVAL_MS) {
              const rawHands = this.vision.detectHands(this.video, vNow);
              this.latestHands = this.mapHandsToCanvas(rawHands);
              this.lastHandInferenceTime = vNow;
            }
          } else {
            // Face turn (no blendshapes on mobile to save compute)
            if (vNow - this.lastFaceInferenceTime >= this.MOBILE_INFERENCE_INTERVAL_MS) {
              const rawFace = this.vision.detectFace(this.video, vNow);
              this.latestFace = this.mapFaceToCanvas(rawFace);
              this.lastFaceInferenceTime = vNow;
            }
          }
          // Advance round-robin (skip segmentation on mobile entirely)
          this.inferenceRoundRobin = (this.inferenceRoundRobin + 1) % 2;
        } else {
          // ---- DESKTOP: full pipeline every available frame ----
          // 1. Hand tracking
          this.latestHands = this.mapHandsToCanvas(this.vision.detectHands(this.video, vNow));

          // 2. Multiclass Segmentation
          const seg = this.vision.segmentFrame(this.video, vNow);
          if (seg && this.compositeRenderer) {
            this.compositeRenderer.uploadMask(seg.foregroundMask, seg.width, seg.height, false);
            if (seg.hairMask) {
              this.compositeRenderer.uploadMask(seg.hairMask, seg.width, seg.height, true);
            }
          }

          // 3. 3D Face Tracking & 478 Landmarks
          this.latestFace = this.mapFaceToCanvas(this.vision.detectFace(this.video, vNow));
        }
      } catch (err) {
        console.warn('Async vision detection error:', err);
      } finally {
        this.isVisionProcessing = false;
      }
    }, 0);
  }

  /**
   * Computes object-fit: cover scale & center-crop offsets from video dimensions vs canvas size.
   */
  private computeCoverTransform(
    canvasWidth: number,
    canvasHeight: number
  ): { scaleX: number; scaleY: number; offsetX: number; offsetY: number } {
    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;
    if (vw <= 0 || vh <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
      return { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };
    }
    const videoAspect = vw / vh;
    const canvasAspect = canvasWidth / canvasHeight;
    let scaleX = 1;
    let scaleY = 1;
    if (videoAspect > canvasAspect) {
      scaleX = videoAspect / canvasAspect;
    } else {
      scaleY = canvasAspect / videoAspect;
    }
    return {
      scaleX,
      scaleY,
      offsetX: (1 - scaleX) * 0.5,
      offsetY: (1 - scaleY) * 0.5,
    };
  }

  private mapHandsToCanvas(hands: HandLandmarks[]): HandLandmarks[] {
    const { scaleX, scaleY, offsetX, offsetY } = this.computeCoverTransform(
      this.canvas.width,
      this.canvas.height
    );
    if (scaleX === 1 && scaleY === 1) return hands;
    return hands.map((hand) =>
      hand.map((lm) => ({
        x: lm.x * scaleX + offsetX,
        y: lm.y * scaleY + offsetY,
        z: lm.z,
        visibility: lm.visibility,
      }))
    );
  }

  private mapFaceToCanvas(face: FaceData | null): FaceData | null {
    if (!face) return null;
    const { scaleX, scaleY, offsetX, offsetY } = this.computeCoverTransform(
      this.canvas.width,
      this.canvas.height
    );
    if (scaleX === 1 && scaleY === 1) return face;
    return {
      ...face,
      landmarks: face.landmarks.map((lm) => ({
        x: lm.x * scaleX + offsetX,
        y: lm.y * scaleY + offsetY,
        z: lm.z,
        visibility: lm.visibility,
      })),
    };
  }

  private render2dBackground(width: number, height: number, domain: DomainId, time: number): void {
    const ctx = this.bgCtx;
    ctx.save();

    if (this.domainRenderer.screenShake.intensity > 0) {
      ctx.translate(this.domainRenderer.screenShake.x, this.domainRenderer.screenShake.y);
    }

    if (this.isClashActive) {
      const splitX = width * this.clashRatio;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, height);
      ctx.clip();
      this.domainRenderer.renderBackground(ctx, width, height, this.clashDomainLeft, time);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, 0, width - splitX, height);
      ctx.clip();
      this.domainRenderer.renderBackground(ctx, width, height, this.clashDomainRight, time);
      ctx.restore();
    } else if (domain !== 'NONE') {
      this.domainRenderer.renderBackground(ctx, width, height, domain, time);
    } else {
      ctx.fillStyle = '#050508';
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  private render2dOverlays(
    width: number,
    height: number,
    activeDomain: DomainId,
    chargingDomain: DomainId,
    chargeProgress: number,
    hands: HandLandmarks[],
    time: number
  ): void {
    const ctx = this.overlayCtx;
    ctx.clearRect(0, 0, width, height);
    ctx.save();

    if (this.simulationMode && activeDomain !== 'NONE') {
      this.domainRenderer.renderSimulationSilhouette(
        ctx,
        width,
        height,
        this.isClashActive ? this.clashDomainLeft : activeDomain,
        time
      );
    }

    if (this.isClashActive) {
      const splitX = width * this.clashRatio;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, height);
      ctx.clip();
      this.domainRenderer.renderForeground(ctx, width, height, this.clashDomainLeft, time);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, 0, width - splitX, height);
      ctx.clip();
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
      this.domainRenderer.renderForeground(ctx, width, height, activeDomain, time);
    }

    // Draw active particle pool (fingertip trails, embers, lightning, sparks)
    this.particles.draw(ctx);

    // Draw hand landmarks skeleton if HUD enabled
    if (this.showLandmarks && hands.length > 0) {
      this.renderLandmarkSkeletons(ctx, hands, width, height, activeDomain);
    }

    // Draw Charge-up Ring around detected hands
    const currentChargeDomain = chargingDomain !== 'NONE' ? chargingDomain : activeDomain;
    if (chargeProgress > 0 && currentChargeDomain !== 'NONE' && hands.length > 0) {
      const primaryHand = hands[0];
      const center = {
        x: primaryHand[9].x * width,
        y: primaryHand[9].y * height,
      };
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

  private renderLandmarkSkeletons(
    ctx: CanvasRenderingContext2D,
    hands: HandLandmarks[],
    width: number,
    height: number,
    domain: DomainId
  ): void {
    ctx.save();
    const meta = DOMAIN_METADATA[domain];
    const glowColor = meta ? meta.accentColor : 'rgba(168, 85, 247, 0.75)';

    for (const hand of hands) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2;

      for (const [i, j] of HAND_CONNECTIONS) {
        if (!hand[i] || !hand[j]) continue;
        ctx.beginPath();
        ctx.moveTo(hand[i].x * width, hand[i].y * height);
        ctx.lineTo(hand[j].x * width, hand[j].y * height);
        ctx.stroke();
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < hand.length; k++) {
        const pt = hand[k];
        const isTip = k === 4 || k === 8 || k === 12 || k === 16 || k === 20;
        const px = pt.x * width;
        const py = pt.y * height;

        ctx.beginPath();
        ctx.fillStyle = glowColor;
        ctx.globalAlpha = 0.55;
        ctx.arc(px, py, isTip ? 8 : 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.fillStyle = isTip ? '#ffffff' : glowColor;
        ctx.globalAlpha = 0.95;
        ctx.arc(px, py, isTip ? 4 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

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
          domainVoiceMixer.playDomainActivation(validLeft.domainId);
        }
        this.clashDomainLeft = validLeft.domainId;
        this.clashDomainRight = validRight.domainId;

        const avgLeftX = leftHands.reduce((acc, h) => acc + h[9].x, 0) / leftHands.length;
        const avgRightX = rightHands.reduce((acc, h) => acc + h[9].x, 0) / rightHands.length;
        this.clashRatio = Math.max(0.25, Math.min(0.75, (avgLeftX + avgRightX) / 2));
      }
    }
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
      faceData: this.latestFace,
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
    this.compositeRenderer?.destroy();
    this.faceVfxRenderer?.destroy();
  }
}
