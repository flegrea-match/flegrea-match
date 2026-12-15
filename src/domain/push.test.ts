import { describe, expect, it } from 'vitest';
import {
  buildPollPushNotification,
  buildPushNotification,
  buildRidePushNotification,
  getVotingPlayerIds,
  selectAllPushRecipientsExcept,
  selectPushRecipients,
  selectPushRecipientsByUid,
} from './push';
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

  it('modifica partita avvisa solo confermati escluso chi modifica', () => {
    expect(
      selectPushRecipients(subscriptions, 'matchUpdated', match, 'domenico').map((s) => s.uid),
    ).toEqual(['andrea', 'matteo']);
  });

  it('pagelle chiuse avvisano solo giocanti escluso admin', () => {
    const playedMatch = { ...match, status: 'completed' as const, playedPlayerIds: ['andrea', 'luca'] };
    expect(
      selectPushRecipients(subscriptions, 'votingClosed', playedMatch, 'domenico').map((s) => s.uid),
    ).toEqual(['andrea', 'luca']);
    expect(buildPushNotification('votingClosed', playedMatch)).toMatchObject({
      title: 'Pagelle chiuse',
      body: expect.stringContaining('voti mancanti valgono 6'),
      url: '/?view=pagelle',
    });
  });

  it('sondaggio nuovo/chiuso a tutti tranne il creatore, admin incluso se non creatore', () => {
    expect(selectAllPushRecipientsExcept(subscriptions, 'domenico').map((s) => s.uid)).toEqual([
      'andrea',
      'matteo',
      'luca',
    ]);
    expect(
      buildPollPushNotification('newPoll', {
        id: 'poll-1',
        question: 'Chi viene in auto e quanti posti ha?',
        kind: 'carpool',
      }),
    ).toMatchObject({ title: 'Passaggi in auto', url: '/?view=polls' });
    expect(
      buildPollPushNotification(
        'pollClosed',
        { id: 'poll-1', question: 'Quando giochiamo?', kind: 'schedule' },
        'Risultato: venerdì ore 21:00 (5 voti).',
      ).body,
    ).toContain('Risultato');
  });

  it('passaggi avvisano solo autista o passeggero interessato', () => {
    expect(selectPushRecipientsByUid(subscriptions, ['andrea']).map((s) => s.uid)).toEqual([
      'andrea',
    ]);
    expect(
      buildRidePushNotification('rideRequested', {
        pollId: 'poll-1',
        passengerName: 'Luca',
        driverName: 'Andrea',
      }),
    ).toMatchObject({ title: 'Richiesta di passaggio', url: '/?view=polls' });
    expect(
      buildRidePushNotification('rideAccepted', {
        pollId: 'poll-1',
        passengerName: 'Luca',
        driverName: 'Andrea',
      }).title,
    ).toContain('Passaggio accettato');
    expect(
      buildRidePushNotification('rideRejected', {
        pollId: 'poll-1',
        passengerName: 'Luca',
        driverName: 'Andrea',
      }).title,
    ).toBe('Passaggio rifiutato');
    expect(
      buildRidePushNotification('rideBroadcastRequested', {
        pollId: 'poll-1',
        passengerName: 'Luca',
        driverName: '',
      }),
    ).toMatchObject({ title: 'Chi dà un passaggio? 🚗', url: '/?view=polls' });
    expect(
      buildRidePushNotification('rideAccepted', {
        pollId: 'poll-1',
        passengerName: 'Luca',
        driverName: 'Andrea',
        broadcast: true,
      }).body,
    ).toContain('Sceglilo in app');
    expect(
      buildRidePushNotification('rideConfirmed', {
        pollId: 'poll-1',
        passengerName: 'Luca',
        driverName: 'Andrea',
        broadcast: true,
      }).body,
    ).toContain('ha scelto te');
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

  it('risultato inserito avvisa giocanti escluso chiamante; tabellino pronto solo admin', () => {
    const playedMatch = { ...match, resultEntered: true, playedPlayerIds: ['domenico', 'andrea', 'luca'] };
    expect(
      selectPushRecipients(subscriptions, 'resultEntered', playedMatch, 'domenico').map((s) => s.uid),
    ).toEqual(['andrea', 'luca']);
    expect(buildPushNotification('resultEntered', playedMatch)).toMatchObject({
      title: 'Risultato inserito',
      body: expect.stringContaining('entro 12 ore'),
    });
    expect(
      selectPushRecipients(subscriptions, 'tabellinoReady', playedMatch, 'andrea', 'domenico').map((s) => s.uid),
    ).toEqual(['domenico']);
    expect(
      selectPushRecipients(subscriptions, 'tabellinoReady', playedMatch, 'domenico', 'domenico'),
    ).toEqual([]);
    expect(buildPushNotification('tabellinoReady', playedMatch).title).toBe('Tabellino pronto');
  });
});
