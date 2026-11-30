import {
  CustomSign,
  DomainId,
  GestureCriterion,
  GestureMatch,
  HandLandmarks,
  NormalizedLandmark,
} from '../types/domain';

export type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';

const FINGER_INDICES: Record<FingerName, { mcp: number; pip: number; dip: number; tip: number }> = {
  thumb: { mcp: 2, pip: 2, dip: 3, tip: 4 },
  index: { mcp: 5, pip: 6, dip: 7, tip: 8 },
  middle: { mcp: 9, pip: 10, dip: 11, tip: 12 },
  ring: { mcp: 13, pip: 14, dip: 15, tip: 16 },
  pinky: { mcp: 17, pip: 18, dip: 19, tip: 20 },
};

export function distance2D(
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function distance3D(
  a: NormalizedLandmark,
  b: NormalizedLandmark
): number {
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.hypot(a.x - b.x, a.y - b.y, dz);
}

export function getPalmScale(lm: HandLandmarks): number {
  if (!lm || lm.length < 21) return 0.001;
  const scale = distance3D(lm[0], lm[9]);
  return Math.max(scale, 0.001);
}

export function isFingerExtended(
  lm: HandLandmarks,
  finger: FingerName,
  palmScale?: number
): boolean {
  if (!lm || lm.length < 21) return false;
  const scale = palmScale ?? getPalmScale(lm);
  const { mcp, pip, tip } = FINGER_INDICES[finger];

  if (finger === 'thumb') {
    const tipToMcp = distance3D(lm[4], lm[2]);
    const tipToWrist = distance3D(lm[4], lm[0]);
    const ipToWrist = distance3D(lm[3], lm[0]);
    return tipToMcp > scale * 0.42 && tipToWrist > ipToWrist * 0.92;
  }

  const tipToWrist = distance3D(lm[tip], lm[0]);
  const pipToWrist = distance3D(lm[pip], lm[0]);
  const tipToMcp = distance3D(lm[tip], lm[mcp]);
  const pipToMcp = distance3D(lm[pip], lm[mcp]);

  return tipToWrist > pipToWrist * 1.05 && tipToMcp > pipToMcp * 1.15;
}

export function isFingerCurled(
  lm: HandLandmarks,
  finger: FingerName,
  palmScale?: number
): boolean {
  if (!lm || lm.length < 21) return false;
  const scale = palmScale ?? getPalmScale(lm);
  const { mcp, pip, dip, tip } = FINGER_INDICES[finger];

  if (finger === 'thumb') {
    const tipToMcp = distance3D(lm[4], lm[2]);
    const tipToMiddleMcp = distance3D(lm[4], lm[9]);
    return tipToMcp <= scale * 0.55 || tipToMiddleMcp < scale * 0.7;
  }

  const tipToWrist = distance3D(lm[tip], lm[0]);
  const pipToWrist = distance3D(lm[pip], lm[0]);
  const tipToMcp = distance3D(lm[tip], lm[mcp]);
  const dipToMcp = distance3D(lm[dip], lm[mcp]);

  return tipToWrist <= pipToWrist * 1.12 || tipToMcp <= dipToMcp * 1.15;
}

export function extractWristNormalizedVector(hand: HandLandmarks): number[] {
  const palmScale = getPalmScale(hand);
  const wrist = hand[0];
  const vector: number[] = [];

  for (let i = 0; i < 21; i++) {
    const lm = hand[i];
    vector.push(
      (lm.x - wrist.x) / palmScale,
      (lm.y - wrist.y) / palmScale,
      ((lm.z ?? 0) - (wrist.z ?? 0)) / palmScale
    );
  }
  return vector;
}

export function vectorEuclideanDistance(v1: number[], v2: number[]): number {
  if (v1.length !== v2.length) return Number.MAX_VALUE;
  let sum = 0;
  for (let i = 0; i < v1.length; i++) {
    const diff = v1[i] - v2[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

// -------------------------------------------------------------
// 1. SATORU GOJO: UNLIMITED_VOID (無量空処)
// -------------------------------------------------------------
export function matchUnlimitedVoid(hand: HandLandmarks): GestureMatch {
  const palmScale = getPalmScale(hand);
  const indexExt = isFingerExtended(hand, 'index', palmScale);
  const middleExt = isFingerExtended(hand, 'middle', palmScale);
  const ringCurled = isFingerCurled(hand, 'ring', palmScale);
  const pinkyCurled = isFingerCurled(hand, 'pinky', palmScale);

  const tipsDist = distance2D(hand[8], hand[12]);
  const tipsClose = tipsDist < palmScale * 0.42;

  const dxTips = hand[8].x - hand[12].x;
  const dxMcp = hand[5].x - hand[9].x;
  const fingersCrossed = dxTips * dxMcp <= 0.002 || Math.abs(dxTips) < palmScale * 0.16;

  const criteria: GestureCriterion[] = [
    { label: 'Index & middle extended', passed: indexExt && middleExt },
    { label: 'Ring & pinky curled', passed: ringCurled && pinkyCurled },
    { label: 'Fingertips close (< 0.42 palmScale)', passed: tipsClose },
    { label: 'Index & middle crossed', passed: fingersCrossed },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    const closenessBonus = Math.max(0, 1 - tipsDist / (palmScale * 0.42)) * 0.2;
    confidence = Math.min(1, 0.8 + closenessBonus);
  } else {
    confidence = Math.min(0.6, confidence * 0.7);
  }

  return {
    domainId: 'UNLIMITED_VOID',
    confidence,
    criteria,
    center: {
      x: (hand[8].x + hand[12].x) / 2,
      y: (hand[8].y + hand[12].y) / 2,
    },
  };
}

// -------------------------------------------------------------
// 2. RYOMEN SUKUNA: MALEVOLENT_SHRINE (伏魔御廚子)
// -------------------------------------------------------------
export function matchMalevolentShrine(
  handA: HandLandmarks,
  handB: HandLandmarks
): GestureMatch {
  const scaleA = getPalmScale(handA);
  const scaleB = getPalmScale(handB);
  const palmScale = (scaleA + scaleB) / 2;

  const wristDist = distance2D(handA[0], handB[0]);
  const wristsClose = wristDist < palmScale * 2.8;

  const uprightA = handA[12].y < handA[0].y;
  const uprightB = handB[12].y < handB[0].y;
  const handsUpright = uprightA && uprightB;

  const middleExtA = isFingerExtended(handA, 'middle', scaleA);
  const middleExtB = isFingerExtended(handB, 'middle', scaleB);
  const ringExtA = isFingerExtended(handA, 'ring', scaleA);
  const ringExtB = isFingerExtended(handB, 'ring', scaleB);
  const middleRingExtended =
    middleExtA && middleExtB && (ringExtA || ringExtB || distance2D(handA[16], handB[16]) < palmScale * 1.1);

  const midTipsDist = distance2D(handA[12], handB[12]);
  const midTipsClose = midTipsDist < palmScale * 0.95;

  const indexCurledA = isFingerCurled(handA, 'index', scaleA) || handA[8].y > handA[12].y;
  const indexCurledB = isFingerCurled(handB, 'index', scaleB) || handB[8].y > handB[12].y;
  const pinkyCurledA = isFingerCurled(handA, 'pinky', scaleA);
  const pinkyCurledB = isFingerCurled(handB, 'pinky', scaleB);
  const outerCurled = indexCurledA && indexCurledB && pinkyCurledA && pinkyCurledB;

  const criteria: GestureCriterion[] = [
    { label: 'Wrists paired (< 2.8 palmScale)', passed: wristsClose },
    { label: 'Hands upright', passed: handsUpright },
    { label: 'Middle & ring extended', passed: middleRingExtended },
    { label: 'Middle tips clasped (< 0.95 palmScale)', passed: midTipsClose },
    { label: 'Index & pinky folded', passed: outerCurled },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    const claspBonus = Math.max(0, 1 - midTipsDist / (palmScale * 0.95)) * 0.2;
    confidence = Math.min(1, 0.8 + claspBonus);
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'MALEVOLENT_SHRINE',
    confidence,
    criteria,
    center: {
      x: (handA[12].x + handB[12].x) / 2,
      y: (handA[12].y + handB[12].y) / 2,
    },
  };
}

// -------------------------------------------------------------
// 3. MEGUMI FUSHIGURO: CHIMERA_SHADOW (嵌合暗翳庭)
// -------------------------------------------------------------
export function matchChimeraShadow(
  handA: HandLandmarks,
  handB: HandLandmarks
): GestureMatch {
  const scaleA = getPalmScale(handA);
  const scaleB = getPalmScale(handB);
  const palmScale = (scaleA + scaleB) / 2;

  const wristDist = distance2D(handA[0], handB[0]);
  const wristsClose = wristDist < palmScale * 1.8;

  const thumbsDist = distance2D(handA[4], handB[4]);
  const thumbsTouching = thumbsDist < palmScale * 0.55;

  const indexTipsDist = distance2D(handA[8], handB[8]);
  const wolfSnoutClose = indexTipsDist < palmScale * 1.2;

  const indexExtA = isFingerExtended(handA, 'index', scaleA);
  const indexExtB = isFingerExtended(handB, 'index', scaleB);
  const fingersErect = indexExtA && indexExtB;

  const criteria: GestureCriterion[] = [
    { label: 'Wrists paired (< 1.8 palmScale)', passed: wristsClose },
    { label: 'Thumbs touching (< 0.55 palmScale)', passed: thumbsTouching },
    { label: 'Wolf silhouette snout (< 1.2 palmScale)', passed: wolfSnoutClose },
    { label: 'Index fingers extended', passed: fingersErect },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    const alignmentBonus = Math.max(0, 1 - thumbsDist / (palmScale * 0.55)) * 0.2;
    confidence = Math.min(1, 0.8 + alignmentBonus);
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'CHIMERA_SHADOW',
    confidence,
    criteria,
    center: {
      x: (handA[4].x + handB[4].x + handA[8].x + handB[8].x) / 4,
      y: (handA[4].y + handB[4].y + handA[8].y + handB[8].y) / 4,
    },
  };
}

// -------------------------------------------------------------
// 4. KINJI HAKARI: IDLE_DEATH_GAMBLE (坐殺博徒)
// -------------------------------------------------------------
export function matchIdleDeathGamble(hand: HandLandmarks): GestureMatch {
  const palmScale = getPalmScale(hand);

  const circleDist = distance2D(hand[4], hand[8]);
  const okCircle = circleDist < palmScale * 0.35;

  const midExt = isFingerExtended(hand, 'middle', palmScale);
  const ringExt = isFingerExtended(hand, 'ring', palmScale);
  const pinkyExt = isFingerExtended(hand, 'pinky', palmScale);

  const criteria: GestureCriterion[] = [
    { label: 'Thumb & index circle (< 0.35 palmScale)', passed: okCircle },
    { label: 'Middle finger extended', passed: midExt },
    { label: 'Ring finger extended', passed: ringExt },
    { label: 'Pinky finger extended', passed: pinkyExt },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    const circleBonus = Math.max(0, 1 - circleDist / (palmScale * 0.35)) * 0.2;
    confidence = Math.min(1, 0.8 + circleBonus);
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'IDLE_DEATH_GAMBLE',
    confidence,
    criteria,
    center: {
      x: (hand[4].x + hand[8].x) / 2,
      y: (hand[4].y + hand[8].y) / 2,
    },
  };
}

// -------------------------------------------------------------
// 5. JOGO: COFFIN_IRON_MOUNTAIN (蓋棺鉄囲山)
// 2 hands: wrists close (< 2.0 palmScale), fingers curled inward (handA[8] to handB[8] < 0.8 palmScale),
// and both thumbs extended straight up side-by-side (thumbTip.y < thumbIp.y, dist2D < 0.45 palmScale)
// -------------------------------------------------------------
export function matchCoffinIronMountain(
  handA: HandLandmarks,
  handB: HandLandmarks
): GestureMatch {
  const scaleA = getPalmScale(handA);
  const scaleB = getPalmScale(handB);
  const palmScale = (scaleA + scaleB) / 2;

  const wristDist = distance2D(handA[0], handB[0]);
  const wristsClose = wristDist < palmScale * 2.0;

  const fingersDist = distance2D(handA[8], handB[8]);
  const fingersCurledInward = fingersDist < palmScale * 0.8;

  // Thumbs extended straight up (tip higher than IP)
  const thumbUpA = handA[4].y < handA[3].y;
  const thumbUpB = handB[4].y < handB[3].y;
  const thumbsUp = thumbUpA && thumbUpB;

  const thumbsDist = distance2D(handA[4], handB[4]);
  const thumbsSideBySide = thumbsDist < palmScale * 0.45;

  const criteria: GestureCriterion[] = [
    { label: 'Wrists paired (< 2.0 palmScale)', passed: wristsClose },
    { label: 'Fingers curled inward / interlocked', passed: fingersCurledInward },
    { label: 'Thumbs extended straight up', passed: thumbsUp },
    { label: 'Thumbs side-by-side (< 0.45 palmScale)', passed: thumbsSideBySide },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    confidence = 0.85 + Math.max(0, 1 - thumbsDist / (palmScale * 0.45)) * 0.15;
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'COFFIN_IRON_MOUNTAIN',
    confidence,
    criteria,
    center: {
      x: (handA[4].x + handB[4].x) / 2,
      y: (handA[4].y + handB[4].y) / 2,
    },
  };
}

// -------------------------------------------------------------
// 6. MAHITO: SELF_EMBODIMENT_PERFECTION (自閉円頓裹)
// 2 hands: upper chest zone (y < 0.65), close together (dist2D(handA[9], handB[9]) < 0.9 palmScale),
// all fingers curled inward toward each other
// -------------------------------------------------------------
export function matchSelfEmbodimentPerfection(
  handA: HandLandmarks,
  handB: HandLandmarks
): GestureMatch {
  const scaleA = getPalmScale(handA);
  const scaleB = getPalmScale(handB);
  const palmScale = (scaleA + scaleB) / 2;

  const upperChest = handA[9].y < 0.65 && handB[9].y < 0.65;
  const knucklesDist = distance2D(handA[9], handB[9]);
  const handsClose = knucklesDist < palmScale * 0.9;

  const curledA = isFingerCurled(handA, 'index', scaleA) && isFingerCurled(handA, 'middle', scaleA);
  const curledB = isFingerCurled(handB, 'index', scaleB) && isFingerCurled(handB, 'middle', scaleB);
  const fingersCurled = curledA && curledB;

  const criteria: GestureCriterion[] = [
    { label: 'Upper chest zone (y < 0.65)', passed: upperChest },
    { label: 'Hands clasped close (< 0.9 palmScale)', passed: handsClose },
    { label: 'All fingers curled inward toward each other', passed: fingersCurled },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    confidence = 0.88 + Math.max(0, 1 - knucklesDist / (palmScale * 0.9)) * 0.12;
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'SELF_EMBODIMENT_PERFECTION',
    confidence,
    criteria,
    center: {
      x: (handA[9].x + handB[9].x) / 2,
      y: (handA[9].y + handB[9].y) / 2,
    },
  };
}

// -------------------------------------------------------------
// 7. KENJAKU: WOMB_PROFUSION (胎蔵遍野)
// 2 hands: middle/ring/pinky fingers interlaced (dist2D(handA[12], handB[12]) < 0.7 palmScale)
// and both thumbs extended horizontally pressing flat against each other
// -------------------------------------------------------------
export function matchWombProfusion(
  handA: HandLandmarks,
  handB: HandLandmarks
): GestureMatch {
  const scaleA = getPalmScale(handA);
  const scaleB = getPalmScale(handB);
  const palmScale = (scaleA + scaleB) / 2;

  const fingersDist = distance2D(handA[12], handB[12]);
  const fingersInterlaced = fingersDist < palmScale * 0.7;

  const thumbYDiff = Math.abs(handA[4].y - handB[4].y);
  const thumbsHorizontal = thumbYDiff < palmScale * 0.25;

  const thumbsDist = distance2D(handA[4], handB[4]);
  const thumbsFlatTouching = thumbsDist < palmScale * 0.4;

  const criteria: GestureCriterion[] = [
    { label: 'Middle fingers interlaced (< 0.7 palmScale)', passed: fingersInterlaced },
    { label: 'Thumbs aligned horizontally (< 0.25 palmScale)', passed: thumbsHorizontal },
    { label: 'Thumbs pressing flat (< 0.4 palmScale)', passed: thumbsFlatTouching },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    confidence = 0.86 + Math.max(0, 1 - thumbsDist / (palmScale * 0.4)) * 0.14;
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'WOMB_PROFUSION',
    confidence,
    criteria,
    center: {
      x: (handA[4].x + handB[4].x) / 2,
      y: (handA[4].y + handB[4].y) / 2,
    },
  };
}

// -------------------------------------------------------------
// 8. YUTA OKKOTSU: AUTHENTIC_MUTUAL_LOVE (真正相愛)
// 2 hands: symmetric ring mudra where index tips (8) and thumb tips (4) meet across hands
// (dist < 0.55 palmScale) while middle fingers stay upright
// -------------------------------------------------------------
export function matchAuthenticMutualLove(
  handA: HandLandmarks,
  handB: HandLandmarks
): GestureMatch {
  const scaleA = getPalmScale(handA);
  const scaleB = getPalmScale(handB);
  const palmScale = (scaleA + scaleB) / 2;

  const indexTipsDist = distance2D(handA[8], handB[8]);
  const indexTipsMeet = indexTipsDist < palmScale * 0.55;

  const thumbTipsDist = distance2D(handA[4], handB[4]);
  const thumbTipsMeet = thumbTipsDist < palmScale * 0.55;

  const middleUprightA = handA[12].y < handA[9].y && isFingerExtended(handA, 'middle', scaleA);
  const middleUprightB = handB[12].y < handB[9].y && isFingerExtended(handB, 'middle', scaleB);
  const middleUpright = middleUprightA && middleUprightB;

  const criteria: GestureCriterion[] = [
    { label: 'Index tips meeting (< 0.55 palmScale)', passed: indexTipsMeet },
    { label: 'Thumb tips meeting (< 0.55 palmScale)', passed: thumbTipsMeet },
    { label: 'Middle fingers upright & extended', passed: middleUpright },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    confidence = 0.88 + Math.max(0, 1 - indexTipsDist / (palmScale * 0.55)) * 0.12;
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'AUTHENTIC_MUTUAL_LOVE',
    confidence,
    criteria,
    center: {
      x: (handA[8].x + handB[8].x) / 2,
      y: (handA[8].y + handB[8].y) / 2,
    },
  };
}

// -------------------------------------------------------------
// 9. HIROMI HIGURUMA: DEADLY_SENTENCING (誅伏賜死)
// 1 hand: raised high (wrist.y < 0.6) with all 4 fingers (8, 12, 16, 20) curled tightly
// into a gavel fist and thumb wrapped across
// -------------------------------------------------------------
export function matchDeadlySentencing(hand: HandLandmarks): GestureMatch {
  const palmScale = getPalmScale(hand);

  const raisedHigh = hand[0].y < 0.6;
  const indexCurled = isFingerCurled(hand, 'index', palmScale);
  const middleCurled = isFingerCurled(hand, 'middle', palmScale);
  const ringCurled = isFingerCurled(hand, 'ring', palmScale);
  const pinkyCurled = isFingerCurled(hand, 'pinky', palmScale);
  const gavelFist = indexCurled && middleCurled && ringCurled && pinkyCurled;

  // Thumb wrapped across fingers
  const thumbWrapDist = distance2D(hand[4], hand[6]);
  const thumbWrapped = thumbWrapDist < palmScale * 0.55 || distance2D(hand[4], hand[10]) < palmScale * 0.65;

  const criteria: GestureCriterion[] = [
    { label: 'Hand raised high (wrist.y < 0.6)', passed: raisedHigh },
    { label: 'All 4 fingers curled into gavel fist', passed: gavelFist },
    { label: 'Thumb wrapped firmly across fingers', passed: thumbWrapped },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    confidence = 0.85 + (0.6 - hand[0].y) * 0.2;
    confidence = Math.min(1, confidence);
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'DEADLY_SENTENCING',
    confidence,
    criteria,
    center: {
      x: hand[9].x,
      y: hand[9].y,
    },
  };
}

// -------------------------------------------------------------
// 10. DAGON: HORIZON_CAPTIVATING_SKANDHA (蕩蘊平線)
// 2 hands: open near chest level with palms facing together (dist2D(handA[9], handB[9]) < 0.85 palmScale)
// and all fingers extended slightly upward
// -------------------------------------------------------------
export function matchHorizonCaptivatingSkandha(
  handA: HandLandmarks,
  handB: HandLandmarks
): GestureMatch {
  const scaleA = getPalmScale(handA);
  const scaleB = getPalmScale(handB);
  const palmScale = (scaleA + scaleB) / 2;

  const chestLevel = handA[0].y > 0.35 && handA[0].y < 0.85 && handB[0].y > 0.35 && handB[0].y < 0.85;
  const palmsDist = distance2D(handA[9], handB[9]);
  const palmsFacing = palmsDist < palmScale * 0.85;

  const fingersUpA = handA[8].y < handA[5].y && handA[12].y < handA[9].y;
  const fingersUpB = handB[8].y < handB[5].y && handB[12].y < handB[9].y;
  const fingersExtended =
    fingersUpA && fingersUpB &&
    isFingerExtended(handA, 'index', scaleA) &&
    isFingerExtended(handB, 'index', scaleB);

  const criteria: GestureCriterion[] = [
    { label: 'Hands at chest level', passed: chestLevel },
    { label: 'Palms facing together (< 0.85 palmScale)', passed: palmsFacing },
    { label: 'Fingers open & extended upward', passed: fingersExtended },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    confidence = 0.86 + Math.max(0, 1 - palmsDist / (palmScale * 0.85)) * 0.14;
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'HORIZON_CAPTIVATING_SKANDHA',
    confidence,
    criteria,
    center: {
      x: (handA[9].x + handB[9].x) / 2,
      y: (handA[9].y + handB[9].y) / 2,
    },
  };
}

// -------------------------------------------------------------
// 11. NAOYA ZENIN: TIME_CELL_MOON_PALACE (時胞月宮殿)
// 2 hands: forming hollow sphere—wrists close (< 1.4 palmScale),
// fingertips curved meeting at top (< 0.5 palmScale),
// while middle knuckles (PIP 10) bow outward (> fingertips * 1.25)
// -------------------------------------------------------------
export function matchTimeCellMoonPalace(
  handA: HandLandmarks,
  handB: HandLandmarks
): GestureMatch {
  const scaleA = getPalmScale(handA);
  const scaleB = getPalmScale(handB);
  const palmScale = (scaleA + scaleB) / 2;

  const wristDist = distance2D(handA[0], handB[0]);
  const wristsClose = wristDist < palmScale * 1.4;

  const tipsDist = distance2D(handA[12], handB[12]);
  const fingertipsMeeting = tipsDist < palmScale * 0.5;

  const knucklesDist = distance2D(handA[10], handB[10]);
  const knucklesBowedOut = knucklesDist > tipsDist * 1.25;

  const criteria: GestureCriterion[] = [
    { label: 'Wrists close (< 1.4 palmScale)', passed: wristsClose },
    { label: 'Fingertips meeting at apex (< 0.5 palmScale)', passed: fingertipsMeeting },
    { label: 'Knuckles (PIP) bowed outward', passed: knucklesBowedOut },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    confidence = 0.88 + Math.max(0, 1 - tipsDist / (palmScale * 0.5)) * 0.12;
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'TIME_CELL_MOON_PALACE',
    confidence,
    criteria,
    center: {
      x: (handA[12].x + handB[12].x) / 2,
      y: (handA[12].y + handB[12].y) / 2,
    },
  };
}

// -------------------------------------------------------------
// 12. YOROZU: THREEFOLD_AFFLICTION (三重疾苦)
// 2 hands: upright with fingers extended straight up (8, 12, 16, 20)
// and thumbs crossed over each other (dist2D(handA[4], handB[4]) < 0.35 palmScale)
// -------------------------------------------------------------
export function matchThreefoldAffliction(
  handA: HandLandmarks,
  handB: HandLandmarks
): GestureMatch {
  const scaleA = getPalmScale(handA);
  const scaleB = getPalmScale(handB);
  const palmScale = (scaleA + scaleB) / 2;

  const upright = handA[12].y < handA[0].y && handB[12].y < handB[0].y;

  const extA =
    isFingerExtended(handA, 'index', scaleA) &&
    isFingerExtended(handA, 'middle', scaleA) &&
    isFingerExtended(handA, 'ring', scaleA) &&
    isFingerExtended(handA, 'pinky', scaleA);

  const extB =
    isFingerExtended(handB, 'index', scaleB) &&
    isFingerExtended(handB, 'middle', scaleB) &&
    isFingerExtended(handB, 'ring', scaleB) &&
    isFingerExtended(handB, 'pinky', scaleB);

  const fingersStraight = extA && extB;

  const thumbsDist = distance2D(handA[4], handB[4]);
  const thumbsCrossed = thumbsDist < palmScale * 0.35;

  const criteria: GestureCriterion[] = [
    { label: 'Hands upright', passed: upright },
    { label: 'All 4 fingers extended straight', passed: fingersStraight },
    { label: 'Thumbs crossed (< 0.35 palmScale)', passed: thumbsCrossed },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    confidence = 0.88 + Math.max(0, 1 - thumbsDist / (palmScale * 0.35)) * 0.12;
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'THREEFOLD_AFFLICTION',
    confidence,
    criteria,
    center: {
      x: (handA[4].x + handB[4].x) / 2,
      y: (handA[4].y + handB[4].y) / 2,
    },
  };
}

// -------------------------------------------------------------
// 13. YUJI ITADORI: SOUL_SANCTUARY (領域展開)
// 2 hands: side-by-side with index (8) & middle (12) upright on both hands,
// ring (16) & pinky (20) curled, and thumbs pressed together (< 0.45 palmScale)
// -------------------------------------------------------------
export function matchSoulSanctuary(
  handA: HandLandmarks,
  handB: HandLandmarks
): GestureMatch {
  const scaleA = getPalmScale(handA);
  const scaleB = getPalmScale(handB);
  const palmScale = (scaleA + scaleB) / 2;

  const indexMidA = isFingerExtended(handA, 'index', scaleA) && isFingerExtended(handA, 'middle', scaleA);
  const indexMidB = isFingerExtended(handB, 'index', scaleB) && isFingerExtended(handB, 'middle', scaleB);
  const indexMiddleUpright = indexMidA && indexMidB && handA[8].y < handA[5].y && handB[8].y < handB[5].y;

  const ringPinkyCurledA = isFingerCurled(handA, 'ring', scaleA) && isFingerCurled(handA, 'pinky', scaleA);
  const ringPinkyCurledB = isFingerCurled(handB, 'ring', scaleB) && isFingerCurled(handB, 'pinky', scaleB);
  const ringPinkyCurled = ringPinkyCurledA && ringPinkyCurledB;

  const thumbsDist = distance2D(handA[4], handB[4]);
  const thumbsPressed = thumbsDist < palmScale * 0.45;

  const criteria: GestureCriterion[] = [
    { label: 'Two hands side-by-side', passed: distance2D(handA[0], handB[0]) < palmScale * 2.2 },
    { label: 'Index & middle upright on both hands', passed: indexMiddleUpright },
    { label: 'Ring & pinky curled', passed: ringPinkyCurled },
    { label: 'Thumbs pressed together (< 0.45 palmScale)', passed: thumbsPressed },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  let confidence = passedCount / criteria.length;
  if (passedCount === criteria.length) {
    confidence = 0.9 + Math.max(0, 1 - thumbsDist / (palmScale * 0.45)) * 0.1;
  } else {
    confidence = Math.min(0.6, confidence * 0.65);
  }

  return {
    domainId: 'SOUL_SANCTUARY',
    confidence,
    criteria,
    center: {
      x: (handA[4].x + handB[4].x + handA[8].x + handB[8].x) / 4,
      y: (handA[4].y + handB[4].y + handA[8].y + handB[8].y) / 4,
    },
  };
}

// -------------------------------------------------------------
// Custom Sign Matcher
// -------------------------------------------------------------
export function matchCustomSigns(
  hands: HandLandmarks[],
  customSigns: CustomSign[]
): GestureMatch | null {
  if (customSigns.length === 0 || hands.length === 0) return null;

  let bestMatch: GestureMatch | null = null;
  let bestDistance = Number.MAX_VALUE;

  for (const sign of customSigns) {
    if (sign.handCount === 1 && hands.length >= 1) {
      for (const hand of hands) {
        const liveVec = extractWristNormalizedVector(hand);
        const dist = vectorEuclideanDistance(liveVec, sign.vector);

        if (dist < 0.85 && dist < bestDistance) {
          bestDistance = dist;
          const confidence = Math.max(0, Math.min(1, 1 - dist / 0.85));
          bestMatch = {
            domainId: sign.domainTheme,
            confidence,
            criteria: [
              { label: `Custom sign: ${sign.name} (< 0.85)`, passed: true },
              { label: `Vector distance: ${dist.toFixed(3)}`, passed: true },
            ],
            center: { x: hand[0].x, y: hand[0].y },
          };
        }
      }
    } else if (sign.handCount === 2 && hands.length >= 2) {
      const liveVec = [
        ...extractWristNormalizedVector(hands[0]),
        ...extractWristNormalizedVector(hands[1]),
      ];
      const dist = vectorEuclideanDistance(liveVec, sign.vector);

      if (dist < 0.85 && dist < bestDistance) {
        bestDistance = dist;
        const confidence = Math.max(0, Math.min(1, 1 - dist / 0.85));
        bestMatch = {
          domainId: sign.domainTheme,
          confidence,
          criteria: [
            { label: `Custom two-hand sign: ${sign.name} (< 0.85)`, passed: true },
            { label: `Vector distance: ${dist.toFixed(3)}`, passed: true },
          ],
          center: {
            x: (hands[0][0].x + hands[1][0].x) / 2,
            y: (hands[0][0].y + hands[1][0].y) / 2,
          },
        };
      }
    }
  }

  return bestMatch;
}

/**
 * Evaluates all hands against all 13 canonical domain signs & custom signs.
 */
export function evaluateAllGestures(
  hands: HandLandmarks[],
  customSigns: CustomSign[] = []
): GestureMatch[] {
  const matches: GestureMatch[] = [];
  if (hands.length === 0) return matches;

  // Custom signs
  const customMatch = matchCustomSigns(hands, customSigns);
  if (customMatch && customMatch.confidence >= 0.7) {
    matches.push(customMatch);
  }

  // 1-Hand evaluation
  for (const hand of hands) {
    matches.push(matchUnlimitedVoid(hand)); // Gojo
    matches.push(matchIdleDeathGamble(hand)); // Hakari
    matches.push(matchDeadlySentencing(hand)); // Higuruma
  }

  // 2-Hand evaluation
  if (hands.length >= 2) {
    for (let i = 0; i < hands.length; i++) {
      for (let j = i + 1; j < hands.length; j++) {
        matches.push(matchMalevolentShrine(hands[i], hands[j])); // Sukuna
        matches.push(matchChimeraShadow(hands[i], hands[j])); // Megumi
        matches.push(matchCoffinIronMountain(hands[i], hands[j])); // Jogo
        matches.push(matchSelfEmbodimentPerfection(hands[i], hands[j])); // Mahito
        matches.push(matchWombProfusion(hands[i], hands[j])); // Kenjaku
        matches.push(matchAuthenticMutualLove(hands[i], hands[j])); // Yuta
        matches.push(matchHorizonCaptivatingSkandha(hands[i], hands[j])); // Dagon
        matches.push(matchTimeCellMoonPalace(hands[i], hands[j])); // Naoya
        matches.push(matchThreefoldAffliction(hands[i], hands[j])); // Yorozu
        matches.push(matchSoulSanctuary(hands[i], hands[j])); // Yuji
      }
    }
  }

  // Sort descending by confidence
  matches.sort((a, b) => b.confidence - a.confidence);
  return matches;
}

/**
 * Temporal Hysteresis Engine
 */
export class GestureHysteresisEngine {
  private chargeProgress = 0;
  private chargingDomain: DomainId = 'NONE';
  private activeDomain: DomainId = 'NONE';
  private lastTimestamp = 0;
  private lastSwitchTimeMs = 0;

  private readonly CHARGE_TIME_SEC = 1.0;
  private readonly DECAY_TIME_SEC = 0.4;
  private readonly ACTIVATION_THRESHOLD = 0.75;
  private readonly SWITCH_COOLDOWN_MS = 1200;

  public update(
    topMatch: GestureMatch | null,
    currentTimestampMs: number
  ): {
    chargeProgress: number;
    chargingDomain: DomainId;
    activeDomain: DomainId;
  } {
    if (this.lastTimestamp === 0) {
      this.lastTimestamp = currentTimestampMs;
      return {
        chargeProgress: this.chargeProgress,
        chargingDomain: this.chargingDomain,
        activeDomain: this.activeDomain,
      };
    }

    const deltaSec = Math.min(
      Math.max((currentTimestampMs - this.lastTimestamp) / 1000, 0),
      0.1
    );
    this.lastTimestamp = currentTimestampMs;

    // 1.2s cooldown after any domain switch to prevent flickering
    if (currentTimestampMs - this.lastSwitchTimeMs < this.SWITCH_COOLDOWN_MS) {
      this.chargeProgress = 0;
      this.chargingDomain = 'NONE';
      return {
        chargeProgress: this.chargeProgress,
        chargingDomain: this.chargingDomain,
        activeDomain: this.activeDomain,
      };
    }

    const isRecognized =
      topMatch !== null &&
      topMatch.domainId !== 'NONE' &&
      topMatch.confidence >= this.ACTIVATION_THRESHOLD &&
      topMatch.domainId !== this.activeDomain;

    if (isRecognized && topMatch) {
      if (this.chargingDomain !== topMatch.domainId) {
        if (this.chargeProgress <= 0.15) {
          this.chargingDomain = topMatch.domainId;
          this.chargeProgress = 0;
        } else {
          this.chargeProgress -= deltaSec / this.DECAY_TIME_SEC;
          if (this.chargeProgress <= 0) {
            this.chargeProgress = 0;
            this.chargingDomain = topMatch.domainId;
          }
        }
      } else {
        this.chargeProgress += deltaSec / this.CHARGE_TIME_SEC;
        if (this.chargeProgress >= 1) {
          this.activeDomain = this.chargingDomain;
          this.chargeProgress = 0;
          this.chargingDomain = 'NONE';
          this.lastSwitchTimeMs = currentTimestampMs;
        }
      }
    } else {
      this.chargeProgress -= deltaSec / this.DECAY_TIME_SEC;
      if (this.chargeProgress <= 0) {
        this.chargeProgress = 0;
        this.chargingDomain = 'NONE';
      }
    }

    return {
      chargeProgress: this.chargeProgress,
      chargingDomain: this.chargingDomain,
      activeDomain: this.activeDomain,
    };
  }

  public getSnapshot(): {
    chargeProgress: number;
    chargingDomain: DomainId;
    activeDomain: DomainId;
  } {
    return {
      chargeProgress: this.chargeProgress,
      chargingDomain: this.chargingDomain,
      activeDomain: this.activeDomain,
    };
  }

  public setActiveDomain(domain: DomainId): void {
    this.activeDomain = domain;
    this.chargingDomain = 'NONE';
    this.chargeProgress = 0;
    this.lastSwitchTimeMs = performance.now();
  }

  public reset(): void {
    this.chargeProgress = 0;
    this.chargingDomain = 'NONE';
    this.activeDomain = 'NONE';
    this.lastTimestamp = 0;
    this.lastSwitchTimeMs = 0;
  }
}
