import { describe, expect, it } from 'vitest';
import { buildPlayerHistory, computePlayerStats, mergeMatchVote, rankPlayers } from './stats';
import type { MatchRecord, Player } from './types';
import type { CardRating } from './playerCard';

const player: Player = {
  id: 'player-1',
  uid: 'player-1',
  name: 'Giocatore Uno',
  nick: 'Uno',
  role: 'CEN',
  email: 'uno@example.test',
  groupId: 'brotherhood',
  jerseyNumber: 10,
  favoriteRoles: ['CEN'],
  avatarUrl: '',
  avatarGradient: 'from-emerald-400 to-teal-600',
  color: 'from-emerald-400 to-teal-600',
  isProfileCompleted: true,
  history: [
    { matchId: 'm1', isoDate: '2026-12-11', label: '11 Dic • 5v5', goals: 2, ownGoals: 0, matchVote: 7.6, fantavoto: 7.6 },
    { matchId: 'm2', isoDate: '2026-12-04', label: '04 Dic • 5v5', goals: 1, ownGoals: 0, matchVote: 7.2, fantavoto: 7.2 },
    { matchId: 'm3', isoDate: '2026-11-27', label: '27 Nov • 8v8 Ext', goals: 1, ownGoals: 0, matchVote: 7.8, fantavoto: 7.8 },
  ],
};

describe('computePlayerStats', () => {
  it('calcola presenze, gol e media voto su tutto lo storico', () => {
    const stats = computePlayerStats(player);
    expect(stats.presenze).toBe(3);
    expect(stats.gol).toBe(4);
    expect(stats.mediaVoto).toBeCloseTo((7.6 + 7.2 + 7.8) / 3);
  });


});

describe('rankPlayers', () => {
  it('ordina per la metrica richiesta', () => {
    const other: Player = {
      ...player,
      id: 'player-2',
      uid: 'player-2',
      name: 'Giocatore Due',
      history: [
        { matchId: 'm1', isoDate: '2026-12-11', label: '11 Dic • 5v5', goals: 0, ownGoals: 0, matchVote: 8.0, fantavoto: 8.0 },
      ],
    };
    expect(rankPlayers([player, other], 'mediaVoto')[0].name).toBe('Giocatore Due');
    expect(rankPlayers([player, other], 'gol')[0].name).toBe('Giocatore Uno');
    expect(rankPlayers([other, player], 'presenze')[0].name).toBe('Giocatore Uno');
  });

  it('ordina sempre decrescente e spareggia con le altre metriche', () => {
    const mk = (id: string, name: string, history: Player['history']): Player => ({
      ...player,
      id,
      uid: id,
      name,
      history,
    });
    const a = mk('a', 'Alfa', [
      { matchId: 'm1', isoDate: '2026-12-11', label: 'x', goals: 1, ownGoals: 0, matchVote: 8, fantavoto: 8 },
    ]);
    const b = mk('b', 'Beta', [
      { matchId: 'm1', isoDate: '2026-12-11', label: 'x', goals: 3, ownGoals: 0, matchVote: 8, fantavoto: 8 },
    ]);
    const c = mk('c', 'Gamma', [
      { matchId: 'm1', isoDate: '2026-12-11', label: 'x', goals: 0, ownGoals: 0, matchVote: 6, fantavoto: 6 },
      { matchId: 'm2', isoDate: '2026-12-04', label: 'y', goals: 0, ownGoals: 0, matchVote: 6, fantavoto: 6 },
    ]);
    // A parità di media voto vince chi ha più gol; presenze decrescenti.
    expect(rankPlayers([a, b, c], 'mediaVoto').map((p) => p.name)).toEqual([
      'Beta',
      'Alfa',
      'Gamma',
    ]);
    expect(rankPlayers([a, b, c], 'gol').map((p) => p.name)).toEqual([
      'Beta',
      'Alfa',
      'Gamma',
    ]);
    expect(rankPlayers([a, b, c], 'presenze')[0].name).toBe('Gamma');
  });
  it('ordina per overall carta decrescente e spareggia con i votanti reali', () => {
    const mk = (id: string, name: string): Player => ({ ...player, id, uid: id, name, favoriteRoles: ['ATT'], history: [] });
    const rated = mk('rated', 'Valutato');
    const provisional = mk('provisional', 'Provvisorio');
    const low = mk('low', 'Basso');
    const rating = (voterUid: string, targetUid: string, value: number): CardRating => ({
      id: `${voterUid}_${targetUid}`,
      groupId: 'brotherhood',
      voterUid,
      targetUid,
      kind: 'outfield',
      values: { VEL: value, TIR: value, PAS: value, DRI: value, DIF: value, FIS: value },
    });
    // ATT provvisorio = 68: a parità di overall vince chi ha voti reali.
    const ranked = rankPlayers(
      [provisional, low, rated],
      'overall',
      [],
      [rating('v1', 'rated', 68), rating('v1', 'low', 52)],
    );
    expect(ranked.map((entry) => [entry.name, entry.card.overall, entry.card.provisional])).toEqual([
      ['Valutato', 68, false],
      ['Provvisorio', 68, true],
      ['Basso', 52, false],
    ]);
  });
});

describe('mergeMatchVote', () => {
  it('ricalcola la media partita con un voto in più', () => {
    expect(mergeMatchVote(7.6, 7, 8.4)).toBe(7.7);
  });
});


const completedMatch: MatchRecord = {
  id: 'match-1',
  groupId: 'brotherhood',
  mode: '5v5',
  isoDate: '2026-12-11',
  dateLabel: '11 Dic',
  time: '21:00',
  location: 'Campo di prova',
  createdBy: 'player-1',
  createdByName: 'Giocatore Uno',
  status: 'completed',
  attendance: { in: ['player-1'], maybe: [], out: [] },
  guestCount: 0,
  score: { teamA: 3, teamB: 2 },
  goalsByUser: { 'player-1': 2 },
  ownGoalsByUser: { 'player-1': 1 },
  finalMatchVotes: { 'player-1': 7.6 },
};

describe('buildPlayerHistory', () => {
  it('deriva presenze, gol e voto da completate e voting scadute finalizzate in derivata', () => {
    const history = buildPlayerHistory(
      'player-1',
      [
        completedMatch,
        { ...completedMatch, id: 'match-2', status: 'voting', votingDeadlineAtMs: 1 },
        { ...completedMatch, id: 'match-open', status: 'voting' },
        { ...completedMatch, id: 'match-3', attendance: { in: [], maybe: [], out: ['player-1'] } },
      ],
      player,
      [player],
    );
    expect(history).toHaveLength(2);
    expect(history[0]).toMatchObject({ goals: 2, ownGoals: 1, matchVote: 7.6, fantavoto: 8.1 });
  });

  it('esclude dalle statistiche chi era confermato ma non ha giocato', () => {
    const match = {
      ...completedMatch,
      attendance: { in: ['player-1', 'player-2'], maybe: [], out: [] },
      selectedPlayerIds: ['player-1'],
      playedPlayerIds: ['player-1'],
      goalsByUser: { 'player-1': 2, 'player-2': 5 },
      finalMatchVotes: { 'player-1': 7.6, 'player-2': 10 },
    };
    expect(buildPlayerHistory('player-2', [match])).toEqual([]);
    expect(buildPlayerHistory('player-1', [match])).toHaveLength(1);
  });
});
