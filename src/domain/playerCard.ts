import type { Role } from './types.js';

/**
 * Carta giocatore stile FIFA votata dai compagni.
 * Movimento: VEL/TIR/PAS/DRI/DIF/FIS.
 * Portiere fisso o ruolo principale POR: TUF/PRE/RIN/RIF/VEL/POS.
 * Ogni parametro è la media aritmetica arrotondata dei voti
 * ricevuti; overall = media dei sei parametri finali. Senza voti:
 * base provvisoria dal ruolo.
 * Skill e Piede debole sono votati a stelle intere 0-5: sulla carta
 * compare la media arrotondata alla mezza stella più vicina. Senza
 * voti stelle il valore resta null (in attesa), mai inventato.
 * Voti di tipo diverso non entrano nell'aggregato corrente.
 */
export type PlayerCardTier = 'oro' | 'argento' | 'bronzo' | 'crisi';
export type CardRatingKind = 'outfield' | 'goalkeeper';
export type OutfieldCardStatKey = 'VEL' | 'TIR' | 'PAS' | 'DRI' | 'DIF' | 'FIS';
export type GoalkeeperCardStatKey = 'TUF' | 'PRE' | 'RIN' | 'RIF' | 'VEL' | 'POS';
export type PlayerCardStatKey = OutfieldCardStatKey | GoalkeeperCardStatKey;
export type CardRatingValues = Partial<Record<PlayerCardStatKey, number>>;
/** Stelle votate da un compagno: intere da 0 a 5. */
export interface CardRatingStars { skillStars: number; weakFootStars: number; }

