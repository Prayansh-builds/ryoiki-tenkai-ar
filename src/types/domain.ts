export type DomainId =
  | 'NONE'
  | 'UNLIMITED_VOID'
  | 'MALEVOLENT_SHRINE'
  | 'CHIMERA_SHADOW'
  | 'IDLE_DEATH_GAMBLE'
  | 'COFFIN_IRON_MOUNTAIN'
  | 'SELF_EMBODIMENT_PERFECTION'
  | 'WOMB_PROFUSION'
  | 'AUTHENTIC_MUTUAL_LOVE'
  | 'DEADLY_SENTENCING'
  | 'HORIZON_CAPTIVATING_SKANDHA'
  | 'TIME_CELL_MOON_PALACE'
  | 'THREEFOLD_AFFLICTION'
  | 'SOUL_SANCTUARY';

export interface DomainMetadata {
  id: DomainId;
  character: string;
  name: string;
  kanji: string;
  accentColor: string;
  shortcutKey: string;
  gestureHint: string;
}

export const DOMAIN_METADATA: Record<DomainId, DomainMetadata> = {
  NONE: {
    id: 'NONE',
    character: 'Neutral',
    name: 'Neutral / Standby',
    kanji: '未展開',
    accentColor: '#71717a',
    shortcutKey: '0',
    gestureHint: 'Drop hands or release mudra',
  },
  UNLIMITED_VOID: {
    id: 'UNLIMITED_VOID',
    character: 'Satoru Gojo',
    name: 'Unlimited Void',
    kanji: '無量空処',
    accentColor: '#38bdf8',
    shortcutKey: '1',
    gestureHint: '1 Hand: Index & middle extended and crossed horizontally',
  },
  MALEVOLENT_SHRINE: {
    id: 'MALEVOLENT_SHRINE',
    character: 'Ryomen Sukuna',
    name: 'Malevolent Shrine',
    kanji: '伏魔御廚子',
    accentColor: '#ef4444',
    shortcutKey: '2',
    gestureHint: '2 Hands: Enmaten mudra, wrists close, middle tips touching upright',
  },
  CHIMERA_SHADOW: {
    id: 'CHIMERA_SHADOW',
    character: 'Megumi Fushiguro',
    name: 'Chimera Shadow Garden',
    kanji: '嵌合暗翳庭',
    accentColor: '#818cf8',
    shortcutKey: '3',
    gestureHint: '2 Hands: Wrists close, thumbs touching, wolf silhouette',
  },
  IDLE_DEATH_GAMBLE: {
    id: 'IDLE_DEATH_GAMBLE',
    character: 'Kinji Hakari',
    name: 'Idle Death Gamble',
    kanji: '坐殺博徒',
    accentColor: '#facc15',
    shortcutKey: '4',
    gestureHint: '1-2 Hands: OK circle with middle, ring & pinky flared',
  },
  COFFIN_IRON_MOUNTAIN: {
    id: 'COFFIN_IRON_MOUNTAIN',
    character: 'Jogo',
    name: 'Coffin of the Iron Mountain',
    kanji: '蓋棺鉄囲山',
    accentColor: '#ea580c',
    shortcutKey: '5',
    gestureHint: '2 Hands: Wrists close, fingers curled, thumbs straight up side-by-side',
  },
  SELF_EMBODIMENT_PERFECTION: {
    id: 'SELF_EMBODIMENT_PERFECTION',
    character: 'Mahito',
    name: 'Self-Embodiment of Perfection',
    kanji: '自閉円頓裹',
    accentColor: '#c084fc',
    shortcutKey: '6',
    gestureHint: '2 Hands: Upper chest zone, hands clasped close, all fingers curled inward',
  },
  WOMB_PROFUSION: {
    id: 'WOMB_PROFUSION',
    character: 'Kenjaku',
    name: 'Womb Profusion',
    kanji: '胎蔵遍野',
    accentColor: '#6366f1',
    shortcutKey: '7',
    gestureHint: '2 Hands: Middle/ring/pinky interlaced, thumbs flat pressing horizontally',
  },
  AUTHENTIC_MUTUAL_LOVE: {
    id: 'AUTHENTIC_MUTUAL_LOVE',
    character: 'Yuta Okkotsu',
    name: 'Authentic Mutual Love',
    kanji: '真正相愛',
    accentColor: '#f43f5e',
    shortcutKey: '8',
    gestureHint: '2 Hands: Symmetric ring with index & thumb tips touching, middle upright',
  },
  DEADLY_SENTENCING: {
    id: 'DEADLY_SENTENCING',
    character: 'Hiromi Higuruma',
    name: 'Deadly Sentencing',
    kanji: '誅伏賜死',
    accentColor: '#eab308',
    shortcutKey: '9',
    gestureHint: '1 Hand: Raised high, all 4 fingers in gavel fist, thumb wrapped across',
  },
  HORIZON_CAPTIVATING_SKANDHA: {
    id: 'HORIZON_CAPTIVATING_SKANDHA',
    character: 'Dagon',
    name: 'Horizon of the Captivating Skandha',
    kanji: '蕩蘊平線',
    accentColor: '#06b6d4',
    shortcutKey: 'Q',
    gestureHint: '2 Hands: Open palms facing together at chest, fingers extended upward',
  },
  TIME_CELL_MOON_PALACE: {
    id: 'TIME_CELL_MOON_PALACE',
    character: 'Naoya Zenin',
    name: 'Time Cell Moon Palace',
    kanji: '時胞月宮殿',
    accentColor: '#a855f7',
    shortcutKey: 'W',
    gestureHint: '2 Hands: Hollow sphere, fingertips meeting, knuckles (PIP) bowed outward',
  },
  THREEFOLD_AFFLICTION: {
    id: 'THREEFOLD_AFFLICTION',
    character: 'Yorozu',
    name: 'Threefold Affliction',
    kanji: '三重疾苦',
    accentColor: '#cbd5e1',
    shortcutKey: 'E',
    gestureHint: '2 Hands: Upright extended fingers, thumbs crossed over each other',
  },
  SOUL_SANCTUARY: {
    id: 'SOUL_SANCTUARY',
    character: 'Yuji Itadori',
    name: 'Soul Sanctuary',
    kanji: '領域展開',
    accentColor: '#f97316',
    shortcutKey: 'R',
    gestureHint: '2 Hands: Index & middle upright side-by-side, ring/pinky curled, thumbs pressed',
  },
};

