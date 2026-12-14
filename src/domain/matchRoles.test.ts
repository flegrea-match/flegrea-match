import { describe, expect, it } from 'vitest';
import {
  assignFormationPlayers,
  canEditOwnPitchRole,
  getEffectiveMatchRole,
  nextRoleOverrides,
  sortPlayersByMatchRole,
} from './matchRoles';
import type { MatchRecord, Player, Role } from './types';

function player(id: string, name: string, favoriteRoles: Role[]): Player {
  return {
    id,
    uid: id,
    name,
    nick: name,
    email: `${id}@example.com`,
    groupId: 'brotherhood',
    jerseyNumber: 4,
    favoriteRoles,
    role: favoriteRoles[0] ?? 'CEN',
    avatarUrl: '',
    avatarGradient: 'from-emerald-400 to-teal-600',
    color: 'from-emerald-400 to-teal-600',
    isProfileCompleted: true,
    history: [],
  };
}

const match: MatchRecord = {
  id: 'match-1',
  groupId: 'brotherhood',
  mode: '5v5',
  isoDate: '2026-12-18',
  dateLabel: 'Giovedì 18 dicembre',
  time: '21:00',
  location: 'Innaro',
  createdBy: 'domenico',
  createdByName: 'Domenico',
  status: 'scheduled',
  attendance: { in: ['domenico', 'andrea', 'marco'], maybe: [], out: [] },
  selectedPlayerIds: ['domenico', 'andrea', 'marco'],
  guestCount: 0,
  score: { teamA: 0, teamB: 0 },
  goalsByUser: {},
  finalMatchVotes: {},
};

describe('ruolo tattico nella singola partita', () => {
  it('senza override usa il primo ruolo favorito del profilo', () => {
    const domenico = player('domenico', 'Domenico', ['EST', 'CEN', 'ATT']);
    expect(getEffectiveMatchRole(match, domenico)).toBe('EST');
    expect(getEffectiveMatchRole({}, domenico)).toBe('EST');
  });

  it('override partita vince sul profilo e ignora valori non validi', () => {
    const domenico = player('domenico', 'Domenico', ['EST', 'CEN']);
    expect(
      getEffectiveMatchRole({ roleOverrides: { domenico: 'ATT' } }, domenico),
    ).toBe('ATT');
    expect(
      getEffectiveMatchRole(
        { roleOverrides: { domenico: 'XYZ' as Role } },
        domenico,
      ),
    ).toBe('EST');
  });

  it('ordina la formazione per ruolo effettivo, non solo favorito', () => {
    const domenico = player('domenico', 'Domenico', ['ATT']);
    const andrea = player('andrea', 'Andrea', ['CEN']);
    const marco = player('marco', 'Marco', ['DIF']);
    const withOverride = {
      ...match,
      roleOverrides: { domenico: 'POR' as Role },
    };

    expect(
      sortPlayersByMatchRole(withOverride, [domenico, andrea, marco]).map((p) => p.id),
    ).toEqual(['domenico', 'marco', 'andrea']);
  });

  it('assegna slot lavagna con ruolo effettivo da mostrare nel badge', () => {
    const domenico = player('domenico', 'Domenico', ['EST']);
    const andrea = player('andrea', 'Andrea', ['ATT']);
    const slots = assignFormationPlayers(
      { roleOverrides: { domenico: 'CEN', andrea: 'POR' } },
      [domenico, andrea],
      ['POR', 'DC', 'ES', 'ED', 'ATT'],
    );

    expect(slots).toEqual([
      { player: andrea, slotRole: 'POR', effectiveRole: 'POR' },
      { player: domenico, slotRole: 'DC', effectiveRole: 'CEN' },
    ]);
  });

  it('rende modificabile dal campo solo il proprio gettone da convocato', () => {
    expect(canEditOwnPitchRole(match, match.selectedPlayerIds!, 'domenico', 'domenico')).toBe(true);
    expect(canEditOwnPitchRole(match, match.selectedPlayerIds!, 'andrea', 'domenico')).toBe(false);
    expect(canEditOwnPitchRole(match, ['andrea', 'marco'], 'domenico', 'domenico')).toBe(false);
    expect(
      canEditOwnPitchRole(
        { status: 'voting' },
        match.selectedPlayerIds!,
        'domenico',
        'domenico',
      ),
    ).toBe(false);
    expect(canEditOwnPitchRole(match, match.selectedPlayerIds!, 'domenico', null)).toBe(false);
  });

  it('aggiorna solo la propria chiave preservando gli override altrui', () => {
    expect(nextRoleOverrides({ andrea: 'POR' }, 'domenico', 'ATT')).toEqual({
      andrea: 'POR',
      domenico: 'ATT',
    });
    expect(nextRoleOverrides(undefined, 'domenico', 'DIF')).toEqual({
      domenico: 'DIF',
    });
  });
});
