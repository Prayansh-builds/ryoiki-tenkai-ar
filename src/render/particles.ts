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
  | 'bokeh_mote';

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
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];
  public lightningCount = 0;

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
  }
}

export class ParticleSystem {
  public static readonly MAX_PARTICLES = 350;
  private readonly pool: Particle[] = [];
  private activeCount = 0;

  constructor() {
    for (let i = 0; i < ParticleSystem.MAX_PARTICLES; i++) {
      this.pool.push(new Particle());
    }
  }

  private acquire(): Particle | null {
    for (let i = 0; i < ParticleSystem.MAX_PARTICLES; i++) {
      if (!this.pool[i].active) {
        this.pool[i].active = true;
        this.activeCount++;
        return this.pool[i];
      }
    }
    return null;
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

  public emitFingertipTrail(
    x: number,
    y: number,
    vx: number,
    vy: number,
    color = '#818cf8',
    glowColor = '#4338ca'
  ): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'cursed_trail';
    p.x = x + (Math.random() - 0.5) * 8;
    p.y = y + (Math.random() - 0.5) * 8;
    p.vx = -vx * 0.25 + (Math.random() - 0.5) * 1.5;
    p.vy = -vy * 0.25 - (Math.random() * 2 + 0.5);
    p.life = 0.5 + Math.random() * 0.4;
    p.maxLife = p.life;
    p.size = 3.5 + Math.random() * 4;
    p.color = color;
    p.secondaryColor = glowColor;
    p.alpha = 0.9;
  }

  public emitEmber(canvasWidth: number, canvasHeight: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'ember';
    p.x = Math.random() * canvasWidth;
    p.y = canvasHeight + Math.random() * 10;
    p.vx = (Math.random() - 0.5) * 1.2;
    p.vy = -(Math.random() * 3 + 1.5);
    p.life = 1.8 + Math.random() * 1.2;
    p.maxLife = p.life;
    p.size = 2 + Math.random() * 3.5;
    p.color = Math.random() > 0.4 ? '#ef4444' : '#f97316';
    p.secondaryColor = '#7f1d1d';
    p.alpha = 0.85;
  }

  public emitVoidShard(centerX: number, centerY: number, canvasWidth: number, canvasHeight: number): void {
    const p = this.acquire();
    if (!p) return;

    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * (Math.min(canvasWidth, canvasHeight) * 0.45);

    p.type = 'void_shard';
    p.x = centerX + Math.cos(angle) * dist;
    p.y = centerY + Math.sin(angle) * dist;
    p.vx = Math.cos(angle) * (Math.random() * 1.5 + 0.5);
    p.vy = Math.sin(angle) * (Math.random() * 1.5 + 0.5);
    p.life = 1.5 + Math.random() * 1.0;
    p.maxLife = p.life;
    p.size = 3 + Math.random() * 6;
    p.color = Math.random() > 0.3 ? '#38bdf8' : '#ffffff';
    p.secondaryColor = '#0369a1';
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 2;
    p.alpha = 0.9;
  }

  public emitInkWisp(x: number, y: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'ink_wisp';
    p.x = x + (Math.random() - 0.5) * 20;
    p.y = y + (Math.random() - 0.5) * 15;
    p.vx = (Math.random() - 0.5) * 1.8;
    p.vy = -(Math.random() * 2.2 + 0.8);
    p.life = 1.2 + Math.random() * 0.8;
    p.maxLife = p.life;
    p.size = 8 + Math.random() * 12;
    p.color = Math.random() > 0.5 ? '#1e1b4b' : '#312e81';
    p.secondaryColor = '#0f172a';
    p.alpha = 0.75;
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 1.5;
  }

