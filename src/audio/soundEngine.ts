import { DomainId } from '../types/domain';

export class SoundEngine {
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private isMuted = false;
  private isUnlocked = false;

  // Charge Hum persistent nodes
  private chargeSawOsc: OscillatorNode | null = null;
  private chargeSineOsc: OscillatorNode | null = null;
  private chargeFilter: BiquadFilterNode | null = null;
  private chargeGain: GainNode | null = null;

  // Active domain background drone/ambience nodes
  private activeDomainSourceNodes: { stop: () => void }[] = [];

  // Microphone analysis
  private micStream: MediaStream | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private micDataArray: Uint8Array = new Uint8Array(64);
  private lastVocalPeakTime = 0;
  private vocalRMS = 0;

  constructor() {
    // Lazy AudioContext instantiation on user interaction
  }

  public async unlock(): Promise<boolean> {
    if (this.isUnlocked && this.audioCtx && this.audioCtx.state === 'running') {
      return true;
    }

    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      if (!this.audioCtx) {
        this.audioCtx = new AudioContextClass();
        this.masterGain = this.audioCtx.createGain();
        this.masterGain.gain.setValueAtTime(0.7, this.audioCtx.currentTime);
        this.masterGain.connect(this.audioCtx.destination);
        this.initChargeHum();
      }

      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      this.isUnlocked = true;
      return true;
    } catch (err) {
      console.warn('AudioContext unlock failed:', err);
      return false;
    }
  }

  public setMute(mute: boolean): void {
    this.isMuted = mute;
    if (this.masterGain && this.audioCtx) {
      const target = mute ? 0 : 0.7;
      this.masterGain.gain.setTargetAtTime(target, this.audioCtx.currentTime, 0.05);
    }
  }

  public isAudioMuted(): boolean {
    return this.isMuted;
  }

  public getAudioContext(): AudioContext | null {
    return this.audioCtx;
  }

  /**
   * Initializes continuous filtered charge hum nodes.
   */
  private initChargeHum(): void {
    if (!this.audioCtx || !this.masterGain) return;

    this.chargeSawOsc = this.audioCtx.createOscillator();
    this.chargeSawOsc.type = 'sawtooth';
    this.chargeSawOsc.frequency.setValueAtTime(55, this.audioCtx.currentTime);

    this.chargeSineOsc = this.audioCtx.createOscillator();
    this.chargeSineOsc.type = 'sine';
    this.chargeSineOsc.frequency.setValueAtTime(55, this.audioCtx.currentTime);

    this.chargeFilter = this.audioCtx.createBiquadFilter();
    this.chargeFilter.type = 'lowpass';
    this.chargeFilter.frequency.setValueAtTime(260, this.audioCtx.currentTime);
    this.chargeFilter.Q.setValueAtTime(3, this.audioCtx.currentTime);

    this.chargeGain = this.audioCtx.createGain();
    this.chargeGain.gain.setValueAtTime(0, this.audioCtx.currentTime);

    this.chargeSawOsc.connect(this.chargeFilter);
    this.chargeSineOsc.connect(this.chargeFilter);
    this.chargeFilter.connect(this.chargeGain);
    this.chargeGain.connect(this.masterGain);

    this.chargeSawOsc.start();
    this.chargeSineOsc.start();
  }

  /**
   * Updates Charge Hum pitch (55Hz -> 140Hz) and gain smoothly based on progress (0..1).
   */
  public updateChargeHum(progress: number): void {
    if (!this.audioCtx || !this.chargeSawOsc || !this.chargeSineOsc || !this.chargeGain) return;

    const t = this.audioCtx.currentTime;
    if (progress <= 0.01) {
      this.chargeGain.gain.setTargetAtTime(0, t, 0.08);
      return;
    }

    // Pitch rises from 55 Hz to 140 Hz
    const targetFreq = 55 + progress * 85;
    this.chargeSawOsc.frequency.setTargetAtTime(targetFreq, t, 0.04);
    this.chargeSineOsc.frequency.setTargetAtTime(targetFreq * 0.5, t, 0.04);

    // Filter opens up as charge builds
    if (this.chargeFilter) {
      this.chargeFilter.frequency.setTargetAtTime(260 + progress * 550, t, 0.05);
    }

    const targetGain = Math.min(0.35, progress * 0.35);
    this.chargeGain.gain.setTargetAtTime(targetGain, t, 0.04);
  }

  /**
   * Initializes Microphone AnalyserNode for vocal volume tracking and vocal peaks.
   * Can accept an existing MediaStream with audio tracks to avoid redundant getUserMedia calls.
   */
  public async initMicrophone(existingStream?: MediaStream | null): Promise<boolean> {
    try {
      if (existingStream && existingStream.getAudioTracks().length > 0) {
        this.micStream = existingStream;
      } else {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          return false;
        }
        this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }

      await this.unlock();
      if (!this.audioCtx) return false;

      const source = this.audioCtx.createMediaStreamSource(this.micStream);
      this.micAnalyser = this.audioCtx.createAnalyser();
      this.micAnalyser.fftSize = 128;
      this.micAnalyser.smoothingTimeConstant = 0.4;
      source.connect(this.micAnalyser);

      this.micDataArray = new Uint8Array(this.micAnalyser.frequencyBinCount);
      return true;
    } catch {
      // Microphone optional
      return false;
    }
  }

  /**
   * Polls real-time normalized RMS vocal volume (0..1) and tracks vocal peaks.
   */
  public updateVocalMetrics(): number {
    if (!this.micAnalyser) return 0;

    this.micAnalyser.getByteFrequencyData(this.micDataArray as unknown as Uint8Array<ArrayBuffer>);
    let sumSquares = 0;
    for (let i = 0; i < this.micDataArray.length; i++) {
      const normalized = this.micDataArray[i] / 255;
      sumSquares += normalized * normalized;
    }
    const rms = Math.sqrt(sumSquares / this.micDataArray.length);
    this.vocalRMS = Math.min(1, rms * 1.8);

    const now = performance.now();
    // Peak detected if volume spike > 0.65 with a 200ms debounce
    if (this.vocalRMS > 0.65 && now - this.lastVocalPeakTime > 200) {
      this.lastVocalPeakTime = now;
    }

    return this.vocalRMS;
  }

  public getVocalRMS(): number {
    return this.vocalRMS;
  }

  public getLastVocalPeakTime(): number {
    return this.lastVocalPeakTime;
  }

  /**
   * Stops currently playing domain background loops.
   */
  private stopActiveDomainAmbience(): void {
    for (const node of this.activeDomainSourceNodes) {
      try {
        node.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeDomainSourceNodes = [];
  }

  /**
   * Triggers the distinct procedural soundscape for each of the 13 domains.
   */
  public playDomainSoundscape(domain: DomainId): void {
    if (!this.audioCtx || !this.masterGain || this.isMuted) return;
    this.stopActiveDomainAmbience();

    const ctx = this.audioCtx;
    const now = ctx.currentTime;

    switch (domain) {
      case 'UNLIMITED_VOID': {
        // 42Hz cosmic sub-drone
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(42, now);
        gain.gain.setValueAtTime(0.01, now);
        gain.gain.exponentialRampToValueAtTime(0.4, now + 1.2);
        gain.gain.exponentialRampToValueAtTime(0.18, now + 5.0);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 6.0);
        this.activeDomainSourceNodes.push({ stop: () => osc.stop() });

        // Shimmering harmonic bells (880Hz, 1320Hz, 1760Hz)
        [880, 1320, 1760].forEach((freq, idx) => {
          const bell = ctx.createOscillator();
          const bGain = ctx.createGain();
          bell.type = 'sine';
          bell.frequency.setValueAtTime(freq, now + idx * 0.12);
          bGain.gain.setValueAtTime(0.2, now + idx * 0.12);
          bGain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 3.2);
          bell.connect(bGain);
          bGain.connect(this.masterGain!);
          bell.start(now + idx * 0.12);
          bell.stop(now + idx * 0.12 + 3.3);
        });
        break;
      }

      case 'MALEVOLENT_SHRINE': {
        // Metallic temple gong strike
        [110, 164, 248].forEach((freq) => {
          const gong = ctx.createOscillator();
          const gGain = ctx.createGain();
          gong.type = 'triangle';
          gong.frequency.setValueAtTime(freq, now);
          gGain.gain.setValueAtTime(0.35, now);
          gGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.0);
          gong.connect(gGain);
          gGain.connect(this.masterGain!);
          gong.start(now);
          gong.stop(now + 4.1);
        });

        // Razor-slash white noise bursts
        this.playFilteredNoiseSlash(now, 1800, 350, 0.35);
        this.playFilteredNoiseSlash(now + 0.18, 2200, 400, 0.28);
        break;
      }

      case 'CHIMERA_SHADOW': {
        // Low dark bubbling rumble (48Hz sine)
        const rumble = ctx.createOscillator();
        const rGain = ctx.createGain();
        rumble.type = 'sine';
        rumble.frequency.setValueAtTime(48, now);
        rGain.gain.setValueAtTime(0.35, now);
        rGain.gain.exponentialRampToValueAtTime(0.001, now + 4.5);
        rumble.connect(rGain);
        rGain.connect(this.masterGain);
        rumble.start(now);
        rumble.stop(now + 4.6);

        // Bubbling resonant sweep
        const sweep = ctx.createBiquadFilter();
        sweep.type = 'lowpass';
        sweep.Q.setValueAtTime(8, now);
        sweep.frequency.setValueAtTime(120, now);
        sweep.frequency.exponentialRampToValueAtTime(600, now + 0.8);
        sweep.frequency.exponentialRampToValueAtTime(90, now + 2.4);
        break;
      }

      case 'IDLE_DEATH_GAMBLE': {
        // Rapid neon arcade arpeggio chime (C5, E5, G5, B5, C6)
        const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + idx * 0.08);
          g.gain.setValueAtTime(0.25, now + idx * 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.6);
          osc.connect(g);
          g.connect(this.masterGain!);
          osc.start(now + idx * 0.08);
          osc.stop(now + idx * 0.08 + 0.65);
        });

        // Sparkling jackpot bell cascade
        [1046, 1318, 1568, 2093].forEach((f, idx) => {
          const bell = ctx.createOscillator();
          const bg = ctx.createGain();
          bell.type = 'sine';
          bell.frequency.setValueAtTime(f, now + 0.5 + idx * 0.07);
          bg.gain.setValueAtTime(0.2, now + 0.5 + idx * 0.07);
          bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.5 + idx * 0.07 + 1.2);
          bell.connect(bg);
          bg.connect(this.masterGain!);
          bell.start(now + 0.5 + idx * 0.07);
          bell.stop(now + 0.5 + idx * 0.07 + 1.3);
        });
        break;
      }

      case 'COFFIN_IRON_MOUNTAIN': {
        // Volcanic subterranean rumble (38Hz)
        const sub = ctx.createOscillator();
        const sGain = ctx.createGain();
        sub.type = 'sawtooth';
        sub.frequency.setValueAtTime(38, now);
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(140, now);
        sGain.gain.setValueAtTime(0.4, now);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + 4.0);
        sub.connect(lpf);
        lpf.connect(sGain);
        sGain.connect(this.masterGain);
        sub.start(now);
        sub.stop(now + 4.1);

        // Magma crackling bursts
        this.playNoiseCrackles(now, 3);
        break;
      }

      case 'SELF_EMBODIMENT_PERFECTION': {
        // Eerie detuned chorus sine pads
        [220, 223, 330, 334].forEach((freq) => {
          const pad = ctx.createOscillator();
          const pGain = ctx.createGain();
          pad.type = 'sine';
          pad.frequency.setValueAtTime(freq, now);
          pGain.gain.setValueAtTime(0.12, now);
          pGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);
          pad.connect(pGain);
          pGain.connect(this.masterGain!);
          pad.start(now);
          pad.stop(now + 3.9);
        });
        // Hollow bone clicks
        this.playBoneClick(now + 0.1);
        this.playBoneClick(now + 0.35);
        this.playBoneClick(now + 0.6);
        break;
      }

      case 'WOMB_PROFUSION': {
        // Heavy sub-gravity bass throb (35Hz)
        const bass = ctx.createOscillator();
        const bGain = ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(35, now);
        bass.frequency.exponentialRampToValueAtTime(24, now + 2.5);
        bGain.gain.setValueAtTime(0.45, now);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 4.5);
        bass.connect(bGain);
        bGain.connect(this.masterGain);
        bass.start(now);
        bass.stop(now + 4.6);
        break;
      }

      case 'AUTHENTIC_MUTUAL_LOVE': {
        // Sharp metallic katana unsheathing ring
        const blade = ctx.createOscillator();
        const bGain = ctx.createGain();
        blade.type = 'triangle';
        blade.frequency.setValueAtTime(2400, now);
        blade.frequency.exponentialRampToValueAtTime(880, now + 0.35);
        bGain.gain.setValueAtTime(0.3, now);
        bGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
        blade.connect(bGain);
        bGain.connect(this.masterGain);
        blade.start(now);
        blade.stop(now + 2.9);

        // Crystalline wind chimes
        [1174, 1318, 1567, 1760].forEach((f, idx) => {
          const chime = ctx.createOscillator();
          const cg = ctx.createGain();
          chime.type = 'sine';
          chime.frequency.setValueAtTime(f, now + 0.2 + idx * 0.15);
          cg.gain.setValueAtTime(0.18, now + 0.2 + idx * 0.15);
          cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.2 + idx * 0.15 + 2.2);
          chime.connect(cg);
          cg.connect(this.masterGain!);
          chime.start(now + 0.2 + idx * 0.15);
          chime.stop(now + 0.2 + idx * 0.15 + 2.3);
        });
        break;
      }

      case 'DEADLY_SENTENCING': {
        // Heavy wooden gavel slam
        const gavel = ctx.createOscillator();
        const gGain = ctx.createGain();
        gavel.type = 'sine';
        gavel.frequency.setValueAtTime(140, now);
        gavel.frequency.exponentialRampToValueAtTime(45, now + 0.18);
        gGain.gain.setValueAtTime(0.55, now);
        gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        gavel.connect(gGain);
        gGain.connect(this.masterGain);
        gavel.start(now);
        gavel.stop(now + 0.35);

        // Tense courtroom low-string drone
        const drone = ctx.createOscillator();
        const dGain = ctx.createGain();
        drone.type = 'sawtooth';
        drone.frequency.setValueAtTime(73.42, now); // D2
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(180, now);
        dGain.gain.setValueAtTime(0.25, now);
        dGain.gain.exponentialRampToValueAtTime(0.001, now + 3.5);
        drone.connect(filter);
        filter.connect(dGain);
        dGain.connect(this.masterGain);
        drone.start(now);
        drone.stop(now + 3.6);
        break;
      }

      case 'HORIZON_CAPTIVATING_SKANDHA': {
        // Pink-noise ocean wave swell
        this.playOceanWaveSwell(now);
        // Major chord shimmer (F major: 698Hz, 880Hz, 1046Hz)
        [698.46, 880, 1046.5].forEach((freq) => {
          const chord = ctx.createOscillator();
          const cg = ctx.createGain();
          chord.type = 'sine';
          chord.frequency.setValueAtTime(freq, now + 0.3);
          cg.gain.setValueAtTime(0.15, now + 0.3);
          cg.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
          chord.connect(cg);
          cg.connect(this.masterGain!);
          chord.start(now + 0.3);
          chord.stop(now + 3.3);
        });
        break;
      }

      case 'TIME_CELL_MOON_PALACE': {
        // 24-FPS ticking pulse
        for (let i = 0; i < 24; i++) {
          this.playTick(now + (i / 24) * 1.5);
        }
        // Sweeping phaser synth
        const phaser = ctx.createOscillator();
        const phGain = ctx.createGain();
        phaser.type = 'sawtooth';
        phaser.frequency.setValueAtTime(130, now);
        const notch = ctx.createBiquadFilter();
        notch.type = 'notch';
        notch.frequency.setValueAtTime(400, now);
        notch.frequency.exponentialRampToValueAtTime(1600, now + 2.0);
        phGain.gain.setValueAtTime(0.2, now);
        phGain.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
        phaser.connect(notch);
        notch.connect(phGain);
        phGain.connect(this.masterGain);
        phaser.start(now);
        phaser.stop(now + 3.1);
        break;
      }

      case 'THREEFOLD_AFFLICTION': {
        // Cold metallic resonance (350Hz, 742Hz, 1190Hz)
        [350, 742, 1190].forEach((freq) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          g.gain.setValueAtTime(0.2, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 3.5);
          osc.connect(g);
          g.connect(this.masterGain!);
          osc.start(now);
          osc.stop(now + 3.6);
        });
        break;
      }

      case 'SOUL_SANCTUARY': {
        // Warm nostalgic major-7th electric-piano-style chord (Cmaj7: 261Hz, 329Hz, 392Hz, 493Hz)
        [261.63, 329.63, 392.0, 493.88].forEach((freq) => {
          const piano = ctx.createOscillator();
          const pGain = ctx.createGain();
          piano.type = 'sine';
          piano.frequency.setValueAtTime(freq, now);
          pGain.gain.setValueAtTime(0.22, now);
          pGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.2);
          piano.connect(pGain);
          pGain.connect(this.masterGain!);
          piano.start(now);
          piano.stop(now + 4.3);
        });
        break;
      }

      default:
        break;
    }
  }

  /**
   * Black Flash:
   * 80ms silence drop -> massive sub-kick (180Hz -> 30Hz) -> electrical distortion crackle.
   */
  public playBlackFlash(): void {
    if (!this.audioCtx || !this.masterGain || this.isMuted) return;

    const ctx = this.audioCtx;
    const now = ctx.currentTime;

    // 1. Brief 80ms silence drop
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(0, now);
    this.masterGain.gain.setValueAtTime(0, now + 0.08);
    this.masterGain.gain.setValueAtTime(0.85, now + 0.081);

    // 2. Massive sub-kick dropping 180Hz -> 30Hz
    const kick = ctx.createOscillator();
    const kGain = ctx.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(180, now + 0.081);
    kick.frequency.exponentialRampToValueAtTime(30, now + 0.081 + 0.45);

    kGain.gain.setValueAtTime(0.7, now + 0.081);
    kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.081 + 0.55);

    kick.connect(kGain);
    kGain.connect(this.masterGain);
    kick.start(now + 0.081);
    kick.stop(now + 0.081 + 0.6);

    // 3. Distorted electrical crackle noise
    this.playNoiseCrackleBurst(now + 0.09, 0.4);
  }

  private playFilteredNoiseSlash(time: number, startFreq: number, endFreq: number, duration: number): void {
    if (!this.audioCtx || !this.masterGain) return;
    const ctx = this.audioCtx;
    const bufferSize = ctx.sampleRate * duration;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(4, time);
    filter.frequency.setValueAtTime(startFreq, time);
    filter.frequency.exponentialRampToValueAtTime(endFreq, time + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.3, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    whiteNoise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    whiteNoise.start(time);
  }

  private playNoiseCrackles(time: number, count: number): void {
    if (!this.audioCtx || !this.masterGain) return;
    for (let i = 0; i < count; i++) {
      const t = time + i * 0.18 + Math.random() * 0.05;
      this.playBoneClick(t);
    }
  }

  private playBoneClick(time: number): void {
    if (!this.audioCtx || !this.masterGain) return;
    const ctx = this.audioCtx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, time);
    osc.frequency.exponentialRampToValueAtTime(200, time + 0.025);
    g.gain.setValueAtTime(0.2, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.025);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.03);
  }

  private playNoiseCrackleBurst(time: number, duration: number): void {
    if (!this.audioCtx || !this.masterGain) return;
    const ctx = this.audioCtx;
    const bufferSize = ctx.sampleRate * duration;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2200, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.4, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(time);
  }

  private playOceanWaveSwell(time: number): void {
    if (!this.audioCtx || !this.masterGain) return;
    const ctx = this.audioCtx;
    const dur = 2.8;
    const bufSize = ctx.sampleRate * dur;
    const noiseBuffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const out = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      out[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, time);
    filter.frequency.exponentialRampToValueAtTime(750, time + 1.2);
    filter.frequency.exponentialRampToValueAtTime(120, time + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, time);
    gain.gain.linearRampToValueAtTime(0.25, time + 1.0);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(time);
  }

  private playTick(time: number): void {
    if (!this.audioCtx || !this.masterGain) return;
    const ctx = this.audioCtx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2200, time);
    g.gain.setValueAtTime(0.08, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.012);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.015);
  }

  public destroy(): void {
    this.stopActiveDomainAmbience();
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close();
      this.audioCtx = null;
    }
    this.isUnlocked = false;
  }
}

export const soundEngine = new SoundEngine();
