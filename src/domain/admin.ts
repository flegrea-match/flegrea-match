import { getMemberCapacity, uniqueIds } from './selection.js';
import type { MatchMode, MatchRecord, MatchScore, Role } from './types.js';
import { ROLES } from './constants.js';

/** Validazioni pure per la sezione Admin Beta 0.8. */

export interface AdminProfilePatch {
  name: string;
  jerseyNumber: number;
  favoriteRoles: Role[];
}

export type ValidatedAdminProfile =
  | { ok: true; value: AdminProfilePatch }
  | { ok: false; error: string };

export function validateAdminProfilePatch(input: AdminProfilePatch): ValidatedAdminProfile {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 60) {
    return { ok: false, error: 'Il nome deve avere da 1 a 60 caratteri.' };
  }
  if (!Number.isInteger(input.jerseyNumber) || input.jerseyNumber < 1 || input.jerseyNumber > 99) {
    return { ok: false, error: 'Il numero di maglia deve essere tra 1 e 99.' };
  }
  const favoriteRoles = [...new Set(input.favoriteRoles)].filter((role) =>
    (ROLES as readonly string[]).includes(role),
  );
  if (favoriteRoles.length < 1 || favoriteRoles.length > 5) {
    return { ok: false, error: 'Scegli da 1 a 5 ruoli preferiti.' };
  }
  return { ok: true, value: { name, jerseyNumber: input.jerseyNumber, favoriteRoles } };
}

export interface AdminMatchCorrectionInput {
  attendanceIn: string[];
  playedPlayerIds: string[];
  goalsByUser: Record<string, number>;
  score: MatchScore;
}

export interface AdminMatchCorrection {
  attendanceIn: string[];
  selectedPlayerIds: string[];
  playedPlayerIds: string[];
  goalsByUser: Record<string, number>;
  score: MatchScore;
}

export type ValidatedAdminMatchCorrection =
  | { ok: true; value: AdminMatchCorrection }
  | { ok: false; error: string };

export function validateAdminMatchCorrection(
  match: Pick<MatchRecord, 'mode' | 'guestCount'>,
  input: AdminMatchCorrectionInput,
): ValidatedAdminMatchCorrection {
  const attendanceIn = uniqueIds(input.attendanceIn.filter(Boolean));
  const playedPlayerIds = uniqueIds(input.playedPlayerIds.filter(Boolean));
  if (attendanceIn.length > 50) {
    return { ok: false, error: 'Troppi confermati nella partita.' };
  }
  if (playedPlayerIds.some((id) => !attendanceIn.includes(id))) {
    return { ok: false, error: 'Chi ha giocato deve essere anche tra i confermati.' };
  }
  const capacity = getMemberCapacity(match.mode, match.guestCount);
  if (playedPlayerIds.length > capacity) {
    return { ok: false, error: `Troppi giocanti: capienza membri ${capacity}.` };
  }
  if (
    !Number.isInteger(input.score.teamA) ||
    !Number.isInteger(input.score.teamB) ||
    input.score.teamA < 0 ||
    input.score.teamB < 0 ||
    input.score.teamA > 99 ||
    input.score.teamB > 99
  ) {
    return { ok: false, error: 'Il risultato deve essere tra 0 e 99 per squadra.' };
  }
  const goalsByUser: Record<string, number> = {};
  for (const playerId of playedPlayerIds) {
    const goals = input.goalsByUser[playerId] ?? 0;
    if (!Number.isInteger(goals) || goals < 0 || goals > 99) {
      return { ok: false, error: 'I gol di ogni giocatore devono essere tra 0 e 99.' };
    }
    goalsByUser[playerId] = goals;
  }
  return {
    ok: true,
    value: {
      attendanceIn,
      selectedPlayerIds: attendanceIn.slice(0, capacity),
      playedPlayerIds,
      goalsByUser,
      score: input.score,
    },
  };
}

/**
 * Cambio formato sicuro solo prima della partita: dopo risultato o
 * pagelle cambierebbero squadre/statistiche storiche, quindi è vietato.
 */
export function canAdminChangeMatchFormat(
  match: Pick<MatchRecord, 'status'>,
  isEnded: boolean,
): boolean {
  return match.status === 'scheduled' && !isEnded;
}

export function nextMatchMode(mode: MatchMode): MatchMode {
  return mode === '5v5' ? '8v8' : '5v5';
}
