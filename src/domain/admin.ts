import { getMemberCapacity, uniqueIds } from './selection.js';
import type { MatchMode, MatchRecord, MatchScore, Role, TeamSide } from './types.js';
import { guestIdsForMatch } from './resultGoals.js';
import { ROLES } from './constants.js';

/** Validazioni pure per la sezione Admin Beta 0.9. */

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
  ownGoalsByUser?: Record<string, number>;
  /** Gol esterni temporanei 5v5 corretti dall'admin. */
  guestGoalsByGuest?: Record<string, number>;
  guestOwnGoalsByGuest?: Record<string, number>;
  /** Parate clamorose dei portieri fissi designati corrette dall'admin. */
  savesByUser?: Record<string, number>;
  /** Rigori parati dei portieri fissi designati corretti dall'admin. */
  penaltySavesByUser?: Record<string, number>;
  /** Squadre congelate: eccessi vietati; senza esterni somma esatta. */
  teamAssignments?: Record<string, TeamSide>;
  score: MatchScore;
}

export interface AdminMatchCorrection {
  attendanceIn: string[];
  selectedPlayerIds: string[];
  playedPlayerIds: string[];
  goalsByUser: Record<string, number>;
  ownGoalsByUser: Record<string, number>;
  guestGoalsByGuest: Record<string, number>;
  guestOwnGoalsByGuest: Record<string, number>;
  savesByUser: Record<string, number>;
  penaltySavesByUser: Record<string, number>;
  teamAssignments: Record<string, TeamSide>;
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
  const ownGoalsByUser: Record<string, number> = {};
  for (const playerId of playedPlayerIds) {
    const ownGoals = input.ownGoalsByUser?.[playerId] ?? 0;
    if (!Number.isInteger(ownGoals) || ownGoals < 0 || ownGoals > 99) {
      return { ok: false, error: 'Gli autogol di ogni giocatore devono essere tra 0 e 99.' };
    }
    ownGoalsByUser[playerId] = ownGoals;
  }
  const guestGoalsByGuest: Record<string, number> = {};
  for (const guestId of guestIdsForMatch(match)) {
    const goals = input.guestGoalsByGuest?.[guestId] ?? 0;
    if (!Number.isInteger(goals) || goals < 0 || goals > 99) {
      return { ok: false, error: 'I gol degli esterni devono essere tra 0 e 99.' };
    }
    guestGoalsByGuest[guestId] = goals;
  }
  const guestOwnGoalsByGuest: Record<string, number> = {};
  for (const guestId of guestIdsForMatch(match)) {
    const ownGoals = input.guestOwnGoalsByGuest?.[guestId] ?? 0;
    if (!Number.isInteger(ownGoals) || ownGoals < 0 || ownGoals > 99) {
      return { ok: false, error: 'Gli autogol degli esterni devono essere tra 0 e 99.' };
    }
    guestOwnGoalsByGuest[guestId] = ownGoals;
  }
  const savesByUser: Record<string, number> = {};
  const penaltySavesByUser: Record<string, number> = {};
  for (const [label, source, target] of [
    ['parate', input.savesByUser, savesByUser],
    ['rigori parati', input.penaltySavesByUser, penaltySavesByUser],
  ] as const) {
    for (const [playerId, value] of Object.entries(source ?? {})) {
      if (!playedPlayerIds.includes(playerId) || !Number.isInteger(value) || value < 0 || value > 99) {
        return { ok: false, error: `Le ${label} devono essere tra 0 e 99 e solo per chi ha giocato.` };
      }
      target[playerId] = value;
    }
    if (Object.keys(target).length > 2) {
      return {
        ok: false,
        error: `Le ${label} valgono solo per i portieri fissi in porta (massimo due per partita).`,
      };
    }
  }
  const teamAssignments: Record<string, TeamSide> = {};
  for (const id of [...playedPlayerIds, ...Object.keys(guestGoalsByGuest)]) {
    const side = input.teamAssignments?.[id];
    teamAssignments[id] = side === 'teamB' && match.mode === '5v5' ? 'teamB' : 'teamA';
  }
  for (const [id, ownGoals] of Object.entries({ ...ownGoalsByUser, ...guestOwnGoalsByGuest })) {
    const side = teamAssignments[id] ?? 'teamA';
    const opponentSide: TeamSide = side === 'teamA' ? 'teamB' : 'teamA';
    if (ownGoals > input.score[opponentSide]) {
      return { ok: false, error: 'Gli autogol non possono superare i gol avversari.' };
    }
  }
  // Con squadre note la correzione admin non può superare il risultato.
  // Senza esterni temporanei in quella squadra la somma deve essere
  // esatta; con esterni può essere inferiore, perché i gol mancanti
  // restano attribuiti a loro senza un nome in app.
  if (input.teamAssignments) {
    const declared: Record<TeamSide, number> = { teamA: 0, teamB: 0 };
    for (const [id, goals] of Object.entries({ ...goalsByUser, ...guestGoalsByGuest })) {
      declared[teamAssignments[id] ?? 'teamA'] += goals;
    }
    // Autogol a favore degli avversari; in 8v8 vanno agli Esterni
    // (teamB) e non devono rompere la somma Brotherhood (teamA).
    for (const [id, ownGoals] of Object.entries({ ...ownGoalsByUser, ...guestOwnGoalsByGuest })) {
      const side = teamAssignments[id] ?? 'teamA';
      declared[side === 'teamA' ? 'teamB' : 'teamA'] += ownGoals;
    }
    const sides: TeamSide[] = match.mode === '8v8' ? ['teamA'] : ['teamA', 'teamB'];
    for (const side of sides) {
      const hasTemporaryGuests =
        match.mode === '5v5' &&
        Object.keys(guestGoalsByGuest).some(
          (guestId) => (teamAssignments[guestId] ?? 'teamA') === side,
        );
      const label =
        match.mode === '8v8' ? 'Brotherhood' : side === 'teamA' ? 'Bianchi' : 'Neri';
      if (declared[side] > input.score[side]) {
        return {
          ok: false,
          error: `${label}: somma gol ${declared[side]} superiore al risultato ${input.score[side]}. Correggi gol o risultato.`,
        };
      }
      if (declared[side] < input.score[side] && !hasTemporaryGuests) {
        return {
          ok: false,
          error: `${label}: somma gol ${declared[side]} inferiore al risultato ${input.score[side]} e senza esterni temporanei deve quadrare. Correggi gol o risultato.`,
        };
      }
    }
  }
  return {
    ok: true,
    value: {
      attendanceIn,
      selectedPlayerIds: attendanceIn.slice(0, capacity),
      playedPlayerIds,
      goalsByUser,
      ownGoalsByUser,
      guestGoalsByGuest,
      guestOwnGoalsByGuest,
      savesByUser,
      penaltySavesByUser,
      teamAssignments,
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
