import { describe, expect, it } from 'vitest';
import {
  computeHeadToHead,
  computePlayerInsights,
  getMatchMvps,
} from './playerInsights';
import type { MatchRecord, Player } from './types';

function match(overrides: Partial<MatchRecord>): MatchRecord {
  return {
    id: 'm1',
    groupId: 'brotherhood',
    mode: '5v5',
    isoDate: '2026-12-11',
    dateLabel: 'Giovedì 11 dicembre',
    time: '21:00',
    location: 'Innaro',
    createdBy: 'a',
    createdByName: 'Alfa',
    status: 'completed',
    attendance: { in: ['a', 'b'], maybe: [], out: [] },
    playedPlayerIds: ['a', 'b'],
    guestCount: 0,
    score: { teamA: 3, teamB: 2 },
    goalsByUser: { a: 1, b: 1 },
    finalMatchVotes: { a: 8, b: 8 },
    ...overrides,
  };
}

const player = (id: string, name: string): Player => ({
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
});

describe('MVP partita', () => {
  it('spareggia a parità di voto con i gol', () => {
    expect(getMatchMvps(match({ goalsByUser: { a: 2, b: 1 } }))).toEqual([
      { playerId: 'a', vote: 8, goals: 2 },
    ]);
  });

  it('condivide MVP a parità esatta di voto e gol', () => {
    expect(getMatchMvps(match({})).map((mvp) => mvp.playerId)).toEqual(['a', 'b']);
  });

  it('ignora voti di chi non ha giocato e partite non concluse', () => {
    expect(
      getMatchMvps(match({ finalMatchVotes: { a: 7, b: 7, c: 10 }, goalsByUser: { a: 1, b: 0 } })),
    ).toEqual([{ playerId: 'a', vote: 7, goals: 1 }]);
    expect(getMatchMvps(match({ status: 'voting' }))).toEqual([]);
    expect(getMatchMvps(match({ status: 'voting', votingDeadlineAtMs: 1 })).map((mvp) => mvp.playerId)).toEqual(['a', 'b']);
  });
});

describe('forma, miglior voto e streak', () => {
  it('calcola ultime 5, miglior voto e presenze consecutive fino all’ultima', () => {
    const matches = [
      match({ id: 'm6', isoDate: '2026-12-18', finalMatchVotes: { a: 9, b: 7 }, slotOverrides: { a: 'white-att', b: 'black-att' } }),
      match({ id: 'm5', isoDate: '2026-12-11', score: { teamA: 1, teamB: 1 }, finalMatchVotes: { a: 7.5, b: 7 }, slotOverrides: { a: 'white-att', b: 'black-att' } }),
      match({ id: 'm4', isoDate: '2026-12-04', score: { teamA: 0, teamB: 2 }, finalMatchVotes: { a: 6.5, b: 7 }, slotOverrides: { a: 'white-att', b: 'black-att' } }),
      match({ id: 'm3', isoDate: '2026-11-27', finalMatchVotes: { a: 8.5, b: 7 }, slotOverrides: { a: 'white-att', b: 'black-att' } }),
      match({ id: 'm2', isoDate: '2026-11-20', finalMatchVotes: { a: 7, b: 7 }, goalsByUser: { a: 0, b: 2 }, slotOverrides: { a: 'white-att', b: 'black-att' } }),
      match({ id: 'm1', isoDate: '2026-11-13', finalMatchVotes: { a: 10, b: 7 }, slotOverrides: { a: 'white-att', b: 'black-att' } }),
    ];
    const insights = computePlayerInsights('a', matches, [player('a', 'Alfa'), player('b', 'Beta')]);
    expect(insights.form.map((entry) => entry.result)).toEqual(['V', 'P', 'S', 'V', 'V']);
    expect(insights.form).toHaveLength(5);
    expect(insights.bestVote).toBe(10);
    expect(insights.attendanceStreak).toBe(6);
    expect(insights.mvpCount).toBe(4);
  });

  it('streak zero se assente nell’ultima completata', () => {
    const insights = computePlayerInsights('a', [
      match({ id: 'last', isoDate: '2026-12-18', playedPlayerIds: ['b'], attendance: { in: ['b'], maybe: [], out: ['a'] } }),
      match({ id: 'prev', isoDate: '2026-12-11' }),
    ]);
    expect(insights.attendanceStreak).toBe(0);
    expect(insights.form).toHaveLength(1);
  });
});

describe('confronto diretto', () => {
  it('usa solo slot espliciti per avversari e insieme', () => {
    const stats = computeHeadToHead('a', 'b', [
      match({ id: 'opp-win', score: { teamA: 3, teamB: 1 }, slotOverrides: { a: 'white-att', b: 'black-att' } }),
      match({ id: 'opp-draw', score: { teamA: 2, teamB: 2 }, slotOverrides: { a: 'white-att', b: 'black-att' } }),
      match({ id: 'together', score: { teamA: 4, teamB: 2 }, slotOverrides: { a: 'white-att', b: 'white-es' } }),
      match({ id: 'legacy', slotOverrides: {} }),
      match({ id: 'external', mode: '8v8', slotOverrides: { a: 'brotherhood-att-left', b: 'brotherhood-att-right' } }),
    ]);
    expect(stats.reliableMatches).toBe(3);
    expect(stats.asOpponents).toEqual({ matches: 2, firstWins: 1, draws: 1, secondWins: 0 });
    expect(stats.together).toEqual({ matches: 1, wins: 1, draws: 0, losses: 0 });
    expect(stats.unreliableMatches).toBe(1);
  });
});
