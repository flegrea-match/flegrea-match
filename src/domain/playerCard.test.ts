import { describe, expect, it } from 'vitest';
import { computePlayerCard, voteToCardScore } from './playerCard';
import type { PlayerFormEntry } from './playerInsights';

const form = (votes: Array<number | null>): PlayerFormEntry[] =>
  votes.map((vote, index) => ({
    matchId: `m${index}`,
    isoDate: '2026-12-15',
    label: '15 Dic • 5v5',
    result: 'V',
    vote,
    goals: 0,
    isMvp: false,
  }));

describe('carta giocatore', () => {
  it('scala voto trasparente: 6 neutro, 7 buono, 8 ottimo', () => {
    expect(voteToCardScore(6)).toBe(65);
    expect(voteToCardScore(7)).toBe(78);
    expect(voteToCardScore(8)).toBe(88);
    expect(voteToCardScore(0)).toBe(65);
  });

  it('overall alto e tier oro con medie alte e presenze', () => {
    const card = computePlayerCard(
      { presenze: 12, gol: 14, mediaVoto: 7.8, mediaFantavoto: 8.2, mvpCount: 4 },
      form([8, 7.5, 8.5]),
    );
    expect(card.overall).toBeGreaterThanOrEqual(80);
    expect(card.tier).toBe('oro');
    expect(card.stats.map((s) => s.key)).toEqual(['VOT', 'FV', 'GOL', 'PRE', 'MVP', 'FOR']);
    expect(card.breakdown.reduce((acc, c) => acc + c.weight, 0)).toBeCloseTo(1);
  });

  it('senza presenze overall provvisorio neutro, nessun dato inventato', () => {
    const card = computePlayerCard(
      { presenze: 0, gol: 0, mediaVoto: 0, mediaFantavoto: 0, mvpCount: 0 },
      [],
    );
    expect(card.overall).toBe(65);
    expect(card.provisional).toBe(true);
    expect(card.stats.find((s) => s.key === 'VOT')?.detail).toBe('—');
  });

  it('forma recente sotto 5,5 = carta crisi', () => {
    const card = computePlayerCard(
      { presenze: 6, gol: 1, mediaVoto: 6.4, mediaFantavoto: 6.4, mvpCount: 0 },
      form([5, 5.5, 5]),
    );
    expect(card.tier).toBe('crisi');
  });

  it('poche presenze ritirano overall verso il neutro', () => {
    const oneMatch = computePlayerCard(
      { presenze: 1, gol: 3, mediaVoto: 9, mediaFantavoto: 10, mvpCount: 1 },
      form([9]),
    );
    const manyMatches = computePlayerCard(
      { presenze: 15, gol: 30, mediaVoto: 9, mediaFantavoto: 10, mvpCount: 5 },
      form([9, 9, 9]),
    );
    expect(oneMatch.overall).toBeLessThan(manyMatches.overall);
  });
});
