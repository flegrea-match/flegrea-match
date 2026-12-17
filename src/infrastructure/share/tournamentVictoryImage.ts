import { truncateToWidth } from '../../domain/sharePagelle';
import type {
  TournamentShareMatchLine,
  TournamentVictoryShareModel,
} from '../../domain/shareTournament';

/**
 * PNG 1080x1350 foto vittoria torneo: coppa, campione con avatar,
 * data e tabellone classico completo quarti → semifinali → finale →
 * campione, con nomi e risultati di ogni sfida.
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
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillRounded(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke?: string,
  lineWidth = 2,
) {
  roundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function glow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
) {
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

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  return truncateToWidth(text, maxWidth, (value) => ctx.measureText(value).width);
}

function drawMatchBox(
  ctx: CanvasRenderingContext2D,
  match: TournamentShareMatchLine,
  x: number,
  y: number,
  w: number,
  h: number,
  championUid: string,
) {
  const involvesChampion =
    match.playerAUid === championUid || match.playerBUid === championUid;
  fillRounded(
    ctx,
    x,
    y,
    w,
    h,
    22,
    involvesChampion ? 'rgba(245,158,11,0.16)' : 'rgba(0,0,0,0.34)',
    involvesChampion ? 'rgba(253,230,138,0.72)' : 'rgba(255,255,255,0.16)',
    involvesChampion ? 3 : 2,
  );
  const rows = [
    {
      name: match.playerAName,
      score: match.forfeit && match.winnerUid === match.playerAUid ? '✓' : String(match.scoreA),
      winner: match.winnerUid === match.playerAUid,
    },
    {
      name: match.playerBName,
      score: match.forfeit && match.winnerUid === match.playerBUid ? '✓' : String(match.scoreB),
      winner: match.winnerUid === match.playerBUid,
    },
  ];
  rows.forEach((row, index) => {
    const rowY = y + 18 + index * ((h - 54) / 2);
    const rowH = (h - 54) / 2;
    if (row.winner) {
      fillRounded(ctx, x + 8, rowY, w - 16, rowH - 4, 14, 'rgba(16,185,129,0.18)');
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = row.winner ? '#ffffff' : 'rgba(226,232,240,0.72)';
    ctx.font = `${row.winner ? 900 : 750} 25px ${FONT}`;
    ctx.fillText(fit(ctx, row.name, w - 92), x + 20, rowY + rowH / 2 - 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = row.winner ? '#fde68a' : 'rgba(226,232,240,0.72)';
    ctx.font = `900 30px ${FONT}`;
    ctx.fillText(row.score, x + w - 20, rowY + rowH / 2 - 2);
  });
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(203,213,225,0.82)';
  ctx.font = `800 19px ${FONT}`;
  const detail = match.forfeit
    ? 'a tavolino'
    : match.penaltyA || match.penaltyB
      ? `rigori ${match.penaltyA}-${match.penaltyB}`
      : '';
  if (detail) ctx.fillText(detail, x + w / 2, y + h - 12);
}

function connector(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
) {
  const midX = x1 + (x2 - x1) / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(253,230,138,0.48)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(midX, y1);
  ctx.lineTo(midX, y2);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export async function renderTournamentVictoryPng(
  model: TournamentVictoryShareModel,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = model.width;
  canvas.height = model.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas non disponibile su questo dispositivo.');
  const avatar = await loadAvatar(model.championAvatarUrl);

  ctx.fillStyle = '#070c16';
  ctx.fillRect(0, 0, model.width, model.height);
  glow(ctx, 120, 80, 560, 'rgba(245,158,11,0.40)');
  glow(ctx, 970, 180, 540, 'rgba(16,185,129,0.30)');
  glow(ctx, 940, 1240, 560, 'rgba(34,211,238,0.22)');
  glow(ctx, 90, 1220, 480, 'rgba(251,191,36,0.20)');

  // Intestazione campione.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `900 76px ${FONT}`;
  ctx.fillText('🏆', model.width / 2, 96);
  ctx.fillStyle = '#fde68a';
  ctx.font = `900 34px ${FONT}`;
  ctx.fillText('CAMPIONE DEL TORNEO', model.width / 2, 146);

  const cx = model.width / 2;
  const cy = 252;
  const radius = 72;
  const [from, to] =
    GRADIENT_COLORS[model.championColor] ?? GRADIENT_COLORS['from-amber-400 to-orange-600'];
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  const avatarGradient = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  avatarGradient.addColorStop(0, from);
  avatarGradient.addColorStop(1, to);
  ctx.fillStyle = avatarGradient;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  if (avatar) {
    const scale = Math.max((radius * 2) / avatar.naturalWidth, (radius * 2) / avatar.naturalHeight);
    const width = avatar.naturalWidth * scale;
    const height = avatar.naturalHeight * scale;
    ctx.drawImage(avatar, cx - width / 2, cy - height / 2, width, height);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 76px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(model.championInitial, cx, cy + 4);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(253,230,138,0.95)';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 58px ${FONT}`;
  ctx.fillText(fit(ctx, model.championName.toUpperCase(), 920), cx, 382);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `750 27px ${FONT}`;
  ctx.fillText(`Torneo online da 8 • ${model.dateLabel}`, cx, 420);

  // Tabellone classico completo.
  const bracketY = 466;
  const columnW = 318;
  const qfX = 34;
  const sfX = 381;
  const finalX = 728;
  const headings: Array<[string, number]> = [
    ['QUARTI', qfX],
    ['SEMIFINALI', sfX],
    ['FINALE', finalX],
  ];
  headings.forEach(([label, x]) => {
    ctx.fillStyle = '#fde68a';
    ctx.font = `900 24px ${FONT}`;
    ctx.fillText(label, x + columnW / 2, bracketY);
  });

  const qfH = 168;
  const qfGap = 32;
  const qfY = model.quarterFinals.map((_, index) => bracketY + 24 + index * (qfH + qfGap));
  const sfH = 186;
  const sfY = [
    (qfY[0] + qfH / 2 + qfY[1] + qfH / 2) / 2 - sfH / 2,
    (qfY[2] + qfH / 2 + qfY[3] + qfH / 2) / 2 - sfH / 2,
  ];
  const finalH = 210;
  const finalY = (sfY[0] + sfH / 2 + sfY[1] + sfH / 2) / 2 - finalH / 2;

  model.quarterFinals.forEach((_, index) => {
    const targetY = sfY[Math.floor(index / 2)] + sfH / 2;
    connector(ctx, qfX + columnW, qfY[index] + qfH / 2, sfX, targetY);
  });
  model.semiFinals.forEach((_, index) => {
    connector(ctx, sfX + columnW, sfY[index] + sfH / 2, finalX, finalY + finalH / 2);
  });

  model.quarterFinals.forEach((match, index) =>
    drawMatchBox(ctx, match, qfX, qfY[index], columnW, qfH, model.championUid),
  );
  model.semiFinals.forEach((match, index) =>
    drawMatchBox(ctx, match, sfX, sfY[index], columnW, sfH, model.championUid),
  );
  if (model.final) {
    drawMatchBox(ctx, model.final, finalX, finalY, columnW, finalH, model.championUid);
  }

  // Campione sotto la finale, collegato dal tabellone.
  const championY = finalY + finalH + 54;
  connector(ctx, finalX + columnW / 2, finalY + finalH, finalX + columnW / 2, championY);
  fillRounded(
    ctx,
    finalX - 8,
    championY,
    columnW + 16,
    118,
    28,
    'rgba(245,158,11,0.24)',
    'rgba(253,230,138,0.90)',
    4,
  );
  ctx.fillStyle = '#fef3c7';
  ctx.font = `900 24px ${FONT}`;
  ctx.fillText('🏆 CAMPIONE', finalX + columnW / 2, championY + 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 36px ${FONT}`;
  ctx.fillText(
    fit(ctx, model.championName, columnW - 28),
    finalX + columnW / 2,
    championY + 88,
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = `700 25px ${FONT}`;
  ctx.fillText('FlegreaMatch • Brotherhood', model.width / 2, 1316);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Generazione foto vittoria non riuscita.'));
    }, 'image/png');
  });
}
