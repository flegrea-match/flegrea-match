import {
  cardRatingKindForPlayer,
  validateCardRatingValues,
  type CardRating,
} from './playerCard.js';
import type { Player } from './types.js';

export interface CardRatingPromptState<T extends Pick<Player, 'id' | 'name' | 'favoriteRoles' | 'isFixedGoalkeeper' | 'suspended'>> {
  ratedCount: number;
  totalCount: number;
  remainingCount: number;
  nextPlayer: T;
}

/**
 * Progresso personale delle valutazioni carta per l'avviso in Home.
 * Conta solo compagni attivi diversi dall'utente e solo valutazioni
 * valide per il tipo carta corrente del compagno: se ruolo/portiere
 * fisso cambia, una vecchia valutazione di altro tipo va rifatta.
 * Restituisce null quando non c'è nulla da valutare (tutti valutati
 * o nessun compagno), così l'avviso sparisce senza occupare spazio.
 */
export function getCardRatingPromptState<
  T extends Pick<Player, 'id' | 'name' | 'favoriteRoles' | 'isFixedGoalkeeper' | 'suspended'>,
>(
  voterUid: string | null | undefined,
  players: readonly T[],
  ratings: readonly CardRating[],
): CardRatingPromptState<T> | null {
  if (!voterUid) return null;

  const teammates = players
    .filter((player) => player.id !== voterUid && !player.suspended)
    .sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' }));
  if (teammates.length === 0) return null;

  const ratedTargetIds = new Set(
    ratings
      .filter((rating) => rating.voterUid === voterUid && rating.targetUid !== voterUid)
      .filter((rating) => {
        const target = teammates.find((player) => player.id === rating.targetUid);
        if (!target) return false;
        const kind = cardRatingKindForPlayer(target);
        return rating.kind === kind && validateCardRatingValues(kind, rating.values).ok;
      })
      .map((rating) => rating.targetUid),
  );

  const nextPlayer = teammates.find((player) => !ratedTargetIds.has(player.id));
  if (!nextPlayer) return null;

  return {
    ratedCount: ratedTargetIds.size,
    totalCount: teammates.length,
    remainingCount: teammates.length - ratedTargetIds.size,
    nextPlayer,
  };
}
