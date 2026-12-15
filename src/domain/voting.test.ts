import { describe, expect, it } from 'vitest';
import {
  completeVoterIdsFromVotes,
  computeFinalMatchVotes,
  formatVotingCountdown,
  getOpenVotingMatches,
  getVotingCoverage,
  isEffectivelyCompleted,
  isValidVotingDurationHours,
  isVotingExpired,
  isVotingComplete,
  isVotingOpen,
  submittedVoterIds,
  votingDeadlineFromHours,
} from './voting';

describe('pagelle con scadenza 3-12 ore e finalizzazione automatica', () => {
  it('accetta solo ore intere tra 3 e 12', () => {
    expect(isValidVotingDurationHours(2)).toBe(false);
    expect(isValidVotingDurationHours(3)).toBe(true);
    expect(isValidVotingDurationHours(12)).toBe(true);
    expect(isValidVotingDurationHours(13)).toBe(false);
    expect(isValidVotingDurationHours(6.5)).toBe(false);
    expect(votingDeadlineFromHours(1000, 3)).toBe(1000 + 3 * 3600000);
  });

  it('tratta la scadenza come chiusura voti anche prima della finalizzazione', () => {
    const match = { status: 'voting' as const, votingDeadlineAtMs: 5000 };
    expect(isVotingOpen(match, 4999)).toBe(true);
    expect(isVotingExpired(match, 5000)).toBe(true);
    expect(isVotingOpen(match, 5000)).toBe(false);
    expect(formatVotingCountdown(5000, 5000)).toBe('Scadenza raggiunta');
    expect(isEffectivelyCompleted(match, 4999)).toBe(false);
    expect(isEffectivelyCompleted(match, 5000)).toBe(true);
    expect(isEffectivelyCompleted({ status: 'voting' }, 999999)).toBe(false);
  });

  it('calcola medie con voti mancanti = 6 implicito, solo giocanti e senza autovoti', () => {
    const votes = [
      { voterUid: 'a', targetUid: 'b', vote: 8 },
      { voterUid: 'c', targetUid: 'b', vote: 6 },
      { voterUid: 'b', targetUid: 'b', vote: 10 },
      { voterUid: 'x', targetUid: 'b', vote: 10 },
      { voterUid: 'b', targetUid: 'a', vote: 7.5 },
    ];
    expect(computeFinalMatchVotes(['a', 'b', 'c'], votes)).toEqual({ a: 7, b: 7, c: 6 });
    expect(submittedVoterIds(['a', 'b', 'c'], votes).sort()).toEqual(['a', 'b', 'c']);
    expect(getVotingCoverage(['a', 'b', 'c'], votes)).toMatchObject({
      explicitVoterIds: ['a', 'c', 'b'],
      missingVoterIds: [],
      explicitVotes: 3,
      implicitVotes: 3,
      totalVotes: 6,
    });
  });

  it('arrotonda la media al mezzo voto più vicino', () => {
    const players = ['a', 'b', 'c', 'd', 'e'];
    const votesFor = (values: number[]) =>
      values.map((vote, index) => ({
        voterUid: players[index + 1],
        targetUid: 'a',
        vote,
      }));
    // media 6.625 -> 6.5 ; media 6.875 -> 7 ; media 6.25 -> 6.5
    expect(computeFinalMatchVotes(players, votesFor([6.5, 6.5, 7, 6.5])).a).toBe(6.5);
    expect(computeFinalMatchVotes(players, votesFor([7, 7, 6.5, 7])).a).toBe(7);
    expect(computeFinalMatchVotes(players, votesFor([6, 6.5, 6, 6.5])).a).toBe(6.5);
  });

  it('se nessuno vota tutti hanno media base 6; singolo giocante 6', () => {
    expect(computeFinalMatchVotes(['a', 'b', 'c'], [])).toEqual({ a: 6, b: 6, c: 6 });
    expect(computeFinalMatchVotes(['a'], [])).toEqual({ a: 6 });
    expect(getVotingCoverage(['a', 'b'], [])).toMatchObject({
      explicitVoterIds: [],
      missingVoterIds: ['a', 'b'],
      explicitVotes: 0,
      implicitVotes: 2,
      totalVotes: 2,
    });
  });

  it('chiusura automatica solo se tutti hanno votato tutti gli altri', () => {
    const partial = [
      { voterUid: 'a', targetUid: 'b', vote: 8 },
      { voterUid: 'a', targetUid: 'c', vote: 7 },
      { voterUid: 'b', targetUid: 'a', vote: 7 },
      { voterUid: 'b', targetUid: 'c', vote: 7 },
      { voterUid: 'c', targetUid: 'a', vote: 7 },
    ];
    expect(completeVoterIdsFromVotes(['a', 'b', 'c'], partial)).toEqual(['a', 'b']);
    expect(isVotingComplete(['a', 'b', 'c'], partial)).toBe(false);
    const complete = [...partial, { voterUid: 'c', targetUid: 'b', vote: 6 }];
    expect(completeVoterIdsFromVotes(['a', 'b', 'c'], complete)).toEqual(['a', 'b', 'c']);
    expect(isVotingComplete(['a', 'b', 'c'], complete)).toBe(true);
    expect(isVotingComplete(['a'], [])).toBe(false);
  });
});


describe('card Home pagelle aperte', () => {
  const base = {
    groupId: 'brotherhood',
    mode: '5v5' as const,
    dateLabel: 'Venerdì',
    time: '21:00',
    location: 'Innaro',
    createdBy: 'a',
    createdByName: 'A',
    attendance: { in: ['a', 'b'], maybe: [], out: [] },
    guestCount: 0,
    score: { teamA: 1, teamB: 0 },
    goalsByUser: {},
    finalMatchVotes: {},
  };
  it('mostra solo voting non scadute ordinate per scadenza', () => {
    const matches = [
      { ...base, id: 'late', isoDate: '2026-12-18', status: 'voting' as const, votingDeadlineAtMs: 9000 },
      { ...base, id: 'expired', isoDate: '2026-12-17', status: 'voting' as const, votingDeadlineAtMs: 1000 },
      { ...base, id: 'soon', isoDate: '2026-12-16', status: 'voting' as const, votingDeadlineAtMs: 3000 },
      { ...base, id: 'done', isoDate: '2026-12-15', status: 'completed' as const, votingDeadlineAtMs: 2000 },
      { ...base, id: 'legacy', isoDate: '2026-12-19', status: 'voting' as const },
    ];
    expect(getOpenVotingMatches(matches, 2000).map((match) => match.id)).toEqual([
      'soon',
      'late',
      'legacy',
    ]);
  });
});
