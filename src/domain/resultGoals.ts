import { GOAL_DECLARATION_WINDOW_MS } from './constants.js';
import { assignPitchSlots, guestIdForIndex } from './matchRoles.js';
import { getPlayedPlayerIds, uniqueIds } from './selection.js';
import type { MatchRecord, MatchScore, Player, TeamSide } from './types.js';

/**
 * Flusso risultato/gol Beta 0.9.
 *
 * Creatore o admin Domenico segnano il risultato e confermano i
 * giocanti; ogni giocante dichiara solo i propri gol e autogol; creatore/admin
 * assegnano i gol degli esterni temporanei 5v5; l'admin corregge i
 * gol di tutti. Le pagelle si aprono quando ogni giocante interno ha
 * dichiarato i gol e nessuna somma supera il risultato. Se in una
 * squadra 5v5 hanno giocato esterni temporanei senza app, i gol
 * mancanti possono restare non attribuiti a un nome: sono considerati
 * segnati dagli esterni e non bloccano le pagelle. Senza esterni la
 * somma deve invece coincidere esattamente con il risultato.
 * Dopo 12 ore dal risultato le dichiarazioni mancanti valgono 0
 * automatico e non bloccano le pagelle; l'eccesso blocca sempre.
 * Gli autogol contano per la squadra avversaria.
 * In 8v8 si sommano solo i gol Brotherhood: un autogol Brotherhood
 * conta per gli Esterni e non rompe la somma Brotherhood.
 */

export interface TeamGoalCheck {
  side: TeamSide;
  label: string;
  /** Gol richiesti dal risultato finale. */
  expected: number;
  /** Gol dichiarati finora + autogol avversari (+ esterni temporanei 5v5). */
  declared: number;
  /** expected - declared: positivo = mancano, negativo = eccesso. */
  difference: number;
  /** In questa squadra ha giocato almeno un esterno temporaneo 5v5. */
  hasTemporaryGuests: boolean;
  /** Gol mancanti attribuibili agli esterni temporanei di questa squadra. */
  guestAttributedGoals: number;
  /** Gol mancanti non bloccanti dopo scadenza dichiarazioni 12h. */
  autoZeroAttributedGoals: number;
  /** true se somma esatta oppure differenza coperta dagli esterni. */
  balanced: boolean;
}

export interface ResultGoalsCheck {
  resultEntered: boolean;
  playedPlayerIds: string[];
  /** Giocanti che bloccano ancora: vuoti dopo scadenza 12h (zero automatico). */
  missingPlayerIds: string[];
  /** Chi ha confermato esplicitamente la dichiarazione. */
  declaredPlayerIds: string[];
  /** Chi non ha dichiarato esplicitamente (anche dopo scadenza). */
  missingExplicitPlayerIds: string[];
  /** Dichiarazioni mancanti diventate 0 automatico dopo 12h. */
  autoZeroPlayerIds: string[];
  /** Scadenza dichiarazioni; undefined per legacy senza timestamp. */
  declarationDeadlineAtMs?: number;
  declarationsExpired: boolean;
  /** Esterni temporanei senza gol assegnati: informazione, non blocco. */
  missingGuestIds: string[];
  teams: TeamGoalCheck[];
  /** true se dichiarazioni interne complete e nessun eccesso/non quadratura interna. */
  readyToOpenVoting: boolean;
  /** Motivi leggibili per cui le pagelle non si possono ancora aprire. */
  blockers: string[];
}

type ResultMatchSource = Pick<
  MatchRecord,
  | 'mode'
  | 'status'
  | 'attendance'
  | 'playedPlayerIds'
  | 'selectedPlayerIds'
  | 'guestCount'
  | 'score'
  | 'goalsByUser'
  | 'ownGoalsByUser'
  | 'guestGoalsByGuest'
  | 'guestOwnGoalsByGuest'
  | 'teamAssignments'
  | 'resultEntered'
  | 'resultEnteredAtMs'
  | 'goalDeclarationPlayerIds'
>;

export function teamLabels(mode: MatchRecord['mode']): Record<TeamSide, string> {
  return mode === '8v8'
    ? { teamA: 'Brotherhood', teamB: 'Esterni' }
    : { teamA: 'Bianchi', teamB: 'Neri' };
}

/** Legacy voting/completed: il risultato era già stato inserito. */
export function isResultEntered(match: Pick<MatchRecord, 'status' | 'resultEntered'>): boolean {
  return match.resultEntered === true || match.status !== 'scheduled';
}

/** Scadenza dichiarazioni: 12h dal primo inserimento risultato. */
export function goalDeclarationDeadlineAtMs(
  match: Pick<MatchRecord, 'resultEnteredAtMs'>,
): number | undefined {
  return typeof match.resultEnteredAtMs === 'number' &&
    Number.isFinite(match.resultEnteredAtMs)
    ? match.resultEnteredAtMs + GOAL_DECLARATION_WINDOW_MS
    : undefined;
}

