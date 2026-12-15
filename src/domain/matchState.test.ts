import { describe, expect, it } from 'vitest';
import {
  formatMatchCountdown,
  getDerivedMatchState,
  getMatchStartTime,
  getNearestMatch,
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

  it('voting è Pagelle aperte, voting scaduto/completed è Conclusa, legacy senza deadline resta aperta', () => {
    const start = getMatchStartTime(match());
    expect(getDerivedMatchState(match({ status: 'voting' }), start).label).toBe(
      'Pagelle aperte',
    );
    expect(
      getDerivedMatchState(
        match({ status: 'voting', votingDeadlineAtMs: start }),
        start,
      ).label,
    ).toBe('Conclusa');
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

describe('partita più vicina in Home e countdown', () => {
  const now = getMatchStartTime(match({ isoDate: '2026-12-16', time: '20:00' }));

  it('sceglie la futura più vicina, non una più lontana', () => {
    const nearest = getNearestMatch(
      [
        match({ id: 'lontana', isoDate: '2026-12-24', time: '21:00' }),
        match({ id: 'vicina', isoDate: '2026-12-17', time: '21:00' }),
        match({ id: 'media', isoDate: '2026-12-18', time: '21:00' }),
      ],
      now,
    );
    expect(nearest?.id).toBe('vicina');
  });

  it('dà priorità alla partita in corso rispetto alla prossima futura', () => {
    const nearest = getNearestMatch(
      [
        match({ id: 'futura', isoDate: '2026-12-16', time: '21:00' }),
        match({ id: 'in-corso', isoDate: '2026-12-16', time: '19:30' }),
      ],
      now,
    );
    expect(nearest?.id).toBe('in-corso');
  });

  it('esclude terminate, voting, completed e date non valide', () => {
    const nearest = getNearestMatch(
      [
        match({ id: 'terminata', isoDate: '2026-12-16', time: '18:00' }),
        match({ id: 'voting', isoDate: '2026-12-16', time: '20:30', status: 'voting' }),
        match({ id: 'completed', isoDate: '2026-12-16', time: '20:15', status: 'completed' }),
        match({ id: 'invalida', isoDate: 'non-una-data', time: '20:05' }),
        match({ id: 'valida', isoDate: '2026-12-17', time: '21:00' }),
      ],
      now,
    );
    expect(nearest?.id).toBe('valida');
    expect(getNearestMatch([], now)).toBeNull();
  });

  it('formatta il countdown oltre e sotto le 24 ore', () => {
    const start = getMatchStartTime(match({ isoDate: '2026-12-18', time: '21:00' }));
    expect(formatMatchCountdown(match({ isoDate: '2026-12-18', time: '21:00' }), start - (2 * 86_400 + 4 * 3_600 + 12 * 60) * 1000)).toBe('Tra 2g 4h 12m');
    expect(formatMatchCountdown(match({ isoDate: '2026-12-18', time: '21:00' }), start - (4 * 3_600 + 12 * 60 + 33) * 1000)).toBe('Tra 04:12:33');
    expect(formatMatchCountdown(match({ isoDate: '2026-12-18', time: '21:00' }), start - 90_000)).toBe('Tra 01:30');
  });

  it('durante la partita conta quanto manca alla fine, poi si spegne', () => {
    const start = getMatchStartTime(match());
    expect(formatMatchCountdown(match(), start + 17 * 60 * 1000 + 50_000)).toBe(
      'In corso · finisce tra 42:10',
    );
    expect(formatMatchCountdown(match(), start + 60 * 60 * 1000)).toBe('');
  });
});
