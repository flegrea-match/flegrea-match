import { describe, expect, it } from 'vitest';
import {
  canAdminChangeMatchFormat,
  validateAdminMatchCorrection,
  validateAdminProfilePatch,
} from './admin';

describe('validazioni Admin', () => {
  it('valida modifica profilo membro', () => {
    expect(
      validateAdminProfilePatch({ name: '  Mario   Rossi ', jerseyNumber: 9, favoriteRoles: ['ATT', 'ATT'] }),
    ).toEqual({ ok: true, value: { name: 'Mario Rossi', jerseyNumber: 9, favoriteRoles: ['ATT'] } });
    expect(
      validateAdminProfilePatch({ name: '', jerseyNumber: 100, favoriteRoles: [] }).ok,
    ).toBe(false);
  });

  it('corregge presenze/giocanti/gol rispettando capienza', () => {
    const result = validateAdminMatchCorrection(
      { mode: '5v5', guestCount: 2 },
      {
        attendanceIn: ['a', 'b', 'c', 'a'],
        playedPlayerIds: ['a', 'b'],
        goalsByUser: { a: 2, b: 1, c: 9 },
        score: { teamA: 3, teamB: 2 },
      },
    );
    expect(result).toEqual({
      ok: true,
      value: {
        attendanceIn: ['a', 'b', 'c'],
        selectedPlayerIds: ['a', 'b', 'c'],
        playedPlayerIds: ['a', 'b'],
        goalsByUser: { a: 2, b: 1 },
        ownGoalsByUser: { a: 0, b: 0 },
        guestGoalsByGuest: { 'guest-1': 0, 'guest-2': 0 },
        guestOwnGoalsByGuest: { 'guest-1': 0, 'guest-2': 0 },
        savesByUser: {},
        penaltySavesByUser: {},
        teamAssignments: { a: 'teamA', b: 'teamA', 'guest-1': 'teamA', 'guest-2': 'teamA' },
        score: { teamA: 3, teamB: 2 },
      },
    });
    expect(
      validateAdminMatchCorrection(
        { mode: '5v5', guestCount: 2 },
        {
          attendanceIn: ['a', 'b'],
          playedPlayerIds: ['a', 'b'],
          goalsByUser: { a: 2, b: 0 },
          guestGoalsByGuest: { 'guest-1': 0, 'guest-2': 1 },
          teamAssignments: { a: 'teamA', b: 'teamB', 'guest-1': 'teamA', 'guest-2': 'teamB' },
          score: { teamA: 3, teamB: 2 },
        },
      ).ok,
    ).toBe(true); // Bianchi 2/3: 1 gol resta attribuito all'esterno
    expect(
      validateAdminMatchCorrection(
        { mode: '5v5', guestCount: 2 },
        {
          attendanceIn: ['a', 'b'],
          playedPlayerIds: ['a', 'b'],
          goalsByUser: { a: 2, b: 1 },
          guestGoalsByGuest: { 'guest-1': 1, 'guest-2': 1 },
          teamAssignments: { a: 'teamA', b: 'teamB', 'guest-1': 'teamA', 'guest-2': 'teamB' },
          score: { teamA: 3, teamB: 2 },
        },
      ).ok,
    ).toBe(true);
    expect(
      validateAdminMatchCorrection(
        { mode: '5v5', guestCount: 0 },
        {
          attendanceIn: ['a', 'b'],
          playedPlayerIds: ['a', 'b'],
          goalsByUser: { a: 0, b: 0 },
          savesByUser: { a: 4, b: 2 },
          penaltySavesByUser: { a: 1, b: 0 },
          score: { teamA: 0, teamB: 0 },
        },
      ),
    ).toMatchObject({
      ok: true,
      value: {
        savesByUser: { a: 4, b: 2 },
        penaltySavesByUser: { a: 1, b: 0 },
      },
    });

    // Eccesso con esterni: sempre errore.
    expect(
      validateAdminMatchCorrection(
        { mode: '5v5', guestCount: 1 },
        {
          attendanceIn: ['a', 'b'],
          playedPlayerIds: ['a', 'b'],
          goalsByUser: { a: 3, b: 0 },
          guestGoalsByGuest: { 'guest-1': 0 },
          teamAssignments: { a: 'teamA', b: 'teamB', 'guest-1': 'teamA' },
          score: { teamA: 2, teamB: 0 },
        },
      ).ok,
    ).toBe(false);
    // Esterno solo Bianchi: Neri senza esterni deve quadrare.
    expect(
      validateAdminMatchCorrection(
        { mode: '5v5', guestCount: 1 },
        {
          attendanceIn: ['a', 'b'],
          playedPlayerIds: ['a', 'b'],
          goalsByUser: { a: 1, b: 0 },
          guestGoalsByGuest: { 'guest-1': 0 },
          teamAssignments: { a: 'teamA', b: 'teamB', 'guest-1': 'teamA' },
          score: { teamA: 2, teamB: 1 },
        },
      ).ok,
    ).toBe(false);
    // Tutti interni: somma inferiore non salvabile.
    expect(
      validateAdminMatchCorrection(
        { mode: '5v5', guestCount: 0 },
        {
          attendanceIn: ['a', 'b'],
          playedPlayerIds: ['a', 'b'],
          goalsByUser: { a: 1, b: 1 },
          teamAssignments: { a: 'teamA', b: 'teamB' },
          score: { teamA: 2, teamB: 1 },
        },
      ).ok,
    ).toBe(false);
    // Autogol Bianchi conta per i Neri: 2-1 quadra, 2-0 no.
    expect(
      validateAdminMatchCorrection(
        { mode: '5v5', guestCount: 0 },
        {
          attendanceIn: ['a', 'b'],
          playedPlayerIds: ['a', 'b'],
          goalsByUser: { a: 1, b: 1 },
          ownGoalsByUser: { a: 0, b: 1 },
          teamAssignments: { a: 'teamA', b: 'teamA' },
          score: { teamA: 2, teamB: 1 },
        },
      ).ok,
    ).toBe(true);
    expect(
      validateAdminMatchCorrection(
        { mode: '5v5', guestCount: 0 },
        {
          attendanceIn: ['a', 'b'],
          playedPlayerIds: ['a', 'b'],
          goalsByUser: { a: 1, b: 1 },
          ownGoalsByUser: { a: 0, b: 1 },
          teamAssignments: { a: 'teamA', b: 'teamA' },
          score: { teamA: 2, teamB: 0 },
        },
      ).ok,
    ).toBe(false);
    // 8v8: autogol Brotherhood va agli Esterni, somma Brotherhood intatta.
    expect(
      validateAdminMatchCorrection(
        { mode: '8v8', guestCount: 0 },
        {
          attendanceIn: ['a', 'b'],
          playedPlayerIds: ['a', 'b'],
          goalsByUser: { a: 2, b: 0 },
          ownGoalsByUser: { a: 1, b: 0 },
          teamAssignments: { a: 'teamA', b: 'teamA' },
          score: { teamA: 2, teamB: 1 },
        },
      ).ok,
    ).toBe(true);
    expect(
      validateAdminMatchCorrection(
        { mode: '8v8', guestCount: 0 },
        {
          attendanceIn: ['a'],
          playedPlayerIds: ['b'],
          goalsByUser: {},
          score: { teamA: 0, teamB: 0 },
        },
      ).ok,
    ).toBe(false);
  });

  it('cambio formato solo su partita programmata non terminata', () => {
    expect(canAdminChangeMatchFormat({ status: 'scheduled' }, false)).toBe(true);
    expect(canAdminChangeMatchFormat({ status: 'scheduled' }, true)).toBe(false);
    expect(canAdminChangeMatchFormat({ status: 'voting' }, true)).toBe(false);
    expect(canAdminChangeMatchFormat({ status: 'completed' }, true)).toBe(false);
  });
});
