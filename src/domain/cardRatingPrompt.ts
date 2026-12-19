import {
  cardRatingKindForPlayer,
  isCompleteCardRating,
  type CardRating,
} from './playerCard.js';
import type { Player } from './types.js';

export interface CardRatingPromptState<T extends Pick<Player, 'id' | 'name' | 'favoriteRoles' | 'isFixedGoalkeeper' | 'suspended' | 'isProfileCompleted'>> {
  ratedCount: number;
  totalCount: number;
  remainingCount: number;
  nextPlayer: T;
  missingPlayers: T[];
}

/**
 * Progresso personale delle valutazioni carta per Home e vincolo simulatore.
 * Conta solo compagni attivi (profilo completato, non sospesi) diversi
 * dall'utente e solo valutazioni complete per il tipo carta corrente
 * del compagno (6 parametri + Skill e Piede debole a stelle): se
 * ruolo/portiere fisso cambia, una vecchia valutazione di altro tipo
 * va rifatta; le legacy senza stelle vanno completate. È lo stesso
 * criterio che sblocca il simulatore.
 * Restituisce null quando non c'è nulla da valutare (tutti valutati
 * o nessun compagno), così l'avviso sparisce senza occupare spazio.
 */
export function getCardRatingPromptState<
  T extends Pick<Player, 'id' | 'name' | 'favoriteRoles' | 'isFixedGoalkeeper' | 'suspended' | 'isProfileCompleted'>,
>(
  voterUid: string | null | undefined,
  players: readonly T[],
  ratings: readonly CardRating[],
): CardRatingPromptState<T> | null {
  if (!voterUid) return null;

  const teammates = players
    .filter((player) => player.id !== voterUid && !player.suspended && player.isProfileCompleted)
    .sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' }));
  if (teammates.length === 0) return null;

  const ratedTargetIds = new Set(
    ratings
      .filter((rating) => rating.voterUid === voterUid && rating.targetUid !== voterUid)
      .filter((rating) => {
        const target = teammates.find((player) => player.id === rating.targetUid);
        if (!target) return false;
        const kind = cardRatingKindForPlayer(target);
        return isCompleteCardRating(kind, rating);
      })
      .map((rating) => rating.targetUid),
  );

  const missingPlayers = teammates.filter((player) => !ratedTargetIds.has(player.id));
  const nextPlayer = missingPlayers[0];
  if (!nextPlayer) return null;

  return {
    ratedCount: ratedTargetIds.size,
    totalCount: teammates.length,
    remainingCount: teammates.length - ratedTargetIds.size,
    nextPlayer,
    missingPlayers,
  };
}
