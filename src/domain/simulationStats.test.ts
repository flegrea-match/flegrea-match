import firestoreRules from '../../firestore.rules?raw';
import { describe, expect, it } from 'vitest';
import { simulateMatch, SIMULATION_SLOTS, type DraftPick, type SimulatorPlayer } from './matchSimulator.js';
import {
  buildStoredSimulationResult,
  computeSimulationPlayerStats,
  rankSimulationPlayers,
  simulationResultDocumentId,
  SIMULATION_RESULT_FIELDS,
  validateStoredSimulationResultPayload,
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
    const doc = stored(42, 'run-0001', 1000);
    expect(doc.id).toBe('p1_run-0001');
    expect(doc.playerIds).toHaveLength(10);
    expect(doc.bianchiPlayerIds).toHaveLength(5);
    expect(doc.neriPlayerIds).toHaveLength(5);
    expect(Object.keys(doc.votesByPlayer)).toHaveLength(10);
    expect(Object.keys(doc.fantavotiByPlayer)).toHaveLength(10);
    expect(doc.playerIds).toContain(doc.mvpPlayerId);
    expect(doc.draftBianchiChemistry).toBe(15);
    expect(doc.interactiveDecisions).toHaveLength(4);
    expect(doc.interactiveDecisions?.every((decision) => decision.split(':').length === 4)).toBe(true);
  });

  it('aggrega solo voto/fantavoto/gol/presenze simulate, senza vittorie', () => {
    const results = [stored(42, 'run-0001', 1000), stored(43, 'run-0002', 2000)];
    const stats = computeSimulationPlayerStats('p5', results);
    expect(stats.presenze).toBe(2);
    expect(stats.history).toHaveLength(2);
    expect(stats.history[0].resultId).toBe('p1_run-0002');
    expect(stats.mediaVoto).toBeGreaterThanOrEqual(4);
    expect(stats.mediaFantavoto).toBeGreaterThan(0);
    expect(stats).not.toHaveProperty('vittorie');
    const ranked = rankSimulationPlayers(pool.map((entry) => player(entry.id)), results, 'mediaFantavoto');
    expect(ranked).toHaveLength(10);
    expect(ranked[0].stats.mediaFantavoto).toBeGreaterThanOrEqual(ranked[1].stats.mediaFantavoto);
  });

  it('normalizza payload nei tipi accettati da repository e regole', () => {
    const doc = stored(Date.now(), '123e4567-e89b-12d3-a456-426614174000', 3000);
    const { id: _id, createdAtMs: _createdAtMs, ...payload } = doc;
    const validated = validateStoredSimulationResultPayload({
      ...payload,
      draftBianchiOverall: 72.4,
      draftNeriChemistry: 12.6,
    });
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    expect(Number.isInteger(validated.value.seed)).toBe(true);
    expect(validated.value.seed).toBeGreaterThanOrEqual(0);
    expect(validated.value.seed).toBeLessThan(2147483647);
    expect(validated.value.draftBianchiOverall).toBe(72);
    expect(validated.value.draftNeriChemistry).toBe(13);
    expect(Object.keys(validated.value).sort()).toEqual([...SIMULATION_RESULT_FIELDS].sort());
    expect(Object.values(validated.value.goalsByPlayer).every(Number.isInteger)).toBe(true);
    expect(Object.values(validated.value.votesByPlayer).every((value) => value >= 4 && value <= 10)).toBe(true);
  });

  it('regole simulationResults: campi payload + createdAt server, validazione leggera', () => {
    const rules = firestoreRules;
    const block = rules.slice(rules.indexOf('match /simulationResults/{resultId}'));
    const simulationBlock = block.slice(0, block.indexOf('// Sondaggi:'));
    for (const field of SIMULATION_RESULT_FIELDS) {
      expect(simulationBlock).toContain(`'${field}'`);
    }
    expect(simulationBlock).toContain("'createdAt'");
    expect(simulationBlock).toContain('data.createdAt == request.time');
    expect(simulationBlock).not.toContain('map.keys().hasOnly');
    expect(simulationBlock).not.toContain('map.keys().hasAll');
    expect(simulationBlock).not.toContain('.toSet()');
  });
});


describe('reset statistiche simulatore', () => {
  it('classifica torna a zero senza risultati e regole consentono delete solo admin', () => {
    const players = Array.from({ length: 10 }, (_, index) => player(`p${index + 1}`));
    const ranked = rankSimulationPlayers(players, [], 'mediaFantavoto');
    expect(ranked.every((entry) => entry.stats.presenze === 0)).toBe(true);
    expect(ranked.every((entry) => entry.stats.mediaFantavoto === 0)).toBe(true);
    const simulationResultsRules = firestoreRules.slice(
      firestoreRules.indexOf('match /simulationResults/{resultId}'),
      firestoreRules.indexOf('// Stanze online Simulatore'),
    );
    expect(simulationResultsRules).toContain('allow update, delete: if isAdmin();');
    expect(simulationResultsRules).not.toContain('allow delete: if isActive()');
  });
});
