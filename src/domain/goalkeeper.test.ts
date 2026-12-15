import { describe, expect, it } from 'vitest';
import {
  computeGoalkeeperStats,
  getGoalkeeperMatchLine,
  validateGoalkeeperDeclaration,
} from './goalkeeper';
import type { MatchRecord, Player } from './types';

function player(id: string, fixed = false): Player {
  return {
    id,
    uid: id,
    name: id,
    nick: id,
    email: `${id}@example.com`,
    groupId: 'brotherhood',
    jerseyNumber: 1,
    favoriteRoles: fixed ? ['POR'] : ['ATT'],
    role: fixed ? 'POR' : 'ATT',
    avatarUrl: '',
    avatarGradient: 'from-emerald-400 to-teal-600',
    color: 'from-emerald-400 to-teal-600',
    isProfileCompleted: true,
    isFixedGoalkeeper: fixed,
    history: [],
  };
}

function match(partial: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: 'm1',
    groupId: 'brotherhood',
    mode: '5v5',
    isoDate: '2026-12-18',
    dateLabel: 'Venerdì 18 dicembre',
    time: '21:00',
    location: 'Innaro',
    createdBy: 'keeper',
    createdByName: 'keeper',
    status: 'completed',
    attendance: { in: ['keeper', 'other'], maybe: [], out: [] },
    playedPlayerIds: ['keeper', 'other'],
    selectedPlayerIds: ['keeper', 'other'],
    slotOverrides: { keeper: 'white-por', other: 'black-por' },
    guestCount: 0,
    score: { teamA: 2, teamB: 0 },
    resultEntered: true,
    goalsByUser: { keeper: 0, other: 0 },
    savesByUser: { keeper: 6 },
    penaltySavesByUser: { keeper: 1 },
    teamAssignments: { keeper: 'teamA', other: 'teamB' },
    finalMatchVotes: { keeper: 7, other: 6 },
    ...partial,
  };
}

describe('statistiche portieri fissi designati', () => {
  it('5v5: clean sheet, subiti, parate, rigori e badge Muro', () => {
    const keeper = player('keeper', true);
    const other = player('other');
    const stats = computeGoalkeeperStats(keeper, [match()], [keeper, other]);
    expect(stats).toEqual({
      appearancesAsGoalkeeper: 1,
      cleanSheets: 1,
      goalsConceded: 0,
      goalsConcededPerMatch: 0,
      saves: 6,
      penaltySaves: 1,
      muroCount: 1,
    });
    expect(getGoalkeeperMatchLine(match(), keeper, [keeper, other])?.isMuro).toBe(true);
  });

  it('due portieri fissi designati: statistiche separate per ciascuno', () => {
    const keeper = player('keeper', true);
    const otherKeeper = player('other', true);
    const shared = match({
      savesByUser: { keeper: 6, other: 4 },
      penaltySavesByUser: { keeper: 1, other: 0 },
    });
    expect(computeGoalkeeperStats(keeper, [shared], [keeper, otherKeeper])).toMatchObject({
      appearancesAsGoalkeeper: 1,
      cleanSheets: 1,
      goalsConceded: 0,
      saves: 6,
      penaltySaves: 1,
      muroCount: 1,
    });
    expect(computeGoalkeeperStats(otherKeeper, [shared], [keeper, otherKeeper])).toMatchObject({
      appearancesAsGoalkeeper: 1,
      cleanSheets: 0,
      goalsConceded: 2,
      saves: 4,
      penaltySaves: 0,
      muroCount: 0,
    });
  });

  it('portiere occasionale: nessuna statistica e nessun badge Muro', () => {
    const keeper = player('keeper', true);
    const other = player('other');
    expect(computeGoalkeeperStats(other, [match()], [keeper, other])).toBeNull();
    expect(getGoalkeeperMatchLine(match(), other, [keeper, other])).toBeNull();
  });

  it('8v8: gol subiti dagli Esterni e Muro con voto almeno 7.5', () => {
    const keeper = player('keeper', true);
    const other = player('other');
    const eight = match({
      mode: '8v8',
      score: { teamA: 3, teamB: 2 },
      slotOverrides: { keeper: 'brotherhood-por', other: 'brotherhood-att-left' },
      teamAssignments: { keeper: 'teamA', other: 'teamA' },
      savesByUser: { keeper: 9 },
      penaltySavesByUser: { keeper: 0 },
      finalMatchVotes: { keeper: 7.5, other: 7 },
    });
    expect(computeGoalkeeperStats(keeper, [eight], [keeper, other])).toMatchObject({
      appearancesAsGoalkeeper: 1,
      cleanSheets: 0,
      goalsConceded: 2,
      goalsConcededPerMatch: 2,
      saves: 9,
      penaltySaves: 0,
      muroCount: 1,
    });
  });

  it('non conta partite in cui il portiere fisso gioca fuori porta', () => {
    const keeper = player('keeper', true);
    const other = player('other');
    const outfield = match({
      slotOverrides: { keeper: 'white-att', other: 'black-por' },
    });
    expect(computeGoalkeeperStats(keeper, [outfield], [keeper, other])).toMatchObject({
      appearancesAsGoalkeeper: 0,
      cleanSheets: 0,
      saves: 0,
      muroCount: 0,
    });
  });

  it('valida dichiarazione parate/rigori', () => {
    expect(validateGoalkeeperDeclaration(0, 0)).toEqual({
      ok: true,
      saves: 0,
      penaltySaves: 0,
    });
    expect(validateGoalkeeperDeclaration(-1, 0).ok).toBe(false);
    expect(validateGoalkeeperDeclaration(3, 100).ok).toBe(false);
  });
});
