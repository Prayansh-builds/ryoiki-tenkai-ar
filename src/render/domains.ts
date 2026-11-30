import { DOMAIN_METADATA, DomainId } from '../types/domain';
import { ParticleSystem } from './particles';

export interface ScreenShake {
  x: number;
  y: number;
  intensity: number;
}

interface SlashArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
}

interface ShadowEye {
  x: number;
  y: number;
  scale: number;
  blinkTimer: number;
  isBlinking: boolean;
}

export class DomainRenderer {
  private slashes: SlashArc[] = [];
  private eyes: ShadowEye[] = [];
  private pachinkoReelState = {
    reels: [7, 7, 7],
    offsets: [0, 0, 0],
    isSpinning: true,
    stopTimer: 0,
  };
  public screenShake: ScreenShake = { x: 0, y: 0, intensity: 0 };

  constructor() {
    for (let i = 0; i < 7; i++) {
      this.eyes.push({
        x: 0.15 + i * 0.12 + (Math.random() - 0.5) * 0.05,
        y: 0.65 + Math.random() * 0.25,
        scale: 0.8 + Math.random() * 0.5,
        blinkTimer: Math.random() * 4 + 1,
        isBlinking: false,
      });
    }
  }

  public triggerScreenShake(amount = 12): void {
    this.screenShake.intensity = Math.max(this.screenShake.intensity, amount);
  }

  public update(dt: number, activeDomain: DomainId, particles: ParticleSystem, width: number, height: number): void {
    if (this.screenShake.intensity > 0) {
      this.screenShake.x = (Math.random() - 0.5) * this.screenShake.intensity;
      this.screenShake.y = (Math.random() - 0.5) * this.screenShake.intensity;
      this.screenShake.intensity = Math.max(0, this.screenShake.intensity - dt * 35);
    } else {
      this.screenShake.x = 0;
      this.screenShake.y = 0;
    }

    // Particle emission per domain
    switch (activeDomain) {
      case 'UNLIMITED_VOID':
        if (Math.random() < 0.35) particles.emitVoidShard(width / 2, height / 2, width, height);
        break;

      case 'MALEVOLENT_SHRINE':
        if (Math.random() < 0.6) particles.emitEmber(width, height);
        if (Math.random() < 0.16) {
          const startX = Math.random() * width;
          const startY = Math.random() * height * 0.7;
          const length = 200 + Math.random() * 300;
          const angle = Math.PI * 0.25 + (Math.random() - 0.5) * 0.4;
          this.slashes.push({
            x1: startX,
            y1: startY,
            x2: startX + Math.cos(angle) * length,
            y2: startY + Math.sin(angle) * length,
            life: 0.28,
            maxLife: 0.28,
            color: Math.random() > 0.3 ? '#ffffff' : '#ef4444',
          });
          this.triggerScreenShake(8);
        }
        for (let i = this.slashes.length - 1; i >= 0; i--) {
          this.slashes[i].life -= dt;
          if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
        }
        break;

      case 'CHIMERA_SHADOW':
        if (Math.random() < 0.4) {
          particles.emitInkWisp(Math.random() * width, height * 0.75 + Math.random() * (height * 0.25));
        }
        for (const eye of this.eyes) {
          eye.blinkTimer -= dt;
          if (eye.blinkTimer <= 0) {
            eye.isBlinking = !eye.isBlinking;
            eye.blinkTimer = eye.isBlinking ? 0.18 : Math.random() * 4 + 2;
          }
        }
        break;

      case 'IDLE_DEATH_GAMBLE':
        if (Math.random() < 0.45) {
          particles.emitJackpotSpark(
            width * 0.2 + Math.random() * (width * 0.6),
            height * 0.3 + Math.random() * (height * 0.4)
          );
        }
        this.pachinkoReelState.stopTimer += dt;
        if (this.pachinkoReelState.stopTimer > 2.5) {
          this.pachinkoReelState.isSpinning = false;
          this.pachinkoReelState.offsets = [0, 0, 0];
        } else {
          this.pachinkoReelState.isSpinning = true;
          for (let r = 0; r < 3; r++) {
            this.pachinkoReelState.offsets[r] = (this.pachinkoReelState.offsets[r] + dt * (18 + r * 5)) % 10;
          }
        }
        break;

      case 'COFFIN_IRON_MOUNTAIN':
        if (Math.random() < 0.7) particles.emitLavaEmber(width, height);
        break;

      case 'SELF_EMBODIMENT_PERFECTION':
        if (Math.random() < 0.5) particles.emitSpectralThread(Math.random() * width, Math.random() * height);
        break;

      case 'AUTHENTIC_MUTUAL_LOVE':
        if (Math.random() < 0.5) particles.emitSakuraPetal(width, height);
        break;

      case 'HORIZON_CAPTIVATING_SKANDHA':
        if (Math.random() < 0.35) particles.emitShikigamiFish(width, height);
        break;

      case 'TIME_CELL_MOON_PALACE':
        if (Math.random() < 0.4) particles.emitFilmStrip(width, height);
        break;

      case 'SOUL_SANCTUARY':
        if (Math.random() < 0.5) particles.emitBokehMote(width, height);
        break;

      default:
        break;
    }
  }

