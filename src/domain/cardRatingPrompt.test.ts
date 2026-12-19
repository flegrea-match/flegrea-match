import { describe, expect, it } from 'vitest';
import { getCardRatingPromptState } from './cardRatingPrompt';
import type { CardRating } from './playerCard';
import type { Player } from './types';

const player = (id: string, name: string, overrides: Partial<Player> = {}): Player => ({
  id,
  uid: id,
  name,
  nick: name,
  email: `${id}@example.com`,
  groupId: 'brotherhood',
  jerseyNumber: 1,
  favoriteRoles: ['EST'],
  role: 'EST',
  avatarUrl: '',
  avatarGradient: 'from-emerald-400 to-cyan-500',
  color: 'from-emerald-400 to-cyan-500',
  isProfileCompleted: true,
  history: [],
  ...overrides,
});

const rating = (
  targetUid: string,
  kind: CardRating['kind'] = 'outfield',
  voterUid = 'me',
  stars: { skillStars: number; weakFootStars: number } | null = { skillStars: 3, weakFootStars: 2 },
): CardRating => ({
  id: `${voterUid}_${targetUid}`,
  groupId: 'brotherhood',
  voterUid,
  targetUid,
  kind,
  values:
    kind === 'goalkeeper'
      ? { TUF: 70, PRE: 70, RIN: 70, RIF: 70, VEL: 70, POS: 70 }
      : { VEL: 70, TIR: 70, PAS: 70, DRI: 70, DIF: 70, FIS: 70 },
  ...(stars ?? {}),
});

describe('avviso Home valuta le carte', () => {
  const players = [player('me', 'Io'), player('b', 'Bruno'), player('a', 'Anna'), player('c', 'Carlo')];

  it('mostra progresso e primo compagno non valutato in ordine alfabetico', () => {
    expect(getCardRatingPromptState('me', players, [rating('a')])).toEqual({
      ratedCount: 1,
      parameterRatedCount: 1,
      totalCount: 3,
      remainingCount: 2,
      nextPlayer: players[1],
      missingPlayers: [players[1], players[3]],
      parameterMissingPlayers: [players[1], players[3]],
      starsPendingPlayers: [],
    });
  });

  it('sparisce quando tutti i compagni sono valutati', () => {
    expect(
      getCardRatingPromptState('me', players, [rating('a'), rating('b'), rating('c')]),
    ).toBeNull();
  });

  it('non conta autovoti, voti altrui, sospesi o valutazioni di tipo non più corrente', () => {
    const withGoalkeeper = [
      ...players,
      player('gk', 'Portiere', { favoriteRoles: ['POR'], role: 'POR' }),
      player('off', 'Sospeso', { suspended: true }),
      player('new', 'Nuovo', { isProfileCompleted: false }),
    ];
    const state = getCardRatingPromptState('me', withGoalkeeper, [
      rating('me'),
      rating('a', 'outfield', 'altro'),
      rating('gk', 'outfield'),
      rating('off'),
      rating('new'),
    ]);
    expect(state?.ratedCount).toBe(0);
    expect(state?.totalCount).toBe(4);
    expect(state?.nextPlayer.id).toBe('a');
    expect(state?.missingPlayers.map((entry) => entry.id)).toEqual(['a', 'b', 'c', 'gk']);
  });

  it('legacy senza stelle da completare: non sblocca il simulatore', () => {
    const state = getCardRatingPromptState('me', players, [
      rating('a', 'outfield', 'me', null),
      rating('b'),
      rating('c'),
    ]);
    expect(state?.ratedCount).toBe(2);
    // Parametri/overall già votati per tutti: mancano solo le stelle di Anna.
    expect(state?.parameterRatedCount).toBe(3);
    expect(state?.parameterMissingPlayers).toEqual([]);
    expect(state?.starsPendingPlayers.map((entry) => entry.id)).toEqual(['a']);
    expect(state?.missingPlayers.map((entry) => entry.id)).toEqual(['a']);
  });

  it('senza utente o senza compagni non mostra nulla', () => {
    expect(getCardRatingPromptState(null, players, [])).toBeNull();
    expect(getCardRatingPromptState('me', [player('me', 'Io')], [])).toBeNull();
  });
});
