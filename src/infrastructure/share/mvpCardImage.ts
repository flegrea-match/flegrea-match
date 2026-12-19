import { truncateToWidth } from '../../domain/sharePagelle';
import type { MvpCardModel } from '../../domain/shareMvpCard';

/**
 * PNG verticale 1080x1350 della carta speciale MVP.
 * Solo dati rivelati a pagelle concluse; avatar same-origin con
 * fallback iniziale colorata, come le altre immagini condivisibili.
 */

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif';

const GRADIENT_COLORS: Record<string, [string, string]> = {
  'from-emerald-400 to-teal-600': ['#34d399', '#0d9488'],
  'from-sky-400 to-blue-600': ['#38bdf8', '#2563eb'],
  'from-amber-400 to-orange-600': ['#fbbf24', '#ea580c'],
  'from-rose-400 to-red-600': ['#fb7185', '#dc2626'],
  'from-purple-400 to-indigo-600': ['#c084fc', '#4f46e5'],
};

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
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
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number,
  fill: string | CanvasGradient, stroke?: string, lineWidth = 2,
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

function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Riga stelle stile FIFA: gialle piene, mezza gialla, vuote lavanda. */
function drawStarRow(
  ctx: CanvasRenderingContext2D,
  label: string,
  value: number | null,
  valueLabel: string,
  baselineY: number,
) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText(label, 190, baselineY);
  const cy = baselineY - 12;
  const radius = 17;
  for (let index = 0; index < 5; index += 1) {
    const cx = 585 + index * 42;
    starPath(ctx, cx, cy, radius);
    ctx.fillStyle = 'rgba(196,181,253,0.40)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(196,181,253,0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const fill = value === null ? 0 : Math.min(1, Math.max(0, value - index));
    if (fill > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - radius, cy - radius, radius * 2 * fill, radius * 2);
      ctx.clip();
      starPath(ctx, cx, cy, radius);
      ctx.fillStyle = '#fde047';
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fef9c3';
  ctx.font = `900 32px ${FONT}`;
  ctx.fillText(valueLabel, 815, baselineY);
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  return truncateToWidth(text, maxWidth, (value) => ctx.measureText(value).width);
}

