import { describe, expect, it } from 'vitest';
import {
  computeFantavoto,
  fantavotoBreakdownText,
  getMatchTopFlopFantavoto,
} from './fantavoto';
import { validateOwnGoalCount } from './resultGoals';
import type { MatchRecord, Player } from './types';

const player = (id: string, fixed = false): Player => ({
  id,
  uid: id,
  name: id.toUpperCase(),
  nick: id,
  role: fixed ? 'POR' : 'ATT',
  email: `${id}@example.test`,
  groupId: 'brotherhood',
  jerseyNumber: 1,
  favoriteRoles: [fixed ? 'POR' : 'ATT'],
  avatarUrl: '',
  avatarGradient: '',
  color: '',
  isProfileCompleted: true,
  isFixedGoalkeeper: fixed,
  history: [],
});

describe('fantavoto definitivo Beta 0.9', () => {
  it('gol +0,25 cap +3, MVP +0,50, autogol -0,50 ciascuno', () => {
    const result = computeFantavoto({
      baseVote: 7,
      goals: 20,
      ownGoals: 2,
      isMvp: true,
    });
    expect(result.lines).toEqual([
      expect.objectContaining({ key: 'goals', amount: 3, capped: true }),
      expect.objectContaining({ key: 'ownGoals', amount: -1, capped: false }),
      expect.objectContaining({ key: 'mvp', amount: 0.5 }),
    ]);
    expect(result.appliedBonus).toBe(2.5);
    expect(result.fantavoto).toBe(9.5);
    expect(fantavotoBreakdownText(result)).toContain('2 autogol −1,00');
  });

  it('portiere fisso: solo parate clamorose +0,25 ciascuna', () => {
    const result = computeFantavoto({
      baseVote: 6.5,
      spectacularSaves: 3,
      ownGoals: 1,
    });
    expect(result.lines.map((line) => [line.key, line.amount])).toEqual([
      ['ownGoals', -0.5],
      ['spectacularSaves', 0.75],
    ]);
    expect(result.fantavoto).toBe(6.75);
  });

  it('valida autogol propri entro i gol avversari', () => {
    expect(validateOwnGoalCount(2, 3)).toEqual({ ok: true, value: 2 });
    expect(validateOwnGoalCount(4, 3).ok).toBe(false);
    expect(validateOwnGoalCount(-1, 3).ok).toBe(false);
    expect(validateOwnGoalCount(1.5, 3).ok).toBe(false);
  });

  it('Top5/Flop5 da fantavoto, portiere fisso e autogol inclusi', () => {
    const players = [
      player('keeper', true),
      ...Array.from({ length: 9 }, (_, index) => player(`p${index + 1}`)),
    ];
    const ids = players.map((item) => item.id);
    const match: MatchRecord = {
      id: 'm1',
      groupId: 'brotherhood',
      mode: '5v5',
      isoDate: '2026-12-18',
      dateLabel: '18 Dic',
      time: '21:00',
      location: 'Innaro',
      createdBy: 'p1',
      createdByName: 'P1',
      status: 'voting',
      votingDeadlineAtMs: 1,
      attendance: { in: ids, maybe: [], out: [] },
      playedPlayerIds: ids,
      slotOverrides: { keeper: 'white-por' },
      guestCount: 0,
      score: { teamA: 5, teamB: 2 },
      resultEntered: true,
      goalsByUser: { p1: 5 },
      ownGoalsByUser: { p9: 2 },
      savesByUser: { keeper: 2 },
      penaltySavesByUser: { keeper: 1 },
      finalMatchVotes: Object.fromEntries(ids.map((id, index) => [id, 8 - index * 0.25])),
    };
    const { top, flop } = getMatchTopFlopFantavoto(match, players);
    expect(top).toHaveLength(5);
    expect(flop).toHaveLength(5);
    expect(top[0].playerId).toBe('keeper');
    expect(top[0].fantavoto).toBe(9);
    expect(flop[0].playerId).toBe('p9');
    expect(flop[0].fantavoto).toBe(4.75);
    expect(flop[0].ownGoals).toBe(2);
  });
});
