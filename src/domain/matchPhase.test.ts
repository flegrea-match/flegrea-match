import { describe, expect, it } from 'vitest';
import { getMatchPhase } from './matchPhase';
import { getMatchStartTime } from './matchState';
import type { MatchRecord, Player } from './types';

function player(id: string): Player {
  return {
    id,
    uid: id,
    name: id.toUpperCase(),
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

function match(patch: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: 'm1',
    groupId: 'brotherhood',
    mode: '5v5',
    isoDate: '2026-12-18',
    dateLabel: 'Venerdì 18 dicembre',
    time: '21:00',
    location: 'Innaro',
    createdBy: 'a',
    createdByName: 'A',
    status: 'scheduled',
    attendance: { in: ['a', 'b'], maybe: [], out: [] },
    selectedPlayerIds: ['a', 'b'],
    playedPlayerIds: ['a', 'b'],
    guestCount: 0,
    score: { teamA: 1, teamB: 0 },
    goalsByUser: {},
    teamAssignments: { a: 'teamA', b: 'teamB' },
    finalMatchVotes: {},
    ...patch,
  };
}

const players = [player('a'), player('b')];

describe('fase unica partita', () => {
  it('Da giocare / In corso con formazione libera fino a fine partita', () => {
    const start = getMatchStartTime(match());
    expect(getMatchPhase(match(), players, { uid: 'a' }, start - 1)).toMatchObject({
      kind: 'toPlay',
      label: 'Da giocare',
      nextAction: 'confirmPresence',
    });
    expect(getMatchPhase(match(), players, { uid: 'a' }, start)).toMatchObject({
      kind: 'inProgress',
      label: 'In corso',
      nextActionLabel: 'Formazione libera fino a fine partita',
    });
  });

  it('Risultato da segnare: azione solo creatore/admin', () => {
    const start = getMatchStartTime(match());
    const ended = start + 60 * 60 * 1000;
    expect(getMatchPhase(match(), players, { uid: 'a' }, ended)).toMatchObject({
      kind: 'resultToEnter',
      label: 'Risultato da segnare',
      nextAction: 'enterResult',
    });
    expect(getMatchPhase(match(), players, { uid: 'b' }, ended).nextActionLabel).toBe(
      'In attesa del risultato',
    );
  });

  it('Gol da dichiarare, poi Pronta per le pagelle dopo zero automatico 12h', () => {
    const start = getMatchStartTime(match());
    const ended = start + 60 * 60 * 1000;
    const entered = match({
      resultEntered: true,
      resultEnteredAtMs: ended,
      goalsByUser: { a: 1 },
      goalDeclarationPlayerIds: ['a'],
    });
    expect(getMatchPhase(entered, players, { uid: 'b' }, ended + 1)).toMatchObject({
      kind: 'goalsToDeclare',
      label: 'Gol da dichiarare',
      nextAction: 'declareGoals',
    });
    const expired = getMatchPhase(
      entered,
      players,
      { uid: 'admin', isAdmin: true },
      ended + 12 * 60 * 60 * 1000,
    );
    expect(expired).toMatchObject({
      kind: 'readyForVoting',
      label: 'Pronta per le pagelle',
      nextAction: 'openVoting',
      declarationsExpired: true,
      autoZeroPlayerIds: ['b'],
    });
  });

  it('Pagelle aperte e Conclusa automatica a scadenza', () => {
    const voting = match({
      status: 'voting',
      resultEntered: true,
      votingDeadlineAtMs: 5000,
      completeVoterIds: ['a'],
    });
    expect(getMatchPhase(voting, players, { uid: 'b' }, 4999)).toMatchObject({
      kind: 'votingOpen',
      label: 'Pagelle aperte',
      nextAction: 'vote',
    });
    expect(getMatchPhase(voting, players, { uid: 'b' }, 5000)).toMatchObject({
      kind: 'completed',
      label: 'Conclusa',
      nextAction: 'viewPagelle',
    });
    expect(
      getMatchPhase(match({ status: 'voting' }), players, { uid: 'b' }, 999999).kind,
    ).toBe('votingOpen');
  });
});
