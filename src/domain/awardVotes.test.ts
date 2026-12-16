import { describe, expect, it } from 'vitest';
import { computeAwardResults, sanitizeAwardChoices } from './awardVotes';
import type { Player } from './types';

const player = (id: string, name: string): Player => ({
  id, uid: id, name, nick: name, email: `${id}@test.it`, groupId: 'brotherhood',
  jerseyNumber: 1, favoriteRoles: ['ATT'], role: 'ATT', avatarUrl: '',
  avatarGradient: '', color: 'from-emerald-400 to-teal-600',
  isProfileCompleted: true, history: [],
});

describe('premi divertenti', () => {
  it('esclude autovoto, non giocanti e categorie inventate', () => {
    expect(sanitizeAwardChoices(
      { goffo: 'a', gasato: 'b', sfortunato: 'x', inventata: 'b' },
      'a',
      ['a', 'b', 'c'],
    )).toEqual({ gasato: 'b' });
  });

  it('calcola vincitori e pareggi condivisi, categorie senza voti escluse', () => {
    const players = [player('a', 'Antonio'), player('b', 'Broly'), player('c', 'Carlo')];
    const results = computeAwardResults([
      { voterUid: 'a', choices: { goffo: 'b', gasato: 'c' } },
      { voterUid: 'b', choices: { goffo: 'c', gasato: 'c' } },
      { voterUid: 'c', choices: { goffo: 'b' } },
    ], ['a', 'b', 'c'], players);
    expect(results.map((result) => result.category.key)).toEqual(['goffo', 'gasato']);
    expect(results[0].winners.map((winner) => [winner.name, winner.votes])).toEqual([['Broly', 2]]);
    expect(results[1].winners.map((winner) => winner.name)).toEqual(['Carlo']);

    const tied = computeAwardResults([
      { voterUid: 'a', choices: { teatrale: 'b' } },
      { voterUid: 'b', choices: { teatrale: 'c' } },
    ], ['a', 'b', 'c'], players);
    expect(tied[0].winners.map((winner) => winner.name)).toEqual(['Broly', 'Carlo']);
  });
});
