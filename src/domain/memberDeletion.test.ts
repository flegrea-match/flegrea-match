import { describe, expect, it } from 'vitest';
import { ADMIN_EMAIL } from './constants';
import {
  canAdminDeleteMember,
  cleanFutureMatchForDeletedMember,
  cleanGroupMemberIds,
  cleanOpenPollVotesForDeletedMember,
  cleanRideRequestForDeletedMember,
} from './memberDeletion';
import type { MatchRecord, RideRequest } from './types';

const futureMatch: MatchRecord = {
  id: 'm1',
  groupId: 'brotherhood',
  mode: '5v5',
  isoDate: '2026-12-20',
  dateLabel: 'Domenica 20 dicembre',
  time: '21:00',
  location: 'Innaro',
  createdBy: 'admin',
  createdByName: 'Domenico',
  status: 'scheduled',
  attendance: {
    in: ['tester', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'wait'],
    maybe: ['tester'],
    out: ['x', 'tester'],
  },
  selectedPlayerIds: ['tester', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'],
  slotOverrides: { tester: 'white-att', a: 'white-por' },
  roleOverrides: { tester: 'ATT', a: 'POR' },
  teamAssignments: { tester: 'teamA', a: 'teamA' },
  guestCount: 0,
  score: { teamA: 0, teamB: 0 },
  goalsByUser: {},
  finalMatchVotes: {},
};

describe('eliminazione membro admin', () => {
  it('solo admin, mai sé stesso o account admin', () => {
    expect(
      canAdminDeleteMember({
        actorUid: 'admin',
        actorEmail: ADMIN_EMAIL,
        targetUid: 'tester',
        targetEmail: 'tester@example.com',
      }),
    ).toBe(true);
    expect(
      canAdminDeleteMember({
        actorUid: 'admin',
        actorEmail: ADMIN_EMAIL,
        targetUid: 'admin',
        targetEmail: ADMIN_EMAIL,
      }),
    ).toBe(false);
    expect(
      canAdminDeleteMember({
        actorUid: 'altro',
        actorEmail: 'altro@example.com',
        targetUid: 'tester',
        targetEmail: 'tester@example.com',
      }),
    ).toBe(false);
    expect(
      canAdminDeleteMember({
        actorUid: 'admin',
        actorEmail: ADMIN_EMAIL,
        targetUid: 'admin2',
        targetEmail: ADMIN_EMAIL.toUpperCase(),
      }),
    ).toBe(false);
  });

  it('rimuove convocazione futura e promuove lista attesa', () => {
    const cleanup = cleanFutureMatchForDeletedMember(
      futureMatch,
      'tester',
      new Date('2026-12-16T12:00:00'),
    );
    expect(cleanup).toEqual({
      attendance: {
        in: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'wait'],
        maybe: [],
        out: ['x'],
      },
      selectedPlayerIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'wait'],
      slotOverrides: { a: 'white-por' },
      roleOverrides: { a: 'POR' },
      teamAssignments: { a: 'teamA' },
    });
  });

  it('non tocca partite terminate, voting o concluse', () => {
    expect(
      cleanFutureMatchForDeletedMember(
        futureMatch,
        'tester',
        new Date('2026-12-20T22:00:00'),
      ),
    ).toBeNull();
    expect(
      cleanFutureMatchForDeletedMember(
        { ...futureMatch, status: 'completed' },
        'tester',
        new Date('2026-12-16T12:00:00'),
      ),
    ).toBeNull();
    expect(
      cleanFutureMatchForDeletedMember(
        { ...futureMatch, status: 'voting' },
        'tester',
        new Date('2026-12-16T12:00:00'),
      ),
    ).toBeNull();
  });

  it('pulisce voto sondaggio aperto ma non risultato chiuso', () => {
    expect(
      cleanOpenPollVotesForDeletedMember(
        { status: 'open', votes: { tester: 'option-1', a: 'option-2' } },
        'tester',
      ),
    ).toEqual({ a: 'option-2' });
    expect(
      cleanOpenPollVotesForDeletedMember(
        { status: 'closed', votes: { tester: 'option-1' } },
        'tester',
      ),
    ).toBeNull();
  });

  it('pulisce richieste passaggio dirette e broadcast', () => {
    const direct: RideRequest = {
      passengerUid: 'a',
      driverUid: 'tester',
      status: 'accepted',
      mode: 'direct',
      version: 2,
    };
    expect(cleanRideRequestForDeletedMember(direct, 'tester')).toEqual({
      action: 'delete',
    });
    expect(
      cleanRideRequestForDeletedMember({ ...direct, passengerUid: 'tester' }, 'tester'),
    ).toEqual({ action: 'delete' });

    const broadcast: RideRequest = {
      passengerUid: 'a',
      driverUid: 'tester',
      status: 'accepted',
      mode: 'broadcast',
      responses: { tester: 'accepted', b: 'rejected' },
      version: 4,
    };
    expect(cleanRideRequestForDeletedMember(broadcast, 'tester')).toEqual({
      action: 'update',
      driverUid: '',
      status: 'pending',
      responses: { b: 'rejected' },
      version: 5,
    });
  });

  it('rimuove uid da memberIds senza duplicati', () => {
    expect(cleanGroupMemberIds(['a', 'tester', 'a', 'b'], 'tester')).toEqual([
      'a',
      'b',
    ]);
  });
});