export interface CardRating {
  id: string;
  groupId: string;
  voterUid: string;
  targetUid: string;
  kind: CardRatingKind;
  values: CardRatingValues;
  /** Assenti nelle valutazioni legacy prima delle stelle. */
  skillStars?: number;
  weakFootStars?: number;
}
export interface PlayerCardStat { key: PlayerCardStatKey; label: string; value: number; }
export interface PlayerCard {
  kind: CardRatingKind;
  overall: number;
  provisional: boolean;
  tier: PlayerCardTier;
  tierLabel: string;
  stats: PlayerCardStat[];
  voterCount: number;
  /** Media stelle arrotondata a 0,5; null se nessuno le ha ancora votate. */
  skillStars: number | null;
  weakFootStars: number | null;
  starVoterCount: number;
  starsProvisional: boolean;
}
export const CARD_RATING_MIN = 40;
export const CARD_RATING_MAX = 99;
export const CARD_STARS_MIN = 0;
export const CARD_STARS_MAX = 5;
export const OUTFIELD_CARD_STATS: Array<{ key: OutfieldCardStatKey; label: string }> = [
  { key: 'VEL', label: 'Velocità' }, { key: 'TIR', label: 'Tiro' },
  { key: 'PAS', label: 'Passaggio' }, { key: 'DRI', label: 'Dribbling' },
  { key: 'DIF', label: 'Difesa' }, { key: 'FIS', label: 'Fisico' },
];
export const GOALKEEPER_CARD_STATS: Array<{ key: GoalkeeperCardStatKey; label: string }> = [
  { key: 'TUF', label: 'Tuffo' }, { key: 'PRE', label: 'Presa' },
  { key: 'RIN', label: 'Rinvio' }, { key: 'RIF', label: 'Riflessi' },
  { key: 'VEL', label: 'Velocità' }, { key: 'POS', label: 'Posizionamento' },
];
export function cardRatingKindForPlayer(player: { favoriteRoles: Role[]; isFixedGoalkeeper?: boolean }): CardRatingKind {
  return player.isFixedGoalkeeper || player.favoriteRoles[0] === 'POR' ? 'goalkeeper' : 'outfield';
}
const OUTFIELD_BASE: Record<Exclude<Role, 'POR'>, Record<OutfieldCardStatKey, number>> = {
  DIF: { VEL: 62, TIR: 55, PAS: 64, DRI: 60, DIF: 72, FIS: 70 },
  EST: { VEL: 76, TIR: 66, PAS: 68, DRI: 74, DIF: 58, FIS: 62 },
  CEN: { VEL: 68, TIR: 65, PAS: 74, DRI: 72, DIF: 64, FIS: 65 },
  ATT: { VEL: 74, TIR: 76, PAS: 66, DRI: 74, DIF: 50, FIS: 68 },
};
const GOALKEEPER_BASE: Record<GoalkeeperCardStatKey, number> = { TUF: 65, PRE: 65, RIN: 62, RIF: 66, VEL: 58, POS: 65 };
export function provisionalCardValues(player: { favoriteRoles: Role[]; isFixedGoalkeeper?: boolean }): CardRatingValues {
  if (cardRatingKindForPlayer(player) === 'goalkeeper') return { ...GOALKEEPER_BASE };
  const roles = player.favoriteRoles.filter((role): role is Exclude<Role, 'POR'> => role !== 'POR');
  const used = roles.length ? roles : (['CEN'] as const);
  return Object.fromEntries(OUTFIELD_CARD_STATS.map(({ key }) => [key, Math.round(used.reduce((sum, role) => sum + OUTFIELD_BASE[role][key], 0) / used.length)]));
}
export function isValidCardRatingValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= CARD_RATING_MIN && value <= CARD_RATING_MAX;
}
export function validateCardRatingValues(kind: CardRatingKind, values: CardRatingValues): { ok: true; values: Record<PlayerCardStatKey, number> } | { ok: false; error: string } {
  const definitions = kind === 'goalkeeper' ? GOALKEEPER_CARD_STATS : OUTFIELD_CARD_STATS;
  const allowed = new Set<string>(definitions.map((stat) => stat.key));
  if (Object.keys(values).some((key) => !allowed.has(key))) return { ok: false, error: 'Parametri carta non validi per questo ruolo.' };
  const normalized = {} as Record<PlayerCardStatKey, number>;
  for (const { key, label } of definitions) {
    const value = values[key];
    if (!isValidCardRatingValue(value)) return { ok: false, error: `${label}: inserisci un valore intero da 40 a 99.` };
    normalized[key] = value;
  }
  return { ok: true, values: normalized };
}
export function isValidCardStarValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= CARD_STARS_MIN && value <= CARD_STARS_MAX;
}
export function validateCardStars(stars: Partial<CardRatingStars> | null | undefined): { ok: true; stars: CardRatingStars } | { ok: false; error: string } {
  if (!isValidCardStarValue(stars?.skillStars)) return { ok: false, error: 'Skill Moves: scegli da 0 a 5 stelle.' };
  if (!isValidCardStarValue(stars?.weakFootStars)) return { ok: false, error: 'Weak Foot: scegli da 0 a 5 stelle.' };
  return { ok: true, stars: { skillStars: stars.skillStars, weakFootStars: stars.weakFootStars } };
}
export function hasCardStars(rating: Pick<CardRating, 'skillStars' | 'weakFootStars'>): boolean {
  return validateCardStars(rating).ok;
}
/** Valutazione completa: 6 parametri validi per il tipo + entrambe le stelle. */
export function isCompleteCardRating(kind: CardRatingKind, rating: Pick<CardRating, 'kind' | 'values' | 'skillStars' | 'weakFootStars'>): boolean {
  return rating.kind === kind && validateCardRatingValues(kind, rating.values).ok && hasCardStars(rating);
}
/** Media stelle alla mezza stella più vicina (3,25 → 3,5), clamp 0-5. */
export function roundToHalfStar(mean: number): number {
  return Math.min(CARD_STARS_MAX, Math.max(CARD_STARS_MIN, Math.round(mean * 2) / 2));
}
export function formatCardStars(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : value.toFixed(1).replace('.', ',');
}
export function canRateCard(voterUid: string | null | undefined, targetUid: string): boolean {
  return Boolean(voterUid && voterUid !== targetUid);
}
export function cardRatingId(voterUid: string, targetUid: string): string { return `${voterUid}_${targetUid}`; }
export function sameCardRatingInput(
  rating: CardRating | undefined,
  kind: CardRatingKind,
  values: CardRatingValues,
  stars: CardRatingStars,
): boolean {
  if (!rating || rating.kind !== kind || rating.skillStars !== stars.skillStars || rating.weakFootStars !== stars.weakFootStars) return false;
  const definitions = kind === 'goalkeeper' ? GOALKEEPER_CARD_STATS : OUTFIELD_CARD_STATS;
  return definitions.every(({ key }) => rating.values[key] === values[key]);
}

/** Inserisce/sostituisce una valutazione mantenendo stabili le altre referenze. */
export function upsertCardRating(ratings: readonly CardRating[], next: CardRating): CardRating[] {
  const index = ratings.findIndex((rating) => rating.id === next.id);
  if (index < 0) return [...ratings, next];
  if (ratings[index] === next) return ratings as CardRating[];
  const updated = [...ratings];
  updated[index] = next;
  return updated;
}

