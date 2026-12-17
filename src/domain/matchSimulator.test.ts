import { describe, expect, it } from 'vitest';
import {
  SIMULATION_SLOTS,
  assessTeam,
  assignBestSlots,
  draftOptions,
  roleChemistry,
  simulateMatch,
  type DraftPick,
  type SimulatorPlayer,
} from './matchSimulator.js';
import type { Role } from './types.js';

function player(id: string, role: Role, overall = 70): SimulatorPlayer {
  return {
    id,
    name: `Giocatore ${id}`,
    role,
    favoriteRoles: [role],
    isFixedGoalkeeper: role === 'POR',
    overall,
    provisional: false,
    stats:
      role === 'POR'
        ? { TUF: overall, PRE: overall, RIN: overall, RIF: overall, VEL: 60, POS: overall }
        : { VEL: overall, TIR: overall, PAS: overall, DRI: overall, DIF: overall, FIS: overall },
  };
}

const pool: SimulatorPlayer[] = [
  player('p1', 'POR', 74),
  player('p2', 'DIF', 72),
  player('p3', 'CEN', 76),
  player('p4', 'EST', 78),
  player('p5', 'ATT', 80),
  player('p6', 'POR', 68),
  player('p7', 'DIF', 69),
  player('p8', 'CEN', 71),
  player('p9', 'EST', 73),
  player('p10', 'ATT', 75),
];

function picks(ids: string[]): DraftPick[] {
  return SIMULATION_SLOTS.map((slot, index) => ({ slot, playerId: ids[index] }));
}

describe('matchSimulator draft', () => {
  it('propone tre carte distinte tra i giocatori non ancora scelti', () => {
    const options = draftOptions({
      pool,
      pickedIds: new Set(['p1', 'p2']),
      slot: 'CEN',
      seed: 12345,
    });
    expect(options).toHaveLength(3);
    expect(new Set(options.map((option) => option.id)).size).toBe(3);
    expect(options.some((option) => option.id === 'p1' || option.id === 'p2')).toBe(false);
  });

  it('calcola intesa ruolo e valutazione squadra', () => {
    const byId = new Map(pool.map((entry) => [entry.id, entry]));
    const assessment = assessTeam(picks(['p1', 'p2', 'p3', 'p4', 'p5']), byId);
    expect(assessment.chemistry).toBe(15);
    expect(assessment.maxChemistry).toBe(15);
    expect(assessment.rating).toBe(76);
    expect(roleChemistry(pool[4], 'POR')).toBe(0);
    expect(roleChemistry(pool[0], 'POR')).toBe(3);
  });

  it('assegna i restanti cinque agli slot più sensati', () => {
    const assigned = assignBestSlots(pool.slice(5));
    expect(assigned.map((pick) => pick.playerId)).toEqual(['p6', 'p7', 'p8', 'p9', 'p10']);
  });
});

