import { describe, expect, it } from 'vitest';
import {
  buildBackup,
  serializeBackupDocument,
  shouldIncludeMatchVotes,
} from './backup';

describe('backup dati admin', () => {
  it('include i voti solo a pagelle concluse o scadute, mai mentre sono segreti', () => {
    const now = Date.parse('2026-12-19T12:00:00.000Z');
    expect(shouldIncludeMatchVotes({ status: 'completed' }, now)).toBe(true);
    expect(
      shouldIncludeMatchVotes(
        {
          status: 'voting',
          votingDeadlineAt: { toMillis: () => now - 1 },
        },
        now,
      ),
    ).toBe(true);
    expect(
      shouldIncludeMatchVotes(
        {
          status: 'voting',
          votingDeadlineAt: { toMillis: () => now + 60_000 },
        },
        now,
      ),
    ).toBe(false);
    expect(shouldIncludeMatchVotes({ status: 'scheduled' }, now)).toBe(false);
  });

  it('serializza le date Firestore senza confonderle con stringhe normali', () => {
    const doc = serializeBackupDocument('m1', {
      createdAt: { toDate: () => new Date('2026-12-18T20:00:00.000Z') },
      note: '2026-12-18T20:00:00.000Z',
      nested: [{ at: new Date('2026-12-18T21:00:00.000Z') }],
    });
    expect(doc).toEqual({
      id: 'm1',
      data: {
        createdAt: { __flegreamatchTimestamp: '2026-12-18T20:00:00.000Z' },
        note: '2026-12-18T20:00:00.000Z',
        nested: [
          { at: { __flegreamatchTimestamp: '2026-12-18T21:00:00.000Z' } },
        ],
      },
    });
  });

  it('conta anche voti e passaggi auto delle sottocollezioni', () => {
    const backup = buildBackup({
      exportedAt: '2026-12-15T17:00:00.000Z',
      groupId: 'brotherhood',
      users: [{ id: 'u1', data: {} }],
      avatarClaims: [{ id: 'messi', data: { uid: 'u1' } }],
      groups: [{ id: 'brotherhood', data: {} }],
      matches: [
        {
          id: 'm1',
          data: { status: 'completed', finalMatchVotes: {}, whiteFormation: '1-2-2', blackFormation: '1-3-1', brotherhoodFormation: '1-2-4-1' },
          votes: [
            { id: 'u1_u2', data: { voterUid: 'u1', targetUid: 'u2', vote: 7 } },
            { id: 'u2_u1', data: { voterUid: 'u2', targetUid: 'u1', vote: 6.5 } },
          ],
          awardVotes: [{ id: 'u1', data: { voterUid: 'u1', choices: { goffo: 'u2' } } }],
        },
      ],
      simulationResults: [
        { id: 'u1_run1', data: { groupId: 'brotherhood', creatorUid: 'u1' } },
      ],
      simulationRooms: [
        { id: 'room1', data: { groupId: 'brotherhood', hostUid: 'u1', status: 'finished' } },
      ],
      simulationTournaments: [
        { id: 'tournament1', data: { groupId: 'brotherhood', hostUid: 'u1', status: 'finished', championUid: 'u1' } },
      ],
      polls: [
        {
          id: 'p1',
          data: { kind: 'carpool' },
          carDrivers: [{ id: 'u1', data: { uid: 'u1' } }],
          rideRequests: [{ id: 'u2', data: { passengerUid: 'u2' } }],
        },
      ],
    });
    expect(backup.backupVersion).toBe(6);
    expect(backup.matches[0].data).toMatchObject({
      whiteFormation: '1-2-2',
      blackFormation: '1-3-1',
      brotherhoodFormation: '1-2-4-1',
    });
    expect(backup.counts).toEqual({
      users: 1,
      avatarClaims: 1,
      groups: 1,
      matches: 1,
      matchVotes: 2,
      matchAwardVotes: 1,
      polls: 1,
      carDrivers: 1,
      rideRequests: 1,
      cardRatings: 0,
      simulationResults: 1,
      simulationRooms: 1,
      simulationTournaments: 1,
    });
    expect(backup.excluded.join(' ')).toContain('pushSubscriptions');
  });
});
