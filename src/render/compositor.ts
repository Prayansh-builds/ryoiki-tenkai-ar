import { MPMask } from '@mediapipe/tasks-vision';
import { DOMAIN_METADATA, DomainId, HandLandmarks } from '../types/domain';
import { DomainRenderer } from './domains';
import { ParticleSystem } from './particles';

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function getDomainRimColor(domain: DomainId): string {
  const meta = DOMAIN_METADATA[domain];
  return meta ? meta.accentColor : 'rgba(168, 85, 247, 0.75)';
}

export class Compositor {
  // Reusable offscreen canvases (never recreate per frame)
  private readonly mirroredWebcamCanvas: HTMLCanvasElement;
  private readonly mirroredWebcamCtx: CanvasRenderingContext2D;

  private readonly maskCanvas: HTMLCanvasElement;
  private readonly maskCtx: CanvasRenderingContext2D;
  private maskImageData: ImageData;
  private maskWidth = 256;
  private maskHeight = 144;

  private readonly userCanvas: HTMLCanvasElement;
  private readonly userCtx: CanvasRenderingContext2D;

  private hasValidMask = false;

  constructor() {
    // 1. Offscreen mirrored webcam
    this.mirroredWebcamCanvas = document.createElement('canvas');
    this.mirroredWebcamCanvas.width = 1280;
    this.mirroredWebcamCanvas.height = 720;
    const webCtx = this.mirroredWebcamCanvas.getContext('2d', { alpha: false });
    if (!webCtx) throw new Error('Failed to get mirrored webcam 2d context');
    this.mirroredWebcamCtx = webCtx;

    // 2. Offscreen mask canvas (256x144 default)
    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = this.maskWidth;
    this.maskCanvas.height = this.maskHeight;
    const mCtx = this.maskCanvas.getContext('2d', { willReadFrequently: true });
    if (!mCtx) throw new Error('Failed to get mask 2d context');
    this.maskCtx = mCtx;
    this.maskImageData = this.maskCtx.createImageData(this.maskWidth, this.maskHeight);

    // 3. Offscreen segmented user canvas
    this.userCanvas = document.createElement('canvas');
    this.userCanvas.width = 1280;
    this.userCanvas.height = 720;
    const uCtx = this.userCanvas.getContext('2d', { alpha: true });
    if (!uCtx) throw new Error('Failed to get user 2d context');
    this.userCtx = uCtx;
  }

  /**
   * Updates the mirrored webcam frame into the reusable offscreen canvas.
   */
  public updateWebcamFrame(video: HTMLVideoElement): void {
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;

    if (this.mirroredWebcamCanvas.width !== vw || this.mirroredWebcamCanvas.height !== vh) {
      this.mirroredWebcamCanvas.width = vw;
      this.mirroredWebcamCanvas.height = vh;
    }

    this.mirroredWebcamCtx.save();
    // Mirror horizontally so the user sees a natural mirror reflection
    this.mirroredWebcamCtx.translate(vw, 0);
    this.mirroredWebcamCtx.scale(-1, 1);
    this.mirroredWebcamCtx.drawImage(video, 0, 0, vw, vh);
    this.mirroredWebcamCtx.restore();
  }

  /**
   * Ingests segmentation mask from MediaPipe and mirrors it into the reusable mask canvas.
   */
  public updateSegmentationMask(mask: MPMask | null, invertMask: boolean): void {
    if (!mask) {
      this.hasValidMask = false;
      return;
    }

    const mw = mask.width;
    const mh = mask.height;

    if (this.maskWidth !== mw || this.maskHeight !== mh) {
      this.maskWidth = mw;
      this.maskHeight = mh;
      this.maskCanvas.width = mw;
      this.maskCanvas.height = mh;
      this.maskImageData = this.maskCtx.createImageData(mw, mh);
    }

    const floatData = mask.getAsFloat32Array();
    const pixel32 = new Uint32Array(this.maskImageData.data.buffer);

    for (let y = 0; y < mh; y++) {
      const rowOffset = y * mw;
      for (let x = 0; x < mw; x++) {
        const srcIdx = rowOffset + x;
        // Mirror horizontally to match mirrored camera
        const destX = mw - 1 - x;
        const destIdx = rowOffset + destX;

        let conf = floatData[srcIdx];
        if (invertMask) {
          conf = 1.0 - conf;
        }

        const alpha = Math.min(255, Math.max(0, (conf * 255) | 0));
        // Little-endian 32-bit RGBA: (A << 24) | 0x00FFFFFF
        pixel32[destIdx] = (alpha << 24) | 0x00ffffff;
      }
    }

    this.maskCtx.putImageData(this.maskImageData, 0, 0);
    this.hasValidMask = true;
  }

