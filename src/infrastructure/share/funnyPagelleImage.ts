import { truncateToWidth } from '../../domain/sharePagelle';
import type { FunnyAward, FunnyPagelleModel } from '../../domain/shareFunnyPagelle';

/**
 * Rendering Canvas della pagella ironica (meme serata), stile Liquid
 * Glass coerente con l'immagine pagelle. Avatar same-origin con
 * fallback iniziale colorata.
 */

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif';

const GRADIENT_COLORS: Record<string, [string, string]> = {
  'from-emerald-400 to-teal-600': ['#34d399', '#0d9488'],
  'from-sky-400 to-blue-600': ['#38bdf8', '#2563eb'],
  'from-amber-400 to-orange-600': ['#fbbf24', '#ea580c'],
  'from-rose-400 to-red-600': ['#fb7185', '#dc2626'],
  'from-purple-400 to-indigo-600': ['#c084fc', '#4f46e5'],
};

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function fillRounded(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string,
  stroke?: string,
): void {
  roundedRect(ctx, x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(7,12,22,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function isSafeAvatarUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/') || url.startsWith('data:image/') || url.startsWith('blob:')) return true;
  try {
    return new URL(url, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

function loadAvatar(url: string): Promise<HTMLImageElement | null> {
  if (!isSafeAvatarUrl(url)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    const timer = window.setTimeout(() => resolve(null), 4000);
    image.onload = () => {
      window.clearTimeout(timer);
      resolve(image.naturalWidth > 0 ? image : null);
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    image.src = url;
  });
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  award: FunnyAward,
  image: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
): void {
  const [from, to] = GRADIENT_COLORS[award.color] ?? GRADIENT_COLORS['from-emerald-400 to-teal-600'];
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  const gradient = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  ctx.fillStyle = gradient;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  if (image) {
    const scale = Math.max((radius * 2) / image.naturalWidth, (radius * 2) / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    ctx.drawImage(image, cx - width / 2, cy - height / 2, width, height);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${radius}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(award.initial, cx, cy + 2);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  return truncateToWidth(text, maxWidth, (value) => ctx.measureText(value).width);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !current) {
      current = next;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.slice(0, maxLines);
}

export async function renderFunnyPagellePng(model: FunnyPagelleModel): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = model.width;
  canvas.height = model.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas non disponibile su questo dispositivo.');

  const avatarImages = await Promise.all(model.awards.map((a) => loadAvatar(a.avatarUrl)));
  const votedAvatarImages = await Promise.all(model.votedAwards.map((a) => loadAvatar(a.avatarUrl)));

  ctx.fillStyle = '#070c16';
  ctx.fillRect(0, 0, model.width, model.height);
  glow(ctx, 120, 80, 520, 'rgba(16,185,129,0.34)');
  glow(ctx, 980, 260, 520, 'rgba(34,211,238,0.28)');
  glow(ctx, 900, model.height - 80, 560, 'rgba(245,158,11,0.26)');
  glow(ctx, 80, model.height - 360, 460, 'rgba(244,63,94,0.20)');

  fillRounded(ctx, 40, 40, model.width - 80, model.height - 80, 56, 'rgba(255,255,255,0.055)', 'rgba(255,255,255,0.16)');

  // Header compatto ma arioso: lascia la maggior parte dell'altezza
  // alle righe premio, così testi e avatar non risultano schiacciati.
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6ee7b7';
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText('😂  FlegreaMatch', model.width / 2, 102);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 72px ${FONT}`;
  ctx.fillText(model.title, model.width / 2, 168);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(fit(ctx, model.subtitle, 880), model.width / 2, 218);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText(fit(ctx, `${model.dateLine} • ${model.locationLine}`, 900), model.width / 2, 264);

  fillRounded(ctx, 212, 292, model.width - 424, 72, 36, 'rgba(0,0,0,0.32)', 'rgba(255,255,255,0.14)');
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 40px ${FONT}`;
  ctx.fillText(fit(ctx, model.scoreLine, 620), model.width / 2, 329);

  const awards = model.awards.slice(0, 3);
  const hasVoted = model.votedAwards.length > 0;
  const awardsAreaTop = 398;
  const awardsAreaHeight = hasVoted ? 430 : 684;
  const rowGap = 16;
  const rowHeight = Math.min(
    176,
    Math.floor((awardsAreaHeight - rowGap * Math.max(0, awards.length - 1)) / Math.max(1, awards.length)),
  );
  const awardsBlockHeight = awards.length * rowHeight + rowGap * Math.max(0, awards.length - 1);
  const awardsTop = awardsAreaTop + (awardsAreaHeight - awardsBlockHeight) / 2;

  awards.forEach((award, index) => {
    const y = awardsTop + index * (rowHeight + rowGap);
    const centerY = y + rowHeight / 2;
    const isMvp = award.key === 'mvp';
    fillRounded(ctx, 72, y, model.width - 144, rowHeight, 36,
      isMvp ? 'rgba(245,158,11,0.16)' : 'rgba(255,255,255,0.065)',
      isMvp ? 'rgba(251,191,36,0.55)' : 'rgba(255,255,255,0.13)');
    ctx.textAlign = 'center';
    ctx.font = `54px ${FONT}`;
    ctx.fillText(award.emoji, 140, centerY + 2);
    drawAvatar(ctx, award, avatarImages[index], 244, centerY, Math.min(50, rowHeight / 2 - 16));
    ctx.textAlign = 'left';
    ctx.fillStyle = isMvp ? '#fbbf24' : '#a5f3fc';
    ctx.font = `800 28px ${FONT}`;
    ctx.fillText(fit(ctx, award.title.toUpperCase(), 640), 322, centerY - 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = `850 42px ${FONT}`;
    ctx.fillText(fit(ctx, award.name, 640), 322, centerY + 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `650 28px ${FONT}`;
    ctx.fillText(fit(ctx, award.detail, 640), 322, centerY + 46);
  });

  if (hasVoted) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    ctx.font = `900 36px ${FONT}`;
    ctx.fillText('😂 PREMI VOTATI DAI COMPAGNI', model.width / 2, 874);
    const cardW = 452;
    const cardH = 150;
    const gap = 20;
    const startX = (model.width - cardW * 2 - gap) / 2;
    const startY = 914;
    model.votedAwards.slice(0, 6).forEach((award, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const x = startX + col * (cardW + gap);
      const y = startY + row * (cardH + gap);
      const centerY = y + cardH / 2;
      fillRounded(ctx, x, y, cardW, cardH, 32, 'rgba(245,158,11,0.10)', 'rgba(251,191,36,0.35)');
      ctx.textAlign = 'center';
      ctx.font = `42px ${FONT}`;
      ctx.fillText(award.emoji, x + 48, centerY + 2);
      drawAvatar(ctx, award, votedAvatarImages[index], x + 118, centerY, 42);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fde68a';
      ctx.font = `800 24px ${FONT}`;
      ctx.fillText(fit(ctx, award.title.toUpperCase(), 270), x + 174, centerY - 38);
      ctx.fillStyle = '#ffffff';
      ctx.font = `850 34px ${FONT}`;
      ctx.fillText(fit(ctx, award.name, 270), x + 174, centerY + 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `650 24px ${FONT}`;
      ctx.fillText(fit(ctx, award.detail, 270), x + 174, centerY + 40);
    });
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.font = `italic 700 33px ${FONT}`;
  const phraseLines = wrapText(ctx, `“${model.phrase}”`, 880, 2);
  const phraseCenterY = hasVoted ? 1478 : 1148;
  phraseLines.forEach((line, index) => {
    const offset = (index - (phraseLines.length - 1) / 2) * 44;
    ctx.fillText(line, model.width / 2, phraseCenterY + offset);
  });

  ctx.fillStyle = '#ffffff';
  ctx.font = `850 32px ${FONT}`;
  ctx.fillText('FlegreaMatch • Brotherhood', model.width / 2, hasVoted ? 1568 : 1238);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `650 27px ${FONT}`;
  ctx.fillText('flegrea-match.vercel.app', model.width / 2, hasVoted ? 1610 : 1280);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Generazione pagella ironica non riuscita.'));
    }, 'image/png');
  });
}
