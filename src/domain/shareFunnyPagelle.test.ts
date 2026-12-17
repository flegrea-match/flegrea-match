import { describe, expect, it } from 'vitest';
import { buildFunnyPagelleModel } from './shareFunnyPagelle';
import type { MatchRecord, Player } from './types';

function match(overrides: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: 'm1',
    groupId: 'brotherhood',
    mode: '5v5',
    isoDate: '2026-12-15',
    dateLabel: 'Martedì 15 dicembre',
    time: '21:00',
    location: 'Innaro',
    createdBy: 'a',
    createdByName: 'Domenico',
    status: 'completed',
    attendance: { in: ['a', 'b', 'c', 'd'], maybe: [], out: [] },
    playedPlayerIds: ['a', 'b', 'c', 'd'],
    guestCount: 0,
    score: { teamA: 1, teamB: 1 },
    goalsByUser: { a: 1, b: 0, c: 0, d: 0 },
    ownGoalsByUser: { a: 0, b: 0, c: 0, d: 1 },
    slotOverrides: { c: 'white-por' },
    savesByUser: { c: 1 },
    finalMatchVotes: { a: 6.5, b: 6, c: 6.5, d: 5.5 },
    ...overrides,
  };
}

const player = (id: string, name: string, extra: Partial<Player> = {}): Player => ({
  id,
  uid: id,
  name,
  nick: name,
  role: 'CEN',
  email: `${id}@example.test`,
  groupId: 'brotherhood',
  jerseyNumber: 10,
  favoriteRoles: ['CEN'],
  avatarUrl: '',
  avatarGradient: 'from-emerald-400 to-teal-600',
  color: 'from-emerald-400 to-teal-600',
  isProfileCompleted: true,
  history: [],
  ...extra,
});

const players = [
  player('a', 'Domenico'),
  player('b', 'Antonio'),
  player('c', 'Portiere', { isFixedGoalkeeper: true, favoriteRoles: ['POR'], role: 'POR' }),
  player('d', 'Ultimo'),
];

describe('pagella ironica condivisibile', () => {
  it('MVP/cucchiaio/bomber automatici, niente portiere/muro automatico, premi votati', () => {
    const model = buildFunnyPagelleModel(match(), players, [
      { voterUid: 'a', choices: { goffo: 'd', gasato: 'b', fantasma: 'd', teatrale: 'b', sfortunato: 'd' } },
      { voterUid: 'b', choices: { goffo: 'd' } },
    ]);
    expect(model?.awards.map((a) => a.key)).toContain('mvp');
    expect(model?.awards.find((a) => a.key === 'bomber')?.name).toBe('Domenico');
    expect(model?.awards.find((a) => a.key === 'flop')?.name).toBe('Ultimo');
    expect(model?.scoreLine).toBe('Bianchi 1 — 1 Neri');
    expect(model?.awards.map((a) => a.key)).toEqual(['mvp', 'flop', 'bomber']);
    expect(model?.awards.some((a) => a.name === 'Portiere')).toBe(false);
    expect(model?.votedAwards.map((a) => [a.key, a.name])).toEqual([
      ['goffo', 'Ultimo'], ['gasato', 'Antonio'], ['fantasma', 'Ultimo'],
      ['teatrale', 'Antonio'], ['sfortunato', 'Ultimo'],
    ]);
    expect(model?.height).toBe(1680);
    expect(model).not.toHaveProperty('shareText');
    const again = buildFunnyPagelleModel(match(), players);
    expect(again?.phrase).toBe(model?.phrase);
  });

  it('null durante pagelle aperte: niente voti segreti', () => {
    expect(buildFunnyPagelleModel(match({ status: 'voting' }), players)).toBeNull();
    expect(buildFunnyPagelleModel(match({ status: 'scheduled' }), players)).toBeNull();
  });
});