export interface GestureCriterion {
  label: string;
  passed: boolean;
}

export interface GestureMatch {
  domainId: DomainId;
  confidence: number;
  criteria: GestureCriterion[];
  center: {
    x: number;
    y: number;
  };
}

export interface CustomSign {
  id: string;
  name: string;
  domainTheme: Exclude<DomainId, 'NONE'>;
  vector: number[];
  handCount: 1 | 2;
}

export type CinematicQuality = 'ULTRA' | 'BALANCED';

export interface FaceData {
  landmarks: NormalizedLandmark[];
  blendshapes: Record<string, number>;
  headX: number;
  headY: number;
  headZ: number;
}

export interface EngineSnapshot {
  activeDomain: DomainId;
  chargeProgress: number;
  chargingDomain: DomainId;
  isBlackFlash: boolean;
  isClashActive: boolean;
  clashRatio: number;
  clashDomainLeft?: DomainId;
  clashDomainRight?: DomainId;
  fps: number;
  cameraReady: boolean;
  simulationMode: boolean;
  micActive: boolean;
  invertMask: boolean;
  voiceEnabled: boolean;
  voiceSupported: boolean;
  isChantPrimed: boolean;
  lastTranscript: string;
  latestMatches: GestureMatch[];
  cinematicQuality: CinematicQuality;
  faceMorphEnabled: boolean;
  gojoBlindfoldEnabled: boolean;
  faceData: FaceData | null;
}

export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type HandLandmarks = NormalizedLandmark[];
