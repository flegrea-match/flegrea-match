import {
  truncateToWidth,
  type PagelleShareModel,
  type PagelleShareRow,
} from '../../domain/sharePagelle';
import { voteCanvasColors } from '../../domain/voteColor';

/**
 * Rendering Canvas dell'immagine pagelle, senza dipendenze aggiuntive.
 * Avatar preset same-origin; qualsiasi avatar non caricabile o cross-origin
 * ricade sull'iniziale colorata, così il PNG non viene mai bloccato.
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

function glow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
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
  row: PagelleShareRow,
  image: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
): void {
  const [from, to] = GRADIENT_COLORS[row.color] ?? GRADIENT_COLORS['from-emerald-400 to-teal-600'];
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
    ctx.fillText(row.initial, cx, cy + 2);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = row.isMvp ? 'rgba(251,191,36,0.95)' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = row.isMvp ? 5 : 3;
  ctx.stroke();
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  return truncateToWidth(text, maxWidth, (value) => ctx.measureText(value).width);
}

export async function renderPagellePng(model: PagelleShareModel): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = model.width;
  canvas.height = model.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas non disponibile su questo dispositivo.');

  const avatarImages = await Promise.all(model.rows.map((row) => loadAvatar(row.avatarUrl)));

  // Sfondo dark + sfere Liquid Glass.
  ctx.fillStyle = '#070c16';
  ctx.fillRect(0, 0, model.width, model.height);
  glow(ctx, 120, 80, 520, 'rgba(16,185,129,0.34)');
  glow(ctx, 980, 260, 520, 'rgba(34,211,238,0.28)');
  glow(ctx, 900, model.height - 80, 560, 'rgba(245,158,11,0.24)');
  glow(ctx, 80, model.height - 360, 460, 'rgba(99,102,241,0.22)');

  fillRounded(ctx, 48, 48, model.width - 96, model.height - 96, 56, 'rgba(255,255,255,0.055)', 'rgba(255,255,255,0.16)');
  fillRounded(ctx, 72, 72, model.width - 144, 210, 44, 'rgba(255,255,255,0.045)', 'rgba(255,255,255,0.10)');

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6ee7b7';
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText('⚽  FlegreaMatch', model.width / 2, 132);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 96px ${FONT}`;
  ctx.fillText(model.title, model.width / 2, 232);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `700 31px ${FONT}`;
  ctx.fillText(fit(ctx, model.subtitle, 860), model.width / 2, 272);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 36px ${FONT}`;
  ctx.fillText(fit(ctx, model.dateLine, 880), model.width / 2, 332);
  ctx.fillStyle = '#a5f3fc';
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText(fit(ctx, `📍 ${model.locationLine}`, 880), model.width / 2, 380);

  fillRounded(ctx, 112, 404, model.width - 224, 72, 36, 'rgba(0,0,0,0.32)', 'rgba(255,255,255,0.14)');
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 42px ${FONT}`;
  ctx.fillText(fit(ctx, model.scoreLine, 800), model.width / 2, 452);

  const mvpColors = voteCanvasColors(model.mvpFantavoto ?? model.mvpVote);
  fillRounded(ctx, 112, 488, model.width - 224, 58, 29, mvpColors.background, mvpColors.border);
  ctx.fillStyle = mvpColors.text;
  ctx.font = `900 32px ${FONT}`;
  ctx.fillText(fit(ctx, `🏆 ${model.mvpLine}`, 810), model.width / 2, 527);

  const rowsTop = 566;
  model.rows.forEach((row, index) => {
    const y = rowsTop + index * model.rowHeight;
    const cardHeight = model.rowHeight - 18;
    fillRounded(
      ctx,
      72,
      y,
      model.width - 144,
      cardHeight,
      34,
      row.isMvp ? 'rgba(245,158,11,0.14)' : 'rgba(255,255,255,0.065)',
      row.isMvp ? 'rgba(251,191,36,0.55)' : 'rgba(255,255,255,0.13)',
    );

    ctx.textAlign = 'center';
    ctx.fillStyle = row.isMvp ? '#fbbf24' : '#94a3b8';
    ctx.font = `900 34px ${FONT}`;
    ctx.fillText(String(row.rank), 122, y + 64);

    drawAvatar(ctx, row, avatarImages[index], 205, y + cardHeight / 2, 42);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `850 40px ${FONT}`;
    ctx.fillText(fit(ctx, row.name, 500), 272, y + 48);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `650 29px ${FONT}`;
    const details = `${row.role} • voto ${row.vote === null ? '—' : row.vote.toFixed(1)} • ${row.goals} gol${row.ownGoals ? ` • ${row.ownGoals} autogol` : ''}${row.isMvp ? ' • 🏆 MVP' : ''}${row.isMuro ? ' • 🧱 Muro' : ''}${row.goalkeeperLine ? ` • ${row.goalkeeperLine}` : ''}`;
    ctx.fillText(fit(ctx, details, 520), 272, y + 86);

    const rowVoteColors = voteCanvasColors(row.fantavoto);
    fillRounded(ctx, model.width - 262, y + 20, 156, 60, 30, rowVoteColors.background, rowVoteColors.border);
    ctx.textAlign = 'center';
    ctx.fillStyle = rowVoteColors.text;
    ctx.font = `900 36px ${FONT}`;
    ctx.fillText(row.fantavoto === null ? 'FV —' : `FV ${row.fantavoto.toFixed(2).replace('.', ',')}`, model.width - 184, y + 61);
  });

  const footerY = model.height - 92;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `850 32px ${FONT}`;
  ctx.fillText('FlegreaMatch • Brotherhood', model.width / 2, footerY);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `650 27px ${FONT}`;
  ctx.fillText('flegrea-match.vercel.app', model.width / 2, footerY + 40);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Generazione immagine pagelle non riuscita.'));
    }, 'image/png');
  });
}
