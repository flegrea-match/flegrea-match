import { assignPitchSlots, getPitchSlot } from './matchRoles.js';
import { getPlayedPlayerIds } from './selection.js';
import { isEffectivelyCompleted } from './voting.js';
import type { GoalkeeperStats, MatchRecord, Player, TeamSide } from './types.js';

/**
 * Statistiche dei portieri fissi Brotherhood designati.
 *
 * Il flag `isFixedGoalkeeper` è impostato solo dall'admin Domenico e
 * può valere per più membri contemporaneamente. I portieri occasionali
 * non hanno sezione, dichiarazione parate né badge Muro. Contano solo
 * le partite completate in cui il designato ha occupato lo slot POR.
 */

export interface GoalkeeperMatchLine {
  matchId: string;
  side: TeamSide;
  goalsConceded: number;
  cleanSheet: boolean;
  saves: number;
  penaltySaves: number;
  vote: number | null;
  isMuro: boolean;
}

function safeCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(99, Math.max(0, Math.floor(value)))
    : 0;
}

function playedPlayersForMatch(
  match: MatchRecord,
  players: readonly Player[],
): Player[] {
  const byId = new Map(players.map((player) => [player.id, player]));
  return getPlayedPlayerIds(match)
    .map((id) => byId.get(id))
    .filter((player): player is Player => Boolean(player));
}

/**
 * Slot effettivo del giocatore nella partita.
 *
 * Con la lista membri disponibile usa la stessa assegnazione della
 * lavagna (slot espliciti + auto-assegnazione deterministica). Senza
 * lista completa accetta solo slot esplicito o ruolo partita POR, per
 * non inventare uno storico portiere da dati legacy incompleti.
 */
export function getPlayerPitchSlotInMatch(
  match: MatchRecord,
  playerId: string,
  players: readonly Player[] = [],
) {
  if (!getPlayedPlayerIds(match).includes(playerId)) return null;
  const playedPlayers = playedPlayersForMatch(match, players);
  if (playedPlayers.some((player) => player.id === playerId)) {
    const assignment = assignPitchSlots(match, playedPlayers).find(
      (item) => item.kind === 'player' && item.player.id === playerId,
    );
    if (assignment?.kind === 'player') return assignment.slot;
  }
  return getPitchSlot(match.mode, match.slotOverrides?.[playerId]);
}

export function isFixedGoalkeeperInGoal(
  match: MatchRecord,
  player: Pick<Player, 'id' | 'isFixedGoalkeeper'>,
  players: readonly Player[] = [],
): boolean {
  if (!player.isFixedGoalkeeper) return false;
  const slot = getPlayerPitchSlotInMatch(match, player.id, players);
  if (slot) return slot.role === 'POR';
  return match.roleOverrides?.[player.id] === 'POR';
}

export function goalkeeperSideInMatch(
  match: MatchRecord,
  playerId: string,
  players: readonly Player[] = [],
): TeamSide {
  const slot = getPlayerPitchSlotInMatch(match, playerId, players);
  if (slot) return slot.team === 'black' ? 'teamB' : 'teamA';
  return match.mode === '5v5' && match.teamAssignments?.[playerId] === 'teamB'
    ? 'teamB'
    : 'teamA';
}

export function getGoalkeeperMatchLine(
  match: MatchRecord,
  player: Pick<Player, 'id' | 'isFixedGoalkeeper'>,
  players: readonly Player[] = [],
): GoalkeeperMatchLine | null {
  if (!isFixedGoalkeeperInGoal(match, player, players)) return null;
  const side = goalkeeperSideInMatch(match, player.id, players);
  const goalsConceded = safeCount(
    side === 'teamA' ? match.score.teamB : match.score.teamA,
  );
  const cleanSheet = goalsConceded === 0;
  const rawVote = match.finalMatchVotes[player.id];
  const vote =
    isEffectivelyCompleted(match) && typeof rawVote === 'number' && Number.isFinite(rawVote)
      ? rawVote
      : null;
  return {
    matchId: match.id,
    side,
    goalsConceded,
    cleanSheet,
    saves: safeCount(match.savesByUser?.[player.id]),
    penaltySaves: safeCount(match.penaltySavesByUser?.[player.id]),
    vote,
    isMuro: cleanSheet || (vote !== null && vote >= 7.5),
  };
}

export function computeGoalkeeperStats(
  player: Player,
  matches: readonly MatchRecord[],
  players: readonly Player[] = [],
  startDate = '',
  endDate = '',
): GoalkeeperStats | null {
  if (!player.isFixedGoalkeeper) return null;
  const lines = matches
    .filter(
      (match) =>
        isEffectivelyCompleted(match) &&
        (!startDate || match.isoDate >= startDate) &&
        (!endDate || match.isoDate <= endDate),
    )
    .map((match) => getGoalkeeperMatchLine(match, player, players))
    .filter((line): line is GoalkeeperMatchLine => Boolean(line));
  const goalsConceded = lines.reduce((acc, line) => acc + line.goalsConceded, 0);
  return {
    appearancesAsGoalkeeper: lines.length,
    cleanSheets: lines.filter((line) => line.cleanSheet).length,
    goalsConceded,
    goalsConcededPerMatch: lines.length ? goalsConceded / lines.length : 0,
    saves: lines.reduce((acc, line) => acc + line.saves, 0),
    penaltySaves: lines.reduce((acc, line) => acc + line.penaltySaves, 0),
    muroCount: lines.filter((line) => line.isMuro).length,
  };
}

export function validateGoalkeeperDeclaration(
  saves: number,
  penaltySaves: number,
): { ok: true; saves: number; penaltySaves: number } | { ok: false; error: string } {
  if (!Number.isInteger(saves) || saves < 0 || saves > 99) {
    return { ok: false, error: 'Le parate devono essere un numero tra 0 e 99.' };
  }
  if (!Number.isInteger(penaltySaves) || penaltySaves < 0 || penaltySaves > 99) {
    return { ok: false, error: 'I rigori parati devono essere un numero tra 0 e 99.' };
  }
  return { ok: true, saves, penaltySaves };
}
