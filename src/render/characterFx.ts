import { DOMAIN_METADATA, DomainId, FaceData } from '../types/domain';

export type MapPointFn = (normX: number, normY: number) => { x: number; y: number };

const LEFT_EYELID_LOOP = [362, 385, 387, 263, 373, 380];
const RIGHT_EYELID_LOOP = [33, 160, 158, 133, 153, 144];

/**
 * Draws recessed, layered 2D irises clipped strictly inside the eyelid landmark loops.
 * Skips drawing when blinking.
 */
export function drawEyeGlow(
  ctx: CanvasRenderingContext2D,
  face: FaceData,
  activeDomain: DomainId,
  mapPt: MapPointFn
): void {
  const lms = face.landmarks;
  if (!lms || lms.length < 478) return;

  const meta = DOMAIN_METADATA[activeDomain];
  const baseAccent = meta && activeDomain !== 'NONE' ? meta.accentColor : '#38bdf8';

  const eyes = [
    {
      isLeft: true,
      irisIdx: 473,
      cornerA: 362,
      cornerB: 263,
      upper: [385, 387],
      lower: [373, 380],
      loop: LEFT_EYELID_LOOP,
    },
    {
      isLeft: false,
      irisIdx: 468,
      cornerA: 33,
      cornerB: 133,
      upper: [160, 158],
      lower: [144, 153],
      loop: RIGHT_EYELID_LOOP,
    },
  ];

  for (const eye of eyes) {
    const cA = mapPt(lms[eye.cornerA].x, lms[eye.cornerA].y);
    const cB = mapPt(lms[eye.cornerB].x, lms[eye.cornerB].y);
    const eyeWidth = Math.hypot(cA.x - cB.x, cA.y - cB.y);
    if (eyeWidth < 6) continue;

    // Blink detection from upper vs lower lid opening ratio
    const u0 = mapPt(lms[eye.upper[0]].x, lms[eye.upper[0]].y);
    const u1 = mapPt(lms[eye.upper[1]].x, lms[eye.upper[1]].y);
    const l0 = mapPt(lms[eye.lower[0]].x, lms[eye.lower[0]].y);
    const l1 = mapPt(lms[eye.lower[1]].x, lms[eye.lower[1]].y);
    const eyeHeight =
      (Math.hypot(u0.x - l0.x, u0.y - l0.y) + Math.hypot(u1.x - l1.x, u1.y - l1.y)) * 0.5;
    if (eyeHeight / eyeWidth < 0.14) continue;

    const irisCenter = mapPt(lms[eye.irisIdx].x, lms[eye.irisIdx].y);
    const radius = eyeWidth * 0.22;

    // Determine domain-specific iris color
    let irisColor = baseAccent;
    if (activeDomain === 'UNLIMITED_VOID') {
      irisColor = '#38bdf8';
    } else if (activeDomain === 'MALEVOLENT_SHRINE') {
      irisColor = '#ef4444';
    } else if (activeDomain === 'SELF_EMBODIMENT_PERFECTION') {
      irisColor = eye.isLeft ? '#94a3b8' : '#f59e0b';
    }

    ctx.save();

    // Clip strictly inside the closed eyelid loop
    ctx.beginPath();
    for (let i = 0; i < eye.loop.length; i++) {
      const pt = mapPt(lms[eye.loop[i]].x, lms[eye.loop[i]].y);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.clip();

    // 1. Dark outer limbal ring & iris base
    const baseGrad = ctx.createRadialGradient(
      irisCenter.x,
      irisCenter.y,
      radius * 0.2,
      irisCenter.x,
      irisCenter.y,
      radius
    );
    baseGrad.addColorStop(0, irisColor);
    baseGrad.addColorStop(0.76, irisColor);
    baseGrad.addColorStop(0.9, '#090b14');
    baseGrad.addColorStop(1, 'rgba(5, 6, 12, 0.95)');

    ctx.globalAlpha = 0.78;
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(irisCenter.x, irisCenter.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // 2. Radial iris texture lines
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = Math.max(0.6, radius * 0.05);
    const spokes = 18;
    for (let s = 0; s < spokes; s++) {
      const angle = (s * Math.PI * 2) / spokes;
      ctx.beginPath();
      ctx.moveTo(
        irisCenter.x + Math.cos(angle) * radius * 0.34,
        irisCenter.y + Math.sin(angle) * radius * 0.34
      );
      ctx.lineTo(
        irisCenter.x + Math.cos(angle) * radius * 0.84,
        irisCenter.y + Math.sin(angle) * radius * 0.84
      );
      ctx.stroke();
    }
    ctx.restore();

    // 3. Glowing domain-colored iris core (screen blend for natural integration)
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const coreGrad = ctx.createRadialGradient(
      irisCenter.x,
      irisCenter.y,
      radius * 0.25,
      irisCenter.x,
      irisCenter.y,
      radius * 0.85
    );
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.4, irisColor);
    coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(irisCenter.x, irisCenter.y, radius * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. Crisp dark pupil (slit for Sukuna, round otherwise)
    ctx.globalAlpha = 0.96;
    ctx.fillStyle = '#040407';
    ctx.beginPath();
    if (activeDomain === 'MALEVOLENT_SHRINE') {
      ctx.ellipse(irisCenter.x, irisCenter.y, radius * 0.16, radius * 0.52, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(irisCenter.x, irisCenter.y, radius * 0.34, 0, Math.PI * 2);
    }
    ctx.fill();

    // 5. Soft dark upper-eyelid cast shadow across the top 25-35% of the iris
    const lidShadow = ctx.createLinearGradient(
      irisCenter.x,
      irisCenter.y - radius,
      irisCenter.x,
      irisCenter.y + radius * 0.15
    );
    lidShadow.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    lidShadow.addColorStop(0.45, 'rgba(0, 0, 0, 0.32)');
    lidShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = lidShadow;
    ctx.beginPath();
    ctx.arc(irisCenter.x, irisCenter.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // 6. White specular catchlight dot
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(
      irisCenter.x + radius * 0.28,
      irisCenter.y - radius * 0.28,
      Math.max(1.2, radius * 0.13),
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.restore();
  }
}

/**
 * Draws full character face markings & hair/crown sheen anchored to the 468-point Face Mesh.
 * Blended with multiply / soft-light / screen so natural skin lighting shows through.
 */
export function drawCharacterFaceFx(
  ctx: CanvasRenderingContext2D,
  face: FaceData,
  activeDomain: DomainId,
  mapPt: MapPointFn,
  time: number
): void {
  if (activeDomain === 'NONE') return;
  const lms = face.landmarks;
  if (!lms || lms.length < 468) return;

  const p10 = mapPt(lms[10].x, lms[10].y); // Top forehead
  const p152 = mapPt(lms[152].x, lms[152].y); // Chin
  const p234 = mapPt(lms[234].x, lms[234].y); // Right cheek edge
  const p454 = mapPt(lms[454].x, lms[454].y); // Left cheek edge
  const faceW = Math.hypot(p454.x - p234.x, p454.y - p234.y);
  const faceH = Math.hypot(p152.x - p10.x, p152.y - p10.y);
  if (faceW < 20 || faceH < 20) return;

  const unit = faceW * 0.01;
  const meta = DOMAIN_METADATA[activeDomain];
  const accent = meta ? meta.accentColor : '#38bdf8';

  ctx.save();

  switch (activeDomain) {
    case 'MALEVOLENT_SHRINE': {
      // SUKUNA: Forehead crest, nose-bridge band, cheek/chin tattoos + secondary crimson eyes
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgba(12, 10, 14, 0.88)';
      ctx.strokeStyle = 'rgba(12, 10, 14, 0.88)';
      ctx.lineCap = 'round';

      // Forehead diamond & bands (around landmark 151)
      const fCenter = mapPt(lms[151].x, lms[151].y);
      const fLeft = mapPt(lms[107].x, lms[107].y);
      const fRight = mapPt(lms[336].x, lms[336].y);
      ctx.lineWidth = Math.max(2, unit * 3.2);
      ctx.beginPath();
      ctx.moveTo(fLeft.x, fLeft.y - unit * 6);
      ctx.quadraticCurveTo(fCenter.x, fCenter.y - unit * 11, fRight.x, fRight.y - unit * 6);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(fCenter.x, fCenter.y - unit * 4, unit * 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Nose-bridge cross-stripe (landmark 6)
      const noseL = mapPt(lms[193].x, lms[193].y);
      const noseR = mapPt(lms[417].x, lms[417].y);
      ctx.lineWidth = Math.max(2, unit * 3.4);
      ctx.beginPath();
      ctx.moveTo(noseL.x - unit * 2, noseL.y + unit * 2);
      ctx.lineTo(noseR.x + unit * 2, noseR.y + unit * 2);
      ctx.stroke();

      // Cheek curved ink bands
      for (const [a, b] of [
        [50, 187],
        [280, 411],
      ]) {
        const pa = mapPt(lms[a].x, lms[a].y);
        const pb = mapPt(lms[b].x, lms[b].y);
        ctx.lineWidth = Math.max(2.5, unit * 4.2);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      // Chin markings (175 -> 152)
      const chinTop = mapPt(lms[175].x, lms[175].y);
      ctx.lineWidth = Math.max(2, unit * 3.0);
      ctx.beginPath();
      ctx.moveTo(chinTop.x - unit * 5, chinTop.y);
      ctx.lineTo(p152.x, p152.y - unit * 2);
      ctx.lineTo(chinTop.x + unit * 5, chinTop.y);
      ctx.stroke();

      // Secondary narrowed crimson eyes beneath lower eyelids (118 & 347)
      ctx.globalCompositeOperation = 'source-over';
      for (const idx of [118, 347]) {
        const ep = mapPt(lms[idx].x, lms[idx].y);
        const ew = unit * 9;
        const eh = unit * 3.0;
        ctx.fillStyle = 'rgba(18, 4, 6, 0.92)';
        ctx.beginPath();
        ctx.ellipse(ep.x, ep.y + unit * 2.5, ew, eh, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(ep.x, ep.y + unit * 2.5, eh * 0.85, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#050507';
        ctx.fillRect(ep.x - unit * 0.5, ep.y + unit * 0.5, unit, eh * 1.4);
      }
      break;
    }

    case 'UNLIMITED_VOID': {
      // GOJO: Silver-white hair / crown sheen above forehead & temples
      ctx.globalCompositeOperation = 'screen';
      const crown = mapPt(lms[10].x, lms[10].y);
      const grad = ctx.createRadialGradient(
        crown.x,
        crown.y - faceH * 0.14,
        faceW * 0.08,
        crown.x,
        crown.y - faceH * 0.08,
        faceW * 0.65
      );
      grad.addColorStop(0, 'rgba(240, 249, 255, 0.55)');
      grad.addColorStop(0.5, 'rgba(186, 230, 253, 0.22)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(crown.x, crown.y - faceH * 0.1, faceW * 0.65, faceH * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'SELF_EMBODIMENT_PERFECTION': {
      // MAHITO: Patchwork surgical stitch lines across nose bridge & cheeks
      ctx.globalCompositeOperation = 'multiply';
      ctx.strokeStyle = 'rgba(20, 16, 28, 0.85)';
      ctx.lineWidth = Math.max(1.5, unit * 1.8);
      const pts = [234, 118, 6, 347, 454].map((i) => mapPt(lms[i].x, lms[i].y));
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Cross stitches
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        for (const t of [0.25, 0.5, 0.75]) {
          const sx = a.x + (b.x - a.x) * t;
          const sy = a.y + (b.y - a.y) * t;
          ctx.beginPath();
          ctx.moveTo(sx - unit * 1.6, sy - unit * 3);
          ctx.lineTo(sx + unit * 1.6, sy + unit * 3);
          ctx.stroke();
        }
      }
      break;
    }

    case 'WOMB_PROFUSION': {
      // KENJAKU: Forehead suture scar with stitch marks
      ctx.globalCompositeOperation = 'multiply';
      const browIndices = [54, 103, 67, 109, 10, 338, 297, 332, 284];
      const browPts = browIndices.map((i) => mapPt(lms[i].x, lms[i].y + 0.025));

      ctx.strokeStyle = 'rgba(42, 14, 18, 0.86)';
      ctx.lineWidth = Math.max(2, unit * 2.2);
      ctx.beginPath();
      browPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      ctx.strokeStyle = 'rgba(12, 10, 14, 0.9)';
      ctx.lineWidth = Math.max(1.4, unit * 1.5);
      for (let i = 0; i < browPts.length - 1; i++) {
        const mx = (browPts[i].x + browPts[i + 1].x) * 0.5;
        const my = (browPts[i].y + browPts[i + 1].y) * 0.5;
        ctx.beginPath();
        ctx.moveTo(mx - unit * 1.2, my - unit * 3.5);
        ctx.lineTo(mx + unit * 1.2, my + unit * 3.5);
        ctx.stroke();
      }
      break;
    }

    default: {
      // All other 9 Domains: subtle cursed energy temple & cheek rune veins
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.45 + 0.15 * Math.sin(time * 4);
      ctx.lineWidth = Math.max(1.5, unit * 1.6);

      for (const chain of [
        [54, 162, 127],
        [284, 389, 356],
      ]) {
        ctx.beginPath();
        chain.forEach((idx, i) => {
          const p = mapPt(lms[idx].x, lms[idx].y);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}

function traceSmoothClosedPath(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[]
): void {
  if (pts.length < 3) return;
  ctx.beginPath();
  const last = pts[pts.length - 1];
  const first = pts[0];
  ctx.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const mx = (curr.x + next.x) * 0.5;
    const my = (curr.y + next.y) * 0.5;
    ctx.quadraticCurveTo(curr.x, curr.y, mx, my);
  }
  ctx.closePath();
}

/**
 * Draws Gojo's iconic matte-black blindfold wrapped smoothly across the upper face
 * with 3D cylindrical fabric shading, cheek drop-shadow, and diffused Six Eyes glow.
 */
export function drawGojoBlindfold(
  ctx: CanvasRenderingContext2D,
  face: FaceData,
  mapPt: MapPointFn,
  time: number
): void {
  const lms = face.landmarks;
  if (!lms || lms.length < 468) return;

  const p234 = mapPt(lms[234].x, lms[234].y);
  const p454 = mapPt(lms[454].x, lms[454].y);
  const faceW = Math.hypot(p454.x - p234.x, p454.y - p234.y);
  if (faceW < 20) return;

  const unit = faceW * 0.01;

  // Top edge: left temple [127], brow ridge [70, 151/9/10, 300], right temple [356]
  const p127 = mapPt(lms[127].x, lms[127].y);
  const p70 = mapPt(lms[70].x, lms[70].y);
  const p10 = mapPt(lms[10].x, lms[10].y);
  const p151 = mapPt(lms[151].x, lms[151].y);
  const p9 = mapPt(lms[9].x, lms[9].y);
  const p300 = mapPt(lms[300].x, lms[300].y);
  const p356 = mapPt(lms[356].x, lms[356].y);

  // Mid-forehead / upper brow anchor blending [10, 151, 9]
  const topCenter = {
    x: p151.x * 0.65 + p10.x * 0.2 + p9.x * 0.15,
    y: p151.y * 0.65 + p10.y * 0.2 + p9.y * 0.15,
  };

  // Bottom edge: right temple [454, 323], upper cheek [347], nose bridge [6, 197], upper cheek [118], left temple [93, 234]
  const p323 = mapPt(lms[323].x, lms[323].y);
  const p347 = mapPt(lms[347].x, lms[347].y);
  const p6 = mapPt(lms[6].x, lms[6].y);
  const p197 = mapPt(lms[197].x, lms[197].y);
  const p118 = mapPt(lms[118].x, lms[118].y);
  const p93 = mapPt(lms[93].x, lms[93].y);

  const bridgeBottom = {
    x: p6.x * 0.3 + p197.x * 0.7,
    y: p6.y * 0.3 + p197.y * 0.7,
  };

  const contour = [
    p127,
    p70,
    topCenter,
    p300,
    p356,
    p454,
    p323,
    p347,
    bridgeBottom,
    p118,
    p93,
    p234,
  ];

  ctx.save();

  // 1. Matte-black blindfold base with 3D cylindrical fabric gradient + soft cheek drop-shadow
  traceSmoothClosedPath(ctx, contour);
  const fabricGrad = ctx.createLinearGradient(p234.x, p234.y, p454.x, p454.y);
  fabricGrad.addColorStop(0, '#030307');
  fabricGrad.addColorStop(0.22, '#0b0c13');
  fabricGrad.addColorStop(0.5, '#1d1f2c');
  fabricGrad.addColorStop(0.78, '#0b0c13');
  fabricGrad.addColorStop(1, '#030307');

  ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
  ctx.shadowBlur = unit * 4.5;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = unit * 2.2;
  ctx.fillStyle = fabricGrad;
  ctx.fill();

  // Reset shadow for interior details
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Clip interior fabric sheen and Six Eyes luminescence to the blindfold
  traceSmoothClosedPath(ctx, contour);
  ctx.clip();

  // 2. Subtle cylindrical cloth sheen across the nose bridge
  ctx.globalCompositeOperation = 'screen';
  const sheenGrad = ctx.createLinearGradient(
    topCenter.x,
    topCenter.y,
    bridgeBottom.x,
    bridgeBottom.y
  );
  sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.02)');
  sheenGrad.addColorStop(0.45, 'rgba(226, 232, 240, 0.08)');
  sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0.01)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(
    Math.min(p234.x, p454.x) - faceW * 0.1,
    Math.min(topCenter.y, p127.y, p356.y) - faceW * 0.1,
    faceW * 1.2,
    faceW * 0.8
  );

  // 3. Soft, diffused cyan Six Eyes luminescence bleeding gently through the fabric over both pupils
  const pulse = 0.85 + 0.15 * Math.sin(time * 3.5);
  const leftPupil =
    lms.length >= 478
      ? mapPt(lms[473].x, lms[473].y)
      : mapPt(
          (lms[362].x + lms[263].x) * 0.5,
          (lms[362].y + lms[263].y) * 0.5
        );
  const rightPupil =
    lms.length >= 478
      ? mapPt(lms[468].x, lms[468].y)
      : mapPt(
          (lms[33].x + lms[133].x) * 0.5,
          (lms[33].y + lms[133].y) * 0.5
        );

  const glowRadius = faceW * 0.15;
  for (const pupil of [leftPupil, rightPupil]) {
    const eyeGlow = ctx.createRadialGradient(
      pupil.x,
      pupil.y,
      glowRadius * 0.08,
      pupil.x,
      pupil.y,
      glowRadius
    );
    eyeGlow.addColorStop(0, `rgba(224, 242, 254, ${(0.55 * pulse).toFixed(3)})`);
    eyeGlow.addColorStop(0.28, `rgba(56, 189, 248, ${(0.42 * pulse).toFixed(3)})`);
    eyeGlow.addColorStop(0.62, `rgba(14, 165, 233, ${(0.15 * pulse).toFixed(3)})`);
    eyeGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');

    ctx.fillStyle = eyeGlow;
    ctx.beginPath();
    ctx.arc(pupil.x, pupil.y, glowRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