  /**
   * Main multi-layer compositing function.
   * NOTE: Never applies CSS scaleX(-1) to the destination canvas.
   */
  public composite(
    mainCtx: CanvasRenderingContext2D,
    width: number,
    height: number,
    activeDomain: DomainId,
    chargingDomain: DomainId,
    chargeProgress: number,
    time: number,
    domainRenderer: DomainRenderer,
    particles: ParticleSystem,
    hands: HandLandmarks[],
    micLevel: number,
    isSimulationMode: boolean,
    showLandmarks: boolean,
    isClashActive = false,
    clashRatio = 0.5,
    clashDomainLeft: DomainId = 'UNLIMITED_VOID',
    clashDomainRight: DomainId = 'MALEVOLENT_SHRINE'
  ): void {
    const isDomainActive = activeDomain !== 'NONE' || isClashActive;

    // Apply Screen Shake offset if active
    mainCtx.save();
    if (domainRenderer.screenShake.intensity > 0) {
      mainCtx.translate(domainRenderer.screenShake.x, domainRenderer.screenShake.y);
    }

    // LAYER 1: Background
    if (isClashActive) {
      const splitX = width * clashRatio;

      mainCtx.save();
      mainCtx.beginPath();
      mainCtx.rect(0, 0, splitX, height);
      mainCtx.clip();
      domainRenderer.renderBackground(mainCtx, width, height, clashDomainLeft, time);
      mainCtx.restore();

      mainCtx.save();
      mainCtx.beginPath();
      mainCtx.rect(splitX, 0, width - splitX, height);
      mainCtx.clip();
      domainRenderer.renderBackground(mainCtx, width, height, clashDomainRight, time);
      mainCtx.restore();
    } else if (isDomainActive) {
      domainRenderer.renderBackground(mainCtx, width, height, activeDomain, time);
    } else {
      // Standby / charging: render standard mirrored webcam background
      if (!isSimulationMode) {
        mainCtx.drawImage(this.mirroredWebcamCanvas, 0, 0, width, height);
      } else {
        // Dark obsidian standby backdrop for simulation mode
        mainCtx.fillStyle = '#050508';
        mainCtx.fillRect(0, 0, width, height);
      }
    }

    // LAYER 2: Segmented User Foreground
    if (isDomainActive) {
      if (!isSimulationMode && this.hasValidMask) {
        // Prepare masked user in offscreen buffer
        if (this.userCanvas.width !== width || this.userCanvas.height !== height) {
          this.userCanvas.width = width;
          this.userCanvas.height = height;
        }

        this.userCtx.clearRect(0, 0, width, height);
        this.userCtx.drawImage(this.mirroredWebcamCanvas, 0, 0, width, height);

        // Apply smooth segmentation mask via destination-in
        this.userCtx.save();
        this.userCtx.globalCompositeOperation = 'destination-in';
        this.userCtx.imageSmoothingEnabled = true;
        this.userCtx.imageSmoothingQuality = 'high';
        this.userCtx.drawImage(this.maskCanvas, 0, 0, width, height);
        this.userCtx.restore();

        // 1. Ethereal Cursed Energy Rim Aura behind user (GPU-accelerated, zero CPU blur)
        mainCtx.save();
        mainCtx.globalCompositeOperation = 'lighter';
        mainCtx.globalAlpha = 0.35 + Math.sin(time * 4) * 0.12;
        // Draw slightly dilated mask for soft energetic aura silhouette
        mainCtx.drawImage(this.maskCanvas, -4, -4, width + 8, height + 8);
        mainCtx.restore();

        // 2. Crisp, full-framerate segmented user (NO CPU shadowBlur!)
        mainCtx.drawImage(this.userCanvas, 0, 0, width, height);
      } else if (isSimulationMode) {
        // Render sleek stylized cursed humanoid silhouette
        this.renderSimulationSilhouette(mainCtx, width, height, activeDomain, time);
      }
    }

    // LAYER 3: Domain Foreground Effects, Particles, Skeleton & Charge Ring
    if (isClashActive) {
      const splitX = width * clashRatio;

      mainCtx.save();
      mainCtx.beginPath();
      mainCtx.rect(0, 0, splitX, height);
      mainCtx.clip();
      domainRenderer.renderForeground(mainCtx, width, height, clashDomainLeft, time);
      mainCtx.restore();

      mainCtx.save();
      mainCtx.beginPath();
      mainCtx.rect(splitX, 0, width - splitX, height);
      mainCtx.clip();
      domainRenderer.renderForeground(mainCtx, width, height, clashDomainRight, time);
      mainCtx.restore();

      domainRenderer.renderClashBarrier(
        mainCtx,
        width,
        height,
        clashRatio,
        time,
        clashDomainLeft,
        clashDomainRight
      );
    } else if (isDomainActive) {
      domainRenderer.renderForeground(mainCtx, width, height, activeDomain, time);
    }

    // Draw active particle pool (fingertip trails, embers, lightning, sparks)
    particles.draw(mainCtx);

    // Draw hand landmarks skeleton if HUD / landmarks enabled
    if (showLandmarks && hands.length > 0) {
      this.renderLandmarkSkeletons(mainCtx, hands, width, height, activeDomain);
    }

    // Draw Charge-up Ring around detected hands
    const currentChargeDomain = chargingDomain !== 'NONE' ? chargingDomain : activeDomain;
    if (chargeProgress > 0 && currentChargeDomain !== 'NONE' && hands.length > 0) {
      const primaryHand = hands[0];
      const center = {
        x: primaryHand[9].x * width,
        y: primaryHand[9].y * height,
      };
      domainRenderer.renderChargeRing(
        mainCtx,
        center,
        chargeProgress,
        currentChargeDomain,
        micLevel,
        time
      );
    }

    // LAYER 4: Dynamic Cinematic Vignette & Ambient Lighting
    if (isDomainActive) {
      mainCtx.save();
      const cx = width / 2;
      const cy = height * 0.45;
      const maxR = Math.max(width, height) * 0.72;
      const vig = mainCtx.createRadialGradient(cx, cy, maxR * 0.32, cx, cy, maxR);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(0.68, 'rgba(0, 0, 0, 0.22)');
      vig.addColorStop(1, 'rgba(2, 3, 7, 0.78)');
      mainCtx.fillStyle = vig;
      mainCtx.fillRect(0, 0, width, height);
      mainCtx.restore();
    }

    mainCtx.restore();
  }

