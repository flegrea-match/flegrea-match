import {
  cardRatingKindForPlayer,
  hasCardStars,
  isCompleteCardRating,
  validateCardRatingValues,
  type CardRating,
} from './playerCard.js';
import type { Player } from './types.js';
import { isPlayableMember, isTestAccountProfile } from './testAccount.js';

export interface CardRatingPromptState<T extends Pick<Player, 'id' | 'name' | 'email' | 'isTestAccount' | 'favoriteRoles' | 'isFixedGoalkeeper' | 'suspended' | 'isProfileCompleted'>> {
  /** Carte complete (parametri + stelle): criterio sblocco simulatore. */
  ratedCount: number;
  /** Compagni con i 6 parametri già votati, anche senza stelle. */
  parameterRatedCount: number;
  totalCount: number;
  remainingCount: number;
  nextPlayer: T;
  missingPlayers: T[];
  /** Mancano proprio i parametri/overall. */
  parameterMissingPlayers: T[];
  /** Parametri già votati: mancano solo Skill/Weak Foot. */
  starsPendingPlayers: T[];
}

/**
 * Progresso personale delle valutazioni carta per Home e vincolo simulatore.
 * Conta solo compagni reali attivi (profilo completato, non sospesi,
 * account test escluso) diversi
 * dall'utente e solo valutazioni complete per il tipo carta corrente
 * del compagno (6 parametri + Skill e Piede debole a stelle): se
 * ruolo/portiere fisso cambia, una vecchia valutazione di altro tipo
 * va rifatta; le legacy senza stelle vanno completate. È lo stesso
 * criterio che sblocca il simulatore. Il progresso espone separati
 * parametri già votati e sole stelle mancanti: una legacy senza
 * stelle NON è una carta/overall da votare.
 * Restituisce null quando non c'è nulla da valutare (tutti valutati
 * o nessun compagno), così l'avviso sparisce senza occupare spazio.
 */
export function getCardRatingPromptState<
  T extends Pick<Player, 'id' | 'name' | 'email' | 'isTestAccount' | 'favoriteRoles' | 'isFixedGoalkeeper' | 'suspended' | 'isProfileCompleted'>,
>(
  voterUid: string | null | undefined,
  players: readonly T[],
  ratings: readonly CardRating[],
): CardRatingPromptState<T> | null {
  if (!voterUid) return null;
  const voter = players.find((player) => player.id === voterUid);
  if (!voter || isTestAccountProfile(voter)) return null;

  const teammates = players
    .filter((player) => player.id !== voterUid && isPlayableMember(player))
    .sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' }));
  if (teammates.length === 0) return null;

  const ownByTarget = new Map(
    ratings
      .filter((rating) => rating.voterUid === voterUid && rating.targetUid !== voterUid)
      .map((rating) => [rating.targetUid, rating]),
  );
  const parameterRatedIds = new Set<string>();
  const ratedTargetIds = new Set<string>();
  for (const target of teammates) {
    const rating = ownByTarget.get(target.id);
    if (!rating) continue;
    const kind = cardRatingKindForPlayer(target);
    if (rating.kind !== kind || !validateCardRatingValues(kind, rating.values).ok) continue;
    parameterRatedIds.add(target.id);
    if (isCompleteCardRating(kind, rating) && hasCardStars(rating)) ratedTargetIds.add(target.id);
  }

  const missingPlayers = teammates.filter((player) => !ratedTargetIds.has(player.id));
  const nextPlayer = missingPlayers[0];
  if (!nextPlayer) return null;

  return {
    ratedCount: ratedTargetIds.size,
    parameterRatedCount: parameterRatedIds.size,
    totalCount: teammates.length,
    remainingCount: teammates.length - ratedTargetIds.size,
    nextPlayer,
    missingPlayers,
    parameterMissingPlayers: teammates.filter((player) => !parameterRatedIds.has(player.id)),
    starsPendingPlayers: teammates.filter(
      (player) => parameterRatedIds.has(player.id) && !ratedTargetIds.has(player.id),
    ),
  };
}
