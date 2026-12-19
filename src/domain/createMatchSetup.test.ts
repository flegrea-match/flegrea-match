import { describe, expect, it } from 'vitest';
import {
  moveInitialGuestToSlot,
  moveInitialPlayerToSlot,
  normalizeInitialMatchSetup,
  placeInitialOccupantAtSlot,
  removeInitialOccupant,
  replaceInitialOccupant,
  setInitialGuestCount,
  toggleInitialAttendance,
} from './createMatchSetup';

const active = ['creator', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'];

describe('formazione iniziale creazione partita', () => {
  it('creatore incluso primo, ordine scelto, capienza ed esterni coerenti', () => {
    const setup = normalizeInitialMatchSetup({
      mode: '5v5',
      creatorId: 'creator',
      activePlayerIds: active,
      attendanceIn: ['b', 'a', 'b', 'sospeso', 'c', 'd', 'e', 'f', 'g', 'h'],
      guestCount: 2,
      slotOverrides: { b: 'black-att', a: 'black-att', c: 'white-por', h: 'white-att' },
      guestSlotOverrides: { 'guest-1': 'white-att', 'guest-2': 'black-por', 'guest-3': 'white-es' },
    });
    expect(setup.attendanceIn).toEqual(['creator', 'b', 'a', 'c', 'd', 'e', 'f', 'g']);
    expect(setup.guestCount).toBe(2);
    expect(setup.slotOverrides).toEqual({ b: 'black-att', c: 'white-por' });
    expect(setup.roleOverrides).toEqual({ b: 'ATT', c: 'POR' });
    expect(setup.guestSlotOverrides).toEqual({ 'guest-1': 'white-att', 'guest-2': 'black-por' });
  });

  it('aumentando esterni rimuove ultimi convocati e slot non più validi', () => {
    const base = normalizeInitialMatchSetup({
      mode: '5v5', creatorId: 'creator', activePlayerIds: active,
      attendanceIn: active.slice(1, 10),
      slotOverrides: { i: 'black-att' },
    });
    const next = setInitialGuestCount(base, { mode: '5v5', creatorId: 'creator', activePlayerIds: active }, 3);
    expect(next.attendanceIn).toHaveLength(7);
    expect(next.attendanceIn).not.toContain('i');
    expect(next.slotOverrides).toEqual({});
    expect(next.guestCount).toBe(3);
  });

  it('toggle rispetta capienza, creatore bloccato e rimuove slot di chi esce', () => {
    let setup = normalizeInitialMatchSetup({
      mode: '8v8', creatorId: 'creator', activePlayerIds: active,
      attendanceIn: active.slice(1, 8), guestCount: 5,
      slotOverrides: { a: 'brotherhood-att-left' },
    });
    expect(setup.guestCount).toBe(0);
    expect(setup.attendanceIn).toHaveLength(8);
    setup = toggleInitialAttendance(setup, { mode: '8v8', creatorId: 'creator', activePlayerIds: active }, 'i');
    expect(setup.attendanceIn).not.toContain('i');
    setup = toggleInitialAttendance(setup, { mode: '8v8', creatorId: 'creator', activePlayerIds: active }, 'creator');
    expect(setup.attendanceIn[0]).toBe('creator');
    setup = toggleInitialAttendance(setup, { mode: '8v8', creatorId: 'creator', activePlayerIds: active }, 'a');
    expect(setup.attendanceIn).not.toContain('a');
    expect(setup.slotOverrides).toEqual({});
  });

  it('sposta giocatore ed esterno solo in slot liberi e aggiorna ruolo', () => {
    let setup = normalizeInitialMatchSetup({
      mode: '5v5', creatorId: 'creator', activePlayerIds: active,
      attendanceIn: ['a'], guestCount: 1,
      slotOverrides: { a: 'white-att' },
    });
    setup = moveInitialGuestToSlot(setup, { mode: '5v5', creatorId: 'creator', activePlayerIds: active }, 'guest-1', 'white-att');
    expect(setup.guestSlotOverrides).toEqual({});
    setup = moveInitialGuestToSlot(setup, { mode: '5v5', creatorId: 'creator', activePlayerIds: active }, 'guest-1', 'black-por');
    setup = moveInitialPlayerToSlot(setup, { mode: '5v5', creatorId: 'creator', activePlayerIds: active }, 'a', 'black-es');
    expect(setup.guestSlotOverrides).toEqual({ 'guest-1': 'black-por' });
    expect(setup.slotOverrides).toEqual({ a: 'black-es' });
    expect(setup.roleOverrides).toEqual({ a: 'EST' });
  });

  it('dal campo posiziona disponibile segnandolo presente, rimuove e sostituisce', () => {
    const input = { mode: '5v5' as const, creatorId: 'creator', activePlayerIds: active };
    let setup = normalizeInitialMatchSetup({ ...input, guestCount: 1 });
    setup = placeInitialOccupantAtSlot(setup, input, { kind: 'player', playerId: 'a' }, 'white-att');
    expect(setup.attendanceIn).toEqual(['creator', 'a']);
    expect(setup.slotOverrides).toEqual({ a: 'white-att' });
    setup = placeInitialOccupantAtSlot(setup, input, { kind: 'guest', guestId: 'guest-1' }, 'black-por');
    expect(setup.guestSlotOverrides).toEqual({ 'guest-1': 'black-por' });
    setup = replaceInitialOccupant(
      setup,
      input,
      { kind: 'player', playerId: 'a' },
      { kind: 'player', playerId: 'b' },
      'white-att',
    );
    expect(setup.attendanceIn).toEqual(['creator', 'b']);
    expect(setup.slotOverrides).toEqual({ b: 'white-att' });
    setup = removeInitialOccupant(setup, input, { kind: 'guest', guestId: 'guest-1' });
    expect(setup.guestCount).toBe(0);
    expect(setup.guestSlotOverrides).toEqual({});
    setup = placeInitialOccupantAtSlot(setup, input, { kind: 'newGuest' }, 'black-att');
    expect(setup.guestCount).toBe(1);
    expect(setup.guestSlotOverrides).toEqual({ 'guest-1': 'black-att' });
  });

  it('creatore sceglie moduli separati e slot/ruoli seguono il modulo', () => {
    const setup = normalizeInitialMatchSetup({
      mode: '5v5',
      creatorId: 'creator',
      activePlayerIds: active,
      attendanceIn: ['a', 'b'],
      whiteFormation: '1-2-2',
      blackFormation: '1-3-1',
      slotOverrides: { a: 'white-4', b: 'black-3' },
    });
    expect(setup.whiteFormation).toBe('1-2-2');
    expect(setup.blackFormation).toBe('1-3-1');
    expect(setup.slotOverrides).toEqual({ a: 'white-4', b: 'black-3' });
    expect(setup.roleOverrides).toEqual({ a: 'ATT', b: 'CEN' });
    const eight = normalizeInitialMatchSetup({
      mode: '8v8',
      creatorId: 'creator',
      activePlayerIds: active,
      attendanceIn: ['a'],
      brotherhoodFormation: '1-3-1-3',
      slotOverrides: { a: 'brotherhood-6' },
    });
    expect(eight.brotherhoodFormation).toBe('1-3-1-3');
    expect(eight.roleOverrides).toEqual({ a: 'ATT' });
  });

  it('rimuovendo un esterno rinumera gli altri senza perdere slot', () => {
    const input = { mode: '5v5' as const, creatorId: 'creator', activePlayerIds: active };
    let setup = normalizeInitialMatchSetup({
      ...input,
      guestCount: 3,
      guestSlotOverrides: { 'guest-1': 'white-por', 'guest-2': 'white-att', 'guest-3': 'black-att' },
    });
    setup = removeInitialOccupant(setup, input, { kind: 'guest', guestId: 'guest-2' });
    expect(setup.guestCount).toBe(2);
    expect(setup.guestSlotOverrides).toEqual({ 'guest-1': 'white-por', 'guest-2': 'black-att' });
  });
});
