import type { UserProfile } from './types';

/**
 * Ultimo accesso app mostrato solo nel Pannello admin.
 *
 * Il timestamp vive nel profilo (`lastSeenAt` in Firestore) e viene
 * aggiornato a login/apertura/ritorno in primo piano, ma non più di
 * una volta ogni cinque minuti per utente: abbastanza preciso per
 * capire chi è entrato, senza una scrittura a ogni ricarica/focus.
 */
export const LAST_SEEN_THROTTLE_MS = 5 * 60_000;

export function validLastSeenAtMs(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

export function shouldRecordLastSeen(input: {
  lastSeenAtMs?: number;
  lastAttemptAtMs?: number;
  nowMs: number;
  throttleMs?: number;
}): boolean {
  const throttleMs = input.throttleMs ?? LAST_SEEN_THROTTLE_MS;
  const lastSeenAtMs = validLastSeenAtMs(input.lastSeenAtMs);
  const lastAttemptAtMs = validLastSeenAtMs(input.lastAttemptAtMs);

  // Un timestamp futuro (orologio client/server disallineato) è già
  // più recente di adesso: non serve riscriverlo subito.
  if (lastSeenAtMs !== undefined && input.nowMs - lastSeenAtMs < throttleMs) {
    return false;
  }
  // Focus + visibilitychange possono arrivare insieme e un errore di
  // rete non deve trasformarsi in tentativi continui.
  if (lastAttemptAtMs !== undefined && input.nowMs - lastAttemptAtMs < throttleMs) {
    return false;
  }
  return true;
}

/** Più recenti prima; profili legacy senza timestamp in fondo. */
export function sortProfilesByLastSeen(profiles: readonly UserProfile[]): UserProfile[] {
  return [...profiles].sort((a, b) => {
    const aLastSeen = validLastSeenAtMs(a.lastSeenAtMs);
    const bLastSeen = validLastSeenAtMs(b.lastSeenAtMs);
    if (aLastSeen !== undefined && bLastSeen !== undefined && aLastSeen !== bLastSeen) {
      return bLastSeen - aLastSeen;
    }
    if (aLastSeen !== undefined && bLastSeen === undefined) return -1;
    if (aLastSeen === undefined && bLastSeen !== undefined) return 1;
    return (a.name || a.email).localeCompare(b.name || b.email, 'it');
  });
}

const lastSeenDateTimeFormatter = new Intl.DateTimeFormat('it-IT', {
  timeZone: 'Europe/Rome',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatLastSeenDateTime(lastSeenAtMs: number | undefined): string {
  const valid = validLastSeenAtMs(lastSeenAtMs);
  if (valid === undefined) return 'Mai registrato';
  return lastSeenDateTimeFormatter.format(new Date(valid)).replace(',', ' ·');
}

export function formatLastSeenRelative(
  lastSeenAtMs: number | undefined,
  nowMs: number,
): string {
  const valid = validLastSeenAtMs(lastSeenAtMs);
  if (valid === undefined) return 'Mai registrato';

  const elapsedMs = Math.max(0, nowMs - valid);
  const elapsedMinutes = Math.floor(elapsedMs / 60_000);
  if (elapsedMinutes < 1) return 'Ora';
  if (elapsedMinutes === 1) return '1 minuto fa';
  if (elapsedMinutes < 60) return `${elapsedMinutes} minuti fa`;

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours === 1) return '1 ora fa';
  if (elapsedHours < 24) return `${elapsedHours} ore fa`;

  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays === 1) return 'Ieri';
  if (elapsedDays < 30) return `${elapsedDays} giorni fa`;

  const elapsedMonths = Math.floor(elapsedDays / 30);
  if (elapsedMonths === 1) return '1 mese fa';
  if (elapsedMonths < 12) return `${elapsedMonths} mesi fa`;

  const elapsedYears = Math.floor(elapsedDays / 365);
  return elapsedYears === 1 ? '1 anno fa' : `${elapsedYears} anni fa`;
}
