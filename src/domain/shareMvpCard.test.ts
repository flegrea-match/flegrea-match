import { describe, expect, it } from 'vitest';
import { buildMvpCardModels } from './shareMvpCard';
import type { CardRating } from './playerCard';
import type { MatchRecord, Player } from './types';

function match(overrides: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: 'm1', groupId: 'brotherhood', mode: '5v5', isoDate: '2026-12-15',
    dateLabel: 'Martedì 15 dicembre', time: '21:00', location: 'Innaro',
    createdBy: 'a', createdByName: 'Domenico', status: 'completed',
    attendance: { in: ['a', 'b', 'c'], maybe: [], out: [] },
    playedPlayerIds: ['a', 'b', 'c'], guestCount: 0,
    score: { teamA: 2, teamB: 1 },
    goalsByUser: { a: 1, b: 1, c: 0 },
    finalMatchVotes: { a: 7, b: 6.5, c: 6 },
    ...overrides,
  };
}

const player = (id: string, name: string): Player => ({
  id, uid: id, name, nick: name, role: 'ATT', email: `${id}@example.test`,
  groupId: 'brotherhood', jerseyNumber: 9, favoriteRoles: ['ATT'],
  avatarUrl: '/avatars/mertens.webp', avatarGradient: 'from-amber-400 to-orange-600',
  color: 'from-amber-400 to-orange-600', isProfileCompleted: true, history: [],
});

const players = [player('a', 'Giugnostelia'), player('b', 'Domenico'), player('c', 'Antonio')];
const ratings: CardRating[] = [{
  id: 'b_a', groupId: 'brotherhood', voterUid: 'b', targetUid: 'a', kind: 'outfield',
  values: { VEL: 80, TIR: 82, PAS: 76, DRI: 84, DIF: 60, FIS: 72 },
  skillStars: 4, weakFootStars: 3,
}, {
  id: 'c_a', groupId: 'brotherhood', voterUid: 'c', targetUid: 'a', kind: 'outfield',
  values: { VEL: 80, TIR: 82, PAS: 76, DRI: 84, DIF: 60, FIS: 72 },
  skillStars: 3, weakFootStars: 2,
}];

describe('carta speciale MVP', () => {
  it('crea carta oro derivata solo a pagelle concluse', () => {
    const [model] = buildMvpCardModels(match(), players, ratings);
    expect(model).toMatchObject({
      playerId: 'a', name: 'Giugnostelia', overall: 76, overallLabel: '76',
      voteLabel: '7,0', goals: 1, fantavotoLabel: '7,75',
      scoreLine: 'Bianchi 2 — 1 Neri', width: 1080, height: 1350, shared: false,
      skillStars: 3.5, weakFootStars: 2.5, skillStarsLabel: '3,5', weakFootStarsLabel: '2,5',
    });
    expect(model.fileName).toBe('flegreamatch-mvp-giugnostelia-2026-12-15.png');
    expect(model).not.toHaveProperty('shareText');
    expect(buildMvpCardModels(match({ status: 'voting' }), players, ratings)).toEqual([]);
    expect(buildMvpCardModels(match({ status: 'scheduled' }), players, ratings)).toEqual([]);
  });

  it('MVP condivisi: un modello per ciascuno, condivisione singola', () => {
    const models = buildMvpCardModels(
      match({ finalMatchVotes: { a: 7, b: 7, c: 6 } }),
      players,
    );
    expect(models.map((model) => model.playerId)).toEqual(['a', 'b']);
    expect(models.every((model) => model.shared)).toBe(true);
    expect(models[0].overallLabel).toContain('*');
  });
});
