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

  it('segnala interni mancanti ed eccesso; differenza con esterni non blocca', () => {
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
    expect(check.blockers.join(' ')).not.toContain('Neri: dichiarati 1/2');
    expect(check.teams[1]).toMatchObject({
      hasTemporaryGuests: true,
      guestAttributedGoals: 1,
      balanced: true,
    });
  });

  it('con esterni temporanei la somma inferiore è attribuita a loro e non blocca', () => {
    const current = match({
      score: { teamA: 5, teamB: 4 },
      goalsByUser: { a: 2, b: 0, c: 1, d: 0 },
      guestGoalsByGuest: {},
    });
    const check = checkResultGoals(current, current.teamAssignments!);
    expect(check.missingGuestIds).toEqual(['guest-1', 'guest-2']);
    expect(check.teams).toEqual([
      expect.objectContaining({ declared: 2, expected: 5, guestAttributedGoals: 3, balanced: true }),
      expect.objectContaining({ declared: 1, expected: 4, guestAttributedGoals: 3, balanced: true }),
    ]);
    expect(check.blockers).toEqual([]);
    expect(check.readyToOpenVoting).toBe(true);
  });

  it('senza esterni la somma deve quadrare esattamente', () => {
    const current = match({
      guestCount: 0,
      guestSlotOverrides: {},
      guestGoalsByGuest: {},
      score: { teamA: 3, teamB: 2 },
      goalsByUser: { a: 2, b: 0, c: 1, d: 0 },
      teamAssignments: { a: 'teamA', b: 'teamA', c: 'teamB', d: 'teamB' },
    });
    const check = checkResultGoals(current, current.teamAssignments!);
    expect(check.readyToOpenVoting).toBe(false);
    expect(check.blockers.join(' ')).toContain('Bianchi: dichiarati 2/3');
    expect(check.blockers.join(' ')).toContain('Neri: dichiarati 1/2');
  });

  it('esterno in una sola squadra non copre la differenza dell’altra', () => {
    const current = match({
      guestCount: 1,
      guestSlotOverrides: { 'guest-1': 'white-es' },
      guestGoalsByGuest: {},
      score: { teamA: 3, teamB: 2 },
      goalsByUser: { a: 2, b: 0, c: 1, d: 0 },
      teamAssignments: { a: 'teamA', b: 'teamA', c: 'teamB', d: 'teamB', 'guest-1': 'teamA' },
    });
    const check = checkResultGoals(current, current.teamAssignments!);
    expect(check.teams[0]).toMatchObject({ guestAttributedGoals: 1, balanced: true });
    expect(check.teams[1]).toMatchObject({ guestAttributedGoals: 0, balanced: false });
    expect(check.readyToOpenVoting).toBe(false);
    expect(check.blockers.join(' ')).toContain('Neri: dichiarati 1/2');
  });

  it('con esterni un eccesso resta bloccante', () => {
    const current = match({
      score: { teamA: 2, teamB: 2 },
      goalsByUser: { a: 3, b: 0, c: 1, d: 0 },
      guestGoalsByGuest: { 'guest-1': 0, 'guest-2': 0 },
    });
    const check = checkResultGoals(current, current.teamAssignments!);
    expect(check.readyToOpenVoting).toBe(false);
    expect(check.teams[0]).toMatchObject({ difference: -1, guestAttributedGoals: 0, balanced: false });
    expect(check.blockers.join(' ')).toContain('eccesso di 1');
  });

  it('autogol conta agli avversari e il resto può restare agli esterni', () => {
    const current = match({
      score: { teamA: 3, teamB: 3 },
      goalsByUser: { a: 1, b: 0, c: 1, d: 0 },
      ownGoalsByUser: { a: 0, b: 1, c: 0, d: 0 },
      guestGoalsByGuest: {},
    });
    const check = checkResultGoals(current, current.teamAssignments!);
    expect(check.teams).toEqual([
      expect.objectContaining({ declared: 1, guestAttributedGoals: 2 }),
      expect.objectContaining({ declared: 2, guestAttributedGoals: 1 }),
    ]);
    expect(check.readyToOpenVoting).toBe(true);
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


describe('dichiarazioni gol: scadenza 12 ore', () => {
  const enteredAt = 1_000_000;
  const deadline = enteredAt + 12 * 60 * 60 * 1000;

  it('prima delle 12 ore le dichiarazioni mancanti bloccano', () => {
    const current = match({
      guestCount: 0,
      guestGoalsByGuest: {},
      score: { teamA: 2, teamB: 1 },
      goalsByUser: { a: 2, c: 1 },
      goalDeclarationPlayerIds: ['a', 'c'],
      resultEnteredAtMs: enteredAt,
      teamAssignments: { a: 'teamA', b: 'teamA', c: 'teamB', d: 'teamB' },
    });
    const check = checkResultGoals(current, current.teamAssignments!, undefined, deadline - 1);
    expect(check.declarationDeadlineAtMs).toBe(deadline);
    expect(check.declarationsExpired).toBe(false);
    expect(check.missingPlayerIds).toEqual(['b', 'd']);
    expect(check.readyToOpenVoting).toBe(false);
  });

  it('dopo 12 ore mancanti = 0 automatico e differenza positiva non blocca', () => {
    const current = match({
      guestCount: 0,
      guestGoalsByGuest: {},
      score: { teamA: 3, teamB: 2 },
      goalsByUser: { a: 2, c: 1 },
      goalDeclarationPlayerIds: ['a', 'c'],
      resultEnteredAtMs: enteredAt,
      teamAssignments: { a: 'teamA', b: 'teamA', c: 'teamB', d: 'teamB' },
    });
    const check = checkResultGoals(current, current.teamAssignments!, undefined, deadline);
    expect(check.declarationsExpired).toBe(true);
    expect(check.missingPlayerIds).toEqual([]);
    expect(check.missingExplicitPlayerIds).toEqual(['b', 'd']);
    expect(check.autoZeroPlayerIds).toEqual(['b', 'd']);
    expect(check.teams.map((team) => team.autoZeroAttributedGoals)).toEqual([1, 1]);
    expect(check.readyToOpenVoting).toBe(true);
  });

  it('dopo 12 ore un eccesso resta bloccante', () => {
    const current = match({
      guestCount: 0,
      guestGoalsByGuest: {},
      score: { teamA: 1, teamB: 1 },
      goalsByUser: { a: 2, c: 1 },
      goalDeclarationPlayerIds: ['a', 'c'],
      resultEnteredAtMs: enteredAt,
      teamAssignments: { a: 'teamA', b: 'teamA', c: 'teamB', d: 'teamB' },
    });
    const check = checkResultGoals(current, current.teamAssignments!, undefined, deadline + 1);
    expect(check.autoZeroPlayerIds).toEqual(['b', 'd']);
    expect(check.readyToOpenVoting).toBe(false);
    expect(check.blockers.join(' ')).toContain('eccesso di 1');
  });

  it('legacy senza resultEnteredAt non scade da solo', () => {
    const current = match({
      guestCount: 0,
      guestGoalsByGuest: {},
      goalsByUser: { a: 2, c: 1 },
      resultEnteredAtMs: undefined,
      teamAssignments: { a: 'teamA', b: 'teamA', c: 'teamB', d: 'teamB' },
    });
    const check = checkResultGoals(current, current.teamAssignments!, undefined, deadline + 999999);
    expect(check.declarationDeadlineAtMs).toBeUndefined();
    expect(check.declarationsExpired).toBe(false);
    expect(check.missingPlayerIds).toEqual(['b', 'd']);
  });
});
