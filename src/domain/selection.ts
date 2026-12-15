import type { MatchAttendance, MatchMode, MatchRecord, RsvpStatus } from './types.js';

/**
 * Regola Brotherhood: il gruppo è di circa 12 membri, ma in campo
 * entrano i primi che confermano fino a capienza. attendance.in è la
 * coda ordinata delle conferme; selectedPlayerIds sono i convocati;
 * gli altri confermati restano in lista d'attesa nello stesso ordine.
 */

export function getMemberCapacity(mode: MatchMode, guestCount = 0): number {
  if (mode === '8v8') return 8;
  return Math.max(0, 10 - Math.min(5, Math.max(0, guestCount)));
}

export function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

export function getSelectedPlayerIds(
  match: Pick<MatchRecord, 'mode' | 'guestCount' | 'attendance' | 'selectedPlayerIds'>,
): string[] {
  const capacity = getMemberCapacity(match.mode, match.guestCount);
  const confirmed = uniqueIds(match.attendance.in);
  // selectedPlayerIds salvato è la fotografia transazionale; lo
  // ricalcoliamo comunque dalla coda per restare coerenti se guestCount
  // o attendance sono cambiati in una vecchia versione dell'app.
  void match.selectedPlayerIds;
  return confirmed.slice(0, capacity);
}

export function getWaitlistPlayerIds(
  match: Pick<MatchRecord, 'mode' | 'guestCount' | 'attendance' | 'selectedPlayerIds'>,
): string[] {
  const selected = new Set(getSelectedPlayerIds(match));
  return uniqueIds(match.attendance.in).filter((id) => !selected.has(id));
}

export function getPlayedPlayerIds(
  match: Pick<MatchRecord, 'attendance' | 'playedPlayerIds' | 'selectedPlayerIds'>,
): string[] {
  if (match.playedPlayerIds && match.playedPlayerIds.length > 0) {
    return uniqueIds(match.playedPlayerIds);
  }
  if (match.selectedPlayerIds && match.selectedPlayerIds.length > 0) {
    return uniqueIds(match.selectedPlayerIds);
  }
  return uniqueIds(match.attendance.in);
}

export type SelectionStatus =
  | { kind: 'selected'; position: number }
  | { kind: 'waitlist'; position: number }
  | { kind: 'not-confirmed' };

export function getSelectionStatus(
  match: Pick<MatchRecord, 'mode' | 'guestCount' | 'attendance' | 'selectedPlayerIds'>,
  playerId: string,
): SelectionStatus {
  const selected = getSelectedPlayerIds(match);
  const selectedIndex = selected.indexOf(playerId);
  if (selectedIndex >= 0) return { kind: 'selected', position: selectedIndex + 1 };
  const waitlist = getWaitlistPlayerIds(match);
  const waitlistIndex = waitlist.indexOf(playerId);
  if (waitlistIndex >= 0) return { kind: 'waitlist', position: waitlistIndex + 1 };
  return { kind: 'not-confirmed' };
}

/**
 * Aggiorna la coda preservando l'ordine di conferma:
 * - chi è già 'in' e resta 'in' non perde il posto;
 * - chi passa a 'in' va in fondo;
 * - chi esce viene rimosso e il primo in lista d'attesa sale;
 * - se rientra dopo essere uscito, va in fondo alla coda.
 */
export function nextAttendance(
  attendance: MatchAttendance,
  playerId: string,
  status: RsvpStatus,
): MatchAttendance {
  const current: RsvpStatus | null = attendance.in.includes(playerId)
    ? 'in'
    : attendance.maybe.includes(playerId)
      ? 'maybe'
      : attendance.out.includes(playerId)
        ? 'out'
        : null;
  if (current === status) {
    return {
      in: uniqueIds(attendance.in),
      maybe: uniqueIds(attendance.maybe),
      out: uniqueIds(attendance.out),
    };
  }
  const next: MatchAttendance = {
    in: attendance.in.filter((id) => id !== playerId),
    maybe: attendance.maybe.filter((id) => id !== playerId),
    out: attendance.out.filter((id) => id !== playerId),
  };
  next[status] = [...next[status], playerId];
  return next;
}

export function selectedFromAttendance(
  mode: MatchMode,
  guestCount: number,
  attendance: MatchAttendance,
): string[] {
  return uniqueIds(attendance.in).slice(0, getMemberCapacity(mode, guestCount));
}

/**
 * Inserimento manuale dell'admin: il membro entra in testa alla coda
 * delle conferme, quindi è convocato subito e può occupare uno slot in
 * formazione anche se non aveva confermato o era in lista d'attesa.
 * Se i posti sono pieni, l'ultimo convocato scende in lista d'attesa.
 */
/** Rimozione manuale admin: il membro torna a non aver risposto. */
export function adminRemoveAttendance(
  attendance: MatchAttendance,
  playerId: string,
): MatchAttendance {
  return {
    in: uniqueIds(attendance.in).filter((id) => id !== playerId),
    maybe: uniqueIds(attendance.maybe).filter((id) => id !== playerId),
    out: uniqueIds(attendance.out).filter((id) => id !== playerId),
  };
}

export function adminInsertAttendance(
  attendance: MatchAttendance,
  playerId: string,
): MatchAttendance {
  return {
    in: [playerId, ...uniqueIds(attendance.in).filter((id) => id !== playerId)],
    maybe: uniqueIds(attendance.maybe).filter((id) => id !== playerId),
    out: uniqueIds(attendance.out).filter((id) => id !== playerId),
  };
}
