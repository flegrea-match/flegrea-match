import { describe, expect, it } from 'vitest';
import {
  checkResultGoals,
  deriveTeamAssignments,
  validateOwnGoalCount,
  validateOwnGoals,
} from './resultGoals';
import type { MatchRecord, Player } from './types';

function player(id: string, role: Player['role'] = 'CEN'): Player {
  return {
    id,
    uid: id,
    name: id.toUpperCase(),
    nick: id,
    email: `${id}@example.com`,
    groupId: 'brotherhood',
    jerseyNumber: 1,
    favoriteRoles: [role],
    role,
    color: '',
    avatarUrl: '',
    avatarGradient: '',
    isProfileCompleted: true,
    history: [],
  };
}

function match(patch: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: 'm1',
    groupId: 'brotherhood',
    mode: '5v5',
    isoDate: '2026-12-15',
    dateLabel: 'Martedì 15 dicembre',
    time: '21:00',
    location: 'Innaro',
    createdBy: 'a',
    createdByName: 'A',
    status: 'scheduled',
    attendance: { in: ['a', 'b', 'c', 'd'], maybe: [], out: [] },
    selectedPlayerIds: ['a', 'b', 'c', 'd'],
    playedPlayerIds: ['a', 'b', 'c', 'd'],
    slotOverrides: {
      a: 'white-att',
      b: 'white-dc',
      c: 'black-att',
      d: 'black-dc',
    },
    guestSlotOverrides: { 'guest-1': 'white-es', 'guest-2': 'black-es' },
    guestCount: 2,
    score: { teamA: 3, teamB: 2 },
    resultEntered: true,
    goalsByUser: { a: 2, b: 0, c: 1, d: 0 },
    ownGoalsByUser: { a: 0, b: 0, c: 0, d: 0 },
    guestGoalsByGuest: { 'guest-1': 1, 'guest-2': 1 },
    teamAssignments: {
      a: 'teamA',
      b: 'teamA',
      c: 'teamB',
      d: 'teamB',
      'guest-1': 'teamA',
      'guest-2': 'teamB',
    },
    finalMatchVotes: {},
    ...patch,
  };
}

describe('resultGoals', () => {
  it('deriva Bianchi/Neri dagli slot ed esterni temporanei', () => {
    const assignments = deriveTeamAssignments(match(), [
      player('a', 'ATT'),
      player('b', 'DIF'),
      player('c', 'ATT'),
      player('d', 'DIF'),
    ]);
    expect(assignments).toMatchObject({
      a: 'teamA',
      b: 'teamA',
      c: 'teamB',
      d: 'teamB',
      'guest-1': 'teamA',
      'guest-2': 'teamB',
    });
  });

  it('pronto ad aprire pagelle solo con dichiarazioni complete e somme esatte', () => {
    const current = match();
    const check = checkResultGoals(current, current.teamAssignments!);
    expect(check.readyToOpenVoting).toBe(true);
    expect(check.teams).toEqual([
      expect.objectContaining({ label: 'Bianchi', declared: 3, expected: 3 }),
      expect.objectContaining({ label: 'Neri', declared: 2, expected: 2 }),
    ]);
  });

  it('segnala mancanti, mancano gol ed eccesso per squadra', () => {
    const current = match({
      goalsByUser: { a: 4, c: 1 },
      guestGoalsByGuest: { 'guest-2': 0 },
    });
    const check = checkResultGoals(current, current.teamAssignments!, (id) =>
      id.toUpperCase(),
    );
    expect(check.readyToOpenVoting).toBe(false);
    expect(check.missingPlayerIds).toEqual(['b', 'd']);
    expect(check.missingGuestIds).toEqual(['guest-1']);
    expect(check.blockers.join(' ')).toContain('Mancano i gol di: B, D');
    expect(check.blockers.join(' ')).toContain('Bianchi: dichiarati 4/3');
    expect(check.blockers.join(' ')).toContain('Neri: dichiarati 1/2');
  });

  it('risultato mancante blocca anche con 0-0', () => {
    const current = match({
      resultEntered: false,
      score: { teamA: 0, teamB: 0 },
      goalsByUser: {},
      guestGoalsByGuest: {},
    });
    const check = checkResultGoals(current, current.teamAssignments!);
    expect(check.readyToOpenVoting).toBe(false);
    expect(check.blockers[0]).toContain('Risultato non ancora inserito');
  });

  it('8v8 autogol Brotherhood conta per Esterni e non rompe somma Brotherhood', () => {
    const current = match({
      mode: '8v8',
      guestCount: 0,
      guestSlotOverrides: {},
      guestGoalsByGuest: {},
      score: { teamA: 2, teamB: 5 },
      goalsByUser: { a: 1, b: 1, c: 0, d: 0 },
      ownGoalsByUser: { a: 1, b: 0, c: 0, d: 0 },
      teamAssignments: { a: 'teamA', b: 'teamA', c: 'teamA', d: 'teamA' },
    });
    const check = checkResultGoals(current, current.teamAssignments!);
    expect(check.teams).toHaveLength(1);
    expect(check.teams[0]).toMatchObject({ label: 'Brotherhood', declared: 2 });
    expect(check.readyToOpenVoting).toBe(true);
  });

  it('5v5 autogol conta per la squadra avversaria nelle somme', () => {
    const current = match({
      goalsByUser: { a: 2, b: 0, c: 0, d: 0 },
      ownGoalsByUser: { a: 0, b: 1, c: 0, d: 0 },
    });
    const check = checkResultGoals(current, current.teamAssignments!);
    expect(check.teams).toEqual([
      expect.objectContaining({ label: 'Bianchi', declared: 3, expected: 3 }),
      expect.objectContaining({ label: 'Neri', declared: 2, expected: 2 }),
    ]);
    expect(check.readyToOpenVoting).toBe(true);

    const guestOwnGoal = match({
      goalsByUser: { a: 2, b: 0, c: 1, d: 0 },
      guestGoalsByGuest: { 'guest-1': 1, 'guest-2': 0 },
      guestOwnGoalsByGuest: { 'guest-1': 1, 'guest-2': 0 },
    });
    expect(checkResultGoals(guestOwnGoal, guestOwnGoal.teamAssignments!).readyToOpenVoting).toBe(true);
  });

  it('valida gol propri entro il punteggio squadra', () => {
    expect(validateOwnGoals(0, 0)).toEqual({ ok: true, value: 0 });
    expect(validateOwnGoals(3, 2).ok).toBe(false);
    expect(validateOwnGoals(-1, 2).ok).toBe(false);
    expect(validateOwnGoals(1.5, 2).ok).toBe(false);
    expect(validateOwnGoalCount(2, 2)).toEqual({ ok: true, value: 2 });
    expect(validateOwnGoalCount(3, 2).ok).toBe(false);
  });
});
