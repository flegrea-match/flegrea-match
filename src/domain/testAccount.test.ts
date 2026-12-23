import { describe, expect, it } from 'vitest';
import firestoreRules from '../../firestore.rules?raw';
import { TEST_ACCOUNT_EMAIL } from './constants';
import {
  isPlayableMember,
  isTestAccountEmail,
  isTestAccountProfile,
  playablePlayers,
  testAccountUids,
} from './testAccount';
import { getCardRatingPromptState } from './cardRatingPrompt';
import { rankSimulationPlayers } from './simulationStats';
import { rankPlayers } from './stats';
import {
  sanitizeAwardVotesForTestAccounts,
  sanitizeCardRatingsForTestAccounts,
  sanitizeCarpoolForTestAccounts,
  sanitizeMatchForTestAccounts,
  sanitizeMatchVotesForTestAccounts,
  sanitizePollForTestAccounts,
} from './testAccountData';
import type { MatchRecord, Player } from './types';

function player(id: string, patch: Partial<Player> = {}): Player {
  return {
    id,
    uid: id,
    name: id,
    nick: id,
    email: `${id}@example.com`,
    groupId: 'brotherhood',
    jerseyNumber: 1,
    favoriteRoles: ['CEN'],
    role: 'CEN',
    avatarUrl: '',
    avatarGradient: 'from-emerald-400 to-teal-600',
    color: 'from-emerald-400 to-teal-600',
    isProfileCompleted: true,
    history: [],
    ...patch,
  };
}

