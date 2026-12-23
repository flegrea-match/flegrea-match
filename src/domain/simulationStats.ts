import type {
  SimulationPlayerLine,
  SimulationResult,
  SimulationSide,
  SimulationSlot,
} from './matchSimulator.js';
import type { Player } from './types.js';
import { isPlayableMember } from './testAccount.js';

/**
 * Classifica Simulatore: storico separato dalle partite reali.
 * Ogni simulazione completata salva un documento aggregabile in
 * `simulationResults`; qui deriviamo solo medie voto/fantavoto,
 * gol e presenze simulate, mai vittorie/pareggi/sconfitte.
 */

export type SimulationSortKey = 'mediaFantavoto' | 'mediaVoto' | 'gol' | 'presenze';

export type StoredSimulationMode = 'solo' | 'online';

export interface StoredSimulationResult {
  id: string;
  groupId: string;
  creatorUid: string;
  runId: string;
  /** Solo locale oppure sfida in stanza online. */
  mode: StoredSimulationMode;
  roomId: string;
  hostUid: string;
  guestUid: string;
  /** Vuoto per pareggio e per le simulazioni solo. */
  winnerUid: string;
  round: number;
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
  /** Scelte interattive codificate momento:scelta:tiratore:auto. */
  interactiveDecisions?: string[];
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

const clampInt = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : min)));
const round2 = (value: number) => Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;

/**
 * Normalizza il payload esattamente nei tipi/ranges accettati da
 * repository e regole Firestore: seed/score/draft interi, conteggi
 * interi non negativi, voto/FV con massimo due decimali.
 */
export function normalizeStoredSimulationResult(
  input: Omit<StoredSimulationResult, 'id' | 'createdAtMs'>,
): Omit<StoredSimulationResult, 'id' | 'createdAtMs'> {
  const countMap = (map: Record<string, number>) =>
    Object.fromEntries(Object.entries(map).map(([id, value]) => [id, clampInt(value, 0, 99)]));
  const decimalMap = (map: Record<string, number>) =>
    Object.fromEntries(Object.entries(map).map(([id, value]) => [id, round2(value)]));
  return {
    ...input,
    groupId: input.groupId.trim(),
    creatorUid: input.creatorUid.trim(),
    runId: input.runId.trim(),
    mode: input.mode === 'online' ? 'online' : 'solo',
    roomId: (input.roomId ?? '').trim(),
    hostUid: (input.hostUid ?? input.creatorUid).trim(),
    guestUid: (input.guestUid ?? '').trim(),
    winnerUid: (input.winnerUid ?? '').trim(),
    round: clampInt(input.round ?? 0, 0, 999),
    // Date.now() è int64 in Firestore, ma ridurlo a int32 positivo
    // evita qualunque ambiguità di tipo nelle regole (`seed is int`).
    seed: Math.abs(Math.trunc(Number.isFinite(input.seed) ? input.seed : 0)) % 2147483647,
    scoreBianchi: clampInt(input.scoreBianchi, 0, 5),
    scoreNeri: clampInt(input.scoreNeri, 0, 5),
    goalsByPlayer: countMap(input.goalsByPlayer),
    ownGoalsByPlayer: countMap(input.ownGoalsByPlayer),
    savesByPlayer: countMap(input.savesByPlayer),
    spectacularSavesByPlayer: countMap(input.spectacularSavesByPlayer),
    votesByPlayer: decimalMap(input.votesByPlayer),
    fantavotiByPlayer: decimalMap(input.fantavotiByPlayer),
    injuredPlayerIds: [...new Set(input.injuredPlayerIds)].slice(0, 1),
    interactiveDecisions: [...(input.interactiveDecisions ?? [])].slice(0, 4),
    draftBianchiOverall: clampInt(input.draftBianchiOverall, 40, 99),
    draftBianchiChemistry: clampInt(input.draftBianchiChemistry, 0, 15),
    draftNeriOverall: clampInt(input.draftNeriOverall, 40, 99),
    draftNeriChemistry: clampInt(input.draftNeriChemistry, 0, 15),
  };
}

export const SIMULATION_RESULT_FIELDS = [
  'groupId', 'creatorUid', 'runId', 'mode', 'roomId', 'hostUid',
  'guestUid', 'winnerUid', 'round', 'seed', 'scoreBianchi', 'scoreNeri',
  'bianchiPlayerIds', 'neriPlayerIds', 'playerIds', 'slotsByPlayer',
  'goalsByPlayer', 'ownGoalsByPlayer', 'savesByPlayer',
  'spectacularSavesByPlayer', 'votesByPlayer', 'fantavotiByPlayer',
  'injuredPlayerIds', 'interactiveDecisions', 'mvpPlayerId', 'draftBianchiOverall',
  'draftBianchiChemistry', 'draftNeriOverall', 'draftNeriChemistry',
] as const;

