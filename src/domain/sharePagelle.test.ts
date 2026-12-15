import { describe, expect, it } from 'vitest';
import {
  buildPagelleShareModel,
  pagelleImageHeight,
  truncateToWidth,
} from './sharePagelle';
import type { MatchRecord, Player } from './types';

function match(overrides: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: 'm1',
    groupId: 'brotherhood',
    mode: '5v5',
    isoDate: '2026-12-18',
    dateLabel: 'Venerdì 18 dicembre',
    time: '21:00',
    location: 'Innaro',
    createdBy: 'a',
    createdByName: 'Domenico',
    status: 'completed',
    attendance: { in: ['a', 'b', 'c'], maybe: [], out: [] },
    playedPlayerIds: ['a', 'b', 'c'],
    guestCount: 0,
    score: { teamA: 6, teamB: 4 },
    goalsByUser: { a: 1, b: 2, c: 0 },
    ownGoalsByUser: { a: 1, b: 0, c: 0 },
    finalMatchVotes: { a: 8.5, b: 8.5, c: 7 },
    ...overrides,
  };
}

const player = (id: string, name: string): Player => ({
  id,
  uid: id,
  name,
  nick: name,
  role: 'CEN',
  email: `${id}@example.test`,
  groupId: 'brotherhood',
  jerseyNumber: 10,
  favoriteRoles: ['CEN'],
  avatarUrl: id === 'a' ? '/avatars/mbappe.webp' : '',
  avatarGradient: 'from-emerald-400 to-teal-600',
  color: 'from-emerald-400 to-teal-600',
  isProfileCompleted: true,
  history: [],
});

const players = [player('a', 'Domenico'), player('b', 'Antonio'), player('c', 'Pavents')];

describe('condivisione pagelle come immagine', () => {
  it('crea modello solo a pagelle concluse, ordinato fantavoto con MVP e breakdown', () => {
    const model = buildPagelleShareModel(match(), players);
    expect(model?.rows.map((row) => [row.name, row.vote, row.fantavoto, row.goals, row.ownGoals, row.isMvp])).toEqual([
      ['Antonio', 8.5, 9.5, 2, 0, true],
      ['Domenico', 8.5, 8.25, 1, 1, false],
      ['Pavents', 7, 7, 0, 0, false],
    ]);
    expect(model?.scoreLine).toBe('Bianchi 6 — 4 Neri');
    expect(model?.mvpLine).toContain('MVP: Antonio');
    expect(model?.fileName).toBe('flegreamatch-pagelle-2026-12-18.png');
    expect(model?.shareText).toContain('1. Antonio — FV 9,50 (voto 8.5) • 2 gol • MVP');
    expect(model?.shareText).toContain('2. Domenico — FV 8,25 (voto 8.5) • 1 gol • 1 autogol');
    expect(model?.shareText).toContain('Base 8,50 • 2 gol +0,50 • MVP +0,50 = FV 9,50');
    expect(new URL(model?.whatsappUrl ?? '').hostname).toBe('wa.me');
  });

  it('non espone voti segreti durante voting o senza medie rivelate', () => {
    expect(buildPagelleShareModel(match({ status: 'voting' }), players)).toBeNull();
    expect(buildPagelleShareModel(match({ status: 'voting', votingDeadlineAtMs: 1 }), players)?.rows).toHaveLength(3);
    expect(buildPagelleShareModel(match({ status: 'scheduled' }), players)).toBeNull();
    expect(buildPagelleShareModel(match({ finalMatchVotes: {} }), players)).toBeNull();
  });

  it('altezza immagine cresce con le righe e resta verticale', () => {
    expect(pagelleImageHeight(0)).toBe(1350);
    expect(pagelleImageHeight(10)).toBeGreaterThan(1080);
    expect(pagelleImageHeight(16)).toBeGreaterThan(pagelleImageHeight(10));
  });

  it('tronca nomi lunghi in base alla misura Canvas', () => {
    const measure = (value: string) => value.length * 10;
    expect(truncateToWidth('Domenico Colandrea Brotherhood', 150, measure)).toBe('Domenico Colan…');
    expect(truncateToWidth('Antonio', 150, measure)).toBe('Antonio');
  });
});