describe('account test invisibile', () => {
  it('riconosce FlegreaTester da email anche senza flag/migrazione', () => {
    expect(isTestAccountEmail(` ${TEST_ACCOUNT_EMAIL.toUpperCase()} `)).toBe(true);
    expect(isTestAccountProfile({ email: TEST_ACCOUNT_EMAIL })).toBe(true);
    expect(isTestAccountProfile({ email: 'altro@example.com', isTestAccount: true })).toBe(true);
    expect(isTestAccountProfile({ email: 'altro@example.com' })).toBe(false);
  });

  it('esclude solo il tester dai giocatori reali selezionabili', () => {
    const tester = player('tester', { email: TEST_ACCOUNT_EMAIL, jerseyNumber: 99 });
    const real = player('real');
    const suspended = player('suspended', { suspended: true });
    expect(isPlayableMember(tester)).toBe(false);
    expect(isPlayableMember(real)).toBe(true);
    expect(playablePlayers([tester, real, suspended]).map((item) => item.id)).toEqual(['real']);
    expect([...testAccountUids([tester, real])]).toEqual(['tester']);
  });

  it('regole Firestore: tester leggibile ma non votante/target carte né partecipante', () => {
    expect(firestoreRules).toContain("email() == 'flegreamatch@gmail.com'");
    expect(firestoreRules).toContain('function isPlayableProfile(uid)');
    expect(firestoreRules).toContain('function isPlayableActor()');
    expect(firestoreRules).toContain('return isActive() && !isTestAccount();');
    expect(firestoreRules).toContain('isPlayableProfile(request.auth.uid)');
    expect(firestoreRules).toContain('isPlayableProfile(request.resource.data.targetUid)');
    expect(firestoreRules).toContain(
      'allow create, update: if isPlayableActor() && validCardRating();',
    );
    // Lettura carte membri attivi invariata: niente regressione overall.
    const cardBlock = firestoreRules.slice(
      firestoreRules.indexOf('match /cardRatings/{ratingId}'),
      firestoreRules.indexOf('// Risultati Simulatore'),
    );
    expect(cardBlock).toContain('allow read: if isActive();');
  });
  it('non conta nelle carte/Home e il tester non ha prompt valutazioni', () => {
    const me = player('me');
    const real = player('real');
    const tester = player('tester', { email: TEST_ACCOUNT_EMAIL });
    expect(getCardRatingPromptState('me', [me, real, tester], [])?.totalCount).toBe(1);
    expect(getCardRatingPromptState('tester', [me, real, tester], [])).toBeNull();
  });

  it('assente da Classifiche reali e Simulatore anche se passato nel pool', () => {
    const real = player('real');
    const tester = player('tester', { email: TEST_ACCOUNT_EMAIL });
    expect(rankPlayers([real, tester], 'presenze').map((entry) => entry.id)).toEqual(['real']);
    expect(
      rankSimulationPlayers([real, tester], [], 'presenze').map((entry) => entry.player.id),
    ).toEqual(['real']);
  });

  it('sanitizza dati legacy senza scrivere: partita, sondaggi, passaggi, voti e premi', () => {
    const ids = new Set(['tester']);
    const match: MatchRecord = {
      id: 'm1', groupId: 'brotherhood', mode: '5v5', isoDate: '2026-12-23',
      dateLabel: '23 Dic', time: '21:00', location: 'Innaro',
      createdBy: 'tester', createdByName: 'FlegreaTester', status: 'scheduled',
      attendance: { in: ['real', 'tester'], maybe: ['tester'], out: [] },
      selectedPlayerIds: ['real', 'tester'], playedPlayerIds: ['tester'],
      slotOverrides: { real: 'white-att', tester: 'black-att' },
      guestCount: 0, score: { teamA: 0, teamB: 0 },
      goalsByUser: { real: 1, tester: 2 }, finalMatchVotes: { tester: 10 },
      votedPlayerIds: ['real', 'tester'], completeVoterIds: ['tester'],
    };
    const cleanMatch = sanitizeMatchForTestAccounts(match, ids);
    expect(cleanMatch.createdBy).toBe('');
    expect(cleanMatch.attendance).toEqual({ in: ['real'], maybe: [], out: [] });
    expect(cleanMatch.selectedPlayerIds).toEqual(['real']);
    expect(cleanMatch.playedPlayerIds).toEqual([]);
    expect(cleanMatch.slotOverrides).toEqual({ real: 'white-att' });
    expect(cleanMatch.goalsByUser).toEqual({ real: 1 });
    expect(cleanMatch.finalMatchVotes).toEqual({});

    const poll = sanitizePollForTestAccounts({
      id: 'p1', groupId: 'brotherhood', question: 'Auto?', createdBy: 'tester',
      createdByName: 'FlegreaTester', status: 'open', options: [],
      votes: { real: 'yes', tester: 'yes' },
    }, ids);
    expect(poll.votes).toEqual({ real: 'yes' });
    expect(poll.createdByName).toBe('Account test');

    const carpool = sanitizeCarpoolForTestAccounts({
      drivers: [{ uid: 'tester' }, { uid: 'real' }],
      requests: [{
        passengerUid: 'real', driverUid: 'tester', status: 'accepted',
        mode: 'direct', responses: { tester: 'accepted' }, version: 1,
      }],
    }, ids);
    expect(carpool.drivers.map((driver) => driver.uid)).toEqual(['real']);
    expect(carpool.requests[0]).toMatchObject({
      driverUid: '', status: 'pending', mode: 'broadcast', responses: {},
    });

    expect(sanitizeMatchVotesForTestAccounts([
      { voterUid: 'tester', targetUid: 'real', vote: 10 },
      { voterUid: 'real', targetUid: 'tester', vote: 10 },
      { voterUid: 'real', targetUid: 'other', vote: 7 },
    ], ids)).toEqual([{ voterUid: 'real', targetUid: 'other', vote: 7 }]);
    expect(sanitizeAwardVotesForTestAccounts([
      { voterUid: 'real', choices: { goffo: 'tester', gasato: 'other' } },
      { voterUid: 'tester', choices: { goffo: 'real' } },
    ], ids)).toEqual([{ voterUid: 'real', choices: { gasato: 'other' } }]);
    expect(sanitizeCardRatingsForTestAccounts([
      { id: 'a', groupId: 'brotherhood', voterUid: 'tester', targetUid: 'real', kind: 'outfield', values: {} },
      { id: 'b', groupId: 'brotherhood', voterUid: 'real', targetUid: 'tester', kind: 'outfield', values: {} },
    ] as never, ids)).toEqual([]);
  });
});
