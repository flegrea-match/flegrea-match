import { describe, expect, it } from 'vitest';
import { simulateMatch, SIMULATION_SLOTS, type DraftPick, type SimulatorPlayer } from './matchSimulator.js';
import {
  buildStoredSimulationResult,
  computeSimulationPlayerStats,
  rankSimulationPlayers,
  simulationResultDocumentId,
  type StoredSimulationResult,
} from './simulationStats.js';
import type { Player, Role } from './types.js';

function simulatorPlayer(id: string, role: Role): SimulatorPlayer {
  return {
    id,
    name: id,
    role,
    favoriteRoles: [role],
    isFixedGoalkeeper: role === 'POR',
    overall: 72,
    provisional: false,
    stats: { VEL: 72, TIR: 72, PAS: 72, DRI: 72, DIF: 72, FIS: 72, TUF: 72, PRE: 72, RIN: 72, RIF: 72, POS: 72 },
  };
}

function player(id: string): Player {
  return {
    id,
    uid: id,
    name: id,
    nick: id,
    email: `${id}@example.com`,
    groupId: 'brotherhood',
    jerseyNumber: 1,
    favoriteRoles: ['CEN'],
    role: 'CEN',
    avatarUrl: '',
    avatarGradient: '',
    color: '',
    isProfileCompleted: true,
    history: [],
  };
}

const roles: Role[] = ['POR', 'DIF', 'CEN', 'EST', 'ATT', 'POR', 'DIF', 'CEN', 'EST', 'ATT'];
const pool = roles.map((role, index) => simulatorPlayer(`p${index + 1}`, role));
const picks = (ids: string[]): DraftPick[] =>
  SIMULATION_SLOTS.map((slot, index) => ({ slot, playerId: ids[index] }));

function stored(seed: number, runId: string, createdAtMs: number): StoredSimulationResult {
  const result = simulateMatch({
    bianchi: picks(['p1', 'p2', 'p3', 'p4', 'p5']),
    neri: picks(['p6', 'p7', 'p8', 'p9', 'p10']),
    players: pool,
    seed,
  });
  return {
    id: simulationResultDocumentId('p1', runId),
    createdAtMs,
    ...buildStoredSimulationResult({
      groupId: 'brotherhood',
      creatorUid: 'p1',
      runId,
      result,
    }),
  };
}

describe('Classifica Simulatore separata', () => {
  it('costruisce documento aggregabile con squadre, draft, voti e fantavoti', () => {
    const doc = stored(42, 'run-1', 1000);
    expect(doc.id).toBe('p1_run-1');
    expect(doc.playerIds).toHaveLength(10);
    expect(doc.bianchiPlayerIds).toHaveLength(5);
    expect(doc.neriPlayerIds).toHaveLength(5);
    expect(Object.keys(doc.votesByPlayer)).toHaveLength(10);
    expect(Object.keys(doc.fantavotiByPlayer)).toHaveLength(10);
    expect(doc.playerIds).toContain(doc.mvpPlayerId);
    expect(doc.draftBianchiChemistry).toBe(15);
  });

  it('aggrega solo voto/fantavoto/gol/presenze simulate, senza vittorie', () => {
    const results = [stored(42, 'run-1', 1000), stored(43, 'run-2', 2000)];
    const stats = computeSimulationPlayerStats('p5', results);
    expect(stats.presenze).toBe(2);
    expect(stats.history).toHaveLength(2);
    expect(stats.history[0].resultId).toBe('p1_run-2');
    expect(stats.mediaVoto).toBeGreaterThanOrEqual(4);
    expect(stats.mediaFantavoto).toBeGreaterThan(0);
    expect(stats).not.toHaveProperty('vittorie');
    const ranked = rankSimulationPlayers(pool.map((entry) => player(entry.id)), results, 'mediaFantavoto');
    expect(ranked).toHaveLength(10);
    expect(ranked[0].stats.mediaFantavoto).toBeGreaterThanOrEqual(ranked[1].stats.mediaFantavoto);
  });
});
