import type { PlayerFormEntry } from './playerInsights.js';
import type { PlayerStats } from './types.js';

/**
 * Carta giocatore stile FIFA, derivata solo da statistiche reali.
 *
 * Overall (40-99), pesi trasparenti:
 * - media voto 35%, media fantavoto 30%, gol/partita 15%,
 *   forma ultime 5 (media voto) 10%, MVP/partita 5%, presenze 5%.
 * Ogni componente è normalizzato su scala 40-99 (vedi funzioni sotto).
 * Con poche presenze l'overall è "ritirato" verso 65 (neutro):
 * overall = 65 + (grezzo - 65) * presenze / (presenze + 3).
 * Senza presenze: overall provvisorio 65, marcato `provisional`.
 *
 * Tier: oro >= 80, argento 70-79, bronzo 60-69,
 * crisi < 60 oppure forma recente (ultime 5, almeno 2 voti) < 5,5.
 */

export type PlayerCardTier = 'oro' | 'argento' | 'bronzo' | 'crisi';

export interface PlayerCardStat {
  key: 'VOT' | 'FV' | 'GOL' | 'PRE' | 'MVP' | 'FOR';
  /** Valore su scala carta 40-99. */
  value: number;
  /** Dato reale mostrato in piccolo, es. "7,25" o "3 gol". */
  detail: string;
}

export interface PlayerCard {
  overall: number;
  provisional: boolean;
  tier: PlayerCardTier;
  tierLabel: string;
  stats: PlayerCardStat[];
  /** Contributi pesati all'overall grezzo, per trasparenza/debug. */
  breakdown: Array<{ label: string; weight: number; score: number }>;
}

const clamp = (value: number, min = 40, max = 99) => Math.min(max, Math.max(min, value));

/** Voto/fantavoto 4-10 -> 40-99 (6 -> 65, 7 -> 78, 8 -> 88). */
export function voteToCardScore(vote: number): number {
  if (!Number.isFinite(vote) || vote <= 0) return 65;
  const points: Array<[number, number]> = [
    [4, 40],
    [5, 52],
    [6, 65],
    [7, 78],
    [8, 88],
    [9, 95],
    [10, 99],
  ];
  if (vote <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    if (vote <= x1) {
      const [x0, y0] = points[i - 1];
      return clamp(y0 + ((vote - x0) / (x1 - x0)) * (y1 - y0));
    }
  }
  return 99;
}

function goalsPerMatchScore(goalsPerMatch: number): number {
  // 0 -> 50, 0,5 -> 68, 1 -> 80, 1,5 -> 89, 2+ -> 95
  return clamp(50 + 45 * (1 - Math.exp(-goalsPerMatch * 1.1)));
}

function presenzeScore(presenze: number): number {
  return clamp(55 + 40 * (1 - Math.exp(-presenze / 8)));
}

function mvpRateScore(mvpCount: number, presenze: number): number {
  if (presenze <= 0) return 60;
  return clamp(55 + 88 * Math.min(0.5, mvpCount / presenze));
}

export function formAverageVote(form: readonly PlayerFormEntry[]): number | null {
  const votes = form
    .map((entry) => entry.vote)
    .filter((vote): vote is number => typeof vote === 'number' && Number.isFinite(vote));
  if (votes.length === 0) return null;
  return votes.reduce((acc, vote) => acc + vote, 0) / votes.length;
}

const fmt = (value: number) => value.toFixed(2).replace('.', ',');

export function computePlayerCard(
  stats: Pick<PlayerStats, 'presenze' | 'gol' | 'mediaVoto' | 'mediaFantavoto' | 'mvpCount'>,
  form: readonly PlayerFormEntry[] = [],
): PlayerCard {
  const presenze = Math.max(0, stats.presenze);
  const provisional = presenze === 0;
  const goalsPerMatch = presenze > 0 ? stats.gol / presenze : 0;
  const formAvg = formAverageVote(form);
  const formVotes = form.filter((entry) => entry.vote !== null).length;

  const components = [
    { label: 'Media voto', weight: 0.35, score: voteToCardScore(stats.mediaVoto) },
    { label: 'Media fantavoto', weight: 0.3, score: voteToCardScore(stats.mediaFantavoto) },
    { label: 'Gol a partita', weight: 0.15, score: goalsPerMatchScore(goalsPerMatch) },
    {
      label: 'Forma ultime 5',
      weight: 0.1,
      score: voteToCardScore(formAvg ?? stats.mediaVoto),
    },
    { label: 'MVP a partita', weight: 0.05, score: mvpRateScore(stats.mvpCount, presenze) },
    { label: 'Presenze', weight: 0.05, score: presenzeScore(presenze) },
  ];
  const raw = components.reduce((acc, c) => acc + c.weight * c.score, 0);
  const overall = provisional
    ? 65
    : Math.round(clamp(65 + (raw - 65) * (presenze / (presenze + 3))));

  const inCrisi =
    !provisional && (overall < 60 || (formAvg !== null && formVotes >= 2 && formAvg < 5.5));
  const tier: PlayerCardTier = inCrisi
    ? 'crisi'
    : overall >= 80
      ? 'oro'
      : overall >= 70
        ? 'argento'
        : 'bronzo';
  const tierLabel =
    tier === 'oro'
      ? 'Carta Oro'
      : tier === 'argento'
        ? 'Carta Argento'
        : tier === 'crisi'
          ? 'Carta Crisi'
          : 'Carta Bronzo';

  const cardStats: PlayerCardStat[] = [
    {
      key: 'VOT',
      value: Math.round(voteToCardScore(stats.mediaVoto)),
      detail: presenze > 0 ? fmt(stats.mediaVoto) : '—',
    },
    {
      key: 'FV',
      value: Math.round(voteToCardScore(stats.mediaFantavoto)),
      detail: presenze > 0 ? fmt(stats.mediaFantavoto) : '—',
    },
    {
      key: 'GOL',
      value: Math.round(goalsPerMatchScore(goalsPerMatch)),
      detail: `${stats.gol} gol`,
    },
    {
      key: 'PRE',
      value: Math.round(presenzeScore(presenze)),
      detail: `${presenze} presenze`,
    },
    {
      key: 'MVP',
      value: Math.round(mvpRateScore(stats.mvpCount, presenze)),
      detail: `${stats.mvpCount} MVP`,
    },
    {
      key: 'FOR',
      value: Math.round(voteToCardScore(formAvg ?? stats.mediaVoto)),
      detail: formAvg !== null ? fmt(formAvg) : '—',
    },
  ];

  return { overall, provisional, tier, tierLabel, stats: cardStats, breakdown: components };
}
