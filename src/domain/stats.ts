import type {
  MatchRecord,
  Player,
  PlayerMatchHistory,
  PlayerStats,
  RankedPlayer,
  StatSortKey,
} from './types';
import { getPlayerMatchFantavoto } from './fantavoto';
import { computeGoalkeeperStats } from './goalkeeper';
import { countPlayerMvps } from './playerInsights';
import { getPlayedPlayerIds } from './selection';
import { isEffectivelyCompleted } from './voting';
import { computePlayerCard, groupCardRatingsByTarget, type CardRating } from './playerCard';
import { isTestAccountProfile } from './testAccount';

/**
 * Logica pura delle statistiche: nessuna dipendenza da React o Firebase.
 * Presenze e gol derivano dalle partite completate; la media generale è
 * la media dei voti partita (a loro volta media dei voti ricevuti).
 */

export function buildPlayerHistory(
  playerId: string,
  matches: MatchRecord[],
  player?: Player,
  players: readonly Player[] = [],
): PlayerMatchHistory[] {
  return matches
    .filter((match) => isEffectivelyCompleted(match) && getPlayedPlayerIds(match).includes(playerId))
    .sort((a, b) => `${b.isoDate}T${b.time}`.localeCompare(`${a.isoDate}T${a.time}`))
    .map((match) => ({
      matchId: match.id,
      isoDate: match.isoDate,
      label: `${match.dateLabel} • ${match.mode}`,
      goals: match.goalsByUser[playerId] ?? 0,
      ownGoals: match.ownGoalsByUser?.[playerId] ?? 0,
      matchVote: match.finalMatchVotes[playerId] ?? null,
      fantavoto: player
        ? (getPlayerMatchFantavoto(match, player, players)?.fantavoto ?? null)
        : null,
    }));
}

export function withPlayerHistories(players: Player[], matches: MatchRecord[]): Player[] {
  return players.map((player) => ({
    ...player,
    history: buildPlayerHistory(player.id, matches, player, players),
  }));
}

export function computePlayerStats(
  player: Player,
  matches: readonly MatchRecord[] = [],
  players: readonly Player[] = [],
): PlayerStats {
  const historyMatches = player.history;
  const votedMatches = historyMatches.filter(
    (match): match is PlayerMatchHistory & { matchVote: number } => match.matchVote !== null,
  );
  const fantavoti = matches
    .map((match) => getPlayerMatchFantavoto(match, player, players)?.fantavoto)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));

  return {
    presenze: historyMatches.length,
    gol: historyMatches.reduce((acc, match) => acc + match.goals, 0),
    autogol: historyMatches.reduce((acc, match) => acc + match.ownGoals, 0),
    mediaVoto:
      votedMatches.length > 0
        ? votedMatches.reduce((acc, match) => acc + match.matchVote, 0) / votedMatches.length
        : 0,
    mediaFantavoto:
      fantavoti.length > 0
        ? fantavoti.reduce((acc, value) => acc + value, 0) / fantavoti.length
        : 0,
    mvpCount: countPlayerMvps(player.id, matches),
    goalkeeper: computeGoalkeeperStats(player, matches, players),
    matches: historyMatches,
  };
}

export function rankPlayers(
  players: Player[],
  sortBy: StatSortKey,
  matches: readonly MatchRecord[] = [],
  cardRatings: readonly CardRating[] = [],
): RankedPlayer[] {
  const ratingsByTarget = groupCardRatingsByTarget(cardRatings);
  return players
    .filter((player) => !isTestAccountProfile(player))
    .map((player) => ({
      ...player,
      stats: computePlayerStats(player, matches, players),
      card: computePlayerCard({
        favoriteRoles: player.favoriteRoles,
        isFixedGoalkeeper: player.isFixedGoalkeeper,
        ratings: ratingsByTarget.get(player.id) ?? [],
        targetUid: player.id,
      }),
    }))
    .sort((a, b) => {
      // Ordinamento sempre decrescente. Overall: prima overall carta,
      // a parità chi ha più valutazioni reali (provvisoria dopo), poi
      // fantavoto/media voto/gol/presenze e nome per stabilità.
      if (sortBy === 'overall') {
        const overallDiff = b.card.overall - a.card.overall;
        if (overallDiff !== 0) return overallDiff;
        const voterDiff = b.card.voterCount - a.card.voterCount;
        if (voterDiff !== 0) return voterDiff;
      }
      const keys = [...new Set<Exclude<StatSortKey, 'overall'>>([
        ...(sortBy === 'overall' ? [] : [sortBy]),
        'mediaFantavoto',
        'mediaVoto',
        'gol',
        'presenze',
      ])];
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
