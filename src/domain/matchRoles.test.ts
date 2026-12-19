import { describe, expect, it } from 'vitest';
import firestoreRules from '../../firestore.rules?raw';
import {
  EIGHT_FORMATIONS,
  FIVE_FORMATIONS,
  assignFormationPlayers,
  assignPitchSlots,
  canMoveToPitchSlot,
  getEffectiveMatchRole,
  getPitchSlots,
  nextRoleOverrides,
  guestIdForIndex,
  isPitchSlotExplicitlyOccupied,
  nextGuestSlotOverrides,
  nextSlotOverrides,
  pruneGuestSlotOverrides,
  remapSlotOverridesForFormationChange,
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

  it('aggiorna solo la propria chiave preservando gli override altrui', () => {
    expect(nextRoleOverrides({ andrea: 'POR' }, 'domenico', 'ATT')).toEqual({
      andrea: 'POR',
      domenico: 'ATT',
    });
    expect(nextRoleOverrides(undefined, 'domenico', 'DIF')).toEqual({
      domenico: 'DIF',
    });
  });

  it('definisce 10 slot stabili 5v5 e 8 slot 8v8', () => {
    expect(getPitchSlots('5v5').map((slot) => slot.id)).toEqual([
      'white-por', 'white-dc', 'white-es', 'white-ed', 'white-att',
      'black-por', 'black-dc', 'black-es', 'black-ed', 'black-att',
    ]);
    expect(getPitchSlots('8v8')).toHaveLength(8);
    expect(getPitchSlots('8v8').map((slot) => slot.label)).toEqual([
      'POR', 'TS', 'DC', 'TD', 'CEN', 'CEN', 'ATT', 'ATT',
    ]);
  });

  it('sposta esplicitamente nei Neri e deriva ruolo dallo slot', () => {
    const domenico = player('domenico', 'Domenico', ['EST']);
    const moved = { ...match, slotOverrides: { domenico: 'black-att' } };
    const assignments = assignPitchSlots(moved, [domenico]);
    const own = assignments.find(
      (assignment) => assignment.kind === 'player' && assignment.player.id === 'domenico',
    );
    expect(own?.slot.id).toBe('black-att');
    expect(own?.kind === 'player' && own.explicit).toBe(true);
    expect(getEffectiveMatchRole(moved, domenico)).toBe('ATT');
    expect(assignments.filter((assignment) => assignment.kind === 'empty')).toHaveLength(9);
  });

  it('slot esplicito ha precedenza e auto-assegna altri ed esterni senza duplicati', () => {
    const domenico = player('domenico', 'Domenico', ['EST']);
    const andrea = player('andrea', 'Andrea', ['POR']);
    const marco = player('marco', 'Marco', ['ATT']);
    const assignments = assignPitchSlots(
      { ...match, guestCount: 2, slotOverrides: { domenico: 'black-att' } },
      [domenico, andrea, marco],
    );
    const playerIds = assignments.flatMap((assignment) =>
      assignment.kind === 'player' ? [assignment.player.id] : [],
    );
    expect(new Set(playerIds).size).toBe(3);
    expect(assignments.find((assignment) => assignment.slot.id === 'black-att')).toMatchObject({
      kind: 'player',
      explicit: true,
    });
    expect(assignments.filter((assignment) => assignment.kind === 'guest')).toHaveLength(2);
    expect(assignments.filter((assignment) => assignment.kind === 'empty')).toHaveLength(5);
  });

  it('explicitOnly in creazione lascia liberi gli slot non scelti', () => {
    const domenico = player('domenico', 'Domenico', ['EST']);
    const andrea = player('andrea', 'Andrea', ['POR']);
    const assignments = assignPitchSlots(
      { ...match, guestCount: 1, slotOverrides: { domenico: 'black-att' } },
      [domenico, andrea],
      { explicitOnly: true },
    );
    expect(assignments.filter((assignment) => assignment.kind === 'player')).toHaveLength(1);
    expect(assignments.filter((assignment) => assignment.kind === 'guest')).toHaveLength(0);
    expect(assignments.filter((assignment) => assignment.kind === 'empty')).toHaveLength(9);
  });

  it('solo slot liberi sono tappabili da convocato in partita programmata', () => {
    const domenico = player('domenico', 'Domenico', ['EST']);
    const andrea = player('andrea', 'Andrea', ['POR']);
    const assignments = assignPitchSlots(match, [domenico, andrea]);
    const empty = assignments.find((assignment) => assignment.kind === 'empty')!;
    const occupied = assignments.find(
      (assignment) => assignment.kind === 'player' && assignment.player.id === 'andrea',
    )!;
    expect(canMoveToPitchSlot(match, ['domenico', 'andrea'], empty, 'domenico')).toBe(true);
    expect(canMoveToPitchSlot(match, ['domenico', 'andrea'], occupied, 'domenico')).toBe(false);
    expect(canMoveToPitchSlot(match, ['andrea'], empty, 'domenico')).toBe(false);
    expect(
      canMoveToPitchSlot({ status: 'voting' }, ['domenico'], empty, 'domenico'),
    ).toBe(false);
  });

  it('8v8 assegna slot esplicito e fallback senza slotOverrides', () => {
    const domenico = player('domenico', 'Domenico', ['CEN']);
    const eightMatch = { ...match, mode: '8v8' as const, guestCount: 0 };
    const fallback = assignPitchSlots(eightMatch, [domenico]);
    expect(fallback.filter((assignment) => assignment.kind === 'player')).toHaveLength(1);
    const explicit = assignPitchSlots(
      { ...eightMatch, slotOverrides: { domenico: 'brotherhood-att-right' } },
      [domenico],
    );
    expect(
      explicit.find((assignment) => assignment.kind === 'player')?.slot.id,
    ).toBe('brotherhood-att-right');
  });

  it('esterni hanno identità stabile, slot esplicito e movimento senza duplicati', () => {
    const domenico = player('domenico', 'Domenico', ['EST']);
    const assignments = assignPitchSlots(
      {
        ...match,
        guestCount: 2,
        slotOverrides: { domenico: 'white-es' },
        guestSlotOverrides: { 'guest-1': 'black-att' },
      },
      [domenico],
    );
    const guests = assignments.filter((assignment) => assignment.kind === 'guest');
    expect(guestIdForIndex(1)).toBe('guest-1');
    expect(guests).toHaveLength(2);
    expect(guests.find((assignment) => assignment.kind === 'guest' && assignment.guestId === 'guest-1')).toMatchObject({
      slot: { id: 'black-att' },
      explicit: true,
    });
    expect(new Set(assignments.map((assignment) => assignment.slot.id)).size).toBe(10);
    expect(nextGuestSlotOverrides({ 'guest-1': 'black-att' }, 'guest-2', 'white-por')).toEqual({
      'guest-1': 'black-att',
      'guest-2': 'white-por',
    });
    expect(pruneGuestSlotOverrides({ 'guest-1': 'black-att', 'guest-3': 'white-por' }, 2)).toEqual({
      'guest-1': 'black-att',
    });
  });

  it('slot esplicito di giocatore o esterno non è rubabile', () => {
    const occupied = {
      slotOverrides: { domenico: 'white-es' },
      guestSlotOverrides: { 'guest-1': 'black-att' },
    };
    expect(isPitchSlotExplicitlyOccupied(occupied, 'white-es')).toBe(true);
    expect(isPitchSlotExplicitlyOccupied(occupied, 'black-att')).toBe(true);
    expect(
      isPitchSlotExplicitlyOccupied(occupied, 'black-att', {
        kind: 'guest',
        guestId: 'guest-1',
        guestIndex: 1,
        label: 'Esterno 1',
      }),
    ).toBe(false);
    expect(isPitchSlotExplicitlyOccupied(occupied, 'white-por')).toBe(false);
  });

  it('aggiorna solo la propria chiave slot preservando gli altri', () => {
    expect(nextSlotOverrides({ andrea: 'white-por' }, 'domenico', 'black-att')).toEqual({
      andrea: 'white-por',
      domenico: 'black-att',
    });
  });
});


