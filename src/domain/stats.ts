import type { Player, PlayerStats, RankedPlayer, StatSortKey } from './types';

/**
 * Logica pura delle statistiche: nessuna dipendenza da React o Firebase.
 * È il pezzo più delicato dell'app (medie voto su due livelli), quindi
 * vive da solo ed è coperto da test in stats.test.ts.
 *
 * Media voto generale = media dei voti ottenuti nelle singole partite
 * giocate nell'intervallo selezionato. Date vuote = intero storico.
 */
export function computePlayerStats(
  player: Player,
  startDate = '',
  endDate = '',
): PlayerStats {
  const matches = player.history.filter((match) => {
    if (startDate && match.isoDate < startDate) return false;
    if (endDate && match.isoDate > endDate) return false;
    return true;
  });

  const presenze = matches.length;
  const gol = matches.reduce((acc, match) => acc + match.goals, 0);
  const mediaVoto =
    presenze > 0
      ? matches.reduce((acc, match) => acc + match.matchVote, 0) / presenze
      : 0;

  return { presenze, gol, mediaVoto, matches };
}

/** Classifica ordinata per la metrica scelta, con filtro temporale. */
export function rankPlayers(
  players: Player[],
  sortBy: StatSortKey,
  startDate = '',
  endDate = '',
): RankedPlayer[] {
  return players
    .map((player) => ({
      ...player,
      stats: computePlayerStats(player, startDate, endDate),
    }))
    .sort((a, b) => b.stats[sortBy] - a.stats[sortBy]);
}

/**
 * Nuovo voto partita dopo l'arrivo di un voto in più:
 * media pesata tra la media attuale (su `votersCount` voti) e il nuovo voto.
 */
export function mergeMatchVote(
  currentAverage: number,
  votersCount: number,
  newVote: number,
): number {
  const merged = (currentAverage * votersCount + newVote) / (votersCount + 1);
  return Number(merged.toFixed(2));
}
