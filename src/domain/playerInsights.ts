import { assignPitchSlots, getPitchSlot, type PitchTeam } from './matchRoles.js';
import { getPlayedPlayerIds } from './selection.js';
import { isEffectivelyCompleted } from './voting.js';
import type { MatchRecord, Player } from './types.js';

/**
 * Insight derivati dalle partite completate: MVP, forma recente,
 * miglior voto, serie di presenze e confronto diretto.
 *
 * Regola MVP Beta 0.8: vince la media voto partita più alta tra chi ha
 * giocato. A parità di media (arrotondata a 2 decimali come salvata in
 * finalMatchVotes) spareggia chi ha segnato più gol; se resta parità
 * esatta anche nei gol, l'MVP è condiviso e conta per tutti.
 */

export interface MatchMvp {
  playerId: string;
  vote: number;
  goals: number;
}

export function getMatchMvps(match: MatchRecord): MatchMvp[] {
  if (!isEffectivelyCompleted(match)) return [];
  const candidates = getPlayedPlayerIds(match)
    .map((playerId) => ({
      playerId,
      vote: match.finalMatchVotes[playerId],
      goals: match.goalsByUser[playerId] ?? 0,
    }))
    .filter(
      (candidate): candidate is MatchMvp =>
        typeof candidate.vote === 'number' && Number.isFinite(candidate.vote),
    )
    .sort((a, b) => b.vote - a.vote || b.goals - a.goals || a.playerId.localeCompare(b.playerId));
  if (candidates.length === 0) return [];
  const best = candidates[0];
  return candidates.filter(
    (candidate) => candidate.vote === best.vote && candidate.goals === best.goals,
  );
}

export function isMatchMvp(match: MatchRecord, playerId: string): boolean {
  return getMatchMvps(match).some((mvp) => mvp.playerId === playerId);
}

export function countPlayerMvps(
  playerId: string,
  matches: readonly MatchRecord[],
  startDate = '',
  endDate = '',
): number {
  return matches.filter(
    (match) =>
      (!startDate || match.isoDate >= startDate) &&
      (!endDate || match.isoDate <= endDate) &&
      isMatchMvp(match, playerId),
  ).length;
}

export type FormResult = 'V' | 'P' | 'S' | '—';

export interface PlayerFormEntry {
  matchId: string;
  isoDate: string;
  label: string;
  result: FormResult;
  vote: number | null;
  goals: number;
  isMvp: boolean;
}

export interface PlayerInsights {
  mvpCount: number;
  bestVote: number | null;
  attendanceStreak: number;
  form: PlayerFormEntry[];
}

function completedMatchesDescending(matches: readonly MatchRecord[]): MatchRecord[] {
  return matches
    .filter((match) => isEffectivelyCompleted(match))
    .sort(
      (a, b) =>
        `${b.isoDate}T${b.time}`.localeCompare(`${a.isoDate}T${a.time}`) ||
        b.id.localeCompare(a.id),
    );
}

function resultForTeam(match: MatchRecord, team: PitchTeam | null): FormResult {
  if (!team) return '—';
  const own = team === 'black' ? match.score.teamB : match.score.teamA;
  const opponent = team === 'black' ? match.score.teamA : match.score.teamB;
  return own > opponent ? 'V' : own < opponent ? 'S' : 'P';
}

/**
 * Squadra mostrata dalla lavagna storica: slot esplicito se presente,
 * altrimenti stessa auto-assegnazione deterministica del dettaglio.
 * In 8v8 i Brotherhood sono sempre teamA.
 */
export function getPlayerTeamInMatch(
  match: MatchRecord,
  playerId: string,
  players: readonly Player[] = [],
): PitchTeam | null {
  if (!getPlayedPlayerIds(match).includes(playerId)) return null;
  if (match.mode === '8v8') return 'brotherhood';
  const explicit = getPitchSlot(match.mode, match.slotOverrides?.[playerId]);
  if (explicit) return explicit.team;
  const playedPlayers = getPlayedPlayerIds(match)
    .map((id) => players.find((player) => player.id === id))
    .filter((player): player is Player => Boolean(player));
  if (!playedPlayers.some((player) => player.id === playerId)) return null;
  const assignment = assignPitchSlots(match, playedPlayers).find(
    (item) => item.kind === 'player' && item.player.id === playerId,
  );
  return assignment?.slot.team ?? null;
}

