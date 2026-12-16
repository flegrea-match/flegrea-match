import type { Player } from './types.js';

/**
 * Premi divertenti votati a fine partita, insieme alle pagelle.
 * Opzionali, segreti finché le pagelle sono aperte, modificabili e
 * senza autovoto. Non bloccano mai chiusura/finalizzazione pagelle.
 */

export type AwardCategoryKey =
  | 'goffo'
  | 'gasato'
  | 'fantasma'
  | 'teatrale'
  | 'sfortunato';

export interface AwardCategory {
  key: AwardCategoryKey;
  emoji: string;
  title: string;
  shortTitle: string;
}

export const AWARD_CATEGORIES: readonly AwardCategory[] = [
  { key: 'goffo', emoji: '🤡', title: 'Più goffo', shortTitle: 'Goffo' },
  { key: 'gasato', emoji: '🔥', title: 'Più gasato', shortTitle: 'Gasato' },
  { key: 'fantasma', emoji: '👻', title: 'Più fantasma', shortTitle: 'Fantasma' },
  { key: 'teatrale', emoji: '🎭', title: 'Più teatrale', shortTitle: 'Teatrale' },
  { key: 'sfortunato', emoji: '🍀', title: 'Più sfortunato', shortTitle: 'Sfortunato' },
] as const;

export type AwardChoices = Partial<Record<AwardCategoryKey, string>>;

export interface MatchAwardVote {
  voterUid: string;
  choices: AwardChoices;
}

export interface AwardWinner {
  playerId: string;
  name: string;
  initial: string;
  avatarUrl: string;
  color: string;
  votes: number;
}

export interface AwardResult {
  category: AwardCategory;
  winners: AwardWinner[];
  totalVotes: number;
}

const CATEGORY_KEYS = new Set<string>(AWARD_CATEGORIES.map((category) => category.key));

export function isAwardCategoryKey(value: string): value is AwardCategoryKey {
  return CATEGORY_KEYS.has(value);
}

/** Pulisce scelte non valide, autovoti e target non giocanti. */
export function sanitizeAwardChoices(
  choices: unknown,
  voterUid: string,
  playedPlayerIds: readonly string[],
): AwardChoices {
  if (!choices || typeof choices !== 'object' || Array.isArray(choices)) return {};
  const played = new Set(playedPlayerIds);
  const clean: AwardChoices = {};
  for (const [key, targetUid] of Object.entries(choices as Record<string, unknown>)) {
    if (
      isAwardCategoryKey(key) &&
      typeof targetUid === 'string' &&
      targetUid !== voterUid &&
      played.has(targetUid)
    ) {
      clean[key] = targetUid;
    }
  }
  return clean;
}

/**
 * Vincitori per categoria a pagelle concluse. Pareggi condivisi,
 * categorie senza voti escluse. Ordine vincitori alfabetico stabile.
 */
export function computeAwardResults(
  awardVotes: readonly MatchAwardVote[],
  playedPlayerIds: readonly string[],
  players: readonly Player[],
): AwardResult[] {
  const playerById = new Map(players.map((player) => [player.id, player]));
  return AWARD_CATEGORIES.flatMap((category) => {
    const counts = new Map<string, number>();
    for (const awardVote of awardVotes) {
      const targetUid = sanitizeAwardChoices(
        awardVote.choices,
        awardVote.voterUid,
        playedPlayerIds,
      )[category.key];
      if (targetUid && playerById.has(targetUid)) {
        counts.set(targetUid, (counts.get(targetUid) ?? 0) + 1);
      }
    }
    if (counts.size === 0) return [];
    const maxVotes = Math.max(...counts.values());
    const winners = [...counts.entries()]
      .filter(([, votes]) => votes === maxVotes)
      .map(([playerId, votes]) => {
        const player = playerById.get(playerId)!;
        return {
          playerId,
          name: player.name,
          initial: player.name.trim()[0]?.toUpperCase() ?? '?',
          avatarUrl: player.avatarUrl || '',
          color: player.color,
          votes,
        } satisfies AwardWinner;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'it'));
    return [{
      category,
      winners,
      totalVotes: [...counts.values()].reduce((sum, votes) => sum + votes, 0),
    } satisfies AwardResult];
  });
}
