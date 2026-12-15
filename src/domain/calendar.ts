import { formatPricePerPerson } from './locations.js';
import type { MatchRecord } from './types.js';

/**
 * Aggiungi al calendario: evento di 1 ora in Europe/Rome.
 * ICS e Google Calendar usano istanti UTC calcolati con Intl, così
 * ora legale/solare sono gestite senza librerie aggiuntive.
 */

export const MATCH_TIME_ZONE = 'Europe/Rome';
const HOUR_MS = 60 * 60 * 1000;

function parseMatchDateTime(match: Pick<MatchRecord, 'isoDate' | 'time'>): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} | null {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(match.isoDate);
  const time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(match.time);
  if (!date || !time) return null;
  return {
    year: Number(date[1]),
    month: Number(date[2]),
    day: Number(date[3]),
    hour: Number(time[1]),
    minute: Number(time[2]),
  };
}

function timeZoneOffsetMs(timeZone: string, utcMs: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcMs));
  const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  const zonedAsUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second,
  );
  return zonedAsUtc - utcMs;
}

export function matchStartUtcMs(
  match: Pick<MatchRecord, 'isoDate' | 'time'>,
  timeZone = MATCH_TIME_ZONE,
): number | null {
  const parsed = parseMatchDateTime(match);
  if (!parsed) return null;
  const wallAsUtc = Date.UTC(
    parsed.year,
    parsed.month - 1,
    parsed.day,
    parsed.hour,
    parsed.minute,
  );
  let utcMs = wallAsUtc - timeZoneOffsetMs(timeZone, wallAsUtc);
  // Secondo passaggio per i cambi ora legale/solare.
  utcMs = wallAsUtc - timeZoneOffsetMs(timeZone, utcMs);
  return utcMs;
}

function formatUtcForCalendar(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function foldIcsLine(line: string): string {
  if (line.length <= 73) return line;
  const chunks: string[] = [];
  let rest = line;
  chunks.push(rest.slice(0, 73));
  rest = rest.slice(73);
  while (rest.length > 72) {
    chunks.push(` ${rest.slice(0, 72)}`);
    rest = rest.slice(72);
  }
  if (rest) chunks.push(` ${rest}`);
  return chunks.join('\r\n');
}

export interface CalendarEventInput {
  match: MatchRecord;
  confirmedNames?: readonly string[];
  now?: Date;
}

function eventTitle(match: MatchRecord): string {
  return `FlegreaMatch ${match.mode} Brotherhood`;
}

function eventDescription(match: MatchRecord, confirmedNames: readonly string[]): string {
  const format = match.mode === '5v5' ? '5v5 Bianchi vs Neri' : '8v8 Brotherhood vs Esterni';
  const confirmed = confirmedNames.length
    ? `\nConvocati: ${confirmedNames.join(', ')}`
    : '';
  const price = formatPricePerPerson(match, confirmedNames.length);
  return `Partita Brotherhood ${format} a ${match.location}.${price ? ` Quota: ${price}.` : ''}${confirmed}`;
}

export function buildMatchIcs({ match, confirmedNames = [], now = new Date() }: CalendarEventInput): string {
  const startMs = matchStartUtcMs(match);
  if (startMs === null) throw new Error('Data o orario partita non validi.');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FlegreaMatch//Brotherhood//IT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:flegreamatch-${match.id}@flegrea-match.vercel.app`,
    `DTSTAMP:${formatUtcForCalendar(now.getTime())}`,
    `DTSTART:${formatUtcForCalendar(startMs)}`,
    `DTEND:${formatUtcForCalendar(startMs + HOUR_MS)}`,
    `SUMMARY:${escapeIcsText(eventTitle(match))}`,
    `LOCATION:${escapeIcsText(match.location)}`,
    `DESCRIPTION:${escapeIcsText(eventDescription(match, confirmedNames))}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

export function buildGoogleCalendarUrl({
  match,
  confirmedNames = [],
}: Omit<CalendarEventInput, 'now'>): string {
  const startMs = matchStartUtcMs(match);
  if (startMs === null) throw new Error('Data o orario partita non validi.');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: eventTitle(match),
    dates: `${formatUtcForCalendar(startMs)}/${formatUtcForCalendar(startMs + HOUR_MS)}`,
    details: eventDescription(match, confirmedNames),
    location: match.location,
    ctz: MATCH_TIME_ZONE,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
