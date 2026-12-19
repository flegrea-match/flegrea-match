import { truncateToWidth } from '../../domain/sharePagelle';
import type {
  FormationShareModel,
  FormationShareSlot,
} from '../../domain/shareFormation';

/**
 * Rendering Canvas dell'immagine formazione, senza dipendenze aggiuntive.
 * Stile coerente con l'immagine pagelle; avatar preset same-origin con
 * fallback sull'iniziale colorata, così il PNG non viene mai bloccato.
 * Il campo rispecchia MatchPitch: 5v5 Bianchi sopra / Neri sotto,
 * 8v8 banda avversari esterni sopra e Brotherhood sotto.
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

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  return truncateToWidth(text, maxWidth, (value) => ctx.measureText(value).width);
}

interface PitchRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function drawPitch(
  ctx: CanvasRenderingContext2D,
  model: FormationShareModel,
  pitch: PitchRect,
): void {
  const { x, y, width, height } = pitch;
  ctx.save();
  roundedRect(ctx, x, y, width, height, 44);
  ctx.clip();

  const gradient = ctx.createLinearGradient(x, y, x, y + height);
  gradient.addColorStop(0, 'rgba(6,78,59,0.92)');
  gradient.addColorStop(0.5, 'rgba(6,95,70,0.85)');
  gradient.addColorStop(1, 'rgba(2,44,34,0.95)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, width, height);

  // Strisce orizzontali del manto.
  const stripes = 8;
  for (let index = 0; index < stripes; index += 1) {
    if (index % 2 === 0) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(x, y + (height / stripes) * index, width, height / stripes);
  }

  const line = 'rgba(255,255,255,0.34)';
  ctx.strokeStyle = line;
  ctx.lineWidth = 3;

  // Bordo interno del campo.
  roundedRect(ctx, x + 26, y + 26, width - 52, height - 52, 32);
  ctx.stroke();

  // Linea di centrocampo e cerchio: metà campo nel 5v5, al 34% nell'8v8
  // come nella lavagna (banda avversari sopra).
  const midY = y + height * (model.mode === '5v5' ? 0.5 : 0.34);
  ctx.beginPath();
  ctx.moveTo(x + 26, midY);
  ctx.lineTo(x + width - 26, midY);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + width / 2, midY, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + width / 2, midY, 7, 0, Math.PI * 2);
  ctx.fillStyle = line;
  ctx.fill();

  // Aree di rigore sopra e sotto (nell'8v8 solo quella Brotherhood).
  const boxWidth = 360;
  const boxHeight = 118;
  if (model.mode === '5v5') {
    ctx.strokeRect(x + (width - boxWidth) / 2, y + 26, boxWidth, boxHeight);
  }
  ctx.strokeRect(x + (width - boxWidth) / 2, y + height - 26 - boxHeight, boxWidth, boxHeight);
  ctx.restore();

  roundedRect(ctx, x, y, width, height, 44);
  ctx.strokeStyle = 'rgba(52,211,153,0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawTeamChip(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  fill: string,
  textColor: string,
  stroke?: string,
): void {
  ctx.font = `900 30px ${FONT}`;
  const width = ctx.measureText(text).width + 44;
  fillRounded(ctx, cx - width / 2, cy - 26, width, 52, 26, fill, stroke);
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 2);
  ctx.textBaseline = 'alphabetic';
}

function drawSlot(
  ctx: CanvasRenderingContext2D,
  slot: FormationShareSlot,
  image: HTMLImageElement | null,
  cx: number,
  cy: number,
): void {
  const radius = 46;

  if (slot.kind === 'empty') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fill();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `800 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+', cx, cy + 2);
    ctx.textBaseline = 'alphabetic';
  } else if (slot.kind === 'guest') {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(245,158,11,0.28)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.9)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = `900 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EST', cx, cy + 2);
    ctx.textBaseline = 'alphabetic';
  } else {
    const [from, to] =
      GRADIENT_COLORS[slot.color] ?? GRADIENT_COLORS['from-emerald-400 to-teal-600'];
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
      ctx.fillText(slot.initial, cx, cy + 2);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle =
      slot.team === 'white'
        ? 'rgba(255,255,255,0.95)'
        : slot.team === 'black'
          ? 'rgba(52,211,153,0.95)'
          : 'rgba(110,231,183,0.95)';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // Nome + ruolo sotto l'avatar, su pillola scura come nella lavagna.
  const label = slot.kind === 'empty' ? `Slot libero • ${slot.label}` : `${slot.name} • ${slot.label}`;
  ctx.font = `750 30px ${FONT}`;
  const text = fit(ctx, label, 264);
  const pillWidth = ctx.measureText(text).width + 30;
  const pillY = cy + radius + 8;
  fillRounded(
    ctx,
    cx - pillWidth / 2,
    pillY,
    pillWidth,
    40,
    14,
    'rgba(0,0,0,0.62)',
    slot.kind === 'guest' ? 'rgba(251,191,36,0.45)' : undefined,
  );
  ctx.fillStyle = slot.kind === 'guest' ? '#fde68a' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(text, cx, pillY + 29);
}

export async function renderFormationPng(model: FormationShareModel): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = model.width;
  canvas.height = model.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas non disponibile su questo dispositivo.');

  const avatarImages = await Promise.all(model.slots.map((slot) => loadAvatar(slot.avatarUrl)));

  // Sfondo dark + sfere Liquid Glass, come l'immagine pagelle.
  ctx.fillStyle = '#070c16';
  ctx.fillRect(0, 0, model.width, model.height);
  glow(ctx, 120, 80, 520, 'rgba(16,185,129,0.34)');
  glow(ctx, 980, 260, 520, 'rgba(34,211,238,0.28)');
  glow(ctx, 900, model.height - 80, 560, 'rgba(245,158,11,0.24)');
  glow(ctx, 80, model.height - 360, 460, 'rgba(99,102,241,0.22)');

  fillRounded(ctx, 48, 48, model.width - 96, model.height - 96, 56, 'rgba(255,255,255,0.055)', 'rgba(255,255,255,0.16)');

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6ee7b7';
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText('⚽  FlegreaMatch', model.width / 2, 126);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 92px ${FONT}`;
  ctx.fillText(model.title, model.width / 2, 222);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `700 31px ${FONT}`;
  ctx.fillText(fit(ctx, model.subtitle, 860), model.width / 2, 264);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 36px ${FONT}`;
  ctx.fillText(fit(ctx, model.dateLine, 880), model.width / 2, 326);
  ctx.fillStyle = '#a5f3fc';
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText(fit(ctx, `📍 ${model.locationLine}`, 880), model.width / 2, 374);

  const pitch: PitchRect = { x: 72, y: 412, width: model.width - 144, height: model.height - 540 };
  drawPitch(ctx, model, pitch);

  if (model.mode === '5v5') {
    drawTeamChip(ctx, (model.teams[0]?.label ?? 'Bianchi').toUpperCase(), pitch.x + 190, pitch.y + 62, 'rgba(255,255,255,0.92)', '#020617');
    drawTeamChip(
      ctx,
      (model.teams[1]?.label ?? 'Neri').toUpperCase(),
      pitch.x + pitch.width - 190,
      pitch.y + pitch.height - 62,
      '#020617',
      '#6ee7b7',
      'rgba(52,211,153,0.65)',
    );
  } else {
    drawTeamChip(
      ctx,
      '⚔️ Avversari Esterni (8 giocatori)',
      model.width / 2,
      pitch.y + 150,
      'rgba(244,63,94,0.28)',
      '#fecdd3',
      'rgba(251,113,133,0.55)',
    );
    ctx.fillStyle = 'rgba(226,232,240,0.85)';
    ctx.font = `650 28px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Squadra esterna non censita', model.width / 2, pitch.y + 212);
    drawTeamChip(
      ctx,
      (model.teams[0]?.label ?? 'Brotherhood').toUpperCase(),
      pitch.x + pitch.width - 230,
      pitch.y + pitch.height * 0.375,
      '#34d399',
      '#022c22',
    );
  }

  model.slots.forEach((slot, index) => {
    const cx = pitch.x + slot.x * pitch.width;
    const cy = pitch.y + slot.y * pitch.height;
    drawSlot(ctx, slot, avatarImages[index], cx, cy);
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
      else reject(new Error('Generazione immagine formazione non riuscita.'));
    }, 'image/png');
  });
}
