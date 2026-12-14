import { describe, expect, it } from 'vitest';
import { buildPushNotification, getVotingPlayerIds, selectPushRecipients } from './push';
import type { MatchRecord } from './types';

const match: MatchRecord = {
  id: 'match-1',
  groupId: 'brotherhood',
  mode: '5v5',
  isoDate: '2026-12-18',
  dateLabel: 'Giovedì 18 dicembre',
  time: '21:00',
  location: 'Campetti',
  createdBy: 'domenico',
  createdByName: 'Domenico',
  status: 'scheduled',
  attendance: { in: ['domenico', 'andrea', 'matteo'], maybe: ['luca'], out: [] },
  guestCount: 0,
  score: { teamA: 9, teamB: 7 },
  goalsByUser: {},
  finalMatchVotes: {},
};

const subscriptions = [
  { uid: 'domenico', id: 'phone-domenico' },
  { uid: 'andrea', id: 'phone-andrea' },
  { uid: 'matteo', id: 'phone-matteo' },
  { uid: 'luca', id: 'phone-luca' },
];

describe('notifiche push Brotherhood', () => {
  it('per una nuova partita avvisa tutti tranne il creatore', () => {
    expect(selectPushRecipients(subscriptions, 'newMatch', match, 'domenico').map((s) => s.uid)).toEqual([
      'andrea',
      'matteo',
      'luca',
    ]);
  });

  it('per le pagelle avvisa solo i presenti escluso chi ha salvato il risultato', () => {
    expect(
      selectPushRecipients(subscriptions, 'votingOpen', match, 'andrea').map((s) => s.uid),
    ).toEqual(['domenico', 'matteo']);
  });

  it('con lista giocanti esplicita esclude chi era presente ma non ha giocato', () => {
    const playedMatch = { ...match, playedPlayerIds: ['domenico', 'andrea'] };
    expect(getVotingPlayerIds(playedMatch)).toEqual(['domenico', 'andrea']);
    expect(
      selectPushRecipients(subscriptions, 'votingOpen', playedMatch, 'domenico').map((s) => s.uid),
    ).toEqual(['andrea']);
  });

  it('usa selectedPlayerIds se playedPlayerIds non è ancora presente', () => {
    expect(getVotingPlayerIds({ ...match, selectedPlayerIds: ['matteo'] })).toEqual(['matteo']);
  });

  it('costruisce testi e deep link server-side dai dati partita', () => {
    expect(buildPushNotification('newMatch', match)).toMatchObject({
      title: 'Nuova partita Brotherhood',
      url: '/?view=matches',
    });
    expect(buildPushNotification('votingOpen', { ...match, status: 'voting' })).toMatchObject({
      title: 'Pagelle aperte',
      body: expect.stringContaining('Bianchi 9-7 Neri'),
      url: '/?view=voting',
    });
  });
});
