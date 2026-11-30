import { DOMAIN_METADATA, DomainId } from '../types/domain';

export class DomainVoiceMixer {
  private ctx: AudioContext | null = null;
  private bufferCache: Map<string, AudioBuffer | null> = new Map();
  private cavernReverb: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;

  constructor() {}

  public init(audioCtx: AudioContext): void {
    if (this.ctx === audioCtx) return;
    this.ctx = audioCtx;
    this.setupAudioGraph();
  }

  private setupAudioGraph(): void {
    if (!this.ctx) return;

    // Master gain for voice mixer
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.95;

    // Dynamics compressor for movie-trailer punch
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-18, this.ctx.currentTime);
    this.compressor.knee.setValueAtTime(24, this.ctx.currentTime);
    this.compressor.ratio.setValueAtTime(8, this.ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
    this.compressor.release.setValueAtTime(0.25, this.ctx.currentTime);

    // Dark cavern procedural impulse response
    this.cavernReverb = this.ctx.createConvolver();
    this.cavernReverb.buffer = this.generateDarkCavernImpulse(this.ctx, 2.8, 2.2);

    // Graph routing: Source -> Compressor -> Master
    // Source -> Cavern Reverb (35% wet) -> Master
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
  }

  /**
   * Procedural impulse response for an ominous dark cavern.
   */
  private generateDarkCavernImpulse(
    ctx: AudioContext,
    durationSeconds = 2.8,
    decay = 2.0
  ): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSeconds);
    const impulse = ctx.createBuffer(2, length, rate);
    const left = impulse.getChannelData(0);
    const right = impulse.getChannelData(1);

    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Exponential decay with dark low-frequency weighting
      const envelope = Math.exp(-t * decay * 4.5);
      const noiseL = (Math.random() * 2 - 1) * envelope;
      const noiseR = (Math.random() * 2 - 1) * envelope;

      // Cavern early reflections
      const earlyEcho = i > rate * 0.08 && i < rate * 0.25 ? 0.35 : 1.0;
      left[i] = noiseL * earlyEcho;
      right[i] = noiseR * earlyEcho;
    }

    return impulse;
  }

  public async unlock(): Promise<boolean> {
    if (!this.ctx) {
      const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtxClass();
      this.setupAudioGraph();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return true;
  }

  /**
   * Plays the domain chant voice line with cavern reverb, sub-bass drop, and barrier snap.
   */
  public async playDomainActivation(domainId: DomainId): Promise<void> {
    if (domainId === 'NONE') return;
    await this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;

    // 1. Synthesize sub-bass drop (55Hz -> 28Hz) & barrier snap
    this.synthesizeSubBassDrop(now);
    this.synthesizeBarrierSnap(now);

    // 2. Play cached or fetched MP3 voice line, or fallback to Web Speech
    const playedMp3 = await this.playMp3Voice(domainId, now);
    if (!playedMp3) {
      this.fallbackWebSpeechChant(domainId);
    }
  }

  /**
   * Deep cinema sub-bass drop: 55Hz down to 28Hz over 1.8s
   */
  private synthesizeSubBassDrop(startTime: number): void {
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(55, startTime);
    osc.frequency.exponentialRampToValueAtTime(28, startTime + 1.8);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.85, startTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.5, startTime + 0.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 2.2);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + 2.25);
  }

  /**
   * Glass-shattering barrier expansion snap transient
   */
  private synthesizeBarrierSnap(startTime: number): void {
    if (!this.ctx) return;

    // High transient snap using bandpassed noise burst
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.15);
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.025));
    }

    const noiseSource = this.ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, startTime);
    filter.Q.setValueAtTime(3.5, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.7, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.14);

    noiseSource.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    noiseSource.start(startTime);
    noiseSource.stop(startTime + 0.15);
  }

  /**
   * Plays drop-in MP3 voice line if present in /audio/voices/
   */
  private async playMp3Voice(domainId: DomainId, startTime: number): Promise<boolean> {
    if (!this.ctx) return false;

    const url = `/audio/voices/${domainId}.mp3`;
    let buffer = this.bufferCache.get(url);

    if (buffer === undefined) {
      try {
        const response = await fetch(url);
        if (!response.ok) {
          this.bufferCache.set(url, null);
          return false;
        }
        const arrayBuffer = await response.arrayBuffer();
        buffer = await this.ctx.decodeAudioData(arrayBuffer);
        this.bufferCache.set(url, buffer);
      } catch {
        this.bufferCache.set(url, null);
        return false;
      }
    }

    if (!buffer) return false;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    // Send dry signal through compressor
    if (this.compressor) {
      source.connect(this.compressor);
    }

    // Send wet signal through cavern reverb
    if (this.cavernReverb && this.masterGain) {
      const reverbSend = this.ctx.createGain();
      reverbSend.gain.setValueAtTime(0.38, startTime);
      source.connect(reverbSend);
      reverbSend.connect(this.cavernReverb);
      this.cavernReverb.connect(this.masterGain);
    }

    source.start(startTime + 0.05);
    return true;
  }

  /**
   * Web Speech synthesis fallback with Japanese or dramatic low-pitch voice
   */
  private fallbackWebSpeechChant(domainId: DomainId): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const meta = DOMAIN_METADATA[domainId];
    if (!meta) return;

    window.speechSynthesis.cancel();

    const voices = window.speechSynthesis.getVoices();
    const jaVoice = voices.find((v) => v.lang.startsWith('ja') || v.lang.includes('JP'));

    const text = jaVoice
      ? `領域展開… ${meta.kanji}`
      : `Domain Expansion… ${meta.name}`;

    const utterance = new SpeechSynthesisUtterance(text);
    if (jaVoice) {
      utterance.voice = jaVoice;
      utterance.lang = 'ja-JP';
      utterance.pitch = 0.72;
      utterance.rate = 0.88;
    } else {
      utterance.pitch = 0.58;
      utterance.rate = 0.82;
    }
    utterance.volume = 1.0;

    window.speechSynthesis.speak(utterance);
  }

  public destroy(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.bufferCache.clear();
  }
}

export const domainVoiceMixer = new DomainVoiceMixer();
