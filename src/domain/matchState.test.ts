import { describe, expect, it } from 'vitest';
import {
  getDerivedMatchState,
  getMatchStartTime,
  getVotingTargets,
  sortMatchesDescending,
} from './matchState.js';
import type { MatchRecord, Player } from './types.js';

function match(overrides: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: 'match-1',
    groupId: 'brotherhood',
    mode: '5v5',
    isoDate: '2026-12-18',
    dateLabel: 'Venerdì 18 dicembre',
    time: '21:00',
    location: 'Innaro',
    createdBy: 'domenico',
    createdByName: 'Domenico',
    status: 'scheduled',
    attendance: { in: ['domenico', 'andrea'], maybe: [], out: [] },
    selectedPlayerIds: ['domenico', 'andrea'],
    guestCount: 0,
    score: { teamA: 0, teamB: 0 },
    goalsByUser: {},
    finalMatchVotes: {},
    ...overrides,
  };
}

function player(id: string): Player {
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
    avatarGradient: '',
    color: '',
    isProfileCompleted: true,
    history: [],
  };
}

describe('stato derivato partita', () => {
  it('ordina per data e ora decrescente, con id stabile a parità', () => {
    const sorted = sortMatchesDescending([
      match({ id: 'vecchia', isoDate: '2026-12-10', time: '21:00' }),
      match({ id: 'b-stesso-orario', isoDate: '2026-12-18', time: '21:00' }),
      match({ id: 'recente', isoDate: '2026-12-20', time: '19:00' }),
      match({ id: 'a-stesso-orario', isoDate: '2026-12-18', time: '21:00' }),
      match({ id: 'stesso-giorno-prima', isoDate: '2026-12-18', time: '20:00' }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual([
      'recente',
      'a-stesso-orario',
      'b-stesso-orario',
      'stesso-giorno-prima',
      'vecchia',
    ]);
  });

  it('prima dell’inizio è Programmata e durante la prima ora In corso', () => {
    const start = getMatchStartTime(match());
    expect(getDerivedMatchState(match(), start - 1).label).toBe('Programmata');
    expect(getDerivedMatchState(match(), start).label).toBe('In corso');
    expect(getDerivedMatchState(match(), start + 59 * 60 * 1000).isEnded).toBe(false);
  });

  it('a inizio+1h esatto è automaticamente Terminata anche se scheduled', () => {
    const start = getMatchStartTime(match());
    const state = getDerivedMatchState(match(), start + 60 * 60 * 1000);
    expect(state.kind).toBe('ended');
    expect(state.label).toBe('Terminata');
    expect(state.isEnded).toBe(true);
  });

  it('voting è Terminata con pagelle aperte e completed è Conclusa', () => {
    const start = getMatchStartTime(match());
    expect(getDerivedMatchState(match({ status: 'voting' }), start).label).toBe(
      'Terminata · Pagelle aperte',
    );
    expect(getDerivedMatchState(match({ status: 'completed' }), start).label).toBe('Conclusa');
  });
});

describe('giocatori votabili', () => {
  it('esclude esterni non registrati, sé stesso e chi non ha giocato', () => {
    const voting = match({
      status: 'voting',
      playedPlayerIds: ['domenico', 'andrea', 'guest-1'],
      attendance: { in: ['domenico', 'andrea', 'marco'], maybe: [], out: [] },
    });
    const targets = getVotingTargets(
      voting,
      [player('domenico'), player('andrea'), player('marco')],
      'domenico',
    );
    expect(targets.map((target) => target.id)).toEqual(['andrea']);
  });

  it('chi non ha giocato non può votare nessuno', () => {
    const voting = match({ status: 'voting', playedPlayerIds: ['domenico', 'andrea'] });
    expect(
      getVotingTargets(voting, [player('domenico'), player('andrea'), player('marco')], 'marco'),
    ).toEqual([]);
  });
});
