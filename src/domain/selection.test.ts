import { describe, expect, it } from 'vitest';
import {
  getMemberCapacity,
  getPlayedPlayerIds,
  getSelectedPlayerIds,
  getSelectionStatus,
  getWaitlistPlayerIds,
  adminInsertAttendance,
  adminRemoveAttendance,
  nextAttendance,
} from './selection';
import type { MatchRecord } from './types';

const ids = Array.from({ length: 12 }, (_, index) => `p${index + 1}`);
const match: MatchRecord = {
  id: 'match-1',
  groupId: 'brotherhood',
  mode: '5v5',
  isoDate: '2026-12-18',
  dateLabel: 'Giovedì 18 dicembre',
  time: '21:00',
  location: 'Campetti',
  createdBy: 'p1',
  createdByName: 'P1',
  status: 'scheduled',
  attendance: { in: ids, maybe: [], out: [] },
  selectedPlayerIds: ids.slice(0, 10),
  guestCount: 0,
  score: { teamA: 0, teamB: 0 },
  goalsByUser: {},
  finalMatchVotes: {},
};

describe('convocati Brotherhood: primi che confermano', () => {
  it('calcola capienza membri 5v5 con esterni e 8v8', () => {
    expect(getMemberCapacity('5v5', 0)).toBe(10);
    expect(getMemberCapacity('5v5', 3)).toBe(7);
    expect(getMemberCapacity('5v5', 5)).toBe(5);
    expect(getMemberCapacity('8v8', 5)).toBe(8);
  });

  it('convoca i primi 10 e mette gli altri in lista d’attesa in ordine', () => {
    expect(getSelectedPlayerIds(match)).toEqual(ids.slice(0, 10));
    expect(getWaitlistPlayerIds(match)).toEqual(['p11', 'p12']);
    expect(getSelectionStatus(match, 'p10')).toEqual({ kind: 'selected', position: 10 });
    expect(getSelectionStatus(match, 'p11')).toEqual({ kind: 'waitlist', position: 1 });
  });

  it('con esterni riduce i convocati membri', () => {
    const withGuests = { ...match, guestCount: 2 };
    expect(getSelectedPlayerIds(withGuests)).toEqual(ids.slice(0, 8));
    expect(getWaitlistPlayerIds(withGuests)).toEqual(ids.slice(8));
  });

  it('se un convocato esce, sale il primo in lista d’attesa', () => {
    const attendance = nextAttendance(match.attendance, 'p3', 'out');
    const updated = { ...match, attendance };
    expect(getSelectedPlayerIds(updated)).toContain('p11');
    expect(getWaitlistPlayerIds(updated)).toEqual(['p12']);
  });

  it('chi rientra dopo essere uscito va in fondo alla coda', () => {
    const out = nextAttendance(match.attendance, 'p1', 'out');
    const backIn = nextAttendance(out, 'p1', 'in');
    expect(backIn.in.at(-1)).toBe('p1');
    expect(getSelectionStatus({ ...match, attendance: backIn }, 'p1')).toEqual({
      kind: 'waitlist',
      position: 2,
    });
  });

  it('chi è già confermato e resta confermato non perde il posto', () => {
    expect(nextAttendance(match.attendance, 'p1', 'in').in).toEqual(ids);
  });

  it('chi non ha giocato non è tra i giocanti anche se era confermato', () => {
    const played = { ...match, status: 'voting' as const, playedPlayerIds: ids.slice(0, 10) };
    expect(getPlayedPlayerIds(played)).not.toContain('p11');
    expect(getPlayedPlayerIds(played)).toHaveLength(10);
  });
});

describe('inserimento manuale admin', () => {
  it('inserisce in testa alla coda un membro che non aveva confermato', () => {
    const attendance = adminInsertAttendance(
      { in: ids.slice(0, 10), maybe: ['p11'], out: ['p12'] },
      'p12',
    );
    const updated = { ...match, attendance };
    expect(getSelectedPlayerIds(updated)[0]).toBe('p12');
    expect(getSelectedPlayerIds(updated)).toHaveLength(10);
    expect(getWaitlistPlayerIds(updated)).toEqual(['p10']);
    expect(attendance.out).toEqual([]);
    expect(attendance.maybe).toEqual(['p11']);
  });

  it('promuove un membro in lista d’attesa a convocato', () => {
    const attendance = adminInsertAttendance(match.attendance, 'p11');
    const updated = { ...match, attendance };
    expect(getSelectionStatus(updated, 'p11')).toEqual({ kind: 'selected', position: 1 });
    expect(getWaitlistPlayerIds(updated)).toEqual(['p10', 'p12']);
  });
});

describe('rimozione manuale admin', () => {
  it('toglie il convocato da tutte le liste e promuove la lista d’attesa', () => {
    const attendance = adminRemoveAttendance(
      { in: ids.slice(0, 11), maybe: ['p12'], out: [] },
      'p1',
    );
    const updated = { ...match, attendance };
    expect(attendance.in).not.toContain('p1');
    expect(getSelectedPlayerIds(updated)).toContain('p11');
    expect(getSelectedPlayerIds(updated)).toHaveLength(10);
  });
});
