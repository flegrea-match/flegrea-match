import { getGoalkeeperMatchLine } from './goalkeeper.js';
import { isMatchMvp } from './playerInsights.js';
import { getPlayedPlayerIds } from './selection.js';
import { isEffectivelyCompleted } from './voting.js';
import type { MatchRecord, Player } from './types.js';

/**
 * Fantavoto definitivo Beta 0.9, semplice e trasparente:
 * voto base pagelle
 * + gol: +0,25 ciascuno, massimo bonus gol +3,00
 * + MVP: +0,50
 * + portieri fissi designati: +0,25 per ogni parata clamorosa dichiarata
 * - autogol: -0,50 ciascuno.
 *
 * Nessun bonus assist, clean sheet, rigore parato o parate normali.
 * Rigori parati e clean sheet restano statistiche separate del
 * portiere fisso, senza incidere sul fantavoto.
 */

export const FANTAVOTO_GOAL_BONUS = 0.25;
export const FANTAVOTO_GOAL_BONUS_CAP = 3;
export const FANTAVOTO_MVP_BONUS = 0.5;
export const FANTAVOTO_SPECTACULAR_SAVE_BONUS = 0.25;
export const FANTAVOTO_OWN_GOAL_MALUS = -0.5;

export interface FantavotoBonusLine {
  key: 'goals' | 'mvp' | 'spectacularSaves' | 'ownGoals';
  label: string;
  count: number;
  amount: number;
  capped: boolean;
}

export interface FantavotoBreakdown {
  baseVote: number;
  goals: number;
  ownGoals: number;
  isMvp: boolean;
  spectacularSaves: number;
  lines: FantavotoBonusLine[];
  appliedBonus: number;
  fantavoto: number;
}

export interface PlayerMatchFantavoto extends FantavotoBreakdown {
  playerId: string;
}

function safeCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(99, Math.max(0, Math.floor(value)))
    : 0;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatFantavoto(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? value.toFixed(2).replace('.', ',')
    : '—';
}

export function formatBonus(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(2).replace('.', ',')}`;
}

export function computeFantavoto(input: {
  baseVote: number;
  goals?: number;
  ownGoals?: number;
  isMvp?: boolean;
  spectacularSaves?: number;
}): FantavotoBreakdown {
  const baseVote = round2(Math.min(10, Math.max(0, input.baseVote)));
  const goals = safeCount(input.goals);
  const ownGoals = safeCount(input.ownGoals);
  const spectacularSaves = safeCount(input.spectacularSaves);
  const lines: FantavotoBonusLine[] = [];

  const goalsRaw = goals * FANTAVOTO_GOAL_BONUS;
  if (goals > 0) {
    lines.push({
      key: 'goals',
      label: `${goals} gol`,
      count: goals,
      amount: round2(Math.min(goalsRaw, FANTAVOTO_GOAL_BONUS_CAP)),
      capped: goalsRaw > FANTAVOTO_GOAL_BONUS_CAP,
    });
  }
  if (ownGoals > 0) {
    lines.push({
      key: 'ownGoals',
      label: ownGoals === 1 ? '1 autogol' : `${ownGoals} autogol`,
      count: ownGoals,
      amount: round2(ownGoals * FANTAVOTO_OWN_GOAL_MALUS),
      capped: false,
    });
  }
  if (input.isMvp) {
    lines.push({
      key: 'mvp',
      label: 'MVP',
      count: 1,
      amount: FANTAVOTO_MVP_BONUS,
      capped: false,
    });
  }
  if (spectacularSaves > 0) {
    lines.push({
      key: 'spectacularSaves',
      label:
        spectacularSaves === 1
          ? '1 parata clamorosa'
          : `${spectacularSaves} parate clamorose`,
      count: spectacularSaves,
      amount: round2(spectacularSaves * FANTAVOTO_SPECTACULAR_SAVE_BONUS),
      capped: false,
    });
  }

  const appliedBonus = round2(lines.reduce((acc, line) => acc + line.amount, 0));
  return {
    baseVote,
    goals,
    ownGoals,
    isMvp: Boolean(input.isMvp),
    spectacularSaves,
    lines,
    appliedBonus,
    fantavoto: round2(baseVote + appliedBonus),
  };
}

export function fantavotoBreakdownText(breakdown: FantavotoBreakdown): string {
  const parts = [`Base ${formatFantavoto(breakdown.baseVote)}`];
  for (const line of breakdown.lines) {
    parts.push(
      `${line.label} ${formatBonus(line.amount)}${line.capped ? ' (cap gol +3,00)' : ''}`,
    );
  }
  return `${parts.join(' • ')} = FV ${formatFantavoto(breakdown.fantavoto)}`;
}

export function getPlayerMatchFantavoto(
  match: MatchRecord,
  player: Player,
  players: readonly Player[] = [],
): PlayerMatchFantavoto | null {
  if (!isEffectivelyCompleted(match)) return null;
  if (!getPlayedPlayerIds(match).includes(player.id)) return null;
  const baseVote = match.finalMatchVotes[player.id];
  if (typeof baseVote !== 'number' || !Number.isFinite(baseVote)) return null;
  const goalkeeperLine = getGoalkeeperMatchLine(match, player, players);
  return {
    playerId: player.id,
    ...computeFantavoto({
      baseVote,
      goals: match.goalsByUser[player.id] ?? 0,
      ownGoals: match.ownGoalsByUser?.[player.id] ?? 0,
      isMvp: isMatchMvp(match, player.id),
      spectacularSaves: goalkeeperLine?.saves ?? 0,
    }),
  };
}

export function getMatchFantavoti(
  match: MatchRecord,
  players: readonly Player[],
): PlayerMatchFantavoto[] {
  const byId = new Map(players.map((player) => [player.id, player]));
  return getPlayedPlayerIds(match)
    .map((playerId) => byId.get(playerId))
    .filter((player): player is Player => Boolean(player))
    .map((player) => getPlayerMatchFantavoto(match, player, players))
    .filter((line): line is PlayerMatchFantavoto => Boolean(line))
    .sort(
      (a, b) =>
        b.fantavoto - a.fantavoto ||
        b.baseVote - a.baseVote ||
        b.goals - a.goals ||
        a.ownGoals - b.ownGoals ||
        a.playerId.localeCompare(b.playerId),
    );
}

export function getMatchTopFlopFantavoto(
  match: MatchRecord,
  players: readonly Player[],
): { top: PlayerMatchFantavoto[]; flop: PlayerMatchFantavoto[] } {
  const ranked = getMatchFantavoti(match, players);
  const top = ranked.slice(0, 5);
  const topIds = new Set(top.map((line) => line.playerId));
  const flop = ranked
    .filter((line) => !topIds.has(line.playerId))
    .slice(-5)
    .reverse();
  return { top, flop };
}