export function computePlayerInsights(
  playerId: string,
  matches: readonly MatchRecord[],
  players: readonly Player[] = [],
): PlayerInsights {
  const completed = completedMatchesDescending(matches);
  const played = completed.filter((match) => getPlayedPlayerIds(match).includes(playerId));
  const votes = played
    .map((match) => match.finalMatchVotes[playerId])
    .filter((vote): vote is number => typeof vote === 'number' && Number.isFinite(vote));

  let attendanceStreak = 0;
  for (const match of completed) {
    if (!getPlayedPlayerIds(match).includes(playerId)) break;
    attendanceStreak += 1;
  }

  return {
    mvpCount: countPlayerMvps(playerId, completed),
    bestVote: votes.length ? Math.max(...votes) : null,
    attendanceStreak,
    form: played.slice(0, 5).map((match) => ({
      matchId: match.id,
      isoDate: match.isoDate,
      label: `${match.dateLabel} • ${match.mode}`,
      result: resultForTeam(match, getPlayerTeamInMatch(match, playerId, players)),
      vote: match.finalMatchVotes[playerId] ?? null,
      goals: match.goalsByUser[playerId] ?? 0,
      isMvp: isMatchMvp(match, playerId),
    })),
  };
}

export interface HeadToHeadStats {
  /** Partite 5v5 concluse con slot espliciti di entrambi: dato affidabile. */
  reliableMatches: number;
  asOpponents: {
    matches: number;
    firstWins: number;
    draws: number;
    secondWins: number;
  };
  together: {
    matches: number;
    wins: number;
    draws: number;
    losses: number;
  };
  /** Partite giocate insieme ma senza slot espliciti di entrambi. */
  unreliableMatches: number;
}

/**
 * Testa a testa solo da slot espliciti 5v5. Le squadre auto-assegnate
 * non sono una fotografia storica affidabile (il risultato può aver
 * corretto i giocanti), quindi vengono contate a parte e non usate.
 */
export function computeHeadToHead(
  firstPlayerId: string,
  secondPlayerId: string,
  matches: readonly MatchRecord[],
): HeadToHeadStats {
  const result: HeadToHeadStats = {
    reliableMatches: 0,
    asOpponents: { matches: 0, firstWins: 0, draws: 0, secondWins: 0 },
    together: { matches: 0, wins: 0, draws: 0, losses: 0 },
    unreliableMatches: 0,
  };
  for (const match of matches) {
    if (!isEffectivelyCompleted(match) || match.mode !== '5v5') continue;
    const played = getPlayedPlayerIds(match);
    if (!played.includes(firstPlayerId) || !played.includes(secondPlayerId)) continue;
    const firstSlot = getPitchSlot(match.mode, match.slotOverrides?.[firstPlayerId]);
    const secondSlot = getPitchSlot(match.mode, match.slotOverrides?.[secondPlayerId]);
    if (!firstSlot || !secondSlot || firstSlot.id === secondSlot.id) {
      result.unreliableMatches += 1;
      continue;
    }
    result.reliableMatches += 1;
    if (firstSlot.team === secondSlot.team) {
      result.together.matches += 1;
      const outcome = resultForTeam(match, firstSlot.team);
      if (outcome === 'V') result.together.wins += 1;
      else if (outcome === 'P') result.together.draws += 1;
      else if (outcome === 'S') result.together.losses += 1;
    } else {
      result.asOpponents.matches += 1;
      const firstOutcome = resultForTeam(match, firstSlot.team);
      if (firstOutcome === 'V') result.asOpponents.firstWins += 1;
      else if (firstOutcome === 'P') result.asOpponents.draws += 1;
      else if (firstOutcome === 'S') result.asOpponents.secondWins += 1;
    }
  }
  return result;
}
