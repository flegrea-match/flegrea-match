import { describe, expect, it } from 'vitest';
import { buildFormationShareModel } from './shareFormation';
import type { MatchRecord, Player, Role } from './types';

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
    status: 'scheduled',
    attendance: { in: ['a', 'b', 'c'], maybe: [], out: [] },
    selectedPlayerIds: ['a', 'b', 'c'],
    guestCount: 1,
    score: { teamA: 0, teamB: 0 },
    goalsByUser: {},
    finalMatchVotes: {},
    ...overrides,
  };
}

const player = (id: string, name: string, role: Role = 'CEN'): Player => ({
  id,
  uid: id,
  name,
  nick: name,
  role,
  email: `${id}@example.test`,
  groupId: 'brotherhood',
  jerseyNumber: 10,
  favoriteRoles: [role],
  avatarUrl: id === 'a' ? '/avatars/mbappe.webp' : '',
  avatarGradient: 'from-emerald-400 to-teal-600',
  color: 'from-emerald-400 to-teal-600',
  isProfileCompleted: true,
  history: [],
});

const players = [
  player('a', 'Domenico', 'EST'),
  player('b', 'Antonio', 'ATT'),
  player('c', 'Pavents', 'DIF'),
];

describe('condivisione formazione come immagine', () => {
  it('5v5: Bianchi/Neri con esterno temporaneo e slot liberi', () => {
    const model = buildFormationShareModel(match(), players);
    expect(model).not.toBeNull();
    expect(model?.teams.map((team) => team.label)).toEqual(['Bianchi • 1-1-2-1', 'Neri • 1-1-2-1']);
    expect(model?.slots).toHaveLength(10);
    expect(model?.occupiedCount).toBe(4);
    const guest = model?.slots.find((slot) => slot.kind === 'guest');
    expect(guest?.name).toBe('Esterno 1');
    expect(guest?.initial).toBe('EST');
    expect(model?.slots.filter((slot) => slot.kind === 'empty')).toHaveLength(6);
    expect(model?.slots.every((slot) => slot.x >= 0 && slot.x <= 1 && slot.y >= 0 && slot.y <= 1)).toBe(true);
    // Bianchi sopra la metà campo, Neri sotto.
    expect(model?.teams[0].slots.every((slot) => slot.y < 0.5)).toBe(true);
    expect(model?.teams[1].slots.every((slot) => slot.y > 0.5)).toBe(true);
    expect(model?.fileName).toBe('flegreamatch-formazione-2026-12-15.png');
    expect(model?.width).toBe(1080);
    expect(model?.height).toBeGreaterThan(model?.width ?? 0);
    expect(model).not.toHaveProperty('shareText');
  });

  it('rispetta lo slot esplicito scelto sulla lavagna', () => {
    const model = buildFormationShareModel(
      match({ guestCount: 0, slotOverrides: { a: 'black-att' } }),
      players,
    );
    const domenico = model?.slots.find((slot) => slot.name === 'Domenico');
    expect(domenico?.slotId).toBe('black-att');
    expect(domenico?.team).toBe('black');
  });

  it('8v8: solo Brotherhood in campo', () => {
    const model = buildFormationShareModel(
      match({ mode: '8v8', guestCount: 0 }),
      players,
    );
    expect(model?.teams.map((team) => team.label)).toEqual(['Brotherhood • 1-3-2-2']);
    expect(model?.slots).toHaveLength(8);
    expect(model?.slots.every((slot) => slot.team === 'brotherhood')).toBe(true);
  });

  it('moduli diversi Bianchi/Neri e Brotherhood nelle coordinate condivise', () => {
    const five = buildFormationShareModel(
      match({ whiteFormation: '1-2-2', blackFormation: '1-3-1', guestCount: 0 }),
      players,
    );
    expect(five?.teams.map((team) => team.label)).toEqual([
      'Bianchi • 1-2-2',
      'Neri • 1-3-1',
    ]);
    expect(five?.teams[0].slots.map((slot) => slot.label)).toEqual([
      'POR', 'DS', 'DD', 'AS', 'AD',
    ]);
    expect(five?.teams[1].slots.map((slot) => slot.label)).toEqual([
      'POR', 'ES', 'CEN', 'ED', 'ATT',
    ]);
    const eight = buildFormationShareModel(
      match({ mode: '8v8', brotherhoodFormation: '1-2-4-1', guestCount: 0 }),
      players,
    );
    expect(eight?.teams[0].label).toBe('Brotherhood • 1-2-4-1');
    expect(eight?.slots.map((slot) => slot.label)).toEqual([
      'POR', 'DS', 'DD', 'ES', 'CEN', 'CEN', 'ED', 'ATT',
    ]);
  });

  it('senza nessuno in formazione restituisce null', () => {
    expect(buildFormationShareModel(match({ guestCount: 0 }), [])).toBeNull();
    // Solo esterni temporanei: formazione condivisibile.
    expect(buildFormationShareModel(match({ guestCount: 2 }), [])?.occupiedCount).toBe(2);
  });
});