  public renderBackground(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    domain: DomainId,
    time: number
  ): void {
    switch (domain) {
      case 'UNLIMITED_VOID':
        this.renderUnlimitedVoidBg(ctx, width, height, time);
        break;
      case 'MALEVOLENT_SHRINE':
        this.renderMalevolentShrineBg(ctx, width, height, time);
        break;
      case 'CHIMERA_SHADOW':
        this.renderChimeraShadowBg(ctx, width, height, time);
        break;
      case 'IDLE_DEATH_GAMBLE':
        this.renderIdleDeathGambleBg(ctx, width, height, time);
        break;
      case 'COFFIN_IRON_MOUNTAIN':
        this.renderCoffinIronMountainBg(ctx, width, height, time);
        break;
      case 'SELF_EMBODIMENT_PERFECTION':
        this.renderSelfEmbodimentPerfectionBg(ctx, width, height, time);
        break;
      case 'WOMB_PROFUSION':
        this.renderWombProfusionBg(ctx, width, height, time);
        break;
      case 'AUTHENTIC_MUTUAL_LOVE':
        this.renderAuthenticMutualLoveBg(ctx, width, height, time);
        break;
      case 'DEADLY_SENTENCING':
        this.renderDeadlySentencingBg(ctx, width, height, time);
        break;
      case 'HORIZON_CAPTIVATING_SKANDHA':
        this.renderHorizonCaptivatingSkandhaBg(ctx, width, height, time);
        break;
      case 'TIME_CELL_MOON_PALACE':
        this.renderTimeCellMoonPalaceBg(ctx, width, height, time);
        break;
      case 'THREEFOLD_AFFLICTION':
        this.renderThreefoldAfflictionBg(ctx, width, height, time);
        break;
      case 'SOUL_SANCTUARY':
        this.renderSoulSanctuaryBg(ctx, width, height, time);
        break;
      default:
        break;
    }
  }

  public renderForeground(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    domain: DomainId,
    time: number
  ): void {
    switch (domain) {
      case 'UNLIMITED_VOID':
        this.renderUnlimitedVoidFg(ctx, width, height, time);
        break;
      case 'MALEVOLENT_SHRINE':
        this.renderMalevolentShrineFg(ctx, width, height);
        break;
      case 'CHIMERA_SHADOW':
        this.renderChimeraShadowFg(ctx, width, height, time);
        break;
      case 'IDLE_DEATH_GAMBLE':
        this.renderIdleDeathGambleFg(ctx, width, height, time);
        break;
      case 'COFFIN_IRON_MOUNTAIN':
        this.renderCoffinIronMountainFg(ctx, width, height, time);
        break;
      case 'SELF_EMBODIMENT_PERFECTION':
        this.renderSelfEmbodimentPerfectionFg(ctx, width, height, time);
        break;
      case 'WOMB_PROFUSION':
        this.renderWombProfusionFg(ctx, width, height, time);
        break;
      case 'AUTHENTIC_MUTUAL_LOVE':
        this.renderAuthenticMutualLoveFg(ctx, width, height, time);
        break;
      case 'DEADLY_SENTENCING':
        this.renderDeadlySentencingFg(ctx, width, height, time);
        break;
      case 'HORIZON_CAPTIVATING_SKANDHA':
        this.renderHorizonCaptivatingSkandhaFg(ctx, width, height, time);
        break;
      case 'TIME_CELL_MOON_PALACE':
        this.renderTimeCellMoonPalaceFg(ctx, width, height, time);
        break;
      case 'THREEFOLD_AFFLICTION':
        this.renderThreefoldAfflictionFg(ctx, width, height, time);
        break;
      case 'SOUL_SANCTUARY':
        this.renderSoulSanctuaryFg(ctx, width, height, time);
        break;
      default:
        break;
    }
  }

  // 1. UNLIMITED VOID (Satoru Gojo)
  private renderUnlimitedVoidBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const cx = width / 2;
    const cy = height * 0.45;
    const maxDim = Math.max(width, height);

