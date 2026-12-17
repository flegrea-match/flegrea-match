import type {
  SimulationPlayerLine,
  SimulationResult,
  SimulationSide,
  SimulationSlot,
} from './matchSimulator.js';
import type { Player } from './types.js';

/**
 * Classifica Simulatore: storico separato dalle partite reali.
 * Ogni simulazione completata salva un documento aggregabile in
 * `simulationResults`; qui deriviamo solo medie voto/fantavoto,
 * gol e presenze simulate, mai vittorie/pareggi/sconfitte.
 */

export type SimulationSortKey = 'mediaFantavoto' | 'mediaVoto' | 'gol' | 'presenze';

export interface StoredSimulationResult {
  id: string;
  groupId: string;
  creatorUid: string;
  runId: string;
  seed: number;
  scoreBianchi: number;
  scoreNeri: number;
  bianchiPlayerIds: string[];
  neriPlayerIds: string[];
  playerIds: string[];
  slotsByPlayer: Record<string, SimulationSlot>;
  goalsByPlayer: Record<string, number>;
  ownGoalsByPlayer: Record<string, number>;
  savesByPlayer: Record<string, number>;
  spectacularSavesByPlayer: Record<string, number>;
  votesByPlayer: Record<string, number>;
  fantavotiByPlayer: Record<string, number>;
  injuredPlayerIds: string[];
  mvpPlayerId: string;
  draftBianchiOverall: number;
  draftBianchiChemistry: number;
  draftNeriOverall: number;
  draftNeriChemistry: number;
  createdAtMs?: number;
}

export interface SimulationHistoryLine {
  resultId: string;
  createdAtMs?: number;
  label: string;
  side: SimulationSide;
  slot: SimulationSlot;
  goals: number;
  ownGoals: number;
  saves: number;
  spectacularSaves: number;
  injured: boolean;
  vote: number;
  fantavoto: number;
  isMvp: boolean;
}

export interface SimulationPlayerStats {
  presenze: number;
  gol: number;
  autogol: number;
  mediaVoto: number;
  mediaFantavoto: number;
  mvpCount: number;
  history: SimulationHistoryLine[];
}

export interface RankedSimulationPlayer {
  player: Player;
  stats: SimulationPlayerStats;
}

function numberMap(lines: readonly SimulationPlayerLine[], pick: (line: SimulationPlayerLine) => number) {
  return Object.fromEntries(lines.map((line) => [line.playerId, pick(line)]));
}

export function buildStoredSimulationResult(input: {
  groupId: string;
  creatorUid: string;
  runId: string;
  result: SimulationResult;
}): Omit<StoredSimulationResult, 'id' | 'createdAtMs'> {
  const { result } = input;
  const lines = result.playerLines;
  return {
    groupId: input.groupId,
    creatorUid: input.creatorUid,
    runId: input.runId,
    seed: result.seed,
    scoreBianchi: result.score.bianchi,
    scoreNeri: result.score.neri,
    bianchiPlayerIds: lines.filter((line) => line.side === 'bianchi').map((line) => line.playerId),
    neriPlayerIds: lines.filter((line) => line.side === 'neri').map((line) => line.playerId),
    playerIds: lines.map((line) => line.playerId),
    slotsByPlayer: Object.fromEntries(lines.map((line) => [line.playerId, line.slot])),
    goalsByPlayer: numberMap(lines, (line) => line.goals),
    ownGoalsByPlayer: numberMap(lines, (line) => line.ownGoals),
    savesByPlayer: numberMap(lines, (line) => line.saves),
    spectacularSavesByPlayer: numberMap(lines, (line) => line.spectacularSaves),
    votesByPlayer: numberMap(lines, (line) => line.vote),
    fantavotiByPlayer: numberMap(lines, (line) => line.fantavoto),
    injuredPlayerIds: lines.filter((line) => line.injured).map((line) => line.playerId),
    mvpPlayerId: result.mvp?.playerId ?? '',
    draftBianchiOverall: result.assessments.bianchi.rating,
    draftBianchiChemistry: result.assessments.bianchi.chemistry,
    draftNeriOverall: result.assessments.neri.rating,
    draftNeriChemistry: result.assessments.neri.chemistry,
  };
}

export function simulationResultDocumentId(creatorUid: string, runId: string): string {
  return `${creatorUid}_${runId}`;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function historyLabel(result: StoredSimulationResult): string {
  const date = result.createdAtMs
    ? new Date(result.createdAtMs).toLocaleDateString('it-IT', {
        day: '2-digit',
        month: 'short',
      })
    : 'Simulazione';
  return `${date} • Bianchi ${result.scoreBianchi}-${result.scoreNeri} Neri`;
}

export function computeSimulationPlayerStats(
  playerId: string,
  results: readonly StoredSimulationResult[],
): SimulationPlayerStats {
  const history = results
    .filter((result) => result.playerIds.includes(playerId))
    .map((result): SimulationHistoryLine | null => {
      const vote = finiteNumber(result.votesByPlayer[playerId]);
      const fantavoto = finiteNumber(result.fantavotiByPlayer[playerId]);
      if (vote === null || fantavoto === null) return null;
      return {
        resultId: result.id,
        createdAtMs: result.createdAtMs,
        label: historyLabel(result),
        side: result.bianchiPlayerIds.includes(playerId) ? 'bianchi' : 'neri',
        slot: result.slotsByPlayer[playerId] ?? 'CEN',
        goals: finiteNumber(result.goalsByPlayer[playerId]) ?? 0,
        ownGoals: finiteNumber(result.ownGoalsByPlayer[playerId]) ?? 0,
        saves: finiteNumber(result.savesByPlayer[playerId]) ?? 0,
        spectacularSaves: finiteNumber(result.spectacularSavesByPlayer[playerId]) ?? 0,
        injured: result.injuredPlayerIds.includes(playerId),
        vote,
        fantavoto,
        isMvp: result.mvpPlayerId === playerId,
      };
    })
    .filter((line): line is SimulationHistoryLine => Boolean(line))
    .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));

  const average = (values: number[]) =>
    values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100 : 0;

  return {
    presenze: history.length,
    gol: history.reduce((sum, line) => sum + line.goals, 0),
    autogol: history.reduce((sum, line) => sum + line.ownGoals, 0),
    mediaVoto: average(history.map((line) => line.vote)),
    mediaFantavoto: average(history.map((line) => line.fantavoto)),
    mvpCount: history.filter((line) => line.isMvp).length,
    history,
  };
}

export function rankSimulationPlayers(
  players: readonly Player[],
  results: readonly StoredSimulationResult[],
  sortBy: SimulationSortKey,
): RankedSimulationPlayer[] {
  return players
    .filter((player) => !player.suspended && player.isProfileCompleted)
    .map((player) => ({ player, stats: computeSimulationPlayerStats(player.id, results) }))
    .sort((a, b) => {
      const primary = b.stats[sortBy] - a.stats[sortBy];
      if (primary !== 0) return primary;
      return (
        b.stats.mediaFantavoto - a.stats.mediaFantavoto ||
        b.stats.mediaVoto - a.stats.mediaVoto ||
        b.stats.gol - a.stats.gol ||
        b.stats.presenze - a.stats.presenze ||
        a.player.name.localeCompare(b.player.name, 'it')
      );
    });
}
