export type ParticleType =
  | 'cursed_trail'
  | 'ember'
  | 'void_shard'
  | 'ink_wisp'
  | 'jackpot_spark'
  | 'black_flash'
  | 'lava_ember'
  | 'spectral_thread'
  | 'sakura_petal'
  | 'shikigami_fish'
  | 'film_strip'
  | 'bokeh_mote'
  | 'shockwave';

export interface LightningPoint {
  x: number;
  y: number;
}

export class Particle {
  public active = false;
  public x = 0;
  public y = 0;
  public vx = 0;
  public vy = 0;
  public life = 0;
  public maxLife = 1;
  public size = 2;
  public color = '#ffffff';
  public secondaryColor = '#000000';
  public type: ParticleType = 'cursed_trail';
  public alpha = 1;
  public rotation = 0;
  public vRot = 0;
  public extra = 0;

  // Pre-allocated points for jagged lightning bolts (zero-GC)
  public lightningPoints: LightningPoint[] = [
    { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
    { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
    { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
  ];
  public lightningCount = 0;

  // Sub-branch points for realistic branching lightning
  public subBranchPoints: LightningPoint[] = [
    { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
  ];
  public subBranchCount = 0;

  public reset(): void {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.life = 0;
    this.maxLife = 1;
    this.size = 2;
    this.color = '#ffffff';
    this.secondaryColor = '#000000';
    this.type = 'cursed_trail';
    this.alpha = 1;
    this.rotation = 0;
    this.vRot = 0;
    this.extra = 0;
    this.lightningCount = 0;
    this.subBranchCount = 0;
  }
}

export class ParticleSystem {
  public static readonly MAX_PARTICLES = 500;
  private readonly pool: Particle[] = [];
  private activeCount = 0;
  private maxAllowedParticles = ParticleSystem.MAX_PARTICLES;

  constructor() {
    for (let i = 0; i < ParticleSystem.MAX_PARTICLES; i++) {
      this.pool.push(new Particle());
    }
  }

  private acquire(): Particle | null {
    if (this.activeCount >= this.maxAllowedParticles) return null;
    for (let i = 0; i < ParticleSystem.MAX_PARTICLES; i++) {
      if (!this.pool[i].active) {
        this.pool[i].active = true;
        this.activeCount++;
        return this.pool[i];
      }
    }
    return null;
  }

  /**
   * Halves the active particle budget and culls excess active particles (used by FPS watchdog).
   */
  public halveParticleBudget(): void {
    this.maxAllowedParticles = Math.max(40, Math.floor(this.maxAllowedParticles / 2));
    let kept = 0;
    for (let i = 0; i < ParticleSystem.MAX_PARTICLES; i++) {
      if (this.pool[i].active) {
        kept++;
        if (kept > this.maxAllowedParticles) {
          this.pool[i].reset();
          this.activeCount = Math.max(0, this.activeCount - 1);
        }
      }
    }
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public clear(): void {
    for (let i = 0; i < ParticleSystem.MAX_PARTICLES; i++) {
      this.pool[i].reset();
    }
    this.activeCount = 0;
  }

  /**
   * Ethereal flame-like cursed energy trail from fingertips.
   */
  public emitFingertipTrail(
    x: number,
    y: number,
    vx: number,
    vy: number,
    color = '#38bdf8',
    glowColor = '#4338ca'
  ): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'cursed_trail';
    p.x = x + (Math.random() - 0.5) * 8;
    p.y = y + (Math.random() - 0.5) * 8;
    p.vx = -vx * 0.22 + (Math.random() - 0.5) * 2;
    p.vy = -vy * 0.22 - (Math.random() * 2.5 + 1.2);
    p.life = 0.55 + Math.random() * 0.45;
    p.maxLife = p.life;
    p.size = 4 + Math.random() * 7;
    p.color = color;
    p.secondaryColor = glowColor;
    p.alpha = 0.95;
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 3;
  }

  /**
   * Expanding dark-red & crimson distortion shockwave for Black Flash & Domain triggers.
   */
  public emitShockwave(x: number, y: number, maxRadius = 320, color = '#dc2626'): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'shockwave';
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.life = 0.42;
    p.maxLife = 0.42;
    p.size = 12;
    p.extra = maxRadius;
    p.color = color;
    p.secondaryColor = '#000000';
    p.alpha = 1;
  }

  public emitEmber(canvasWidth: number, canvasHeight: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'ember';
    p.x = Math.random() * canvasWidth;
    p.y = canvasHeight + Math.random() * 10;
    p.vx = (Math.random() - 0.5) * 1.5;
    p.vy = -(Math.random() * 3 + 1.5);
    p.life = 1.8 + Math.random() * 1.2;
    p.maxLife = p.life;
    p.size = 2.5 + Math.random() * 4;
    p.color = Math.random() > 0.4 ? '#ef4444' : '#f97316';
    p.secondaryColor = '#7f1d1d';
    p.alpha = 0.9;
  }

  public emitVoidShard(centerX: number, centerY: number, canvasWidth: number, canvasHeight: number): void {
    const p = this.acquire();
    if (!p) return;

    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * (Math.min(canvasWidth, canvasHeight) * 0.45);

    p.type = 'void_shard';
    p.x = centerX + Math.cos(angle) * dist;
    p.y = centerY + Math.sin(angle) * dist;
    p.vx = Math.cos(angle) * (Math.random() * 1.8 + 0.6);
    p.vy = Math.sin(angle) * (Math.random() * 1.8 + 0.6);
    p.life = 1.6 + Math.random() * 1.0;
    p.maxLife = p.life;
    p.size = 4 + Math.random() * 7;
    p.color = Math.random() > 0.3 ? '#38bdf8' : '#ffffff';
    p.secondaryColor = '#0369a1';
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 2.5;
    p.alpha = 0.95;
  }

  public emitInkWisp(x: number, y: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'ink_wisp';
    p.x = x + (Math.random() - 0.5) * 20;
    p.y = y + (Math.random() - 0.5) * 15;
    p.vx = (Math.random() - 0.5) * 2;
    p.vy = -(Math.random() * 2.5 + 1.0);
    p.life = 1.2 + Math.random() * 0.8;
    p.maxLife = p.life;
    p.size = 10 + Math.random() * 16;
    p.color = Math.random() > 0.5 ? '#1e1b4b' : '#312e81';
    p.secondaryColor = '#020617';
    p.alpha = 0.8;
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 1.8;
  }

  public emitJackpotSpark(x: number, y: number): void {
    const p = this.acquire();
    if (!p) return;

    const rainbow = ['#ec4899', '#facc15', '#22d3ee', '#a855f7', '#4ade80', '#fb923c'];
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 7 + 2;

    p.type = 'jackpot_spark';
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - 2;
    p.life = 0.9 + Math.random() * 0.6;
    p.maxLife = p.life;
    p.size = 3.5 + Math.random() * 6;
    p.color = rainbow[Math.floor(Math.random() * rainbow.length)];
    p.secondaryColor = '#ffffff';
    p.alpha = 1;
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 6;
  }

  /**
   * Cinematic branching Black Flash lightning with spatial distortion and crimson borders.
   */
  public emitBlackFlashLightning(x1: number, y1: number, x2: number, y2: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'black_flash';
    p.x = x1;
    p.y = y1;
    p.vx = 0;
    p.vy = 0;
    p.life = 0.32;
    p.maxLife = 0.32;
    p.size = 5.5;
    p.color = '#ef4444';
    p.secondaryColor = '#000000';
    p.alpha = 1;

    const segments = 10;
    p.lightningCount = segments + 1;
    p.lightningPoints[0].x = x1;
    p.lightningPoints[0].y = y1;
    p.lightningPoints[segments].x = x2;
    p.lightningPoints[segments].y = y2;

    const dx = (x2 - x1) / segments;
    const dy = (y2 - y1) / segments;
    const perpX = -dy;
    const perpY = dx;
    const perpLen = Math.hypot(perpX, perpY) || 1;
    const normPerpX = perpX / perpLen;
    const normPerpY = perpY / perpLen;

    for (let i = 1; i < segments; i++) {
      const offset = (Math.random() - 0.5) * 60;
      p.lightningPoints[i].x = x1 + dx * i + normPerpX * offset;
      p.lightningPoints[i].y = y1 + dy * i + normPerpY * offset;
    }

    // Branching sub-bolt
    const branchStart = 2 + Math.floor(Math.random() * (segments - 3));
    const bx1 = p.lightningPoints[branchStart].x;
    const by1 = p.lightningPoints[branchStart].y;
    p.subBranchPoints[0].x = bx1;
    p.subBranchPoints[0].y = by1;
    const branchAngle = Math.atan2(dy, dx) + (Math.random() > 0.5 ? 0.75 : -0.75);
    const branchLen = 50 + Math.random() * 70;
    p.subBranchPoints[1].x = bx1 + Math.cos(branchAngle) * (branchLen * 0.5) + (Math.random() - 0.5) * 25;
    p.subBranchPoints[1].y = by1 + Math.sin(branchAngle) * (branchLen * 0.5) + (Math.random() - 0.5) * 25;
    p.subBranchPoints[2].x = bx1 + Math.cos(branchAngle) * branchLen;
    p.subBranchPoints[2].y = by1 + Math.sin(branchAngle) * branchLen;
    p.subBranchCount = 3;
  }

  // Jogo: Magma cavern lava embers
  public emitLavaEmber(width: number, height: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'lava_ember';
    p.x = Math.random() * width;
    p.y = height + Math.random() * 15;
    p.vx = (Math.random() - 0.5) * 1.8;
    p.vy = -(Math.random() * 4 + 2);
    p.life = 1.4 + Math.random() * 1.0;
    p.maxLife = p.life;
    p.size = 3.5 + Math.random() * 4.5;
    p.color = Math.random() > 0.3 ? '#f97316' : '#ea580c';
    p.secondaryColor = '#7c2d12';
    p.alpha = 0.9;
  }

  // Mahito: Spectral cursed soul threads
  public emitSpectralThread(x: number, y: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'spectral_thread';
    p.x = x + (Math.random() - 0.5) * 30;
    p.y = y + (Math.random() - 0.5) * 30;
    p.vx = (Math.random() - 0.5) * 1.2;
    p.vy = -(Math.random() * 2 + 0.5);
    p.life = 1.6 + Math.random() * 0.8;
    p.maxLife = p.life;
    p.size = 2.5 + Math.random() * 3.5;
    p.color = '#c084fc';
    p.secondaryColor = '#581c87';
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 1.5;
    p.alpha = 0.85;
  }

  // Yuta: Pure love glowing sakura petals
  public emitSakuraPetal(width: number, _height: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'sakura_petal';
    p.x = Math.random() * width;
    p.y = -10;
    p.vx = Math.random() * 2 + 0.5;
    p.vy = Math.random() * 2.5 + 1.2;
    p.life = 2.5 + Math.random() * 1.5;
    p.maxLife = p.life;
    p.size = 5 + Math.random() * 4;
    p.color = Math.random() > 0.4 ? '#f43f5e' : '#fda4af';
    p.secondaryColor = '#9f1239';
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 2;
    p.alpha = 0.9;
  }

  // Dagon: Gliding spectral shikigami fish
  public emitShikigamiFish(_width: number, height: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'shikigami_fish';
    p.x = -20;
    p.y = Math.random() * height * 0.8 + height * 0.1;
    p.vx = Math.random() * 3.5 + 2;
    p.vy = (Math.random() - 0.5) * 1;
    p.life = 3.0 + Math.random() * 1.5;
    p.maxLife = p.life;
    p.size = 12 + Math.random() * 10;
    p.color = Math.random() > 0.5 ? '#22d3ee' : '#06b6d4';
    p.secondaryColor = '#164e63';
    p.alpha = 0.85;
  }

  // Naoya: 24-FPS animation film strip fragments
  public emitFilmStrip(width: number, height: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'film_strip';
    p.x = Math.random() * width;
    p.y = height + 10;
    p.vx = (Math.random() - 0.5) * 1.5;
    p.vy = -(Math.random() * 3 + 1.5);
    p.life = 1.8 + Math.random() * 0.8;
    p.maxLife = p.life;
    p.size = 8 + Math.random() * 8;
    p.color = '#facc15';
    p.secondaryColor = '#713f12';
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 3;
    p.alpha = 0.85;
  }

  // Yuji: Soul sanctuary nostalgic bokeh light motes
  public emitBokehMote(width: number, height: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'bokeh_mote';
    p.x = Math.random() * width;
    p.y = Math.random() * height;
    p.vx = (Math.random() - 0.5) * 0.8;
    p.vy = -(Math.random() * 0.8 + 0.3);
    p.life = 2.5 + Math.random() * 1.5;
    p.maxLife = p.life;
    p.size = 14 + Math.random() * 18;
    p.color = Math.random() > 0.5 ? '#fb923c' : '#fdba74';
    p.secondaryColor = '#c2410c';
    p.alpha = 0.6;
  }

  public update(dt: number): void {
    for (let i = 0; i < ParticleSystem.MAX_PARTICLES; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.activeCount--;
        continue;
      }

      const progress = p.life / p.maxLife;

      switch (p.type) {
        case 'cursed_trail':
          p.x += p.vx;
          p.y += p.vy;
          p.size *= 0.96;
          p.alpha = progress * 0.95;
          break;

        case 'shockwave':
          // Expand rapidly outward
          p.size = p.extra * (1 - Math.pow(progress, 2));
          p.alpha = Math.sin(progress * Math.PI);
          break;

        case 'ember':
        case 'lava_ember':
          p.x += p.vx + Math.sin(p.life * 4) * 0.6;
          p.y += p.vy;
          p.alpha = Math.min(1, progress * 1.5);
          break;

        case 'void_shard':
        case 'spectral_thread':
        case 'film_strip':
          p.x += p.vx;
          p.y += p.vy;
          p.rotation += p.vRot * dt;
          p.alpha = progress * 0.9;
          break;

        case 'ink_wisp':
          p.x += p.vx;
          p.y += p.vy;
          p.size += 0.2;
          p.rotation += p.vRot * dt;
          p.alpha = progress * 0.75;
          break;

        case 'jackpot_spark':
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 5.0 * dt;
          p.rotation += p.vRot * dt;
          p.alpha = progress;
          break;

        case 'black_flash':
          p.alpha = progress / p.maxLife;
          break;

        case 'sakura_petal':
          p.x += p.vx + Math.sin(p.life * 3) * 0.8;
          p.y += p.vy;
          p.rotation += p.vRot * dt;
          p.alpha = progress * 0.85;
          break;

        case 'shikigami_fish':
          p.x += p.vx;
          p.y += p.vy + Math.sin(p.life * 6) * 1.2;
          p.alpha = Math.min(0.85, progress * 1.3);
          break;

        case 'bokeh_mote':
          p.x += p.vx;
          p.y += p.vy;
          p.alpha = Math.sin(progress * Math.PI) * 0.6;
          break;
      }
    }
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    for (let i = 0; i < ParticleSystem.MAX_PARTICLES; i++) {
      const p = this.pool[i];
      if (!p.active || p.alpha <= 0.01) continue;

      ctx.globalAlpha = p.alpha;

      switch (p.type) {
        case 'cursed_trail': {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          // Outer ethereal glow
          ctx.beginPath();
          ctx.fillStyle = p.secondaryColor;
          ctx.globalAlpha = p.alpha * 0.4;
          ctx.arc(p.x, p.y, p.size * 2.2, 0, Math.PI * 2);
          ctx.fill();

          // Inner bright cursed flame core
          ctx.beginPath();
          ctx.fillStyle = p.color;
          ctx.globalAlpha = p.alpha * 0.85;
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();

          // White-hot center
          ctx.beginPath();
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = p.alpha * 0.65;
          ctx.arc(p.x, p.y, p.size * 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }

        case 'shockwave': {
          ctx.save();
          const radius = Math.max(1, p.size);
          // Dark-red outer distortion ring
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.lineWidth = 8 + (1 - p.alpha) * 14;
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = p.alpha * 0.85;
          ctx.stroke();

          // Absolute black core ring
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1, radius - 4), 0, Math.PI * 2);
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#000000';
          ctx.globalAlpha = p.alpha * 0.95;
          ctx.stroke();
          ctx.restore();
          break;
        }

        case 'ember':
        case 'lava_ember': {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.beginPath();
          ctx.fillStyle = p.secondaryColor;
          ctx.globalAlpha = p.alpha * 0.4;
          ctx.arc(p.x, p.y, p.size * 2, 0, Math.PI * 2);
          ctx.fill();

          ctx.beginPath();
          ctx.fillStyle = p.color;
          ctx.globalAlpha = p.alpha * 0.9;
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }

        case 'void_shard': {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.lineTo(p.size * 0.6, 0);
          ctx.lineTo(0, p.size);
          ctx.lineTo(-p.size * 0.6, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          break;
        }

        case 'ink_wisp': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }

        case 'jackpot_spark': {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.restore();
          break;
        }

        case 'black_flash': {
          if (p.lightningCount > 1) {
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            // 1. Thick dark-crimson lightning aura glow
            ctx.lineWidth = p.size + 10;
            ctx.strokeStyle = '#991b1b';
            ctx.globalAlpha = p.alpha * 0.7;
            ctx.beginPath();
            ctx.moveTo(p.lightningPoints[0].x, p.lightningPoints[0].y);
            for (let j = 1; j < p.lightningCount; j++) {
              ctx.lineTo(p.lightningPoints[j].x, p.lightningPoints[j].y);
            }
            ctx.stroke();

            // 2. High-intensity bright red lightning border
            ctx.lineWidth = p.size + 4;
            ctx.strokeStyle = '#ef4444';
            ctx.globalAlpha = p.alpha * 0.95;
            ctx.stroke();

            // 3. Absolute pitch-black spatial distortion core (JJK signature!)
            ctx.lineWidth = Math.max(2, p.size - 1);
            ctx.strokeStyle = '#050505';
            ctx.globalAlpha = p.alpha;
            ctx.stroke();

            // 4. White-hot electrical nodes at vertices
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = p.alpha * 0.9;
            for (let j = 0; j < p.lightningCount; j++) {
              ctx.beginPath();
              ctx.arc(p.lightningPoints[j].x, p.lightningPoints[j].y, 2.5, 0, Math.PI * 2);
              ctx.fill();
            }

            // 5. Sub-branch
            if (p.subBranchCount > 1) {
              ctx.lineWidth = p.size + 2;
              ctx.strokeStyle = '#ef4444';
              ctx.beginPath();
              ctx.moveTo(p.subBranchPoints[0].x, p.subBranchPoints[0].y);
              for (let j = 1; j < p.subBranchCount; j++) {
                ctx.lineTo(p.subBranchPoints[j].x, p.subBranchPoints[j].y);
              }
              ctx.stroke();

              ctx.lineWidth = Math.max(1.5, p.size - 2);
              ctx.strokeStyle = '#000000';
              ctx.stroke();
            }

            ctx.restore();
          }
          break;
        }

        case 'spectral_thread': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(-10, 0);
          ctx.quadraticCurveTo(0, 5, 10, 0);
          ctx.stroke();
          ctx.restore();
          break;
        }

        case 'sakura_petal': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }

        case 'shikigami_fish': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-p.size * 0.8, 0);
          ctx.lineTo(-p.size * 1.4, -p.size * 0.4);
          ctx.lineTo(-p.size * 1.4, p.size * 0.4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          break;
        }

        case 'film_strip': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-p.size, -p.size * 0.6, p.size * 2, p.size * 1.2);
          ctx.restore();
          break;
        }

        case 'bokeh_mote': {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }
      }
    }

    ctx.restore();
  }
}