export async function renderMvpCardPng(model: MvpCardModel): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = model.width;
  canvas.height = model.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas non disponibile su questo dispositivo.');

  const avatar = await loadAvatar(model.avatarUrl);

  ctx.fillStyle = '#070c16';
  ctx.fillRect(0, 0, model.width, model.height);
  glow(ctx, 110, 70, 560, 'rgba(245,158,11,0.38)');
  glow(ctx, 980, 250, 540, 'rgba(16,185,129,0.30)');
  glow(ctx, 920, 1260, 560, 'rgba(34,211,238,0.24)');
  glow(ctx, 80, 1180, 480, 'rgba(251,191,36,0.22)');

  // Carta oro Liquid Glass centrale.
  const cardX = 72;
  const cardY = 64;
  const cardW = model.width - 144;
  const cardH = 1128;
  const gold = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  gold.addColorStop(0, 'rgba(251,191,36,0.46)');
  gold.addColorStop(0.34, 'rgba(8,47,46,0.92)');
  gold.addColorStop(0.68, 'rgba(146,64,14,0.52)');
  gold.addColorStop(1, 'rgba(6,45,42,0.94)');
  fillRounded(ctx, cardX, cardY, cardW, cardH, 64, gold, 'rgba(253,230,138,0.82)', 4);
  fillRounded(ctx, cardX + 18, cardY + 18, cardW - 36, cardH - 36, 50, 'rgba(255,255,255,0.045)', 'rgba(255,255,255,0.18)', 2);

  // Fascia shine diagonale.
  ctx.save();
  roundedRect(ctx, cardX, cardY, cardW, cardH, 64);
  ctx.clip();
  const shine = ctx.createLinearGradient(120, 0, 760, 0);
  shine.addColorStop(0, 'rgba(255,255,255,0)');
  shine.addColorStop(0.48, 'rgba(255,255,255,0.20)');
  shine.addColorStop(0.58, 'rgba(255,255,255,0.03)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.translate(120, 0);
  ctx.transform(1, 0, -0.42, 1, 0, 0);
  ctx.fillRect(0, 0, 760, cardH + 160);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  fillRounded(ctx, 272, 104, 536, 62, 31, 'rgba(245,158,11,0.24)', 'rgba(253,230,138,0.72)', 2);
  ctx.fillStyle = '#fef3c7';
  ctx.font = `900 31px ${FONT}`;
  ctx.fillText('🏆  MVP DELLA SERATA', model.width / 2, 145);

  // Overall e ruolo.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff7ed';
  ctx.font = `900 118px ${FONT}`;
  ctx.fillText(model.overallLabel, 205, 318);
  ctx.font = `900 42px ${FONT}`;
  ctx.fillText(model.role, 205, 372);
  ctx.fillStyle = 'rgba(254,243,199,0.72)';
  ctx.fillRect(160, 394, 90, 3);
  ctx.fillStyle = '#ffffff';
  ctx.font = `850 34px ${FONT}`;
  ctx.fillText(`#${model.jerseyNumber}`, 205, 442);
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.font = `800 23px ${FONT}`;
  ctx.fillText('OVERALL', 205, 478);

  // Avatar grande nel cerchio oro.
  const cx = 590;
  const cy = 390;
  const radius = 205;
  const [from, to] = GRADIENT_COLORS[model.color] ?? GRADIENT_COLORS['from-amber-400 to-orange-600'];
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
    ctx.font = `900 190px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(model.initial, cx, cy + 8);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(253,230,138,0.9)';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 14, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 66px ${FONT}`;
  ctx.fillText(fit(ctx, model.name.toUpperCase(), 820), model.width / 2, 690);
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.font = `800 27px ${FONT}`;
  const roles = model.favoriteRoles.length ? model.favoriteRoles.join(' • ') : model.role;
  ctx.fillText(fit(ctx, `${roles}${model.isFixedGoalkeeper ? ' • PORTIERE FISSO' : ''}`, 760), model.width / 2, 730);

  ctx.fillStyle = 'rgba(253,230,138,0.55)';
  ctx.fillRect(190, 758, 700, 3);

  // Sei parametri carta in due colonne.
  model.stats.forEach((stat, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const x = column === 0 ? 250 : 610;
    const y = 812 + row * 56;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 48px ${FONT}`;
    ctx.fillText(String(stat.value), x, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.font = `900 34px ${FONT}`;
    ctx.fillText(stat.key, x + 24, y);
  });

  // Stelle Skill Moves / Weak Foot (media a 0,5; — se in attesa).
  drawStarRow(ctx, 'Skill Moves', model.skillStars, model.skillStarsLabel, 972);
  drawStarRow(ctx, 'Weak Foot', model.weakFootStars, model.weakFootStarsLabel, 1014);

  // Metriche serata.
  const metrics = [
    { label: 'VOTO', value: model.voteLabel },
    { label: 'GOL', value: String(model.goals) },
    { label: 'FANTAVOTO', value: model.fantavotoLabel },
  ];
  metrics.forEach((metric, index) => {
    const x = 132 + index * 288;
    fillRounded(ctx, x, 1042, 252, 104, 30, 'rgba(0,0,0,0.30)', 'rgba(253,230,138,0.42)', 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    ctx.font = `850 24px ${FONT}`;
    ctx.fillText(metric.label, x + 126, 1078);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 48px ${FONT}`;
    ctx.fillText(metric.value, x + 126, 1128);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `850 34px ${FONT}`;
  ctx.fillText(fit(ctx, model.scoreLine, 860), model.width / 2, 1252);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `700 29px ${FONT}`;
  ctx.fillText(fit(ctx, `${model.dateLine} • ${model.locationLine}`, 880), model.width / 2, 1294);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `700 25px ${FONT}`;
  ctx.fillText('FlegreaMatch • Brotherhood', model.width / 2, 1332);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Generazione carta MVP non riuscita.'));
    }, 'image/png');
  });
}