export function guestIdsForMatch(match: Pick<MatchRecord, 'mode' | 'guestCount'>): string[] {
  if (match.mode !== '5v5') return [];
  const count = Math.min(5, Math.max(0, Math.floor(match.guestCount || 0)));
  return Array.from({ length: count }, (_, index) => guestIdForIndex(index + 1));
}

/**
 * Squadra effettiva di giocanti ed esterni temporanei.
 *
 * Se `teamAssignments` è salvato (congelato all'inserimento risultato)
 * vince quello. Altrimenti si deriva dalla lavagna: slot espliciti e
 * auto-assegnazione deterministica, così le somme seguono le squadre
 * Bianchi/Neri mostrate in formazione. In 8v8 tutti i Brotherhood sono
 * teamA.
 */
export function deriveTeamAssignments(
  match: Pick<
    MatchRecord,
    'mode' | 'guestCount' | 'roleOverrides' | 'slotOverrides' | 'guestSlotOverrides' | 'teamAssignments' | 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'
  >,
  playedPlayers: readonly Player[],
): Record<string, TeamSide> {
  const assignments: Record<string, TeamSide> = {};
  if (match.mode === '8v8') {
    for (const player of playedPlayers) assignments[player.id] = 'teamA';
    return assignments;
  }
  for (const assignment of assignPitchSlots(match, [...playedPlayers])) {
    if (assignment.kind === 'player') {
      assignments[assignment.player.id] = assignment.slot.team === 'black' ? 'teamB' : 'teamA';
    } else if (assignment.kind === 'guest') {
      assignments[assignment.guestId] = assignment.slot.team === 'black' ? 'teamB' : 'teamA';
    }
  }
  // Eventuali giocanti non assegnati dalla lavagna (dati legacy):
  // squadra salvata o Bianchi come fallback stabile.
  for (const player of playedPlayers) {
    assignments[player.id] ??= match.teamAssignments?.[player.id] ?? 'teamA';
  }
  for (const guestId of guestIdsForMatch(match)) {
    assignments[guestId] ??= match.teamAssignments?.[guestId] ?? 'teamA';
  }
  // Le assegnazioni congelate al risultato vincono sulla lavagna.
  if (match.teamAssignments) {
    for (const [id, side] of Object.entries(match.teamAssignments)) {
      if (id in assignments && (side === 'teamA' || side === 'teamB')) {
        assignments[id] = side;
      }
    }
  }
  return assignments;
}

function safeGoals(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : 0;
}