  /**
   * Draws a stylized humanoid silhouette when running in camera-less Simulation Mode.
   */
  private renderSimulationSilhouette(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    domain: DomainId,
    time: number
  ): void {
    ctx.save();
    const cx = width / 2;
    const cy = height * 0.58;
    const rimColor = getDomainRimColor(domain);

    ctx.shadowColor = rimColor;
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#0a0a0f';
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2;

    // Head
    ctx.beginPath();
    ctx.arc(cx, cy - 130, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Torso & Shoulders
    ctx.beginPath();
    ctx.moveTo(cx - 110, cy + 180);
    ctx.lineTo(cx - 95, cy - 60);
    ctx.quadraticCurveTo(cx - 85, cy - 90, cx - 40, cy - 85);
    ctx.lineTo(cx + 40, cy - 85);
    ctx.quadraticCurveTo(cx + 85, cy - 90, cx + 95, cy - 60);
    ctx.lineTo(cx + 110, cy + 180);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cursed aura ripple
    ctx.beginPath();
    const auraRadius = 160 + Math.sin(time * 3) * 8;
    ctx.arc(cx, cy - 30, auraRadius, 0, Math.PI * 2);
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draws clean glowing 3D hand landmark skeletons.
   */
  private renderLandmarkSkeletons(
    ctx: CanvasRenderingContext2D,
    hands: HandLandmarks[],
    width: number,
    height: number,
    domain: DomainId
  ): void {
    ctx.save();
    const glowColor = getDomainRimColor(domain);

    for (const hand of hands) {
      // Draw Connections
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2;

      for (const [i, j] of HAND_CONNECTIONS) {
        if (!hand[i] || !hand[j]) continue;
        ctx.beginPath();
        ctx.moveTo(hand[i].x * width, hand[i].y * height);
        ctx.lineTo(hand[j].x * width, hand[j].y * height);
        ctx.stroke();
      }

      // Draw Joint Dots with fast GPU-accelerated double pass (no slow shadowBlur)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < hand.length; k++) {
        const pt = hand[k];
        const isTip = k === 4 || k === 8 || k === 12 || k === 16 || k === 20;
        const px = pt.x * width;
        const py = pt.y * height;

        // Outer glow
        ctx.beginPath();
        ctx.fillStyle = glowColor;
        ctx.globalAlpha = 0.55;
        ctx.arc(px, py, isTip ? 8 : 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Inner bright node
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
}
