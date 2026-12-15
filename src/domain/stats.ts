import type {
  MatchRecord,
  Player,
  PlayerMatchHistory,
  PlayerStats,
  RankedPlayer,
  StatSortKey,
} from './types';
import { countPlayerMvps } from './playerInsights';
import { getPlayedPlayerIds } from './selection';

/**
 * Logica pura delle statistiche: nessuna dipendenza da React o Firebase.
 * Presenze e gol derivano dalle partite completate; la media generale è
 * la media dei voti partita (a loro volta media dei voti ricevuti).
 */

export function buildPlayerHistory(
  playerId: string,
  matches: MatchRecord[],
): PlayerMatchHistory[] {
  return matches
    .filter((match) => match.status === 'completed' && getPlayedPlayerIds(match).includes(playerId))
    .sort((a, b) => `${b.isoDate}T${b.time}`.localeCompare(`${a.isoDate}T${a.time}`))
    .map((match) => ({
      matchId: match.id,
      isoDate: match.isoDate,
      label: `${match.dateLabel} • ${match.mode}`,
      goals: match.goalsByUser[playerId] ?? 0,
      matchVote: match.finalMatchVotes[playerId] ?? null,
    }));
}

export function withPlayerHistories(players: Player[], matches: MatchRecord[]): Player[] {
  return players.map((player) => ({
    ...player,
    history: buildPlayerHistory(player.id, matches),
  }));
}

export function computePlayerStats(
  player: Player,
  startDate = '',
  endDate = '',
  matches: readonly MatchRecord[] = [],
): PlayerStats {
  const historyMatches = player.history.filter((match) => {
    if (startDate && match.isoDate < startDate) return false;
    if (endDate && match.isoDate > endDate) return false;
    return true;
  });
  const votedMatches = historyMatches.filter(
    (match): match is PlayerMatchHistory & { matchVote: number } => match.matchVote !== null,
  );

  return {
    presenze: historyMatches.length,
    gol: historyMatches.reduce((acc, match) => acc + match.goals, 0),
    mediaVoto:
      votedMatches.length > 0
        ? votedMatches.reduce((acc, match) => acc + match.matchVote, 0) / votedMatches.length
        : 0,
    mvpCount: countPlayerMvps(player.id, matches, startDate, endDate),
    matches: historyMatches,
  };
}

export function rankPlayers(
  players: Player[],
  sortBy: StatSortKey,
  startDate = '',
  endDate = '',
  matches: readonly MatchRecord[] = [],
): RankedPlayer[] {
  return players
    .map((player) => ({
      ...player,
      stats: computePlayerStats(player, startDate, endDate, matches),
    }))
    .sort((a, b) => {
      // Ordinamento sempre decrescente: metrica scelta, poi le altre
      // due come spareggio, infine nome per stabilità.
      const keys = [...new Set<StatSortKey>([sortBy, 'mediaVoto', 'gol', 'presenze'])];
      for (const key of keys) {
        const diff = b.stats[key] - a.stats[key];
        if (diff !== 0) return diff;
      }
      return a.name.localeCompare(b.name, 'it');
    });
}

export function mergeMatchVote(
  currentAverage: number,
  votersCount: number,
  newVote: number,
): number {
  const merged = (currentAverage * votersCount + newVote) / (votersCount + 1);
  return Number(merged.toFixed(2));
}
