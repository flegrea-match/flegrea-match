import { describe, expect, it } from 'vitest';
import {
  guestOccupants,
  proposeBalancedTeams,
  type BalancedOccupant,
} from './balancedTeams';

const player = (
  id: string,
  strength: number,
  favoriteRoles: BalancedOccupant['favoriteRoles'] = ['CEN'],
  extra: Partial<BalancedOccupant> = {},
): BalancedOccupant => ({ id, kind: 'player', name: id, strength, favoriteRoles, ...extra });

describe('squadre equilibrate automatiche', () => {
  it('bilancia forza 5v5 con slot unici e deterministico', () => {
    const occupants = [
      player('a', 90, ['ATT']),
      player('b', 88, ['POR']),
      player('c', 70, ['DIF']),
      player('d', 68, ['EST']),
      player('e', 66, ['CEN']),
      player('f', 64, ['ATT']),
      player('g', 62, ['POR']),
      player('h', 60, ['DIF']),
      player('i', 58, ['EST']),
      player('j', 56, ['CEN']),
    ];
    const first = proposeBalancedTeams(occupants);
    const second = proposeBalancedTeams([...occupants].reverse());
    expect(first).not.toBeNull();
    expect(first?.strengthDiff).toBeLessThanOrEqual(3);
    expect(first?.white.occupants).toHaveLength(5);
    expect(first?.black.occupants).toHaveLength(5);
    const slotIds = Object.values(first?.slotOverrides ?? {});
    expect(new Set(slotIds).size).toBe(10);
    expect(first?.slotOverrides).toEqual(second?.slotOverrides);
    // I due più forti non finiscono nella stessa squadra.
    const whiteIds = first?.white.occupants.map((o) => o.occupant.id) ?? [];
    expect(whiteIds.includes('a') && whiteIds.includes('b')).toBe(false);
  });

  it('portiere fisso va in porta', () => {
    const occupants = [
      player('keeper', 70, ['POR'], { isFixedGoalkeeper: true }),
      player('a', 80, ['ATT']),
      player('b', 78, ['EST']),
      player('c', 60, ['DIF']),
      player('d', 58, ['CEN']),
      player('e', 62, ['ATT']),
    ];
    const proposal = proposeBalancedTeams(occupants);
    expect(proposal?.slotOverrides.keeper).toMatch(/-por$/);
  });

  it('esterni neutri 65 con guestSlotOverrides, squadre dispari ceil/floor', () => {
    const occupants = [
      player('a', 85, ['ATT']),
      player('b', 60, ['DIF']),
      player('c', 62, ['EST']),
      player('d', 58, ['CEN']),
      player('e', 66, ['POR']),
      player('f', 64, ['ATT']),
      player('g', 61, ['DIF']),
      ...guestOccupants(2),
    ];
    const proposal = proposeBalancedTeams(occupants);
    expect(proposal?.white.occupants).toHaveLength(5);
    expect(proposal?.black.occupants).toHaveLength(4);
    expect(Object.keys(proposal?.guestSlotOverrides ?? {})).toHaveLength(2);
    expect(proposal?.strengthDiff).toBeLessThanOrEqual(4);
  });

  it('null con meno di 2 occupanti', () => {
    expect(proposeBalancedTeams([player('a', 70)])).toBeNull();
    expect(proposeBalancedTeams([])).toBeNull();
  });
});
