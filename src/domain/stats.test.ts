import { describe, expect, it } from 'vitest';
import { computePlayerStats, mergeMatchVote, rankPlayers } from './stats';
import type { Player } from './types';

const player: Player = {
  id: '1',
  name: 'Domenico',
  nick: 'Dom',
  role: 'CEN',
  color: 'from-emerald-400 to-teal-600',
  history: [
    { matchId: 'm1', isoDate: '2026-12-11', label: '11 Dic • 5v5', goals: 2, matchVote: 7.6 },
    { matchId: 'm2', isoDate: '2026-12-04', label: '04 Dic • 5v5', goals: 1, matchVote: 7.2 },
    { matchId: 'm3', isoDate: '2026-11-27', label: '27 Nov • 8v8 Ext', goals: 1, matchVote: 7.8 },
  ],
};

describe('computePlayerStats', () => {
  it('calcola presenze, gol e media voto su tutto lo storico', () => {
    const stats = computePlayerStats(player);
    expect(stats.presenze).toBe(3);
    expect(stats.gol).toBe(4);
    expect(stats.mediaVoto).toBeCloseTo((7.6 + 7.2 + 7.8) / 3);
  });

  it('filtra per intervallo di date', () => {
    const stats = computePlayerStats(player, '2026-12-01', '2026-12-31');
    expect(stats.presenze).toBe(2);
    expect(stats.gol).toBe(3);
    expect(stats.mediaVoto).toBeCloseTo(7.4);
  });

  it('restituisce zeri se nessuna partita cade nell’intervallo', () => {
    const stats = computePlayerStats(player, '2027-01-01', '');
    expect(stats).toMatchObject({ presenze: 0, gol: 0, mediaVoto: 0 });
  });
});

describe('rankPlayers', () => {
  it('ordina per la metrica richiesta', () => {
    const other: Player = {
      ...player,
      id: '2',
      name: 'Marco',
      history: [
        { matchId: 'm1', isoDate: '2026-12-11', label: '11 Dic • 5v5', goals: 0, matchVote: 8.0 },
      ],
    };
    expect(rankPlayers([player, other], 'mediaVoto')[0].name).toBe('Marco');
    expect(rankPlayers([player, other], 'gol')[0].name).toBe('Domenico');
  });
});

describe('mergeMatchVote', () => {
  it('ricalcola la media partita con un voto in più', () => {
    expect(mergeMatchVote(7.6, 7, 8.4)).toBe(7.7);
  });
});