  public emitJackpotSpark(x: number, y: number): void {
    const p = this.acquire();
    if (!p) return;

    const rainbow = ['#ec4899', '#facc15', '#22d3ee', '#a855f7', '#4ade80', '#fb923c'];
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 6 + 2;

    p.type = 'jackpot_spark';
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - 1.5;
    p.life = 0.8 + Math.random() * 0.6;
    p.maxLife = p.life;
    p.size = 3 + Math.random() * 5;
    p.color = rainbow[Math.floor(Math.random() * rainbow.length)];
    p.secondaryColor = '#ffffff';
    p.alpha = 1;
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 5;
  }

  public emitBlackFlashLightning(x1: number, y1: number, x2: number, y2: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'black_flash';
    p.x = x1;
    p.y = y1;
    p.vx = 0;
    p.vy = 0;
    p.life = 0.25;
    p.maxLife = 0.25;
    p.size = 3.5;
    p.color = '#ef4444';
    p.secondaryColor = '#000000';
    p.alpha = 1;

    const segments = 7;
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
      const offset = (Math.random() - 0.5) * 45;
      p.lightningPoints[i].x = x1 + dx * i + normPerpX * offset;
      p.lightningPoints[i].y = y1 + dy * i + normPerpY * offset;
    }
  }

  // Jogo: Magma cavern lava embers
  public emitLavaEmber(width: number, height: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'lava_ember';
    p.x = Math.random() * width;
    p.y = height + Math.random() * 15;
    p.vx = (Math.random() - 0.5) * 1.5;
    p.vy = -(Math.random() * 3.5 + 2);
    p.life = 1.4 + Math.random() * 1.0;
    p.maxLife = p.life;
    p.size = 3 + Math.random() * 4;
    p.color = Math.random() > 0.3 ? '#f97316' : '#ea580c';
    p.secondaryColor = '#7c2d12';
    p.alpha = 0.9;
  }

  // Mahito: Stitched soul threads
  public emitSpectralThread(x: number, y: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'spectral_thread';
    p.x = x + (Math.random() - 0.5) * 30;
    p.y = y + (Math.random() - 0.5) * 30;
    p.vx = (Math.random() - 0.5) * 1.2;
    p.vy = (Math.random() - 0.5) * 1.2;
    p.life = 1.5 + Math.random() * 0.8;
    p.maxLife = p.life;
    p.size = 1.5;
    p.color = '#c084fc';
    p.secondaryColor = '#581c87';
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 2;
    p.alpha = 0.85;
  }

  // Yuta: Romantic pink cursed energy ribbons
  public emitSakuraPetal(width: number, _height: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'sakura_petal';
    p.x = Math.random() * width;
    p.y = -10;
    p.vx = Math.sin(Math.random() * Math.PI) * 1.5 + 0.5;
    p.vy = Math.random() * 2 + 1.2;
    p.life = 3.0 + Math.random() * 2.0;
    p.maxLife = p.life;
    p.size = 4 + Math.random() * 3;
    p.color = Math.random() > 0.4 ? '#f43f5e' : '#fecdd3';
    p.secondaryColor = '#881337';
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 2.5;
    p.alpha = 0.85;
  }

  // Dagon: Fast-darting shikigami fish swarm
  public emitShikigamiFish(_width: number, height: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'shikigami_fish';
    p.x = -20;
    p.y = height * 0.5 + (Math.random() - 0.5) * (height * 0.35);
    p.vx = Math.random() * 5 + 3.5;
    p.vy = (Math.random() - 0.5) * 1.5;
    p.life = 2.0 + Math.random() * 1.0;
    p.maxLife = p.life;
    p.size = 8 + Math.random() * 8;
    p.color = '#0e7490';
    p.secondaryColor = '#06b6d4';
    p.alpha = 0.75;
  }

  // Naoya: 24-FPS golden film strip frame
  public emitFilmStrip(width: number, height: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'film_strip';
    p.x = Math.random() * width;
    p.y = Math.random() * height;
    p.vx = (Math.random() - 0.5) * 1.0;
    p.vy = (Math.random() - 0.5) * 1.0;
    p.life = 0.8 + Math.random() * 0.6;
    p.maxLife = p.life;
    p.size = 14 + Math.random() * 10;
    p.color = '#a855f7';
    p.secondaryColor = '#facc15';
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 1.5;
    p.alpha = 0.65;
  }

  // Yuji: Golden-hour soul resonance bokeh motes
  public emitBokehMote(width: number, height: number): void {
    const p = this.acquire();
    if (!p) return;

    p.type = 'bokeh_mote';
    p.x = Math.random() * width;
    p.y = Math.random() * height;
    p.vx = (Math.random() - 0.5) * 0.8;
    p.vy = -(Math.random() * 1.2 + 0.4);
    p.life = 2.5 + Math.random() * 1.5;
    p.maxLife = p.life;
    p.size = 10 + Math.random() * 16;
    p.color = Math.random() > 0.5 ? '#f97316' : '#fbbf24';
    p.secondaryColor = '#7c2d12';
    p.alpha = 0.45;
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
          p.alpha = progress * 0.9;
          break;

        case 'ember':
        case 'lava_ember':
          p.x += p.vx + Math.sin(p.life * 4) * 0.5;
          p.y += p.vy;
          p.alpha = Math.min(1, progress * 1.5);
          break;

        case 'void_shard':
        case 'spectral_thread':
        case 'film_strip':
          p.x += p.vx;
          p.y += p.vy;
          p.rotation += p.vRot * dt;
          p.alpha = progress * 0.85;
          break;

        case 'ink_wisp':
          p.x += p.vx;
          p.y += p.vy;
          p.size += 0.15;
          p.rotation += p.vRot * dt;
          p.alpha = progress * 0.7;
          break;

        case 'jackpot_spark':
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 4.5 * dt;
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
          p.alpha = Math.sin(progress * Math.PI) * 0.5;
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
        case 'cursed_trail':
        case 'ember':
        case 'lava_ember': {
          ctx.beginPath();
          ctx.shadowColor = p.secondaryColor;
          ctx.shadowBlur = 10;
          ctx.fillStyle = p.color;
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          break;
        }

        case 'void_shard': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 12;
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
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 8;
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.restore();
          break;
        }

        case 'black_flash': {
          if (p.lightningCount > 1) {
            ctx.shadowColor = '#dc2626';
            ctx.shadowBlur = 16;
            ctx.lineWidth = p.size + 3;
            ctx.strokeStyle = '#050505';
            ctx.lineCap = 'round';
            ctx.lineJoin = 'miter';
            ctx.beginPath();
            ctx.moveTo(p.lightningPoints[0].x, p.lightningPoints[0].y);
            for (let j = 1; j < p.lightningCount; j++) {
              ctx.lineTo(p.lightningPoints[j].x, p.lightningPoints[j].y);
            }
            ctx.stroke();

            ctx.lineWidth = p.size;
            ctx.strokeStyle = '#ef4444';
            ctx.beginPath();
            ctx.moveTo(p.lightningPoints[0].x, p.lightningPoints[0].y);
            for (let j = 1; j < p.lightningCount; j++) {
              ctx.lineTo(p.lightningPoints[j].x, p.lightningPoints[j].y);
            }
            ctx.stroke();
          }
          break;
        }

        case 'spectral_thread': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.shadowColor = p.secondaryColor;
          ctx.shadowBlur = 8;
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
          ctx.shadowColor = p.secondaryColor;
          ctx.shadowBlur = 6;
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
          ctx.shadowColor = p.secondaryColor;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.4, 0, 0, Math.PI * 2);
          ctx.fill();
          // Tail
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
          ctx.strokeRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.fillStyle = p.secondaryColor;
          ctx.fillRect(-p.size / 4, -p.size / 4, p.size / 2, p.size / 2);
          ctx.restore();
          break;
        }

        case 'bokeh_mote': {
          ctx.save();
          ctx.beginPath();
          const rad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
          rad.addColorStop(0, p.color);
          rad.addColorStop(0.8, p.secondaryColor);
          rad.addColorStop(1, 'transparent');
          ctx.fillStyle = rad;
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
