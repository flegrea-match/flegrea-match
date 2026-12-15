import { ADMIN_EMAIL } from './constants.js';
import type { EditMatchInput, MatchRecord } from './types.js';

/**
 * Permessi di gestione partita.
 *
 * L'admin è riconosciuto dall'email Firebase Auth. La stessa email è
 * controllata nelle regole Firestore (`request.auth.token.email`), così
 * nascondere un pulsante in UI non è l'unica protezione.
 */

type MatchManagerSource = Pick<MatchRecord, 'createdBy' | 'status'>;

export function isAdminEmail(email: string | null | undefined): boolean {
  return email?.trim().toLowerCase() === ADMIN_EMAIL;
}

export function isMatchCreator(
  match: Pick<MatchRecord, 'createdBy'>,
  currentUserId: string | null | undefined,
): boolean {
  return Boolean(currentUserId && match.createdBy === currentUserId);
}

/** Creatore della partita oppure admin: gestione ordinaria della partita. */
export function canManageMatch(
  match: Pick<MatchRecord, 'createdBy'>,
  currentUserId: string | null | undefined,
  currentUserEmail: string | null | undefined,
): boolean {
  return isAdminEmail(currentUserEmail) || isMatchCreator(match, currentUserId);
}

/**
 * Modifica giorno/orario/campo: creatore finché la partita non è
 * conclusa; admin su qualsiasi partita.
 */
export function canEditMatch(
  match: MatchManagerSource,
  currentUserId: string | null | undefined,
  currentUserEmail: string | null | undefined,
): boolean {
  if (isAdminEmail(currentUserEmail)) return true;
  return match.status !== 'completed' && isMatchCreator(match, currentUserId);
}

/** Eliminazione riservata all'admin, anche per partite altrui. */
export function canDeleteMatch(currentUserEmail: string | null | undefined): boolean {
  return isAdminEmail(currentUserEmail);
}

/** Esterni e slot esterni: creatore o admin. */
export function canManageMatchOperations(
  match: Pick<MatchRecord, 'createdBy'>,
  currentUserId: string | null | undefined,
  currentUserEmail: string | null | undefined,
): boolean {
  return canManageMatch(match, currentUserId, currentUserEmail);
}

/**
 * Spostamento sul campo: tutti i membri del gruppo possono spostare
 * qualsiasi giocatore registrato/esterno per formare Bianchi/Neri o
 * la formazione 8v8. Restano vietati slot occupati/duplicati.
 */
export function canMoveRegisteredPlayer(
  _match: Pick<MatchRecord, 'createdBy'>,
  _targetPlayerId: string,
  currentUserId: string | null | undefined,
  _currentUserEmail?: string | null | undefined,
): boolean {
  return Boolean(currentUserId);
}

export function formatMatchDateLabel(isoDate: string): string {
  const parsed = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  const label = parsed.toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export type ValidatedMatchEdit =
  | { ok: true; value: EditMatchInput & { dateLabel: string } }
  | { ok: false; error: string };

function isRealIsoDate(isoDate: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return false;
  const [, year, month, day] = match;
  const parsed = new Date(Number(year), Number(month) - 1, Number(day), 12);
  return (
    parsed.getFullYear() === Number(year) &&
    parsed.getMonth() === Number(month) - 1 &&
    parsed.getDate() === Number(day)
  );
}

export function validateMatchEdit(input: EditMatchInput): ValidatedMatchEdit {
  const isoDate = input.isoDate.trim();
  const time = input.time.trim();
  const location = input.location.trim().replace(/\s+/g, ' ');

  if (!isRealIsoDate(isoDate)) {
    return { ok: false, error: 'Scegli una data valida per la partita.' };
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return { ok: false, error: 'Scegli un orario valido per la partita.' };
  }
  if (!location) {
    return { ok: false, error: 'Inserisci il campo di gioco.' };
  }
  if (location.length > 120) {
    return { ok: false, error: 'Il nome del campo è troppo lungo (massimo 120 caratteri).' };
  }

  if (
    input.pricePerPerson !== undefined &&
    (!Number.isFinite(input.pricePerPerson) ||
      input.pricePerPerson < 0 ||
      input.pricePerPerson > 1000)
  ) {
    return { ok: false, error: 'La quota a persona deve essere tra 0 e 1000 euro.' };
  }
  return {
    ok: true,
    value: {
      isoDate,
      time,
      location,
      pricePerPerson: input.pricePerPerson,
      dateLabel: formatMatchDateLabel(isoDate),
    },
  };
}

/**
 * Pagelle stile Fantacalcio: solo Domenico admin può aprire,
 * terminare, riaprire o azzerare le pagelle.
 */
export function canManageVoting(currentUserEmail: string | null | undefined): boolean {
  return isAdminEmail(currentUserEmail);
}

/**
 * Risultato finale: lo segna/modifica il creatore della partita;
 * anche Domenico admin può segnarlo e modificarlo.
 */
export function canEnterResult(
  match: Pick<MatchRecord, 'createdBy'>,
  currentUserId: string | null | undefined,
  currentUserEmail: string | null | undefined,
): boolean {
  return isAdminEmail(currentUserEmail) || isMatchCreator(match, currentUserId);
}

/** Correzione gol di tutti i giocanti: solo Domenico admin. */
export function canCorrectAllGoals(currentUserEmail: string | null | undefined): boolean {
  return isAdminEmail(currentUserEmail);
}