export function checkResultGoals(
  match: ResultMatchSource,
  teamAssignments: Record<string, TeamSide>,
  playerName: (playerId: string) => string = () => 'Un giocante',
  nowMs: number = Date.now(),
): ResultGoalsCheck {
  const playedPlayerIds = uniqueIds(getPlayedPlayerIds(match));
  const guestIds = guestIdsForMatch(match);
  const resultEntered = isResultEntered(match);
  const labels = teamLabels(match.mode);

  const declaredSet = new Set([
    ...(match.goalDeclarationPlayerIds ?? []),
    // Legacy: chiave gol presente = dichiarazione già fatta.
    ...Object.keys(match.goalsByUser ?? {}),
  ]);
  const declaredPlayerIds = playedPlayerIds.filter((id) => declaredSet.has(id));
  const missingExplicitPlayerIds = playedPlayerIds.filter(
    (id) => !declaredSet.has(id),
  );
  const declarationDeadlineAtMs = goalDeclarationDeadlineAtMs(match);
  const declarationsExpired =
    resultEntered &&
    declarationDeadlineAtMs !== undefined &&
    declarationDeadlineAtMs <= nowMs;
  const autoZeroPlayerIds = declarationsExpired ? missingExplicitPlayerIds : [];
  const missingPlayerIds = declarationsExpired ? [] : missingExplicitPlayerIds;
  const missingGuestIds = guestIds.filter(
    (id) => !(id in (match.guestGoalsByGuest ?? {})),
  );

  const declared: Record<TeamSide, number> = { teamA: 0, teamB: 0 };
  for (const playerId of playedPlayerIds) {
    const side = teamAssignments[playerId] ?? 'teamA';
    declared[side] += safeGoals(match.goalsByUser?.[playerId]);
    // Autogol: punto per gli avversari. In 8v8 tutti i Brotherhood
    // sono teamA, quindi l'autogol va a teamB (Esterni, non censiti)
    // e non altera la somma Brotherhood verificata.
    const opponentSide: TeamSide = side === 'teamA' ? 'teamB' : 'teamA';
    declared[opponentSide] += safeGoals(match.ownGoalsByUser?.[playerId]);
  }
  for (const guestId of guestIds) {
    const side = teamAssignments[guestId] ?? 'teamA';
    declared[side] += safeGoals(match.guestGoalsByGuest?.[guestId]);
    const opponentSide: TeamSide = side === 'teamA' ? 'teamB' : 'teamA';
    declared[opponentSide] += safeGoals(match.guestOwnGoalsByGuest?.[guestId]);
  }

  const sides: TeamSide[] = match.mode === '8v8' ? ['teamA'] : ['teamA', 'teamB'];
  const teams = sides.map((side) => {
    const expected = safeGoals(match.score?.[side]);
    const difference = expected - declared[side];
    const hasTemporaryGuests =
      match.mode === '5v5' &&
      guestIds.some((guestId) => (teamAssignments[guestId] ?? 'teamA') === side);
    const guestAttributedGoals =
      hasTemporaryGuests && difference > 0 ? difference : 0;
    // Dopo 12h le dichiarazioni mancanti valgono 0 e non bloccano:
    // eventuale differenza positiva resta non attribuita, eccesso blocca.
    const autoZeroAttributedGoals =
      declarationsExpired && difference > 0 && guestAttributedGoals === 0
        ? difference
        : 0;
    return {
      side,
      label: labels[side],
      expected,
      declared: declared[side],
      difference,
      hasTemporaryGuests,
      guestAttributedGoals,
      autoZeroAttributedGoals,
      balanced:
        difference === 0 || guestAttributedGoals > 0 || autoZeroAttributedGoals > 0,
    };
  });

  const blockers: string[] = [];
  if (!resultEntered) {
    blockers.push('Risultato non ancora inserito dal creatore o dall’admin.');
  }
  if (playedPlayerIds.length === 0) {
    blockers.push('Nessun giocante confermato.');
  }
  if (resultEntered && missingPlayerIds.length > 0) {
    blockers.push(
      `Mancano i gol di: ${missingPlayerIds.map(playerName).join(', ')}.`,
    );
  }
  if (resultEntered) {
    for (const team of teams) {
      if (team.difference > 0 && !team.balanced) {
        blockers.push(
          `${team.label}: dichiarati ${team.declared}/${team.expected} gol, ne mancano ${team.difference}.`,
        );
      } else if (team.difference < 0) {
        blockers.push(
          `${team.label}: dichiarati ${team.declared}/${team.expected} gol, eccesso di ${Math.abs(team.difference)}.`,
        );
      }
    }
  }

  return {
    resultEntered,
    playedPlayerIds,
    missingPlayerIds,
    declaredPlayerIds,
    missingExplicitPlayerIds,
    autoZeroPlayerIds,
    declarationDeadlineAtMs,
    declarationsExpired,
    missingGuestIds,
    teams,
    readyToOpenVoting:
      resultEntered &&
      playedPlayerIds.length > 0 &&
      missingPlayerIds.length === 0 &&
      teams.every((team) => team.balanced),
    blockers,
  };
}

/** Validazione gol dichiarati da un singolo giocante. */
export function validateOwnGoals(
  goals: number,
  teamScore: number | undefined,
): { ok: true; value: number } | { ok: false; error: string } {
  if (!Number.isInteger(goals) || goals < 0 || goals > 99) {
    return { ok: false, error: 'I tuoi gol devono essere un numero tra 0 e 99.' };
  }
  if (teamScore !== undefined && goals > teamScore) {
    return {
      ok: false,
      error: `Non puoi aver segnato più gol della tua squadra (${teamScore}).`,
    };
  }
  return { ok: true, value: goals };
}

/** Validazione autogol dichiarati: non oltre i gol degli avversari. */
export function validateOwnGoalCount(
  ownGoals: number,
  opponentScore: number | undefined,
): { ok: true; value: number } | { ok: false; error: string } {
  if (!Number.isInteger(ownGoals) || ownGoals < 0 || ownGoals > 99) {
    return { ok: false, error: 'I tuoi autogol devono essere un numero tra 0 e 99.' };
  }
  if (opponentScore !== undefined && ownGoals > opponentScore) {
    return {
      ok: false,
      error: `Non puoi avere più autogol dei gol avversari (${opponentScore}).`,
    };
  }
  return { ok: true, value: ownGoals };
}

export function validateScore(score: MatchScore): string | null {
  if (
    !Number.isInteger(score.teamA) ||
    !Number.isInteger(score.teamB) ||
    score.teamA < 0 ||
    score.teamB < 0 ||
    score.teamA > 99 ||
    score.teamB > 99
  ) {
    return 'Il risultato deve essere tra 0 e 99 per squadra.';
  }
  return null;
}