describe('moduli partite reali', () => {
  it('definisce i 5 moduli 5v5 e gli 8 slot di ogni modulo 8v8', () => {
    expect(FIVE_FORMATIONS).toEqual([
      '1-1-2-1', '1-2-1', '1-2-2', '1-3-1', '1-1-1-2',
    ]);
    expect(EIGHT_FORMATIONS).toEqual([
      '1-3-2-2', '1-3-3-1', '1-2-3-2', '1-3-1-3', '1-2-4-1',
    ]);
    for (const formation of FIVE_FORMATIONS) {
      const slots = getPitchSlots('5v5', {
        whiteFormation: formation,
        blackFormation: formation,
      });
      expect(slots).toHaveLength(10);
      expect(slots.filter((slot) => slot.team === 'white')).toHaveLength(5);
      expect(slots.filter((slot) => slot.team === 'black')).toHaveLength(5);
      expect(slots.filter((slot) => slot.role === 'POR')).toHaveLength(2);
    }
    for (const formation of EIGHT_FORMATIONS) {
      const slots = getPitchSlots('8v8', { brotherhoodFormation: formation });
      expect(slots).toHaveLength(8);
      expect(slots.filter((slot) => slot.role === 'POR')).toHaveLength(1);
    }
  });

  it('Bianchi e Neri possono avere moduli diversi e legacy resta 1-1-2-1', () => {
    const slots = getPitchSlots('5v5', {
      whiteFormation: '1-2-2',
      blackFormation: '1-3-1',
    });
    expect(slots.filter((slot) => slot.team === 'white').map((slot) => slot.label))
      .toEqual(['POR', 'DS', 'DD', 'AS', 'AD']);
    expect(slots.filter((slot) => slot.team === 'black').map((slot) => slot.label))
      .toEqual(['POR', 'ES', 'CEN', 'ED', 'ATT']);
    expect(getPitchSlots('5v5').map((slot) => slot.id)).toContain('white-por');
    expect(getPitchSlots('8v8').map((slot) => slot.id)).toContain('brotherhood-por');
  });

  it('cambio modulo conserva squadra/occupanti e rimappa ruoli vicini', () => {
    const remapped = remapSlotOverridesForFormationChange({
      mode: '5v5',
      team: 'white',
      previous: { whiteFormation: '1-1-2-1', blackFormation: '1-1-2-1' },
      next: { whiteFormation: '1-2-1', blackFormation: '1-1-2-1' },
      slotOverrides: {
        keeper: 'white-por',
        defender: 'white-dc',
        left: 'white-es',
        right: 'white-ed',
        striker: 'white-att',
        black: 'black-att',
      },
      guestSlotOverrides: { 'guest-1': 'black-es' },
    });
    expect(remapped.slotOverrides.keeper).toBe('white-1');
    expect(remapped.slotOverrides.striker).toBe('white-5');
    expect(remapped.slotOverrides.black).toBe('black-att');
    expect(remapped.guestSlotOverrides['guest-1']).toBe('black-es');
    expect(new Set(Object.values(remapped.slotOverrides)).size).toBe(6);
    expect(remapped.roleOverrides.keeper).toBe('POR');
    expect(remapped.roleOverrides.striker).toBe('ATT');
    expect(Object.values(remapped.roleOverrides)).toContain('CEN');
  });

  it('regole Firestore: moduli validi e creatore può cambiarli', () => {
    expect(firestoreRules).toContain('function validFormationFields(data)');
    expect(firestoreRules).toContain("'whiteFormation', 'blackFormation', 'brotherhoodFormation'");
    expect(firestoreRules).toContain("'1-1-1-2'");
    expect(firestoreRules).toContain("'1-2-4-1'");
  });
});
