import { DOMAIN_METADATA, DomainId } from '../types/domain';

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export interface MangaExportOptions {
  sourceCanvas: HTMLCanvasElement;
  activeDomain: DomainId;
  center?: { x: number; y: number };
}

/**
 * Captures and renders a high-resolution 1200x1600 (3:4 portrait) Manga Freeze-Frame.
 * Features:
 * - Stark B&W ink conversion with 4x4 Bayer halftone dithering on midtones
 * - Dynamic converging radial ink speed lines
 * - Comic panel borders with white gutters
 * - Vertical Japanese calligraphy narration box in the top-right corner
 * - Automatic PNG download + returns data URL for freeze-frame flash preview
 */
export async function exportMangaFreezeFrame({
  sourceCanvas,
  activeDomain,
  center = { x: 0.5, y: 0.45 },
}: MangaExportOptions): Promise<string> {
  const targetW = 1200;
  const targetH = 1600;

  const offscreen = document.createElement('canvas');
  offscreen.width = targetW;
  offscreen.height = targetH;
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Failed to acquire 2D context for Manga export');

  // 1. Draw outer white comic gutter
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);

  // Inner comic panel dimensions
  const gutter = 36;
  const panelX = gutter;
  const panelY = gutter;
  const panelW = targetW - gutter * 2;
  const panelH = targetH - gutter * 2;

  // 2. Draw source image into panel (maintaining aspect fill)
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const scale = Math.max(panelW / srcW, panelH / srcH);
  const sw = srcW * scale;
  const sh = srcH * scale;
  const sx = panelX + (panelW - sw) / 2;
  const sy = panelY + (panelH - sh) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(panelX, panelY, panelW, panelH);
  ctx.clip();
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh);

  // 3. Convert pixel data to stark black-and-white ink with Bayer halftone midtones
  const imgData = ctx.getImageData(panelX, panelY, panelW, panelH);
  const data = imgData.data;

  for (let y = 0; y < panelH; y++) {
    const rowOffset = y * panelW * 4;
    for (let x = 0; x < panelW; x++) {
      const idx = rowOffset + x * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      // Perceptual luminance calculation
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // High-contrast tone curve
      let val: number;
      if (lum < 55) {
        val = 0; // Pure black ink shadows
      } else if (lum > 200) {
        val = 255; // Pure white highlights
      } else {
        // Ordered 4x4 Bayer halftone dithering on midtones
        const bayerThreshold = (BAYER_4X4[y % 4][x % 4] / 16) * 145 + 55;
        val = lum > bayerThreshold ? 255 : 0;
      }

      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, panelX, panelY);

  // 4. Draw Converging Radial Ink Speed Lines
  const focalX = panelX + panelW * center.x;
  const focalY = panelY + panelH * center.y;
  const lineCount = 140;

  ctx.save();
  ctx.beginPath();
  ctx.rect(panelX, panelY, panelW, panelH);
  ctx.clip();

  ctx.fillStyle = '#000000';
  for (let i = 0; i < lineCount; i++) {
    const angle = (i / lineCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.02;
    const outerDist = Math.max(panelW, panelH) * 1.2;
    const innerDist = 180 + Math.random() * 260; // Keep focal clear

    const wedgeWidth = (Math.PI * 2) / lineCount * (0.35 + Math.random() * 0.45);

    ctx.beginPath();
    ctx.moveTo(focalX + Math.cos(angle - wedgeWidth) * outerDist, focalY + Math.sin(angle - wedgeWidth) * outerDist);
    ctx.lineTo(focalX + Math.cos(angle + wedgeWidth) * outerDist, focalY + Math.sin(angle + wedgeWidth) * outerDist);
    ctx.lineTo(focalX + Math.cos(angle) * innerDist, focalY + Math.sin(angle) * innerDist);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 5. Thick Black Manga Panel Border
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 10;
  ctx.strokeRect(panelX, panelY, panelW, panelH);
  ctx.restore();

  // 6. Vertical Calligraphy Narration Box in Top-Right Corner
  const meta = DOMAIN_METADATA[activeDomain] || DOMAIN_METADATA.NONE;
  const kanjiDomain = meta.id !== 'NONE' ? meta.kanji : '未展開';

  const boxW = 110;
  const boxH = Math.min(850, 180 + kanjiDomain.length * 75);
  const boxX = panelX + panelW - boxW - 40;
  const boxY = panelY + 40;

  // Box Shadow & Fill
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.restore();

  // Box Inner & Outer Inked Borders
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 5;
  ctx.strokeRect(boxX, boxY, boxW, boxH);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(boxX + 6, boxY + 6, boxW - 12, boxH - 12);

  // Render Vertical Calligraphy
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // "領域展開" Header
  const titleChars = ['領', '域', '展', '開'];
  ctx.font = "900 32px 'Noto Serif JP', serif";
  let curY = boxY + 48;
  for (const ch of titleChars) {
    ctx.fillText(ch, boxX + boxW / 2, curY);
    curY += 40;
  }

  // Divider Ink Line
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(boxX + 24, curY + 6);
  ctx.lineTo(boxX + boxW - 24, curY + 6);
  ctx.stroke();
  curY += 34;

  // Domain Specific Kanji
  ctx.font = "900 42px 'Noto Serif JP', serif";
  for (let k = 0; k < kanjiDomain.length; k++) {
    ctx.fillText(kanjiDomain[k], boxX + boxW / 2, curY);
    curY += 56;
  }

  // 7. Footer Tagline
  ctx.font = "bold 13px 'Space Grotesk', sans-serif";
  ctx.fillStyle = '#71717a';
  ctx.textAlign = 'right';
  ctx.fillText('RYŌIKI TENKAI AR // JUJUTSU KAISEN DOMAIN EXPANSION', targetW - gutter - 15, targetH - 14);

  // 8. Generate Data URL & Trigger PNG File Download
  const dataUrl = offscreen.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `ryoiki-tenkai-${meta.id.toLowerCase().replace(/_/g, '-')}-manga.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  return dataUrl;
}