/** Validazione pura speculare a repository/regole, utile nei test. */
export function validateStoredSimulationResultPayload(
  raw: Omit<StoredSimulationResult, 'id' | 'createdAtMs'>,
): { ok: true; value: Omit<StoredSimulationResult, 'id' | 'createdAtMs'> } | { ok: false; error: string } {
  const value = normalizeStoredSimulationResult(raw);
  const maps = [
    value.slotsByPlayer, value.goalsByPlayer, value.ownGoalsByPlayer,
    value.savesByPlayer, value.spectacularSavesByPlayer,
    value.votesByPlayer, value.fantavotiByPlayer,
  ];
  const sumFor = (ids: string[], map: Record<string, number>) =>
    ids.reduce((sum, id) => sum + (map[id] ?? 0), 0);
  if (value.groupId !== 'brotherhood') return { ok: false, error: 'Gruppo simulazione non valido.' };
  if (!value.creatorUid) return { ok: false, error: 'Creatore simulazione mancante.' };
  if (value.runId.length < 8 || value.runId.length > 80) return { ok: false, error: 'Run simulazione non valido.' };
  const expectedWinner =
    value.scoreBianchi > value.scoreNeri
      ? value.hostUid
      : value.scoreNeri > value.scoreBianchi
        ? value.guestUid
        : '';
  if (value.mode === 'solo') {
    if (
      value.roomId || value.guestUid || value.winnerUid || value.round !== 0 ||
      value.hostUid !== value.creatorUid
    ) return { ok: false, error: 'Simulazione solo non coerente.' };
  } else if (
    value.roomId.length < 8 || value.roomId.length > 80 ||
    value.hostUid !== value.creatorUid || !value.guestUid ||
    value.guestUid === value.hostUid || value.round < 1 ||
    value.winnerUid !== expectedWinner
  ) return { ok: false, error: 'Sfida online non coerente.' };
  if (
    value.playerIds.length !== 10 || new Set(value.playerIds).size !== 10 ||
    value.bianchiPlayerIds.length !== 5 || value.neriPlayerIds.length !== 5 ||
    new Set([...value.bianchiPlayerIds, ...value.neriPlayerIds]).size !== 10 ||
    ![...value.bianchiPlayerIds, ...value.neriPlayerIds].every((id) => value.playerIds.includes(id)) ||
    !value.playerIds.includes(value.mvpPlayerId) ||
    maps.some((map) => Object.keys(map).length !== 10 || !Object.keys(map).every((id) => value.playerIds.includes(id))) ||
    value.injuredPlayerIds.some((id) => !value.playerIds.includes(id)) ||
    (value.interactiveDecisions?.length ?? 0) > 4 ||
    (value.interactiveDecisions ?? []).some((item) => typeof item !== 'string' || item.length > 120) ||
    value.scoreBianchi !== sumFor(value.bianchiPlayerIds, value.goalsByPlayer) + sumFor(value.neriPlayerIds, value.ownGoalsByPlayer) ||
    value.scoreNeri !== sumFor(value.neriPlayerIds, value.goalsByPlayer) + sumFor(value.bianchiPlayerIds, value.ownGoalsByPlayer) ||
    value.playerIds.some((id) => value.votesByPlayer[id] < 4 || value.votesByPlayer[id] > 10 || value.fantavotiByPlayer[id] < 0 || value.fantavotiByPlayer[id] > 20)
  ) return { ok: false, error: 'Risultato simulazione non coerente.' };
  return { ok: true, value };
}

export function buildStoredSimulationResult(input: {
  groupId: string;
  creatorUid: string;
  runId: string;
  result: SimulationResult;
  mode?: StoredSimulationMode;
  roomId?: string;
  hostUid?: string;
  guestUid?: string;
  round?: number;
}): Omit<StoredSimulationResult, 'id' | 'createdAtMs'> {
  const { result } = input;
  const lines = result.playerLines;
  const mode = input.mode ?? 'solo';
  const hostUid = input.hostUid ?? input.creatorUid;
  const guestUid = input.guestUid ?? '';
  return normalizeStoredSimulationResult({
    groupId: input.groupId,
    creatorUid: input.creatorUid,
    runId: input.runId,
    mode,
    roomId: input.roomId ?? '',
    hostUid,
    guestUid,
    winnerUid:
      mode === 'online'
        ? result.score.bianchi > result.score.neri
          ? hostUid
          : result.score.neri > result.score.bianchi
            ? guestUid
            : ''
        : '',
    round: input.round ?? 0,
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
    interactiveDecisions: result.interactiveDecisions.map(
      (decision) =>
        `${decision.momentId}:${decision.choiceId}:${decision.playerId ?? ''}:${decision.source ?? (decision.auto ? 'automatic' : 'manual')}`,
    ),
    mvpPlayerId: result.mvp?.playerId ?? '',
    draftBianchiOverall: result.assessments.bianchi.rating,
    draftBianchiChemistry: result.assessments.bianchi.chemistry,
    draftNeriOverall: result.assessments.neri.rating,
    draftNeriChemistry: result.assessments.neri.chemistry,
  });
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
    .filter((player) => isPlayableMember(player))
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


export interface SimulationHeadToHead {
  total: number;
  aWins: number;
  bWins: number;
  draws: number;
}

/** Storico sfide online tra due utenti, dai risultati registrati una volta. */
export function computeSimulationHeadToHead(
  results: readonly StoredSimulationResult[],
  uidA: string,
  uidB: string,
): SimulationHeadToHead {
  const challenges = results.filter(
    (result) =>
      result.mode === 'online' &&
      ((result.hostUid === uidA && result.guestUid === uidB) ||
        (result.hostUid === uidB && result.guestUid === uidA)),
  );
  return {
    total: challenges.length,
    aWins: challenges.filter((result) => result.winnerUid === uidA).length,
    bWins: challenges.filter((result) => result.winnerUid === uidB).length,
    draws: challenges.filter((result) => !result.winnerUid).length,
  };
}