    // Deep infinite cosmic gradient
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, maxDim * 0.85);
    grad.addColorStop(0, '#020617');
    grad.addColorStop(0.14, '#0f172a');
    grad.addColorStop(0.32, '#1e1b4b');
    grad.addColorStop(0.65, '#030712');
    grad.addColorStop(1, '#000002');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(cx, cy);

    // Streaking white/violet/cyan starlight warps
    const starCount = 110;
    for (let i = 0; i < starCount; i++) {
      const angle = (i / starCount) * Math.PI * 2 + time * (i % 2 === 0 ? 0.08 : -0.04);
      const speed = ((i * 137.5) % 1) * 0.9 + 0.3;
      const dist = ((time * speed * 260 + i * 31) % (maxDim * 0.72)) + 36;
      const len = dist * 0.18;
      ctx.strokeStyle =
        i % 3 === 0 ? 'rgba(56, 189, 248, 0.78)' : i % 3 === 1 ? 'rgba(192, 132, 252, 0.72)' : 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = i % 4 === 0 ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * dist, Math.sin(angle) * dist);
      ctx.lineTo(Math.cos(angle) * (dist + len), Math.sin(angle) * (dist + len));
      ctx.stroke();
    }

    // Infinite Rotating Black-Hole Event Horizon & Accretion Disk
    const horizonR = Math.min(width, height) * 0.13;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let ring = 0; ring < 6; ring++) {
      ctx.save();
      ctx.rotate(time * (0.25 + ring * 0.08) * (ring % 2 === 0 ? 1 : -1));
      ctx.scale(1, 0.42 + (ring % 3) * 0.12);
      const r = horizonR * (1.25 + ring * 0.38) + Math.sin(time * 2.5 + ring) * 6;
      const diskGrad = ctx.createRadialGradient(0, 0, r * 0.75, 0, 0, r * 1.15);
      diskGrad.addColorStop(0, 'transparent');
      diskGrad.addColorStop(0.5, ring % 2 === 0 ? 'rgba(56, 189, 248, 0.48)' : 'rgba(168, 85, 247, 0.42)');
      diskGrad.addColorStop(0.85, 'rgba(255, 255, 255, 0.85)');
      diskGrad.addColorStop(1, 'transparent');
      ctx.strokeStyle = diskGrad;
      ctx.lineWidth = 8 - ring;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Pitch-black Singularity Core with blinding cyan-white photon ring
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, 0, horizonR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Floating 3D-projected geometric void shards
    for (let s = 0; s < 14; s++) {
      const a = time * 0.45 + (s * Math.PI * 2) / 14;
      const orbitR = Math.min(width, height) * (0.24 + (s % 4) * 0.09);
      const sx = Math.cos(a) * orbitR;
      const sy = Math.sin(a) * orbitR * 0.68;
      const size = 10 + (s % 3) * 7;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(time * 1.2 + s);
      ctx.fillStyle = s % 2 === 0 ? 'rgba(56, 189, 248, 0.35)' : 'rgba(167, 139, 250, 0.35)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.7, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size * 0.7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private renderUnlimitedVoidFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const cx = width / 2;
    const cy = height * 0.45;
    const aura = ctx.createRadialGradient(cx, cy, 30, cx, cy, Math.min(width, height) * 0.65);
    const pulse = Math.sin(time * 2.8) * 0.04;
    aura.addColorStop(0, `rgba(56, 189, 248, ${0.14 + pulse})`);
    aura.addColorStop(0.55, 'rgba(139, 92, 246, 0.08)');
    aura.addColorStop(1, 'transparent');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. MALEVOLENT SHRINE (Ryomen Sukuna)
  private renderMalevolentShrineBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    // Stormy blood-crimson sky with volumetric horizon glow
    const sky = ctx.createRadialGradient(width * 0.5, height * 0.34, 20, width * 0.5, height * 0.5, Math.max(width, height) * 0.9);
    sky.addColorStop(0, '#7f1d1d');
    sky.addColorStop(0.32, '#450a0a');
    sky.addColorStop(0.68, '#1a0204');
    sky.addColorStop(1, '#050001');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Colossal Blood Moon
    const moonX = width * 0.5;
    const moonY = height * 0.3;
    const moonRadius = Math.min(width, height) * 0.21;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const moonAura = ctx.createRadialGradient(moonX, moonY, moonRadius * 0.5, moonX, moonY, moonRadius * 2.1);
    moonAura.addColorStop(0, 'rgba(239, 68, 68, 0.55)');
    moonAura.addColorStop(0.5, 'rgba(153, 27, 27, 0.24)');
    moonAura.addColorStop(1, 'transparent');
    ctx.fillStyle = moonAura;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonRadius * 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const moonGrad = ctx.createRadialGradient(moonX - moonRadius * 0.2, moonY - moonRadius * 0.2, 8, moonX, moonY, moonRadius);
    moonGrad.addColorStop(0, '#fecaca');
    moonGrad.addColorStop(0.45, '#dc2626');
    moonGrad.addColorStop(0.9, '#7f1d1d');
    moonGrad.addColorStop(1, '#2a0404');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonRadius, 0, Math.PI * 2);
    ctx.fill();

    // 3D-Perspective Receding Torii Gate Silhouettes
    for (let layer = 2; layer >= 0; layer--) {
      const scale = 1.0 - layer * 0.24;
      const gateW = Math.min(width * 0.92, 760) * scale;
      const gateLeft = width / 2 - gateW / 2;
      const topY = height * (0.16 + layer * 0.08);
      const colW = 28 * scale;
      ctx.fillStyle = layer === 0 ? '#070102' : layer === 1 ? '#170305' : '#290508';
      ctx.fillRect(gateLeft + gateW * 0.16, topY + 20 * scale, colW, height - topY);
      ctx.fillRect(gateLeft + gateW * 0.84 - colW, topY + 20 * scale, colW, height - topY);
      ctx.fillRect(gateLeft + gateW * 0.1, topY + 75 * scale, gateW * 0.8, 18 * scale);

      // Curved Kasagi Eaves with horned tips
      ctx.beginPath();
      ctx.moveTo(gateLeft, topY + 25 * scale);
      ctx.quadraticCurveTo(width / 2, topY - 12 * scale, gateLeft + gateW, topY + 25 * scale);
      ctx.lineTo(gateLeft + gateW * 1.03, topY - 4 * scale);
      ctx.quadraticCurveTo(width / 2, topY - 40 * scale, gateLeft - gateW * 0.03, topY - 4 * scale);
      ctx.closePath();
      ctx.fill();
    }

    // Reflective Blood Floor Pool
    const floorY = height * 0.76;
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, height);
    floorGrad.addColorStop(0, '#2a0406');
    floorGrad.addColorStop(1, '#050001');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, width, height - floorY);

    // Glowing Demonic Eyes on Altar
    ctx.save();
    ctx.fillStyle = '#ef4444';
    const eyeY = height * 0.49;
    for (let e = -2; e <= 2; e++) {
      if (e === 0) continue;
      if (Math.sin(time * 3 + Math.abs(e)) > -0.7) {
        const ex = width / 2 + e * 44;
        ctx.beginPath();
        ctx.ellipse(ex - 6, eyeY, 5.5, 2.5, -0.15, 0, Math.PI * 2);
        ctx.ellipse(ex + 6, eyeY, 5.5, 2.5, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private renderMalevolentShrineFg(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.save();
    for (const slash of this.slashes) {
      const alpha = slash.life / slash.maxLife;
      ctx.lineCap = 'round';
      ctx.lineWidth = 14 * alpha;
      ctx.strokeStyle = 'rgba(153, 27, 27, 0.55)';
      ctx.beginPath();
      ctx.moveTo(slash.x1, slash.y1);
      ctx.lineTo(slash.x2, slash.y2);
      ctx.stroke();

      ctx.lineWidth = 5 * alpha;
      ctx.strokeStyle = '#ef4444';
      ctx.stroke();

      ctx.lineWidth = 2.2 * alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }

    // Crimson horizon fog
    const fog = ctx.createLinearGradient(0, height * 0.72, 0, height);
    fog.addColorStop(0, 'transparent');
    fog.addColorStop(1, 'rgba(127, 29, 29, 0.35)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, height * 0.72, width, height * 0.28);
    ctx.restore();
  }

  // 3. CHIMERA SHADOW GARDEN (Megumi Fushiguro)
  private renderChimeraShadowBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#020207');
    bg.addColorStop(0.5, '#0b061a');
    bg.addColorStop(1, '#020105');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Creeping Spine Tendrils rising from the abyss
    ctx.save();
    ctx.fillStyle = '#070412';
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.35)';
    ctx.lineWidth = 2;
    for (let t = 0; t < 7; t++) {
      const bx = (width / 6) * t;
      const sway = Math.sin(time * 1.4 + t) * 35;
      const topY = height * (0.18 + (t % 3) * 0.1);
      ctx.beginPath();
      ctx.moveTo(bx - 22, height);
      ctx.quadraticCurveTo(bx + sway * 0.5, height * 0.55, bx + sway, topY);
      ctx.quadraticCurveTo(bx + sway * 0.5 + 14, height * 0.55, bx + 22, height);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Floating Golden-Eyed Frog & Nue Wing Silhouettes
    ctx.save();
    const nueX = width * 0.5 + Math.sin(time * 0.8) * 60;
    const nueY = height * 0.26 + Math.cos(time * 1.2) * 18;
    ctx.fillStyle = 'rgba(10, 6, 20, 0.9)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(nueX, nueY);
    ctx.quadraticCurveTo(nueX - 110, nueY - 55 + Math.sin(time * 4) * 20, nueX - 180, nueY + 10);
    ctx.quadraticCurveTo(nueX - 80, nueY + 20, nueX, nueY + 14);
    ctx.quadraticCurveTo(nueX + 80, nueY + 20, nueX + 180, nueY + 10);
    ctx.quadraticCurveTo(nueX + 110, nueY - 55 + Math.sin(time * 4) * 20, nueX, nueY);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Rising Liquid-Black Shadow Pool with specular indigo ripples
    const tideTop = height * 0.58;
    ctx.fillStyle = '#030206';
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 15) {
      const wave = Math.sin(x * 0.015 - time * 2.4) * 22 + Math.cos(x * 0.03 + time * 1.8) * 10;
      ctx.lineTo(x, tideTop + wave);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Golden Shikigami Eyes emerging from the shadow pool
    ctx.save();
    for (const eye of this.eyes) {
      if (eye.isBlinking) continue;
      const ex = eye.x * width;
      const ey = eye.y * height;
      const s = eye.scale;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(ex - 14 * s, ey, 9 * s, 4.5 * s, 0.15, 0, Math.PI * 2);
      ctx.ellipse(ex + 14 * s, ey, 9 * s, 4.5 * s, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderChimeraShadowFg(ctx: CanvasRenderingContext2D, width: number, height: number, _time: number): void {
    const mist = ctx.createLinearGradient(0, height * 0.78, 0, height);
    mist.addColorStop(0, 'transparent');
    mist.addColorStop(1, 'rgba(6, 2, 16, 0.8)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, height * 0.78, width, height * 0.22);
  }

  // 4. IDLE DEATH GAMBLE (Kinji Hakari)
  private renderIdleDeathGambleBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#0f0524');
    bg.addColorStop(0.5, '#240942');
    bg.addColorStop(1, '#070212');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Perspective Neon Arcade Floor Grid
    ctx.save();
    const horizonY = height * 0.62;
    ctx.strokeStyle = 'rgba(236, 72, 153, 0.32)';
    ctx.lineWidth = 1.5;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(width / 2 + i * 28, horizonY);
      ctx.lineTo(width / 2 + i * 165, height);
      ctx.stroke();
    }
    for (let r = 0; r < 6; r++) {
      const y = horizonY + Math.pow(r / 5, 1.6) * (height - horizonY);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();

    // Dual Volumetric Spotlights
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(width * (dir < 0 ? 0.2 : 0.8), 0);
      ctx.rotate(Math.sin(time * 1.6) * 0.42 * dir);
      const beam = ctx.createLinearGradient(0, 0, 0, height);
      beam.addColorStop(0, dir < 0 ? 'rgba(250, 204, 21, 0.42)' : 'rgba(236, 72, 153, 0.38)');
      beam.addColorStop(1, 'transparent');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(-140, height);
      ctx.lineTo(140, height);
      ctx.lineTo(22, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Giant 7-7-7 Pachinko Reels
    const reelWidth = Math.min(width * 0.22, 145);
    const reelHeight = Math.min(height * 0.42, 270);
    const reelY = height * 0.26;
    const spacing = 18;
    const startX = width / 2 - (reelWidth * 3 + spacing * 2) / 2;

    for (let r = 0; r < 3; r++) {
      const rx = startX + r * (reelWidth + spacing);
      ctx.save();
      ctx.fillStyle = '#090314';
      ctx.strokeStyle = r === 1 ? '#facc15' : '#ec4899';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(rx, reelY, reelWidth, reelHeight, 14);
      ctx.fill();
      ctx.stroke();

      ctx.font = `bold ${Math.round(reelWidth * 0.52)}px 'Space Grotesk', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#facc15';
      ctx.fillText('7', rx + reelWidth / 2, reelY + reelHeight / 2);
      ctx.restore();
    }
  }

  private renderIdleDeathGambleFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    if (!this.pachinkoReelState.isSpinning) {
      ctx.save();
      const flash = Math.sin(time * 8) > 0;
      ctx.font = `900 ${Math.round(Math.min(width * 0.085, 58))}px 'Noto Serif JP', serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = flash ? '#facc15' : '#ffffff';
      ctx.fillText('大当り・JACKPOT 777', width / 2, height * 0.14);
      ctx.restore();
    }
  }

  // 5. COFFIN OF THE IRON MOUNTAIN (Jogo)
  private renderCoffinIronMountainBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#140502');
    bg.addColorStop(0.5, '#431407');
    bg.addColorStop(1, '#9a3412');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // 3D-Perspective Basalt Cavern Pillars with Glowing Magma Fissures
    const pillarCount = 6;
    for (let i = 0; i < pillarCount; i++) {
      const px = (width / (pillarCount - 1)) * i;
      const pw = 52 + (i % 2) * 24;
      ctx.fillStyle = '#090302';
      ctx.fillRect(px - pw / 2, 0, pw, height * 0.78);

      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px - 6, height * 0.08);
      ctx.lineTo(px + 12, height * 0.28);
      ctx.lineTo(px - 10, height * 0.48);
      ctx.lineTo(px + 8, height * 0.68);
      ctx.stroke();
    }

    // Rising Volcanic Boulders
    for (let b = 0; b < 8; b++) {
      const bx = (width * (b + 0.5)) / 8 + Math.sin(time + b) * 18;
      const by = height - ((time * (45 + b * 12) + b * 95) % (height * 0.85));
      const br = 14 + (b % 3) * 10;
      ctx.fillStyle = '#1c0a04';
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Molten Lava Lake
    const lavaTop = height * 0.78;
    const lavaGrad = ctx.createLinearGradient(0, lavaTop, 0, height);
    lavaGrad.addColorStop(0, '#fef08a');
    lavaGrad.addColorStop(0.2, '#f97316');
    lavaGrad.addColorStop(1, '#7c2d12');
    ctx.fillStyle = lavaGrad;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 20) {
      ctx.lineTo(x, lavaTop + Math.sin(x * 0.02 + time * 3.2) * 12);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }

  private renderCoffinIronMountainFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    ctx.save();
    const shimmer = Math.sin(time * 5) * 0.04 + 0.08;
    ctx.fillStyle = `rgba(234, 88, 12, ${shimmer})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 6. SELF-EMBODIMENT OF PERFECTION (Mahito)
  private renderSelfEmbodimentPerfectionBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const bg = ctx.createRadialGradient(width / 2, height / 2, 20, width / 2, height / 2, Math.max(width, height) * 0.75);
    bg.addColorStop(0, '#1e1035');
    bg.addColorStop(0.6, '#0b0616');
    bg.addColorStop(1, '#020105');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Interlocking Giant Pale-Violet Hands framing screen edges with pulsing cursed veins
    ctx.save();
    const handCount = 10;
    for (let i = 0; i < handCount; i++) {
      const isLeft = i % 2 === 0;
      const sx = isLeft ? -10 : width + 10;
      const sy = (height / handCount) * (i + 0.5);
      const reach = 135 + Math.sin(time * 2.2 + i * 0.8) * 38;
      const ex = isLeft ? reach : width - reach;
      const dir = isLeft ? 1 : -1;

      // Forearm & Palm Silhouette
      ctx.strokeStyle = '#d8b4fe';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + dir * reach * 0.5, sy + Math.sin(time + i) * 24, ex, sy);
      ctx.stroke();

      // Pulsing Cursed Veins inside arm
      ctx.strokeStyle = `rgba(168, 85, 247, ${0.6 + Math.sin(time * 5 + i) * 0.35})`;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Articulated Finger Tips
      for (let f = -2; f <= 2; f++) {
        ctx.beginPath();
        ctx.moveTo(ex, sy);
        ctx.lineTo(ex + dir * (28 - Math.abs(f) * 4), sy + f * 12 + Math.sin(time * 3 + f) * 4);
        ctx.strokeStyle = '#e9d5ff';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private renderSelfEmbodimentPerfectionFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.38)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(width * 0.08, height * 0.15 + Math.sin(time * 2) * 15);
    ctx.lineTo(width * 0.92, height * 0.85 - Math.sin(time * 2) * 15);
    ctx.stroke();
    ctx.restore();
  }

  // 7. WOMB PROFUSION (Kenjaku)
  private renderWombProfusionBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const bg = ctx.createRadialGradient(width / 2, height * 0.45, 20, width / 2, height * 0.45, Math.max(width, height) * 0.75);
    bg.addColorStop(0, '#312e81');
    bg.addColorStop(0.5, '#13102e');
    bg.addColorStop(1, '#020108');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Towering 3D-Perspective Cursed Spirit Totem Pillar
    ctx.save();
    ctx.fillStyle = '#070512';
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 110, height);
    ctx.lineTo(width / 2 - 55, height * 0.08);
    ctx.lineTo(width / 2 + 55, height * 0.08);
    ctx.lineTo(width / 2 + 110, height);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Concentric Gravity Distortion Rings
    for (let r = 1; r <= 5; r++) {
      const radius = r * 72 + Math.sin(time * 3 + r) * 14;
      ctx.strokeStyle = r % 2 === 0 ? 'rgba(99, 102, 241, 0.55)' : 'rgba(165, 180, 252, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(width / 2, height * 0.45, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderWombProfusionFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    ctx.save();
    ctx.translate(width / 2, height * 0.45);
    ctx.rotate(time * 0.5);
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 4; a += 0.12) {
      const r = a * 24;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 8. AUTHENTIC MUTUAL LOVE (Yuta Okkotsu)
  private renderAuthenticMutualLoveBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#4c0519');
    sky.addColorStop(0.45, '#9f1239');
    sky.addColorStop(0.7, '#fb7185');
    sky.addColorStop(1, '#1c1917');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const groundY = height * 0.64;
    ctx.fillStyle = '#0c0a09';
    ctx.fillRect(0, groundY, width, height - groundY);

    // Endless 3D-Perspective Field of Planted Katanas
    for (let row = 0; row < 3; row++) {
      const count = 16 + row * 6;
      const yBase = groundY + row * 45;
      const scale = 0.6 + row * 0.28;
      for (let i = 0; i < count; i++) {
        const sx = (width / count) * (i + 0.5) + Math.sin(i * 12 + row) * 14;
        const swordH = (95 + (i % 4) * 20) * scale;
        ctx.strokeStyle = '#f1f5f9';
        ctx.lineWidth = 2.5 * scale;
        ctx.beginPath();
        ctx.moveTo(sx, yBase);
        ctx.lineTo(sx + 8 * scale, yBase - swordH);
        ctx.stroke();

        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 3 * scale;
        ctx.beginPath();
        ctx.moveTo(sx + 2 * scale, yBase - swordH + 18 * scale);
        ctx.lineTo(sx + 14 * scale, yBase - swordH + 18 * scale);
        ctx.stroke();
      }
    }

    // Subtle Cursed Ring Halo in Sky
    ctx.strokeStyle = `rgba(255, 228, 230, ${0.25 + Math.sin(time * 2) * 0.1})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.28, Math.min(width, height) * 0.18, 0, Math.PI * 2);
    ctx.stroke();
  }

  private renderAuthenticMutualLoveFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.3);
    ctx.bezierCurveTo(
      width * 0.3, height * 0.2 + Math.sin(time) * 30,
      width * 0.7, height * 0.4 + Math.cos(time) * 30,
      width, height * 0.2
    );
    ctx.stroke();
    ctx.restore();
  }

  // 9. DEADLY SENTENCING (Hiromi Higuruma)
  private renderDeadlySentencingBg(ctx: CanvasRenderingContext2D, width: number, height: number, _time: number): void {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#171513');
    bg.addColorStop(0.5, '#292524');
    bg.addColorStop(1, '#0c0a09');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // 3D-Perspective Courtroom Pillars
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const depth = (i % 3) + 1;
      const px = width / 2 + side * (width * (0.14 + depth * 0.11));
      const pw = 42 - depth * 6;
      ctx.fillStyle = '#141210';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 2;
      ctx.fillRect(px - pw / 2, 0, pw, height);
      ctx.strokeRect(px - pw / 2, 0, pw, height);
    }

    // Towering Scales of Justice
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4.5;
    const cx = width / 2;
    const cy = height * 0.36;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 90);
    ctx.lineTo(cx, cy + 130);
    ctx.moveTo(cx - 135, cy - 45);
    ctx.lineTo(cx + 135, cy - 45);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx - 135, cy + 30, 38, 0, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 135, cy + 30, 38, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  private renderDeadlySentencingFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    ctx.save();
    ctx.fillStyle = 'rgba(254, 240, 138, 0.25)';
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const px = width * 0.18 + i * (width * 0.22) + Math.sin(time + i) * 20;
      const py = height * 0.28 + (i % 2) * (height * 0.28) + Math.cos(time + i) * 20;
      ctx.strokeRect(px, py, 44, 58);
      ctx.fillRect(px, py, 44, 58);
    }
    ctx.restore();
  }

  // 10. HORIZON OF THE CAPTIVATING SKANDHA (Dagon)
  private renderHorizonCaptivatingSkandhaBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.6);
    sky.addColorStop(0, '#c2410c');
    sky.addColorStop(0.4, '#ea580c');
    sky.addColorStop(0.75, '#fb923c');
    sky.addColorStop(1, '#38bdf8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height * 0.6);

    // Radiant Setting Sun
    ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.56, Math.min(width, height) * 0.14, 0, Math.PI * 2);
    ctx.fill();

    // Multi-layered Turquoise Ocean Waves
    const waterY = height * 0.58;
    const ocean = ctx.createLinearGradient(0, waterY, 0, height);
    ocean.addColorStop(0, '#06b6d4');
    ocean.addColorStop(0.5, '#0891b2');
    ocean.addColorStop(1, '#083344');
    ctx.fillStyle = ocean;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 15) {
      ctx.lineTo(x, waterY + Math.sin(x * 0.015 + time * 3) * 14);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Swaying Palm Silhouettes
    for (const side of [0, 1]) {
      const baseX = side === 0 ? 40 : width - 40;
      const dir = side === 0 ? 1 : -1;
      ctx.fillStyle = '#082f49';
      ctx.beginPath();
      ctx.moveTo(baseX, height);
      ctx.quadraticCurveTo(baseX + dir * 25, height * 0.5, baseX + dir * 65, height * 0.28);
      ctx.lineTo(baseX + dir * 80, height * 0.28);
      ctx.quadraticCurveTo(baseX + dir * 40, height * 0.5, baseX + dir * 15, height);
      ctx.closePath();
      ctx.fill();
    }
  }

  private renderHorizonCaptivatingSkandhaFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    const wave = Math.sin(time * 4) * 8;
    ctx.fillRect(0, height * 0.58 + wave, width, 4);
    ctx.restore();
  }

  // 11. TIME CELL MOON PALACE (Naoya Zenin)
  private renderTimeCellMoonPalaceBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#2e1065');
    bg.addColorStop(0.5, '#4c1d95');
    bg.addColorStop(1, '#0f051d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const mx = width * 0.5;
    const my = height * 0.34;
    const rad = Math.min(width, height) * 0.22;

    ctx.save();
    ctx.fillStyle = '#f87171';
    ctx.beginPath();
    ctx.arc(mx, my, rad, 0, Math.PI * 2);
    ctx.fill();

    // Dual Counter-Rotating 24-FPS Golden Filmstrip Rings
    ctx.translate(mx, my);
    for (let ring = 0; ring < 2; ring++) {
      ctx.save();
      ctx.rotate(time * (ring === 0 ? 0.8 : -0.55));
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([18, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, rad + 32 + ring * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private renderTimeCellMoonPalaceFg(ctx: CanvasRenderingContext2D, width: number, height: number, _time: number): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(width * 0.04, height * 0.04, width * 0.92, height * 0.92);
    ctx.restore();
  }

  // 12. THREEFOLD AFFLICTION (Yorozu)
  private renderThreefoldAfflictionBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#f8fafc');
    bg.addColorStop(0.55, '#e2e8f0');
    bg.addColorStop(1, '#94a3b8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const sx = width / 2;
    const sy = height * 0.38;
    const sRadius = Math.min(width, height) * 0.21 + Math.sin(time * 2) * 5;

    ctx.save();
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(sx, sy, sRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Orbiting Liquid-Metal Shards
    ctx.translate(sx, sy);
    for (let s = 0; s < 8; s++) {
      const angle = time * 1.4 + (s * Math.PI) / 4;
      const dist = sRadius + 48;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.fillRect(Math.cos(angle) * dist - 9, Math.sin(angle) * dist - 9, 18, 18);
      ctx.strokeRect(Math.cos(angle) * dist - 9, Math.sin(angle) * dist - 9, 18, 18);
    }
    ctx.restore();
  }

  private renderThreefoldAfflictionFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.38, Math.min(width, height) * 0.3 + Math.sin(time * 3) * 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 13. SOUL SANCTUARY (Yuji Itadori)
  private renderSoulSanctuaryBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#7c2d12');
    sky.addColorStop(0.35, '#c2410c');
    sky.addColorStop(0.7, '#ea580c');
    sky.addColorStop(1, '#f97316');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.fillStyle = '#1c1917';
    const platY = height * 0.72;
    ctx.fillRect(0, platY, width, height - platY);

    for (let i = 0; i < 5; i++) {
      const px = width * 0.1 + i * (width * 0.2);
      ctx.fillRect(px, height * 0.34, 18, platY - height * 0.34);
    }
    ctx.fillRect(width * 0.05, height * 0.34, width * 0.9, 14);

    ctx.strokeStyle = '#44403c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, platY + 25);
    ctx.lineTo(width, platY + 25);
    ctx.moveTo(0, platY + 55);
    ctx.lineTo(width, platY + 55);
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    for (let r = 1; r <= 3; r++) {
      const rip = (time * 30 + r * 60) % 250;
      ctx.beginPath();
      ctx.arc(width / 2, height * 0.5, rip, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderSoulSanctuaryFg(ctx: CanvasRenderingContext2D, width: number, height: number, _time: number): void {
    ctx.save();
    const flare = ctx.createRadialGradient(width * 0.8, height * 0.2, 20, width * 0.8, height * 0.2, width * 0.6);
    flare.addColorStop(0, 'rgba(251, 146, 60, 0.28)');
    flare.addColorStop(1, 'transparent');
    ctx.fillStyle = flare;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  /**
   * Renders a dramatic backlit anime sorcerer silhouette when running in Simulation Mode.
   */
  public renderSimulationSilhouette(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    domain: DomainId,
    time: number
  ): void {
    if (domain === 'NONE') return;
    const meta = DOMAIN_METADATA[domain];
    const rimColor = meta ? meta.accentColor : '#38bdf8';
    const cx = width / 2;
    const cy = height * 0.62;

    ctx.save();
    // Pulsing Cursed Energy Aura behind silhouette
    ctx.globalCompositeOperation = 'lighter';
    const aura = ctx.createRadialGradient(cx, cy - 40, 20, cx, cy - 40, 210 + Math.sin(time * 3) * 14);
    aura.addColorStop(0, `${rimColor}44`);
    aura.addColorStop(0.6, `${rimColor}18`);
    aura.addColorStop(1, 'transparent');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy - 40, 220, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = '#06060b';
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2.5;

    // Head
    ctx.beginPath();
    ctx.arc(cx, cy - 138, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing Anime Eyes in silhouette
    ctx.fillStyle = rimColor;
    ctx.beginPath();
    ctx.ellipse(cx - 14, cy - 140, 6, 2.5, -0.1, 0, Math.PI * 2);
    ctx.ellipse(cx + 14, cy - 140, 6, 2.5, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Shoulders & Coat Torso
    ctx.fillStyle = '#06060b';
    ctx.beginPath();
    ctx.moveTo(cx - 125, height);
    ctx.lineTo(cx - 98, cy - 62);
    ctx.quadraticCurveTo(cx - 82, cy - 92, cx - 34, cy - 88);
    ctx.lineTo(cx + 34, cy - 88);
    ctx.quadraticCurveTo(cx + 82, cy - 92, cx + 98, cy - 62);
    ctx.lineTo(cx + 125, height);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Renders the intense barrier clash seam for Two-Player Domain Clash mode.
   */
  public renderClashBarrier(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    clashRatio: number,
    time: number,
    domainLeft: DomainId,
    domainRight: DomainId
  ): void {
    const splitX = width * clashRatio + Math.sin(time * 30) * 6;
    const metaLeft = DOMAIN_METADATA[domainLeft] || DOMAIN_METADATA.UNLIMITED_VOID;
    const metaRight = DOMAIN_METADATA[domainRight] || DOMAIN_METADATA.MALEVOLENT_SHRINE;

    ctx.save();
    // Barrier seam glow
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.shadowColor = Math.sin(time * 15) > 0 ? metaLeft.accentColor : metaRight.accentColor;
    ctx.shadowBlur = 24;

    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    const steps = 18;
    for (let i = 1; i <= steps; i++) {
      const y = (height / steps) * i;
      const jitter = (Math.sin(time * 40 + i * 2) * 14) + (Math.random() - 0.5) * 8;
      ctx.lineTo(splitX + jitter, y);
    }
    ctx.stroke();

    // Clash spark bursts along seam
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 14;
    for (let j = 0; j < 5; j++) {
      const sparkY = ((time * 300 + j * 160) % height);
      ctx.beginPath();
      ctx.arc(splitX + (Math.random() - 0.5) * 12, sparkY, 4 + Math.random() * 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Charge-up Ring Renderer:
   * Supports all 13 domains with metadata accent colors.
   */
  public renderChargeRing(
    ctx: CanvasRenderingContext2D,
    center: { x: number; y: number },
    chargeProgress: number,
    domain: DomainId,
    micLevel: number,
    time: number
  ): void {
    if (chargeProgress <= 0.02) return;

    ctx.save();
    const cx = center.x;
    const cy = center.y;

    const baseRadius = 55 + micLevel * 45;
    const pulse = Math.sin(time * 6) * 4;
    const radius = baseRadius + pulse;

    const meta = DOMAIN_METADATA[domain];
    const ringColor = meta.accentColor;

    // Outer backing track
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Active progress arc with fast GPU-accelerated additive glow
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + Math.PI * 2 * Math.min(1, chargeProgress);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Outer luminous halo
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 14 + micLevel * 8;
    ctx.globalAlpha = 0.45;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Sharp, bright energy arc
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.globalAlpha = 0.95;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // Inner orbiting cursed glyph circle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 2.4);
    ctx.setLineDash([8, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(10, radius - 14), 0, Math.PI * 2);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Percentage Label
    ctx.font = "bold 14px 'Space Grotesk', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${Math.round(chargeProgress * 100)}%`, cx, cy);

    ctx.restore();
  }
}
