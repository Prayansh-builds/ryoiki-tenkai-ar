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

  // 1. UNLIMITED VOID
  private renderUnlimitedVoidBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const cx = width / 2;
    const cy = height / 2;

    // Deep cosmic space gradient
    const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(width, height) * 0.85);
    grad.addColorStop(0, '#0a1d3d');
    grad.addColorStop(0.25, '#040d21');
    grad.addColorStop(0.55, '#020612');
    grad.addColorStop(0.85, '#010207');
    grad.addColorStop(1, '#000002');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(cx, cy);

    // Relativistic star streaks warping toward event horizon
    const starCount = 64;
    for (let i = 0; i < starCount; i++) {
      const angle = (i / starCount) * Math.PI * 2 + time * 0.05;
      const speed = ((i * 137.5) % 1) * 0.85 + 0.25;
      const dist = ((time * speed * 240 + i * 28) % (Math.max(width, height) * 0.68)) + 35;
      const len = dist * 0.12;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.65)' : 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = i % 3 === 0 ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * dist, Math.sin(angle) * dist);
      ctx.lineTo(Math.cos(angle) * (dist + len), Math.sin(angle) * (dist + len));
      ctx.stroke();
    }

    // Shimmering dimensional gravity rings (event horizon)
    const ringCount = 5;
    for (let r = 1; r <= ringCount; r++) {
      const baseRadius = r * (Math.min(width, height) * 0.098);
      const pulse = Math.sin(time * 3 + r * 0.8) * 9;
      const radius = baseRadius + pulse;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Glowing outer halo
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.strokeStyle = r % 2 === 0 ? 'rgba(56, 189, 248, 0.4)' : 'rgba(129, 140, 248, 0.35)';
      ctx.lineWidth = r === 2 || r === 4 ? 4 : 2;
      ctx.stroke();

      // Sharp inner bright core
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    // Rotating 4D Crystalline Tesseract Wireframe in the cosmos
    ctx.save();
    ctx.rotate(time * 0.35);
    const boxSize = Math.min(width, height) * 0.14;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-boxSize, -boxSize, boxSize * 2, boxSize * 2);
    ctx.rotate(Math.PI / 4 + time * 0.2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.strokeRect(-boxSize * 0.7, -boxSize * 0.7, boxSize * 1.4, boxSize * 1.4);
    ctx.restore();

    ctx.restore();
  }

  private renderUnlimitedVoidFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const cx = width / 2;
    const cy = height / 2;
    // Volumetric pulsing cosmic aura
    const aura = ctx.createRadialGradient(cx, cy, 30, cx, cy, Math.min(width, height) * 0.6);
    const pulse = Math.sin(time * 2.5) * 0.03;
    aura.addColorStop(0, `rgba(56, 189, 248, ${0.12 + pulse})`);
    aura.addColorStop(0.5, 'rgba(99, 102, 241, 0.06)');
    aura.addColorStop(1, 'transparent');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. MALEVOLENT SHRINE
  private renderMalevolentShrineBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    // Stormy blood-crimson sky gradient with dynamic ambient lighting
    const sky = ctx.createRadialGradient(
      width * 0.5,
      height * 0.32,
      20,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.85
    );
    sky.addColorStop(0, '#5a0a0d');
    sky.addColorStop(0.35, '#3b0608');
    sky.addColorStop(0.7, '#1a0204');
    sky.addColorStop(1, '#080102');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Eerie Colossal Blood Moon with dual radiant corona
    const moonX = width * 0.5;
    const moonY = height * 0.32;
    const moonRadius = Math.min(width, height) * 0.2;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Outer atmospheric glow
    const moonAura = ctx.createRadialGradient(moonX, moonY, moonRadius * 0.6, moonX, moonY, moonRadius * 1.8);
    moonAura.addColorStop(0, 'rgba(239, 68, 68, 0.45)');
    moonAura.addColorStop(0.5, 'rgba(185, 28, 28, 0.2)');
    moonAura.addColorStop(1, 'transparent');
    ctx.fillStyle = moonAura;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonRadius * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Solid Blood Moon disk with crater texture gradient
    const moonGrad = ctx.createRadialGradient(moonX - moonRadius * 0.25, moonY - moonRadius * 0.25, 10, moonX, moonY, moonRadius);
    moonGrad.addColorStop(0, '#fca5a5');
    moonGrad.addColorStop(0.5, '#dc2626');
    moonGrad.addColorStop(0.85, '#991b1b');
    moonGrad.addColorStop(1, '#450a0a');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonRadius, 0, Math.PI * 2);
    ctx.fill();

    // Silhouette: Multi-Tiered Weathered Demonic Torii Gate & Skull Mountain
    ctx.save();
    ctx.fillStyle = '#060102';
    const shrineBaseY = height * 0.74;
    const shrineWidth = Math.min(width * 0.9, 720);
    const shrineLeft = width / 2 - shrineWidth / 2;

    // Dual Massive Pillar Columns
    ctx.fillRect(shrineLeft + shrineWidth * 0.18, height * 0.22, 28, height * 0.58);
    ctx.fillRect(shrineLeft + shrineWidth * 0.82 - 28, height * 0.22, 28, height * 0.58);

    // Lower straight crossbeam (Nuki)
    ctx.fillRect(shrineLeft + shrineWidth * 0.12, height * 0.32, shrineWidth * 0.76, 18);

    // Upper Curved Grand Roof Eaves (Kasagi) with dramatic upward horn tips
    ctx.beginPath();
    ctx.moveTo(shrineLeft + shrineWidth * 0.04, height * 0.25);
    ctx.quadraticCurveTo(width / 2, height * 0.19, shrineLeft + shrineWidth * 0.96, height * 0.25);
    ctx.lineTo(shrineLeft + shrineWidth * 0.98, height * 0.21);
    ctx.quadraticCurveTo(width / 2, height * 0.14, shrineLeft + shrineWidth * 0.02, height * 0.21);
    ctx.closePath();
    ctx.fill();

    // Central Demonic Shrine Roof Peak
    ctx.beginPath();
    ctx.moveTo(width / 2 - 130, shrineBaseY);
    ctx.lineTo(width / 2 - 100, height * 0.44);
    ctx.quadraticCurveTo(width / 2 - 160, height * 0.32, width / 2 - 90, height * 0.35);
    ctx.lineTo(width / 2, height * 0.38);
    ctx.quadraticCurveTo(width / 2 + 160, height * 0.32, width / 2 + 90, height * 0.35);
    ctx.lineTo(width / 2 + 100, height * 0.44);
    ctx.lineTo(width / 2 + 130, shrineBaseY);
    ctx.closePath();
    ctx.fill();

    // Glowing Demonic Eyes in the dark altar base
    ctx.save();
    ctx.fillStyle = '#ef4444';
    const eyeY = height * 0.48;
    for (let e = -2; e <= 2; e++) {
      if (e === 0) continue;
      const ex = width / 2 + e * 45;
      const eyeBlink = Math.sin(time * 3 + Math.abs(e)) > -0.7;
      if (eyeBlink) {
        ctx.beginPath();
        ctx.ellipse(ex - 6, eyeY, 5, 2.5, -0.15, 0, Math.PI * 2);
        ctx.ellipse(ex + 6, eyeY, 5, 2.5, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.restore();
  }

  private renderMalevolentShrineFg(ctx: CanvasRenderingContext2D, _width: number, _height: number): void {
    ctx.save();
    for (const slash of this.slashes) {
      const alpha = slash.life / slash.maxLife;
      ctx.globalAlpha = alpha;

      // 1. Wide crimson blade shockwave
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = 12 * alpha;
      ctx.strokeStyle = '#991b1b';
      ctx.globalAlpha = alpha * 0.55;
      ctx.beginPath();
      ctx.moveTo(slash.x1, slash.y1);
      ctx.lineTo(slash.x2, slash.y2);
      ctx.stroke();
      ctx.restore();

      // 2. High-speed bright red blade wake
      ctx.lineWidth = 5 * alpha;
      ctx.strokeStyle = '#ef4444';
      ctx.stroke();

      // 3. Razor-sharp white-hot cutting edge (Cleave/Dismantle)
      ctx.lineWidth = 2 * alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. CHIMERA SHADOW GARDEN
  private renderChimeraShadowBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#020307');
    bg.addColorStop(0.55, '#090514');
    bg.addColorStop(1, '#020205');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const tideTop = height * 0.55;
    ctx.fillStyle = '#030206';
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 15) {
      const wave = Math.sin(x * 0.015 - time * 2.2) * 22 + Math.cos(x * 0.028 + time * 1.8) * 10;
      ctx.lineTo(x, tideTop + wave);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    for (const eye of this.eyes) {
      if (eye.isBlinking) continue;
      const ex = eye.x * width;
      const ey = eye.y * height;
      const s = eye.scale;
      ctx.fillStyle = '#facc15';
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.ellipse(ex - 14 * s, ey, 9 * s, 4.5 * s, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(ex + 14 * s, ey, 9 * s, 4.5 * s, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderChimeraShadowFg(ctx: CanvasRenderingContext2D, width: number, height: number, _time: number): void {
    const mist = ctx.createLinearGradient(0, height * 0.8, 0, height);
    mist.addColorStop(0, 'transparent');
    mist.addColorStop(1, 'rgba(5, 2, 10, 0.7)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, height * 0.8, width, height * 0.2);
  }

  // 4. IDLE DEATH GAMBLE
  private renderIdleDeathGambleBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#0f0524');
    bg.addColorStop(0.5, '#1e0836');
    bg.addColorStop(1, '#0a0217');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    const beamAngle1 = Math.sin(time * 1.5) * 0.45;
    ctx.translate(width * 0.2, 0);
    ctx.rotate(beamAngle1);
    const beam1 = ctx.createLinearGradient(0, 0, 0, height);
    beam1.addColorStop(0, 'rgba(250, 204, 21, 0.4)');
    beam1.addColorStop(1, 'transparent');
    ctx.fillStyle = beam1;
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(-120, height);
    ctx.lineTo(120, height);
    ctx.lineTo(20, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const reelWidth = Math.min(width * 0.22, 140);
    const reelHeight = Math.min(height * 0.42, 280);
    const reelY = height * 0.28;
    const spacing = 18;
    const totalW = reelWidth * 3 + spacing * 2;
    const startX = width / 2 - totalW / 2;

    for (let r = 0; r < 3; r++) {
      const rx = startX + r * (reelWidth + spacing);
      ctx.save();
      ctx.fillStyle = '#090314';
      ctx.strokeStyle = r === 1 ? '#facc15' : '#ec4899';
      ctx.lineWidth = 3;
      ctx.shadowColor = r === 1 ? '#facc15' : '#ec4899';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.roundRect(rx, reelY, reelWidth, reelHeight, 14);
      ctx.fill();
      ctx.stroke();

      ctx.font = `bold ${Math.round(reelWidth * 0.52)}px 'Space Grotesk', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#facc15';
      ctx.shadowColor = '#eab308';
      ctx.shadowBlur = 12;
      ctx.fillText('7', rx + reelWidth / 2, reelY + reelHeight / 2);
      ctx.restore();
    }
  }

  private renderIdleDeathGambleFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    if (!this.pachinkoReelState.isSpinning) {
      ctx.save();
      const flash = Math.sin(time * 8) > 0;
      ctx.font = `900 ${Math.round(Math.min(width * 0.1, 64))}px 'Noto Serif JP', serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = flash ? '#facc15' : '#ffffff';
      ctx.shadowColor = '#ec4899';
      ctx.shadowBlur = 24;
      ctx.fillText('大当り・JACKPOT 777', width / 2, height * 0.16);
      ctx.restore();
    }
  }

  // 5. COFFIN OF THE IRON MOUNTAIN (Jogo)
  private renderCoffinIronMountainBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#1c0702');
    bg.addColorStop(0.5, '#431407');
    bg.addColorStop(1, '#7c2d12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Cracked Basalt Pillars
    ctx.fillStyle = '#0a0302';
    const pillarCount = 6;
    for (let i = 0; i < pillarCount; i++) {
      const px = (width / (pillarCount - 1)) * i;
      const pw = 45 + (i % 2) * 20;
      ctx.fillRect(px - pw / 2, 0, pw, height * 0.7);

      // Glowing cracks
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(px, height * 0.1);
      ctx.lineTo(px + 10, height * 0.3);
      ctx.lineTo(px - 8, height * 0.5);
      ctx.stroke();
    }

    // Molten Lava Base Lake
    const lavaTop = height * 0.78;
    const lavaGrad = ctx.createLinearGradient(0, lavaTop, 0, height);
    lavaGrad.addColorStop(0, '#f97316');
    lavaGrad.addColorStop(0.5, '#ea580c');
    lavaGrad.addColorStop(1, '#9a3412');
    ctx.fillStyle = lavaGrad;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 20) {
      const wave = Math.sin(x * 0.02 + time * 3) * 12;
      ctx.lineTo(x, lavaTop + wave);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }

  private renderCoffinIronMountainFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    // Heat shimmer waves
    ctx.save();
    const shimmer = Math.sin(time * 5) * 0.05 + 0.1;
    ctx.fillStyle = `rgba(234, 88, 12, ${shimmer})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 6. SELF-EMBODIMENT OF PERFECTION (Mahito)
  private renderSelfEmbodimentPerfectionBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    ctx.fillStyle = '#05030a';
    ctx.fillRect(0, 0, width, height);

    // Pale-violet spectral hands reaching from edges
    ctx.save();
    ctx.strokeStyle = '#c084fc';
    ctx.shadowColor = '#a855f7';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.5;

    const reachCount = 10;
    for (let i = 0; i < reachCount; i++) {
      const isLeft = i % 2 === 0;
      const sx = isLeft ? 0 : width;
      const sy = (height / reachCount) * (i + 0.5);
      const reach = 100 + Math.sin(time * 2 + i) * 35;
      const ex = isLeft ? reach : width - reach;

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(isLeft ? reach * 0.5 : width - reach * 0.5, sy + Math.sin(time + i) * 20, ex, sy);
      ctx.stroke();

      // Hand palm/fingers
      ctx.beginPath();
      ctx.arc(ex, sy, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#e9d5ff';
      ctx.fill();
    }
    ctx.restore();
  }

  private renderSelfEmbodimentPerfectionFg(ctx: CanvasRenderingContext2D, width: number, height: number, _time: number): void {
    // Stitched soul suture lines
    ctx.save();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(width * 0.1, height * 0.2);
    ctx.lineTo(width * 0.9, height * 0.8);
    ctx.stroke();
    ctx.restore();
  }

  // 7. WOMB PROFUSION (Kenjaku)
  private renderWombProfusionBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    const bg = ctx.createRadialGradient(width / 2, height / 2, 20, width / 2, height / 2, Math.max(width, height) * 0.7);
    bg.addColorStop(0, '#1e1b4b');
    bg.addColorStop(0.6, '#0f0e24');
    bg.addColorStop(1, '#030209');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Towering cursed spirit pillar silhouette in center
    ctx.save();
    ctx.fillStyle = '#080514';
    ctx.beginPath();
    ctx.moveTo(width / 2 - 80, height);
    ctx.lineTo(width / 2 - 40, height * 0.1);
    ctx.lineTo(width / 2 + 40, height * 0.1);
    ctx.lineTo(width / 2 + 80, height);
    ctx.closePath();
    ctx.fill();

    // Concentric gravity distortion rings
    ctx.strokeStyle = '#6366f1';
    ctx.shadowColor = '#818cf8';
    ctx.shadowBlur = 12;
    for (let r = 1; r <= 4; r++) {
      const radius = r * 80 + Math.sin(time * 3 + r) * 15;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(width / 2, height * 0.45, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderWombProfusionFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    // Spiral gravity vortex lines
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(time * 0.5);
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 4; a += 0.1) {
      const r = a * 25;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 8. AUTHENTIC MUTUAL LOVE (Yuta Okkotsu)
  private renderAuthenticMutualLoveBg(ctx: CanvasRenderingContext2D, width: number, height: number, _time: number): void {
    // Twilight pink & violet horizon
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#4c0519');
    sky.addColorStop(0.45, '#881337');
    sky.addColorStop(0.7, '#fb7185');
    sky.addColorStop(1, '#1c1917');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Ground plane of planted katanas
    ctx.save();
    const groundY = height * 0.65;
    ctx.fillStyle = '#0c0a09';
    ctx.fillRect(0, groundY, width, height - groundY);

    // Gleaming katana blades planted upright
    const swordCount = 24;
    for (let i = 0; i < swordCount; i++) {
      const sx = (width / swordCount) * (i + 0.5) + (Math.sin(i * 12) * 15);
      const sy = groundY + (i % 3) * 18;
      const swordH = 90 + (i % 4) * 20;

      // Blade
      ctx.strokeStyle = '#e2e8f0';
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 8, sy - swordH);
      ctx.stroke();

      // Guard / Tsuba
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx + 3, sy - swordH + 18);
      ctx.lineTo(sx + 13, sy - swordH + 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderAuthenticMutualLoveFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    // Floating romantic cursed energy ribbons
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.4)';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 16;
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
    // Monochrome gold courtroom gradient
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#1c1917');
    bg.addColorStop(0.5, '#292524');
    bg.addColorStop(1, '#0c0a09');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Courtroom Pillars
    ctx.fillStyle = '#171513';
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const px = width * 0.12 + i * (width * 0.26);
      ctx.fillRect(px, 0, 36, height);
      ctx.strokeRect(px, 0, 36, height);
    }

    // Towering Scales of Justice silhouette behind user
    ctx.save();
    ctx.strokeStyle = '#eab308';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 4;
    const cx = width / 2;
    const cy = height * 0.35;

    // Center balance beam
    ctx.beginPath();
    ctx.moveTo(cx, cy - 80);
    ctx.lineTo(cx, cy + 120);
    ctx.moveTo(cx - 120, cy - 40);
    ctx.lineTo(cx + 120, cy - 40);
    ctx.stroke();

    // Scale pans
    ctx.beginPath();
    ctx.arc(cx - 120, cy + 30, 35, 0, Math.PI);
    ctx.arc(cx + 120, cy + 30, 35, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  private renderDeadlySentencingFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    // Floating legal parchment sheets drifting
    ctx.save();
    ctx.fillStyle = 'rgba(254, 240, 138, 0.25)';
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const px = width * 0.2 + i * (width * 0.3) + Math.sin(time + i) * 20;
      const py = height * 0.3 + (i % 2) * (height * 0.3) + Math.cos(time + i) * 20;
      ctx.strokeRect(px, py, 45, 60);
      ctx.fillRect(px, py, 45, 60);
    }
    ctx.restore();
  }

  // 10. HORIZON OF THE CAPTIVATING SKANDHA (Dagon)
  private renderHorizonCaptivatingSkandhaBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    // Tropical sunset sky
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.6);
    sky.addColorStop(0, '#c2410c');
    sky.addColorStop(0.4, '#ea580c');
    sky.addColorStop(0.7, '#fb923c');
    sky.addColorStop(1, '#38bdf8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height * 0.6);

    // Turquoise Ocean Waves across lower 40%
    const waterY = height * 0.6;
    const ocean = ctx.createLinearGradient(0, waterY, 0, height);
    ocean.addColorStop(0, '#06b6d4');
    ocean.addColorStop(0.5, '#0891b2');
    ocean.addColorStop(1, '#164e63');
    ctx.fillStyle = ocean;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 15) {
      const wave = Math.sin(x * 0.015 + time * 3) * 16;
      ctx.lineTo(x, waterY + wave);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Palm tree silhouette on left
    ctx.save();
    ctx.fillStyle = '#082f49';
    ctx.beginPath();
    ctx.moveTo(30, height);
    ctx.quadraticCurveTo(50, height * 0.5, 90, height * 0.3);
    ctx.lineTo(105, height * 0.3);
    ctx.quadraticCurveTo(70, height * 0.5, 45, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private renderHorizonCaptivatingSkandhaFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    // Splashing water seafoam
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    const wave = Math.sin(time * 4) * 8;
    ctx.fillRect(0, height * 0.6 + wave, width, 4);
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

    // Giant glowing blood moon
    const mx = width * 0.5;
    const my = height * 0.3;
    const rad = Math.min(width, height) * 0.22;
    ctx.save();
    ctx.fillStyle = '#f87171';
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.arc(mx, my, rad, 0, Math.PI * 2);
    ctx.fill();

    // Rotating 24-FPS golden filmstrip rings
    ctx.translate(mx, my);
    ctx.rotate(time * 0.8);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#eab308';
    ctx.shadowBlur = 15;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, rad + 35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private renderTimeCellMoonPalaceFg(ctx: CanvasRenderingContext2D, width: number, height: number, _time: number): void {
    // 24-FPS frame lines
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(width * 0.05, height * 0.05, width * 0.9, height * 0.9);
    ctx.restore();
  }

  // 12. THREEFOLD AFFLICTION (Yorozu)
  private renderThreefoldAfflictionBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    // Blinding stark white/silver void
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#f8fafc');
    bg.addColorStop(0.5, '#e2e8f0');
    bg.addColorStop(1, '#94a3b8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Giant Hovering Pitch-Black Liquid Metal Perfect Sphere
    const sx = width / 2;
    const sy = height * 0.38;
    const sRadius = Math.min(width, height) * 0.2 + Math.sin(time * 2) * 5;

    ctx.save();
    ctx.fillStyle = '#020617';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 45;
    ctx.beginPath();
    ctx.arc(sx, sy, sRadius, 0, Math.PI * 2);
    ctx.fill();

    // Silver metallic liquid specular rim
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#cbd5e1';
    ctx.shadowBlur = 18;
    ctx.stroke();

    // Orbiting silver shards
    ctx.translate(sx, sy);
    for (let s = 0; s < 6; s++) {
      const angle = time * 1.5 + (s * Math.PI) / 3;
      const dist = sRadius + 45;
      ctx.fillStyle = '#f1f5f9';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 10;
      ctx.fillRect(Math.cos(angle) * dist - 8, Math.sin(angle) * dist - 8, 16, 16);
    }
    ctx.restore();
  }

  private renderThreefoldAfflictionFg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    // Silver liquid distortion
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.38, (Math.min(width, height) * 0.3) + Math.sin(time * 3) * 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 13. SOUL SANCTUARY (Yuji Itadori)
  private renderSoulSanctuaryBg(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
    // Nostalgic golden-hour sunset
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#7c2d12');
    sky.addColorStop(0.35, '#c2410c');
    sky.addColorStop(0.7, '#ea580c');
    sky.addColorStop(1, '#f97316');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Train Station Platform & snowy park silhouette
    ctx.save();
    ctx.fillStyle = '#1c1917';
    const platY = height * 0.72;
    ctx.fillRect(0, platY, width, height - platY);

    // Station Roof Pillars
    for (let i = 0; i < 5; i++) {
      const px = width * 0.1 + i * (width * 0.2);
      ctx.fillRect(px, height * 0.35, 18, platY - height * 0.35);
    }
    // Canopy Beam
    ctx.fillRect(width * 0.05, height * 0.35, width * 0.9, 14);

    // Train Tracks
    ctx.strokeStyle = '#44403c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, platY + 25);
    ctx.lineTo(width, platY + 25);
    ctx.moveTo(0, platY + 55);
    ctx.lineTo(width, platY + 55);
    ctx.stroke();

    // Serene crimson-gold soul resonance ripples
    ctx.strokeStyle = '#fef08a';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 2;
    for (let r = 1; r <= 3; r++) {
      const rip = ((time * 30 + r * 60) % 250);
      ctx.beginPath();
      ctx.arc(width / 2, height * 0.5, rip, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderSoulSanctuaryFg(ctx: CanvasRenderingContext2D, width: number, height: number, _time: number): void {
    // Warm sunset lens glare
    ctx.save();
    const flare = ctx.createRadialGradient(width * 0.8, height * 0.2, 20, width * 0.8, height * 0.2, width * 0.6);
    flare.addColorStop(0, 'rgba(251, 146, 60, 0.25)');
    flare.addColorStop(1, 'transparent');
    ctx.fillStyle = flare;
    ctx.fillRect(0, 0, width, height);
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
