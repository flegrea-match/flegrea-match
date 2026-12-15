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
        score: { teamA: 3, teamB: 2 },
      },
    });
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