export function removeCardRating(ratings: readonly CardRating[], ratingId: string): CardRating[] {
  return ratings.some((rating) => rating.id === ratingId)
    ? ratings.filter((rating) => rating.id !== ratingId)
    : ratings as CardRating[];
}

/** Raggruppa una volta sola: le classifiche non devono rescansionare
 * tutte le valutazioni per ogni giocatore. */
export function groupCardRatingsByTarget(ratings: readonly CardRating[]): Map<string, CardRating[]> {
  const grouped = new Map<string, CardRating[]>();
  for (const rating of ratings) {
    const targetRatings = grouped.get(rating.targetUid);
    if (targetRatings) targetRatings.push(rating);
    else grouped.set(rating.targetUid, [rating]);
  }
  return grouped;
}

export function aggregateCardRatings(kind: CardRatingKind, ratings: readonly CardRating[], targetUid?: string): { values: CardRatingValues; voterCount: number; skillStars: number | null; weakFootStars: number | null; starVoterCount: number } {
  const definitions = kind === 'goalkeeper' ? GOALKEEPER_CARD_STATS : OUTFIELD_CARD_STATS;
  const seenVoters = new Set<string>();
  const sums = new Map<PlayerCardStatKey, number>(definitions.map(({ key }) => [key, 0]));
  let voterCount = 0;
  let skillSum = 0;
  let weakFootSum = 0;
  let starVoterCount = 0;
  for (const rating of ratings) {
    if (
      rating.kind !== kind
      || rating.voterUid === rating.targetUid
      || (targetUid && rating.targetUid !== targetUid)
      || seenVoters.has(rating.voterUid)
      || !validateCardRatingValues(kind, rating.values).ok
    ) continue;
    seenVoters.add(rating.voterUid);
    voterCount += 1;
    for (const { key } of definitions) sums.set(key, (sums.get(key) ?? 0) + (rating.values[key] as number));
    // Stelle: solo voti con entrambe valide; le legacy senza stelle
    // contano per i parametri ma non abbassano la media stelle.
    if (hasCardStars(rating)) {
      starVoterCount += 1;
      skillSum += rating.skillStars as number;
      weakFootSum += rating.weakFootStars as number;
    }
  }
  const stars = {
    skillStars: starVoterCount ? roundToHalfStar(skillSum / starVoterCount) : null,
    weakFootStars: starVoterCount ? roundToHalfStar(weakFootSum / starVoterCount) : null,
    starVoterCount,
  };
  if (!voterCount) return { values: {}, voterCount: 0, ...stars };
  return {
    voterCount,
    ...stars,
    values: Object.fromEntries(definitions.map(({ key }) => [key, Math.round((sums.get(key) ?? 0) / voterCount)])),
  };
}
export function computePlayerCard(input: { favoriteRoles: Role[]; isFixedGoalkeeper?: boolean; ratings?: readonly CardRating[]; targetUid?: string }): PlayerCard {
  const kind = cardRatingKindForPlayer(input);
  const aggregate = aggregateCardRatings(kind, input.ratings ?? [], input.targetUid);
  const provisional = aggregate.voterCount === 0;
  const values = provisional ? provisionalCardValues(input) : aggregate.values;
  const definitions = kind === 'goalkeeper' ? GOALKEEPER_CARD_STATS : OUTFIELD_CARD_STATS;
  const stats = definitions.map(({ key, label }) => ({ key, label, value: values[key] ?? 65 }));
  const overall = Math.round(stats.reduce((sum, stat) => sum + stat.value, 0) / stats.length);
  const tier: PlayerCardTier = overall >= 80 ? 'oro' : overall >= 70 ? 'argento' : overall >= 60 ? 'bronzo' : 'crisi';
  return { kind, overall, provisional, tier, tierLabel: tier === 'oro' ? 'Carta Oro' : tier === 'argento' ? 'Carta Argento' : tier === 'crisi' ? 'Carta Crisi' : 'Carta Bronzo', stats, voterCount: aggregate.voterCount, skillStars: aggregate.skillStars, weakFootStars: aggregate.weakFootStars, starVoterCount: aggregate.starVoterCount, starsProvisional: aggregate.starVoterCount === 0 };
}
