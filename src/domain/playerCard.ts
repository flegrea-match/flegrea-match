import type { Role } from './types.js';

/**
 * Carta giocatore stile FIFA votata dai compagni.
 * Movimento: VEL/TIR/PAS/DRI/DIF/FIS.
 * Portiere fisso o ruolo principale POR: TUF/PRE/RIN/RIF/VEL/POS.
 * Ogni parametro è la media aritmetica arrotondata dei voti
 * ricevuti; overall = media dei sei parametri finali. Senza voti:
 * base provvisoria dal ruolo.
 * Voti di tipo diverso non entrano nell'aggregato corrente.
 */
export type PlayerCardTier = 'oro' | 'argento' | 'bronzo' | 'crisi';
export type CardRatingKind = 'outfield' | 'goalkeeper';
export type OutfieldCardStatKey = 'VEL' | 'TIR' | 'PAS' | 'DRI' | 'DIF' | 'FIS';
export type GoalkeeperCardStatKey = 'TUF' | 'PRE' | 'RIN' | 'RIF' | 'VEL' | 'POS';
export type PlayerCardStatKey = OutfieldCardStatKey | GoalkeeperCardStatKey;
export type CardRatingValues = Partial<Record<PlayerCardStatKey, number>>;

export interface CardRating {
  id: string;
  groupId: string;
  voterUid: string;
  targetUid: string;
  kind: CardRatingKind;
  values: CardRatingValues;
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
}
export const CARD_RATING_MIN = 40;
export const CARD_RATING_MAX = 99;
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
export function canRateCard(voterUid: string | null | undefined, targetUid: string): boolean {
  return Boolean(voterUid && voterUid !== targetUid);
}
export function cardRatingId(voterUid: string, targetUid: string): string { return `${voterUid}_${targetUid}`; }
function arithmeticMean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
export function aggregateCardRatings(kind: CardRatingKind, ratings: readonly CardRating[], targetUid?: string): { values: CardRatingValues; voterCount: number } {
  const definitions = kind === 'goalkeeper' ? GOALKEEPER_CARD_STATS : OUTFIELD_CARD_STATS;
  const valid = ratings.filter((rating) => rating.kind === kind && rating.voterUid !== rating.targetUid && (!targetUid || rating.targetUid === targetUid) && validateCardRatingValues(kind, rating.values).ok);
  const byVoter = new Map<string, CardRating>();
  valid.forEach((rating) => { if (!byVoter.has(rating.voterUid)) byVoter.set(rating.voterUid, rating); });
  const unique = [...byVoter.values()];
  if (!unique.length) return { values: {}, voterCount: 0 };
  return { voterCount: unique.length, values: Object.fromEntries(definitions.map(({ key }) => [key, Math.round(arithmeticMean(unique.map((rating) => rating.values[key] as number)))])) };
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
  return { kind, overall, provisional, tier, tierLabel: tier === 'oro' ? 'Carta Oro' : tier === 'argento' ? 'Carta Argento' : tier === 'crisi' ? 'Carta Crisi' : 'Carta Bronzo', stats, voterCount: aggregate.voterCount };
}
