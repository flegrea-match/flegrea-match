import { GENNARO_WHATSAPP_NUMBER } from './constants';
import type { MatchRecord } from './types';

/**
 * Prenotazione campo Innaro via WhatsApp a Gennaro.
 * Logica pura: riconoscimento luogo, messaggio e link wa.me.
 */

export function normalizeLocation(location: string): string {
  return location
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** True per «Innaro», «innaro», «Campo INNARO», ecc. (case-insensitive). */
export function isInnaroLocation(location: string | null | undefined): boolean {
  if (!location) return false;
  return normalizeLocation(location).split(' ').includes('innaro');
}

function localIsoDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function buildGennaroBookingMessage(
  match: Pick<MatchRecord, 'isoDate' | 'time'>,
  now: Date = new Date(),
): string {
  let when: string;
  if (match.isoDate === localIsoDate(now)) {
    const hour = Number.parseInt(match.time.slice(0, 2), 10);
    when = Number.isFinite(hour) && hour >= 17 ? 'stasera' : 'oggi';
  } else {
    const date = new Date(`${match.isoDate}T12:00:00`);
    const weekday = new Intl.DateTimeFormat('it-IT', { weekday: 'long' }).format(date);
    const dayMonth = new Intl.DateTimeFormat('it-IT', {
      day: 'numeric',
      month: 'long',
    }).format(date);
    when = `${weekday} ${dayMonth}`;
  }
  return `Ciao Gennaro, vorrei prenotare il campo per ${when} alle ${match.time}. È disponibile?`;
}

/**
 * Link wa.me pronto, oppure null se il numero non è ancora stato
 * inserito in GENNARO_WHATSAPP_NUMBER (niente link rotti in UI).
 */
export function gennaroWhatsappUrl(
  match: Pick<MatchRecord, 'isoDate' | 'time' | 'location'>,
  now: Date = new Date(),
  phoneNumber: string = GENNARO_WHATSAPP_NUMBER,
): string | null {
  if (!isInnaroLocation(match.location)) return null;
  const digits = phoneNumber.replace(/\D/g, '');
  if (digits.length < 8) return null;
  const message = buildGennaroBookingMessage(match, now);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