describe('simulateMatch', () => {
  it('è deterministico e il risultato coincide con i gol negli eventi', () => {
    const input = {
      bianchi: picks(['p1', 'p2', 'p3', 'p4', 'p5']),
      neri: picks(['p6', 'p7', 'p8', 'p9', 'p10']),
      players: pool,
      seed: 987654,
    };
    const first = simulateMatch(input);
    const second = simulateMatch(input);
    expect(second).toEqual(first);
    expect(first.events.filter((event) => event.type === 'goal' && event.side === 'bianchi')).toHaveLength(
      first.score.bianchi,
    );
    expect(first.events.filter((event) => event.type === 'goal' && event.side === 'neri')).toHaveLength(
      first.score.neri,
    );
    expect(first.scorers).toHaveLength(first.score.bianchi + first.score.neri);
    expect(first.events.every((event) => event.minute >= 1 && event.minute <= 90)).toBe(true);
    expect(first.events.map((event) => event.minute)).toEqual(
      [...first.events.map((event) => event.minute)].sort((a, b) => a - b),
    );
    expect(first.score.bianchi).toBeLessThanOrEqual(5);
    expect(first.score.neri).toBeLessThanOrEqual(5);
    expect(first.stats.bianchi.possession + first.stats.neri.possession).toBe(100);
    expect(first.mvp).not.toBeNull();
  });

  it('associa protagonista e squadra a ogni evento giocatore, con tiratore secondario nelle parate', () => {
    let sawSave = false;
    for (let seed = 1; seed <= 120; seed += 1) {
      const result = simulateMatch({
        bianchi: picks(['p1', 'p2', 'p3', 'p4', 'p5']),
        neri: picks(['p6', 'p7', 'p8', 'p9', 'p10']),
        players: pool,
        seed,
      });
      const playerEvents = result.events.filter(
        (event) => !['kickoff', 'half', 'fulltime'].includes(event.type),
      );
      expect(playerEvents.length).toBeGreaterThan(0);
      playerEvents.forEach((event) => {
        expect(event.playerId).toBeTruthy();
        expect(event.playerName).toBeTruthy();
        expect(['bianchi', 'neri']).toContain(event.side);
        const expectedSide = ['p1', 'p2', 'p3', 'p4', 'p5'].includes(event.playerId as string)
          ? 'bianchi'
          : 'neri';
        expect(event.side).toBe(expectedSide);
      });
      result.events
        .filter((event) => event.type === 'save')
        .forEach((event) => {
          sawSave = true;
          // Avatar principale: portiere che para. Avatar piccolo: chi ha tirato.
          expect(['p1', 'p6']).toContain(event.playerId);
          expect(event.secondaryPlayerId).toBeTruthy();
          expect(event.secondaryPlayerName).toBeTruthy();
          expect(event.secondarySide).toBe(event.side === 'bianchi' ? 'neri' : 'bianchi');
          expect(event.secondaryPlayerId).not.toBe(event.playerId);
        });
    }
    expect(sawSave).toBe(true);
  });

  it('include telecronaca assurda, frasi specifiche e infortunato fuori dagli eventi successivi', () => {
    const named = pool.map((entry, index) => ({
      ...entry,
      name: ['Thomas', 'Leone', 'Giugnostelia', 'Broly', 'Palumbo', 'Domenico', 'Walter', 'ANTONELLO CHIOC', 'ToMmAsO', 'pAvEnTs'][index],
    }));
    const texts = new Set<string>();
    let sawInjury = false;
    for (let seed = 1; seed <= 500; seed += 1) {
      const result = simulateMatch({
        bianchi: picks(['p1', 'p2', 'p3', 'p4', 'p5']),
        neri: picks(['p6', 'p7', 'p8', 'p9', 'p10']),
        players: named,
        seed,
      });
      result.events.forEach((event) => texts.add(event.text));
      const injury = result.events.find((event) => event.type === 'injury');
      if (injury) {
        sawInjury = true;
        expect(
          result.events.some(
            (event) =>
              (event.playerId === injury.playerId || event.secondaryPlayerId === injury.playerId) &&
              event.minute > injury.minute,
          ),
        ).toBe(false);
      }
    }
    const joined = [...texts].join('\n');
    expect(sawInjury).toBe(true);
    expect(joined).toContain('Thomas ha parato con la faccia!');
    expect(joined).toContain('Thomas si è rotto il crociato!');
    expect(joined).toContain('Il Leone accusa un dolore al ginocchio.');
    expect(joined).toContain('Palumbo cade a faccia a terra e si rompe il naso.');
    expect(joined).toContain('Giugno, imperterrito, si mangia la maglietta.');
    expect(joined).toContain('Broly butta un bestemmione.');
    expect(joined).toContain("Domenico punta l'avversario ma spedisce il pallone fuori.");
    expect(joined).toContain('Walter va dritto come un treno nelle piante.');
    expect(joined).toContain('Antonello Chioc prova il tacco e finisce seduto a terra.');
    expect(joined).toContain('Tommaso parte in contropiede e dimentica il pallone indietro.');
    expect(joined).toContain('Pavents chiama la palla, poi si sposta e la lascia passare.');
    expect(joined).toMatch(/rovesciata|sfondato la porta|piega la traversa|sedere per terra|stile Mertens|Superman|palla sparita in tribuna/);
  });

  it('una squadra molto più forte segna di più su molte simulazioni', () => {
    const strong = pool.map((entry, index) => (index < 5 ? { ...entry, overall: 88 } : { ...entry, overall: 55 }));
    let bianchiGoals = 0;
    let neriGoals = 0;
    for (let seed = 1; seed <= 160; seed += 1) {
      const result = simulateMatch({
        bianchi: picks(['p1', 'p2', 'p3', 'p4', 'p5']),
        neri: picks(['p6', 'p7', 'p8', 'p9', 'p10']),
        players: strong,
        seed,
      });
      bianchiGoals += result.score.bianchi;
      neriGoals += result.score.neri;
    }
    expect(bianchiGoals).toBeGreaterThan(neriGoals * 1.7);
  });
});
