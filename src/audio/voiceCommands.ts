import { DomainId } from '../types/domain';

interface ISpeechRecognitionResult {
  transcript: string;
  confidence: number;
}

interface ISpeechRecognitionAlternativeList {
  length: number;
  [index: number]: ISpeechRecognitionResult;
}

interface ISpeechRecognitionResultList {
  length: number;
  [index: number]: ISpeechRecognitionAlternativeList & { isFinal: boolean };
}

interface ISpeechRecognitionEvent {
  resultIndex: number;
  results: ISpeechRecognitionResultList;
}

interface ISpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

interface ISpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: ISpeechRecognitionEvent) => void) | null;
  onerror: ((event: ISpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => ISpeechRecognitionInstance;

export type VoiceAction =
  | { type: 'DOMAIN'; domainId: DomainId }
  | { type: 'BLACK_FLASH' }
  | { type: 'DOMAIN_CLASH' }
  | { type: 'DISPEL' }
  | { type: 'CHANT_PRIMED' };

export interface VoiceCommandCallbacks {
  onAction: (action: VoiceAction) => void;
  onTranscript?: (transcript: string) => void;
  onChantPrimedChange?: (primed: boolean) => void;
  onStatusChange?: (enabled: boolean, supported: boolean) => void;
}

const DOMAIN_VOICE_PATTERNS: { domainId: DomainId; patterns: string[] }[] = [
  {
    domainId: 'UNLIMITED_VOID',
    patterns: ['unlimited void', 'infinite void', 'muryokusho', 'muryo kusho', 'gojo'],
  },
  {
    domainId: 'MALEVOLENT_SHRINE',
    patterns: ['malevolent shrine', 'malevolent shine', 'fukuma mizushi', 'fukuma', 'sukuna'],
  },
  {
    domainId: 'CHIMERA_SHADOW',
    patterns: ['chimera shadow', 'camera shadow', 'shadow garden', 'chimera', 'megumi', 'fushiguro'],
  },
  {
    domainId: 'IDLE_DEATH_GAMBLE',
    patterns: ['idle death gamble', 'death gamble', 'idle death', 'hakari', 'jackpot', 'zatsu'],
  },
  {
    domainId: 'COFFIN_IRON_MOUNTAIN',
    patterns: ['coffin of the iron mountain', 'iron mountain', 'coffin', 'jogo'],
  },
  {
    domainId: 'SELF_EMBODIMENT_PERFECTION',
    patterns: ['self embodiment of perfection', 'embodiment of perfection', 'perfection', 'mahito', 'self embodiment'],
  },
  {
    domainId: 'WOMB_PROFUSION',
    patterns: ['womb profusion', 'profusion', 'womb', 'kenjaku', 'geto'],
  },
  {
    domainId: 'AUTHENTIC_MUTUAL_LOVE',
    patterns: ['authentic mutual love', 'mutual love', 'authentic love', 'yuta', 'okkotsu'],
  },
  {
    domainId: 'DEADLY_SENTENCING',
    patterns: ['deadly sentencing', 'sentencing', 'judgeman', 'higuruma', 'deadly'],
  },
  {
    domainId: 'HORIZON_CAPTIVATING_SKANDHA',
    patterns: ['horizon of the captivating skandha', 'captivating skandha', 'captivating', 'skandha', 'dagon', 'horizon'],
  },
  {
    domainId: 'TIME_CELL_MOON_PALACE',
    patterns: ['time cell moon palace', 'moon palace', 'time cell', 'naoya', 'zenin'],
  },
  {
    domainId: 'THREEFOLD_AFFLICTION',
    patterns: ['threefold affliction', 'three fold', 'perfect sphere', 'affliction', 'yorozu'],
  },
  {
    domainId: 'SOUL_SANCTUARY',
    patterns: ['soul sanctuary', 'sanctuary', 'hometown', 'yuji', 'itadori'],
  },
];

export class VoiceCommandsController {
  private recognition: ISpeechRecognitionInstance | null = null;
  private readonly callbacks: VoiceCommandCallbacks;

  private isEnabled = false;
  private isSupported = false;
  private isChantPrimed = false;
  private chantPrimedTimer: number | null = null;

  private lastActionTime = 0;
  private readonly ACTION_COOLDOWN_MS = 2500;
  private restartTimeoutId: number | null = null;

  constructor(callbacks: VoiceCommandCallbacks) {
    this.callbacks = callbacks;
    this.initRecognition();
  }

  private initRecognition(): void {
    const SpeechClass: SpeechRecognitionConstructor | undefined =
      (window as unknown as { SpeechRecognition?: SpeechRecognitionConstructor }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionConstructor }).webkitSpeechRecognition;

    if (!SpeechClass) {
      this.isSupported = false;
      this.callbacks.onStatusChange?.(false, false);
      return;
    }

    this.isSupported = true;
    try {
      this.recognition = new SpeechClass();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = 'en-US';

      this.recognition.onresult = this.handleResult;
      this.recognition.onerror = this.handleError;
      this.recognition.onend = this.handleEnd;
    } catch {
      this.isSupported = false;
    }
  }

  public getStatus(): { isEnabled: boolean; isSupported: boolean; isChantPrimed: boolean } {
    return {
      isEnabled: this.isEnabled,
      isSupported: this.isSupported,
      isChantPrimed: this.isChantPrimed,
    };
  }

  public start(): boolean {
    if (!this.isSupported || !this.recognition) return false;
    this.isEnabled = true;
    try {
      this.recognition.start();
      this.callbacks.onStatusChange?.(true, true);
      return true;
    } catch {
      return false;
    }
  }

  public stop(): void {
    this.isEnabled = false;
    if (this.restartTimeoutId !== null) {
      window.clearTimeout(this.restartTimeoutId);
      this.restartTimeoutId = null;
    }
    this.clearChantPrime();
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Already stopped
      }
    }
    this.callbacks.onStatusChange?.(false, this.isSupported);
  }

  public toggle(): boolean {
    if (this.isEnabled) {
      this.stop();
      return false;
    }
    return this.start();
  }

  private setChantPrime(): void {
    this.isChantPrimed = true;
    this.callbacks.onChantPrimedChange?.(true);
    this.callbacks.onAction({ type: 'CHANT_PRIMED' });

    if (this.chantPrimedTimer !== null) {
      window.clearTimeout(this.chantPrimedTimer);
    }

    // 4-second chant priming window
    this.chantPrimedTimer = window.setTimeout(() => {
      this.clearChantPrime();
    }, 4000);
  }

  private clearChantPrime(): void {
    this.isChantPrimed = false;
    if (this.chantPrimedTimer !== null) {
      window.clearTimeout(this.chantPrimedTimer);
      this.chantPrimedTimer = null;
    }
    this.callbacks.onChantPrimedChange?.(false);
  }

  private handleResult = (event: ISpeechRecognitionEvent): void => {
    let transcript = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }

    const clean = transcript.toLowerCase().replace(/[.,!?;:'"-]/g, '').trim();
    if (!clean) return;

    this.callbacks.onTranscript?.(clean);
    this.evaluateTranscript(clean);
  };

  private evaluateTranscript(text: string): void {
    const now = performance.now();

    // 1. Chant Priming check: "domain expansion" or "ryoiki tenkai"
    const isDomainExpansionChant =
      text.includes('domain expansion') ||
      text.includes('ryoiki tenkai') ||
      text.includes('ryōiki tenkai') ||
      text.includes('domain open');

    // 2. Utility Commands
    if (text.includes('black flash')) {
      if (now - this.lastActionTime > this.ACTION_COOLDOWN_MS) {
        this.lastActionTime = now;
        this.callbacks.onAction({ type: 'BLACK_FLASH' });
        this.clearChantPrime();
        return;
      }
    }

    if (text.includes('domain clash') || text.includes('clash')) {
      if (now - this.lastActionTime > this.ACTION_COOLDOWN_MS) {
        this.lastActionTime = now;
        this.callbacks.onAction({ type: 'DOMAIN_CLASH' });
        this.clearChantPrime();
        return;
      }
    }

    if (text.includes('dispel') || text.includes('release') || text.includes('cancel domain') || text.includes('close domain')) {
      this.lastActionTime = now;
      this.callbacks.onAction({ type: 'DISPEL' });
      this.clearChantPrime();
      return;
    }

    // 3. Domain Expansion pattern matching across all 13 domains
    for (const entry of DOMAIN_VOICE_PATTERNS) {
      for (const pattern of entry.patterns) {
        // Trigger if:
        // A) Exact name mentioned when chant was primed
        // B) "Domain Expansion [Name]" spoken together
        // C) Standalone domain pattern detected
        const matchesPattern = text.includes(pattern);
        if (matchesPattern) {
          if (now - this.lastActionTime > this.ACTION_COOLDOWN_MS) {
            this.lastActionTime = now;
            this.callbacks.onAction({ type: 'DOMAIN', domainId: entry.domainId });
            this.clearChantPrime();
            return;
          }
        }
      }
    }

    // If only the chant alone was uttered without a domain yet, prime the chant
    if (isDomainExpansionChant && !this.isChantPrimed) {
      this.setChantPrime();
    }
  }

  private handleError = (event: ISpeechRecognitionErrorEvent): void => {
    // Disable if user/browser explicitly denied microphone permission
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      this.isEnabled = false;
      if (this.restartTimeoutId !== null) {
        window.clearTimeout(this.restartTimeoutId);
        this.restartTimeoutId = null;
      }
      this.callbacks.onStatusChange?.(false, this.isSupported);
    }
  };

  private handleEnd = (): void => {
    // Auto-restart with 250ms delay whenever microphone toggle is enabled
    if (this.isEnabled) {
      if (this.restartTimeoutId !== null) {
        window.clearTimeout(this.restartTimeoutId);
      }
      this.restartTimeoutId = window.setTimeout(() => {
        this.restartTimeoutId = null;
        if (this.isEnabled && this.recognition) {
          try {
            this.recognition.start();
          } catch {
            // Browser might already be active
          }
        }
      }, 250);
    }
  };

  public destroy(): void {
    this.stop();
    this.recognition = null;
  }
}
