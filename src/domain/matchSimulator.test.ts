import { describe, expect, it } from 'vitest';
import {
  INTERACTIVE_CHOICE_MS,
  INTERACTIVE_SOLO_OPPONENT_DECISION_MS,
  INTERACTIVE_RESOLUTION_ANIMATION_MS,
  PENALTY_ZONES,
  SIMULATION_SLOTS,
  assessTeam,
  autoInteractiveChoice,
  interactivePlaybackState,
  penaltyKeeperDiveZone,
  penaltyShooterZone,
  penaltyZonesAdjacent,
  resolvePenaltyOutcome,
  planInteractiveMoments,
  resolvePenaltyDiveZone,
  assignBestSlots,
  draftOptions,
  genericInjuryTexts,
  killerTackleTexts,
  normalizeSimulatorStats,
  roleChemistry,
  simulateMatch,
  simulationEventIcon,
  simulatorKeeperForPicks,
  simulatorPlayerFromCard,
  simulatorStatValue,
  type DraftPick,
  type SimulatorPlayer,
} from './matchSimulator.js';
import type { Role } from './types.js';
import { computeFantavoto } from './fantavoto.js';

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

  it('mappa RIF/POS/PRE anche per un giocatore di movimento schierato in porta', () => {
    const outfieldKeeper = simulatorPlayerFromCard(
      {
        id: 'leone',
        name: 'Leone',
        role: 'ATT',
        favoriteRoles: ['ATT'],
      },
      {
        kind: 'outfield',
        overall: 80,
        provisional: false,
        tier: 'oro',
        tierLabel: 'Carta Oro',
        voterCount: 3,
        skillStars: 3.5,
        weakFootStars: 2.5,
        starVoterCount: 3,
        starsProvisional: false,
        stats: [
          { key: 'VEL', label: 'Velocità', value: 90 },
          { key: 'TIR', label: 'Tiro', value: 92 },
          { key: 'PAS', label: 'Passaggio', value: 70 },
          { key: 'DRI', label: 'Dribbling', value: 88 },
          { key: 'DIF', label: 'Difesa', value: 50 },
          { key: 'FIS', label: 'Fisico', value: 60 },
        ],
      },
    );

    // I sei parametri originali restano in testa per la carta draft.
    expect(Object.keys(outfieldKeeper.stats).slice(0, 6)).toEqual([
      'VEL', 'TIR', 'PAS', 'DRI', 'DIF', 'FIS',
    ]);
    expect(outfieldKeeper.stats.RIF).toBe(72);
    expect(outfieldKeeper.stats.POS).toBe(57);
    expect(outfieldKeeper.stats.PRE).toBe(56);
    expect(simulatorStatValue(outfieldKeeper, 'RIF')).toBe(72);
    expect(outfieldKeeper.skillStars).toBe(3.5);
    expect(outfieldKeeper.weakFootStars).toBe(2.5);

    // Snapshot legacy online/torneo senza parametri da portiere.
    const legacy = normalizeSimulatorStats(
      { VEL: 90, TIR: 92, PAS: 70, DRI: 88, DIF: 50, FIS: 60 },
      80,
    );
    expect(legacy).toMatchObject({ RIF: 72, POS: 57, PRE: 56 });
  });

  it('riconosce il portiere dallo slot POR, non dal ruolo principale', () => {
    const placedOutfieldKeeper = { ...player('p5', 'ATT', 80), name: 'Leone' };
    const mainRoleKeeperOnBench = player('p6', 'POR', 68);
    const players = [placedOutfieldKeeper, mainRoleKeeperOnBench, ...pool.slice(1, 5)];

    expect(
      simulatorKeeperForPicks(
        picks(['p5', 'p2', 'p3', 'p4', 'p10']),
        players,
      )?.id,
    ).toBe('p5');
    expect(
      simulatorKeeperForPicks(
        picks(['p6', 'p7', 'p8', 'p9', 'p10']),
        new Map(pool.map((entry) => [entry.id, entry])),
      )?.id,
    ).toBe('p6');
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
    expect(first.events.filter((event) => event.type === 'goal' && (event.scoringSide ?? event.side) === 'bianchi')).toHaveLength(
      first.score.bianchi,
    );
    expect(first.events.filter((event) => event.type === 'goal' && (event.scoringSide ?? event.side) === 'neri')).toHaveLength(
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

  it('mantiene la telecronaca tra 10 e 14 eventi distanziati', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const result = simulateMatch({
        bianchi: picks(['p1', 'p2', 'p3', 'p4', 'p5']),
        neri: picks(['p6', 'p7', 'p8', 'p9', 'p10']),
        players: pool,
        seed,
      });
      expect(result.events.length).toBeGreaterThanOrEqual(10);
      expect(result.events.length).toBeLessThanOrEqual(14);
      const playerMinutes = result.events
        .filter((event) => !['kickoff', 'half', 'fulltime'].includes(event.type))
        .map((event) => event.minute);
      playerMinutes.slice(1).forEach((minute, index) => {
        expect(minute - playerMinutes[index]).toBeGreaterThanOrEqual(5);
      });
      expect(result.events.filter((event) => event.type === 'fun').length).toBeLessThanOrEqual(1);
    }
  });

  it('assegna l’icona giusta a ogni tipo di evento', () => {
    expect(simulationEventIcon('injury').emoji).toBe('🩹');
    expect(simulationEventIcon('goal').emoji).toBe('⚽');
    expect(simulationEventIcon('save').emoji).toBe('🧤');
    expect(simulationEventIcon('post').emoji).toBe('🥅');
    expect(simulationEventIcon('foul').emoji).toBe('🟨');
    expect(simulationEventIcon('yellow').emoji).toBe('🟨');
    expect(simulationEventIcon('fun').emoji).toBe('😂');
    expect(simulationEventIcon('chance').emoji).toBe('😂');
    expect(simulationEventIcon('kickoff').emoji).toBe('⏱️');
    expect(simulationEventIcon('half').emoji).toBe('⏱️');
    expect(simulationEventIcon('fulltime').emoji).toBe('⏱️');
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
    expect(joined).toContain('ha tirato sulle stelle.');
    expect(joined).toContain('ha ucciso un piccione in aria.');
    expect(joined).toContain('manda la palla in orbita');
    expect(joined).toContain('tira in curva verso il parcheggio');
    expect(joined).toContain('ha colpito la luna.');
    expect(joined).toContain('guarda passare l’aereo.');
    expect(joined).toContain('chiede il cambio dopo tre minuti: fiato finito');
    expect(joined).toContain('calcia così forte che il pallone chiede scusa.');
    expect(joined).toContain('entra in scivolata e arriva direttamente negli spogliatoi.');
    expect(joined).toContain('colpisce di testa, ma il pallone era già passato');
    expect(joined).toContain('esulta prima di tirare, poi sbaglia clamorosamente.');
    expect(joined).toContain('prova tunnel e sombrero insieme: palla persa');
    expect(joined).toContain('viene sostituito dal fiatone');
    expect(joined).toContain('dribbla e inciampa sul pallone.');
    expect(joined.toLowerCase()).not.toContain('arbitro');
  });

  it('include frasi infortuni e interventi killer con icone coerenti', () => {
    const sample = { ...pool[1], name: 'Walter' };
    expect(genericInjuryTexts(sample)).toEqual(
      expect.arrayContaining([
        'Walter sente tirare il polpaccio e chiede pietà.',
        'Walter atterra male: caviglia in vacanza.',
        'Walter prende una pallonata dove non batte il sole.',
        'Walter resta a terra: crampi, orgoglio ferito e zero fiato.',
      ]),
    );
    expect(killerTackleTexts(sample)).toEqual([
      'Intervento da omicidio di Walter: il pallone si salva, il compagno no.',
      'Walter falcia tutto: avversario, erba e dignità.',
      'Walter si butta in scivolata e resta incastrato nel campo.',
    ]);
    const all = [...genericInjuryTexts(sample), ...killerTackleTexts(sample)].join('\n');
    expect(all).not.toContain('entra a gamba tesa');
    expect(all).not.toContain('manda l’avversario in orbita');
    expect(simulationEventIcon('injury')).toEqual({ emoji: '🩹', label: 'Infortunio' });
    expect(simulationEventIcon('foul').emoji).toBe('🟨');
    expect(simulationEventIcon('yellow').emoji).toBe('🟨');
  });

  it('assegna voto e fantavoto simulati a tutti con la formula reale', () => {
    let sawOwnGoal = false;
    let sawSpectacularSave = false;
    for (let seed = 1; seed <= 500; seed += 1) {
      const result = simulateMatch({
        bianchi: picks(['p1', 'p2', 'p3', 'p4', 'p5']),
        neri: picks(['p6', 'p7', 'p8', 'p9', 'p10']),
        players: pool,
        seed,
      });
      expect(result.playerLines).toHaveLength(10);
      expect(new Set(result.playerLines.map((line) => line.playerId)).size).toBe(10);
      expect(result.playerLines.filter((line) => line.isMvp)).toHaveLength(1);
      expect(result.mvp?.playerId).toBe(result.playerLines.find((line) => line.isMvp)?.playerId);
      result.playerLines.forEach((line) => {
        expect(line.vote).toBeGreaterThanOrEqual(4);
        expect(line.vote).toBeLessThanOrEqual(10);
        expect((line.vote * 2) % 1).toBe(0);
        expect(line.fantavoto).toBe(
          computeFantavoto({
            baseVote: line.vote,
            goals: line.goals,
            ownGoals: line.ownGoals,
            isMvp: line.isMvp,
            spectacularSaves: line.spectacularSaves,
          }).fantavoto,
        );
        if (!pool.find((entry) => entry.id === line.playerId)?.isFixedGoalkeeper) {
          expect(line.spectacularSaves).toBe(0);
        }
      });
      const goals = (side: 'bianchi' | 'neri') =>
        result.playerLines
          .filter((line) => line.side === side)
          .reduce((sum, line) => sum + line.goals, 0) +
        result.playerLines
          .filter((line) => line.side !== side)
          .reduce((sum, line) => sum + line.ownGoals, 0);
      expect(goals('bianchi')).toBe(result.score.bianchi);
      expect(goals('neri')).toBe(result.score.neri);
      sawOwnGoal ||= result.playerLines.some((line) => line.ownGoals > 0);
      sawSpectacularSave ||= result.playerLines.some((line) => line.spectacularSaves > 0);
    }
    expect(sawOwnGoal).toBe(true);
    expect(sawSpectacularSave).toBe(true);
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


describe('momenti interattivi', () => {
  const bianchi = picks(['p1', 'p2', 'p3', 'p4', 'p5']);
  const neri = picks(['p6', 'p7', 'p8', 'p9', 'p10']);

  it('pianifica 4 momenti, due per squadra, con descrizione concreta e scelte coerenti senza percentuali', () => {
    const moments = planInteractiveMoments({ bianchi, neri, players: pool, seed: 42 });
    expect(moments).toHaveLength(4);
    expect(moments.filter((moment) => moment.side === 'bianchi')).toHaveLength(2);
    expect(moments.filter((moment) => moment.side === 'neri')).toHaveLength(2);
    moments.forEach((moment) => {
      expect(moment.title).toContain(`${moment.minute}'`);
      expect(moment.description).toContain(moment.playerName);
      expect(moment.description.length).toBeGreaterThan(35);
      expect(moment.choices).toHaveLength(moment.kind === 'penalty' || moment.kind === 'penaltyKeeper' ? 6 : 3);
      expect(moment.choices.map((choice) => `${choice.label} ${choice.hint}`).join(' ')).not.toMatch(/%|corretta|giusta/i);
    });
    const kinds = new Set(moments.map((moment) => moment.kind));
    expect(kinds.has('attack') || kinds.has('penalty') || kinds.has('penaltyKeeper')).toBe(true);
  });

  it('rigore circa 27% e non garantito, da tiratore o portiere con sei zone', () => {
    let penalties = 0;
    let shooterPenalties = 0;
    let keeperPenalties = 0;
    for (let seed = 1; seed <= 4000; seed += 1) {
      const moments = planInteractiveMoments({ bianchi, neri, players: pool, seed, preferredPenaltySide: 'bianchi' });
      const penaltyMoments = moments.filter(
        (moment) => moment.kind === 'penalty' || moment.kind === 'penaltyKeeper',
      );
      penalties += penaltyMoments.length;
      shooterPenalties += penaltyMoments.filter((moment) => moment.kind === 'penalty').length;
      keeperPenalties += penaltyMoments.filter((moment) => moment.kind === 'penaltyKeeper').length;
      penaltyMoments.forEach((moment) => {
        expect(moment.side).toBe('bianchi');
        expect(moment.choices.map((choice) => choice.id)).toEqual([...PENALTY_ZONES]);
        if (moment.kind === 'penaltyKeeper') {
          expect(moment.slot).toBe('POR');
          expect(moment.playerId).toBe('p1');
          expect(['p7', 'p8', 'p9', 'p10']).toContain(moment.opponentPlayerId);
        }
      });
    }
    expect(penalties / 4000).toBeGreaterThan(0.24);
    expect(penalties / 4000).toBeLessThan(0.3);
    expect(shooterPenalties).toBeGreaterThan(350);
    expect(keeperPenalties).toBeGreaterThan(350);
  });

  it('rigore avversario: utente portiere sceglie tuffo e telecronaca attribuisce esito', () => {
    let checked = false;
    for (let seed = 1; seed <= 1000 && !checked; seed += 1) {
      const moments = planInteractiveMoments({ bianchi, neri, players: pool, seed, preferredPenaltySide: 'bianchi' });
      const penalty = moments.find((moment) => moment.kind === 'penaltyKeeper');
      if (!penalty) continue;
      const result = simulateMatch({
        bianchi,
        neri,
        players: pool,
        seed,
        preferredPenaltySide: 'bianchi',
        interactiveDecisions: [{ momentId: penalty.id, choiceId: 'penalty-bottom-left' }],
      });
      const event = result.events.find((item) => item.momentId === penalty.id);
      expect(event?.text).toContain('Scelta: Tuffo basso sinistra.');
      expect(event?.text).toContain(pool[0].name);
      expect(event?.text).toContain(penalty.opponentPlayerName);
      if (event?.type === 'save') {
        expect(event.playerId).toBe('p1');
        expect(event.side).toBe('bianchi');
        expect(event.secondaryPlayerId).toBe(penalty.opponentPlayerId);
      }
      if (event?.type === 'goal') {
        expect(event.playerId).toBe(penalty.opponentPlayerId);
        expect(event.side).toBe('neri');
        expect(event.secondaryPlayerId).toBe('p1');
      }
      checked = true;
    }
    expect(checked).toBe(true);
  });

  it('distribuzione rigore: parata media circa 33% da tiratore e da portiere', () => {
    const shooter = { ...pool[4], overall: 75, stats: { ...pool[4].stats, TIR: 75 } };
    const keeper = { ...pool[0], overall: 72, stats: { ...pool[0].stats, RIF: 72, POS: 72, PRE: 72 } };
    for (const mode of ['shooter', 'keeper'] as const) {
      const counts = { goal: 0, saved: 0, missed: 0 };
      let total = 0;
      for (let seed = 1; seed <= 8000; seed += 1) {
        for (const zone of PENALTY_ZONES) {
          const outcome = mode === 'shooter'
            ? resolvePenaltyOutcome({ seed, momentId: 'moment-2', zone, shooter, keeper })
            : resolvePenaltyOutcome({
                seed,
                momentId: 'moment-2',
                zone: penaltyShooterZone(seed, 'moment-2', shooter),
                shooter,
                keeper,
                diveZone: zone,
              });
          counts[outcome] += 1;
          total += 1;
        }
      }
      expect(counts.saved / total).toBeGreaterThan(0.29);
      expect(counts.saved / total).toBeLessThan(0.38);
      expect(counts.goal / total).toBeGreaterThan(0.52);
      expect(counts.goal / total).toBeLessThan(0.68);
      expect(counts.missed / total).toBeGreaterThan(0.04);
      expect(counts.missed / total).toBeLessThan(0.11);
    }
  });

  it('determinismo seed+scelte e nessuna scelta garantisce sempre gol', () => {
    const outcomes = new Map<string, Set<string>>();
    for (let seed = 1; seed <= 240; seed += 1) {
      const moments = planInteractiveMoments({ bianchi, neri, players: pool, seed });
      const attack = moments.find((moment) => moment.kind === 'attack');
      if (!attack) continue;
      for (const choice of attack.choices) {
        const decisions = [{ momentId: attack.id, choiceId: choice.id }];
        const first = simulateMatch({ bianchi, neri, players: pool, seed, interactiveDecisions: decisions });
        const second = simulateMatch({ bianchi, neri, players: pool, seed, interactiveDecisions: decisions });
        expect(second).toEqual(first);
        const event = first.events.find((item) => item.momentId === attack.id);
        const set = outcomes.get(choice.id) ?? new Set<string>();
        set.add(event?.type ?? 'missing');
        outcomes.set(choice.id, set);
      }
    }
    expect([...outcomes.values()].every((set) => set.size > 1)).toBe(true);
  });

  it('timeout rigore sceglie zona ponderata deterministica e cambia tiratore usa il selezionato', () => {
    let checked = false;
    for (let seed = 1; seed <= 500 && !checked; seed += 1) {
      const moments = planInteractiveMoments({ bianchi, neri, players: pool, seed, preferredPenaltySide: 'bianchi' });
      const penalty = moments.find((moment) => moment.kind === 'penalty');
      if (!penalty) continue;
      const protagonist = pool.find((player) => player.id === penalty.playerId)!;
      const opponent = pool.find((player) => player.id === penalty.opponentPlayerId)!;
      const auto1 = autoInteractiveChoice({ moment: penalty, protagonist, opponent, seed });
      const auto2 = autoInteractiveChoice({ moment: penalty, protagonist, opponent, seed });
      expect(auto2).toBe(auto1);
      expect(PENALTY_ZONES).toContain(auto1);
      const alternateShooter = pool[4].id === penalty.playerId ? pool[3] : pool[4];
      const result = simulateMatch({
        bianchi,
        neri,
        players: pool,
        seed,
        preferredPenaltySide: 'bianchi',
        interactiveDecisions: [{ momentId: penalty.id, choiceId: 'penalty-bottom-left', playerId: alternateShooter.id }],
      });
      const event = result.events.find((item) => item.momentId === penalty.id);
      expect(event?.text).toContain(alternateShooter.name);
      expect(result.interactiveDecisions.find((decision) => decision.momentId === penalty.id)?.playerId).toBe(alternateShooter.id);
      checked = true;
    }
    expect(checked).toBe(true);
  });

  it('gol su rigore attribuito a tiratore e sua squadra, non al portiere rivale', () => {
    let checked = false;
    for (let seed = 1; seed <= 1000 && !checked; seed += 1) {
      const moments = planInteractiveMoments({ bianchi, neri, players: pool, seed, preferredPenaltySide: 'bianchi' });
      const penalty = moments.find((moment) => moment.kind === 'penalty');
      if (!penalty) continue;
      const shooter = pool[4].id === penalty.playerId ? pool[3] : pool[4];
      const keeper = pool.find((player) => player.id === penalty.opponentPlayerId)!;
      for (const choiceId of PENALTY_ZONES) {
        const result = simulateMatch({
          bianchi,
          neri,
          players: pool,
          seed,
          preferredPenaltySide: 'bianchi',
          interactiveDecisions: [{ momentId: penalty.id, choiceId, playerId: shooter.id }],
        });
        const event = result.events.find((item) => item.momentId === penalty.id);
        if (event?.type !== 'goal') continue;
        expect(event.playerId).toBe(shooter.id);
        expect(event.playerName).toBe(shooter.name);
        expect(event.side).toBe('bianchi');
        expect(event.scoringSide).toBe('bianchi');
        expect(event.secondaryPlayerId).toBe(keeper.id);
        expect(event.secondarySide).toBe('neri');
        expect(event.secondaryLabel).toBe('Portiere battuto:');
        expect(event.text).toContain(`GOL Bianchi! ${shooter.name} trasforma il rigore`);
        expect(result.scorers).toContainEqual(
          expect.objectContaining({ playerId: shooter.id, playerName: shooter.name, side: 'bianchi', minute: penalty.minute }),
        );
        expect(result.scorers.some((scorer) => scorer.playerId === keeper.id && scorer.minute === penalty.minute)).toBe(false);
        checked = true;
        break;
      }
    }
    expect(checked).toBe(true);
  });

  it('playback si ferma ai momenti: popup 30s per ogni decisione, scelta anticipata riprende', () => {
    const moments = planInteractiveMoments({ bianchi, neri, players: pool, seed: 42 });
    const first = moments[0];
    const atStart = interactivePlaybackState({ moments, elapsedMs: 0, resolvedAtOffsetByMomentId: {} });
    const window = atStart.windows[0];
    const during = interactivePlaybackState({
      moments,
      elapsedMs: window.startsAtOffsetMs + 1000,
      resolvedAtOffsetByMomentId: {},
    });
    expect(during.activeMoment?.id).toBe(first.id);
    expect(during.minute).toBe(first.minute);
    expect(window.deadlineOffsetMs - window.startsAtOffsetMs).toBeCloseTo(30000, 6);
    expect(atStart.windows.every((item) => Math.abs(item.deadlineOffsetMs - item.startsAtOffsetMs - 30000) < 0.000001)).toBe(true);
    const resolved = interactivePlaybackState({
      moments,
      elapsedMs: window.startsAtOffsetMs + 2500,
      resolvedAtOffsetByMomentId: { [first.id]: window.startsAtOffsetMs + 1000 },
    });
    expect(resolved.activeMoment?.id).not.toBe(first.id);
    expect(atStart.totalDurationMs).toBeLessThanOrEqual(147600);
  });

  it('sequenza 4 momenti: propri 30s interi, avversario Solo senza countdown, nessun timer ereditato', () => {
    const moments = planInteractiveMoments({ bianchi, neri, players: pool, seed: 42 });
    expect(moments).toHaveLength(4);
    expect(moments.filter((moment) => moment.side === 'bianchi')).toHaveLength(2);
    expect(moments.filter((moment) => moment.side === 'neri')).toHaveLength(2);
    const decisionWindowMsByMomentId = Object.fromEntries(
      moments.map((moment) => [
        moment.id,
        moment.side === 'bianchi'
          ? INTERACTIVE_CHOICE_MS
          : INTERACTIVE_SOLO_OPPONENT_DECISION_MS,
      ]),
    );
    const resolvedAtOffsetByMomentId: Record<string, number> = {};

    moments.forEach((moment, index) => {
      const atOpen = interactivePlaybackState({
        moments,
        elapsedMs: 0,
        resolvedAtOffsetByMomentId,
        decisionWindowMsByMomentId,
      });
      const window = atOpen.windows[index];
      const expectedWindowMs = moment.side === 'bianchi'
        ? INTERACTIVE_CHOICE_MS
        : INTERACTIVE_SOLO_OPPONENT_DECISION_MS;
      expect(window.decisionWindowMs).toBe(expectedWindowMs);
      expect(window.deadlineOffsetMs - window.startsAtOffsetMs).toBeCloseTo(expectedWindowMs, 6);

      const opened = interactivePlaybackState({
        moments,
        elapsedMs: window.startsAtOffsetMs,
        resolvedAtOffsetByMomentId,
        decisionWindowMsByMomentId,
      });
      expect(opened.activeMoment?.id).toBe(moment.id);
      expect(opened.remainingMs).toBeCloseTo(expectedWindowMs, 6);

      if (moment.side === 'bianchi') {
        // Un istante prima della scadenza il momento proprio è ancora
        // aperto: nessuna scelta automatica può partire in anticipo.
        const justBeforeDeadline = interactivePlaybackState({
          moments,
          elapsedMs: window.deadlineOffsetMs - 1,
          resolvedAtOffsetByMomentId,
          decisionWindowMsByMomentId,
        });
        expect(justBeforeDeadline.activeMoment?.id).toBe(moment.id);
        expect(justBeforeDeadline.remainingMs).toBeCloseTo(1, 6);
      } else {
        // Avversario Solo: finestra decisionale zero, nessun countdown
        // breve da mostrare o far scadere.
        expect(window.decisionWindowMs).toBe(0);
        expect(window.deadlineOffsetMs).toBe(window.startsAtOffsetMs);
      }

      // Prima e terza decisione proprie rapide/lente alternate; seconda
      // e quarta avversario risolte subito nel popup di attesa.
      const resolvedAt = moment.side === 'bianchi'
        ? window.startsAtOffsetMs + (index === 0 ? 2000 : 27000)
        : window.deadlineOffsetMs;
      resolvedAtOffsetByMomentId[moment.id] = resolvedAt;
      const animating = interactivePlaybackState({
        moments,
        elapsedMs: resolvedAt + INTERACTIVE_RESOLUTION_ANIMATION_MS - 1,
        resolvedAtOffsetByMomentId,
        decisionWindowMsByMomentId,
      });
      expect(animating.activeMoment?.id).toBe(moment.id);
      expect(animating.windows[index].endsAtOffsetMs).toBeCloseTo(
        resolvedAt + INTERACTIVE_RESOLUTION_ANIMATION_MS,
        6,
      );
    });
  });

  it('online: registrazione tardiva di un timeout ancora la finestra successiva a timer intero', () => {
    const moments = planInteractiveMoments({ bianchi, neri, players: pool, seed: 42 });
    const initial = interactivePlaybackState({ moments, elapsedMs: 0 });
    const firstWindow = initial.windows[0];
    // Il client registra l’auto 20s dopo la scadenza: la seconda
    // finestra non deve nascere già quasi scaduta.
    const lateResolvedAt = firstWindow.deadlineOffsetMs + 20000;
    const afterLateAuto = interactivePlaybackState({
      moments,
      elapsedMs: lateResolvedAt,
      resolvedAtOffsetByMomentId: { [moments[0].id]: lateResolvedAt },
    });
    const secondWindow = afterLateAuto.windows[1];
    expect(secondWindow.startsAtOffsetMs).toBeGreaterThan(
      lateResolvedAt + INTERACTIVE_RESOLUTION_ANIMATION_MS,
    );
    expect(secondWindow.deadlineOffsetMs - secondWindow.startsAtOffsetMs).toBeCloseTo(
      INTERACTIVE_CHOICE_MS,
      6,
    );
    const secondOpened = interactivePlaybackState({
      moments,
      elapsedMs: secondWindow.startsAtOffsetMs,
      resolvedAtOffsetByMomentId: { [moments[0].id]: lateResolvedAt },
    });
    expect(secondOpened.activeMoment?.id).toBe(moments[1].id);
    expect(secondOpened.remainingMs).toBeCloseTo(INTERACTIVE_CHOICE_MS, 6);
  });
});


describe('regressioni popup interattivo e tuffo rigore', () => {
  const bianchi = picks(['p1', 'p2', 'p3', 'p4', 'p5']);
  const neri = picks(['p6', 'p7', 'p8', 'p9', 'p10']);

  it('solo timeout vero dice tempo scaduto; avversario, salto e automatico no', () => {
    const moments = planInteractiveMoments({ bianchi, neri, players: pool, seed: 42 });
    const moment = moments[0];
    const choiceId = moment.choices[0].id;
    const textFor = (source: 'timeout' | 'opponent' | 'skipped' | 'automatic') =>
      simulateMatch({
        bianchi,
        neri,
        players: pool,
        seed: 42,
        interactiveDecisions: [{ momentId: moment.id, choiceId, auto: true, source }],
      }).events.find((event) => event.momentId === moment.id)?.text ?? '';
    expect(textFor('timeout')).toContain('Tempo scaduto, scelta automatica:');
    expect(textFor('opponent')).toContain('Scelta avversaria:');
    expect(textFor('opponent')).not.toContain('Tempo scaduto');
    expect(textFor('skipped')).toContain('Scelta automatica:');
    expect(textFor('skipped')).not.toContain('Tempo scaduto');
    expect(textFor('automatic')).not.toContain('Tempo scaduto');
  });

  it('tuffo portiere deterministico, distribuito sulle 6 zone e lettura migliore con riflessi alti', () => {
    const keeper = pool[0];
    const shooter = pool[4];
    const zones = new Set<string>();
    let topLeft = 0;
    for (let seed = 1; seed <= 1200; seed += 1) {
      const zone = penaltyKeeperDiveZone(seed, 'moment-2', keeper);
      zones.add(zone);
      if (zone === 'penalty-top-left') topLeft += 1;
      expect(penaltyKeeperDiveZone(seed, 'moment-2', keeper)).toBe(zone);
    }
    expect(zones).toEqual(new Set(PENALTY_ZONES));
    expect(topLeft).toBeLessThan(360);

    const weakKeeper = {
      ...keeper,
      overall: 45,
      stats: { ...keeper.stats, RIF: 40, POS: 40, PRE: 40 },
    };
    const strongKeeper = {
      ...keeper,
      overall: 95,
      stats: { ...keeper.stats, RIF: 99, POS: 99, PRE: 99 },
    };
    const sameOrAdjacent = (candidate: SimulatorPlayer) => {
      let count = 0;
      for (let seed = 1; seed <= 1200; seed += 1) {
        const dive = resolvePenaltyDiveZone({
          seed,
          momentId: 'moment-3',
          shooterZone: 'penalty-bottom-right',
          shooter,
          keeper: candidate,
        });
        if (dive === 'penalty-bottom-right' || penaltyZonesAdjacent(dive, 'penalty-bottom-right')) count += 1;
      }
      return count;
    };
    expect(sameOrAdjacent(strongKeeper)).toBeGreaterThan(sameOrAdjacent(weakKeeper));
    expect(penaltyZonesAdjacent('penalty-top-left', 'penalty-bottom-left')).toBe(true);
    expect(penaltyZonesAdjacent('penalty-top-left', 'penalty-top-right')).toBe(false);
  });

  it('punteggio mai oltre 5 per squadra e infortunato non agisce nei momenti interattivi', () => {
    for (let seed = 1; seed <= 500; seed += 1) {
      const result = simulateMatch({ bianchi, neri, players: pool, seed });
      expect(result.score.bianchi).toBeLessThanOrEqual(5);
      expect(result.score.neri).toBeLessThanOrEqual(5);
      const injury = result.events.find((event) => event.type === 'injury');
      if (!injury?.playerId) continue;
      const involved = new Set(
        result.interactiveMoments.flatMap((moment) => [
          moment.playerId,
          moment.opponentPlayerId,
          ...(moment.teammatePlayerId ? [moment.teammatePlayerId] : []),
        ]),
      );
      if (involved.has(injury.playerId)) {
        expect(
          result.events.some(
            (event) =>
              event.momentId &&
              event.minute > injury.minute &&
              (event.playerId === injury.playerId || event.secondaryPlayerId === injury.playerId),
          ),
        ).toBe(false);
      }
      expect(
        result.events.some(
          (event) => event.minute > injury.minute && event.playerId === injury.playerId,
        ),
      ).toBe(false);
    }
  });
});


describe('bilanciamento esiti interattivi', () => {
  const bianchi = picks(['p1', 'p2', 'p3', 'p4', 'p5']);
  const neri = picks(['p6', 'p7', 'p8', 'p9', 'p10']);

  it('attacco, difesa, portiere e rigore spesso positivi senza scelta dominante', () => {
    const counts = new Map<string, { total: number; goal: number; positive: number; negative: number }>();
    for (let seed = 1; seed <= 900; seed += 1) {
      const moments = planInteractiveMoments({ bianchi, neri, players: pool, seed, preferredPenaltySide: 'bianchi' });
      for (const moment of moments) {
        for (const choice of moment.choices) {
          const result = simulateMatch({
            bianchi,
            neri,
            players: pool,
            seed,
            preferredPenaltySide: 'bianchi',
            interactiveDecisions: [{ momentId: moment.id, choiceId: choice.id, playerId: moment.playerId }],
          });
          const event = result.events.find((item) => item.momentId === moment.id);
          if (!event?.side) continue;
          // Per difesa/portiere "positivo" è non subire gol; per attacco/rigore gol/parata/palo.
          const key = `${moment.kind}:${choice.id}`;
          const current = counts.get(key) ?? { total: 0, goal: 0, positive: 0, negative: 0 };
          current.total += 1;
          if (event.type === 'goal' && event.side === moment.side) current.goal += 1;
          if (event.type === 'goal' && event.side !== moment.side) current.negative += 1;
          const positive =
            moment.kind === 'defence' || moment.kind === 'goalkeeper' || moment.kind === 'penaltyKeeper'
              ? !(event.type === 'goal' && event.side !== moment.side)
              : (event.type === 'goal' && event.side === moment.side) ||
                event.type === 'save' ||
                event.type === 'post';
          if (positive) current.positive += 1;
          counts.set(key, current);
        }
      }
    }

    for (const choice of ['shoot', 'pass', 'dribble']) {
      const stat = counts.get(`attack:${choice}`)!;
      expect(stat.goal / stat.total).toBeGreaterThan(0.32);
      expect(stat.goal / stat.total).toBeLessThan(0.68);
      expect(stat.positive / stat.total).toBeGreaterThan(0.62);
    }
    for (const choice of ['press', 'delay', 'slide']) {
      const stat = counts.get(`defence:${choice}`)!;
      expect(stat.positive / stat.total).toBeGreaterThan(0.78);
      expect(stat.negative / stat.total).toBeLessThan(0.22);
    }
    for (const choice of ['rush', 'stay', 'guess']) {
      const stat = counts.get(`goalkeeper:${choice}`)!;
      expect(stat.positive / stat.total).toBeGreaterThan(0.72);
      expect(stat.negative / stat.total).toBeLessThan(0.28);
    }
    const penaltyStats = [...counts.entries()]
      .filter(([key]) => key.startsWith('penalty:'))
      .map(([, stat]) => stat);
    const penaltyTotal = penaltyStats.reduce((sum, stat) => sum + stat.total, 0);
    const penaltyGoals = penaltyStats.reduce((sum, stat) => sum + stat.goal, 0);
    expect(penaltyGoals / penaltyTotal).toBeGreaterThan(0.48);
    expect(penaltyGoals / penaltyTotal).toBeLessThan(0.72);
    const keeperPenaltyStats = [...counts.entries()]
      .filter(([key]) => key.startsWith('penaltyKeeper:'))
      .map(([, stat]) => stat);
    const keeperPenaltyTotal = keeperPenaltyStats.reduce((sum, stat) => sum + stat.total, 0);
    const keeperPenaltyPositive = keeperPenaltyStats.reduce((sum, stat) => sum + stat.positive, 0);
    expect(keeperPenaltyTotal).toBeGreaterThan(0);
    expect(keeperPenaltyPositive / keeperPenaltyTotal).toBeGreaterThan(0.3);
    expect(keeperPenaltyPositive / keeperPenaltyTotal).toBeLessThan(0.48);
  });
});

describe('parametri specifici scelte interattive', () => {
  const bianchi = picks(['p1', 'p2', 'p3', 'p4', 'p5']);
  const neri = picks(['p6', 'p7', 'p8', 'p9', 'p10']);
  const withBianchiStat = (key: string, value: number) =>
    pool.map((entry) =>
      ['p2', 'p3', 'p4', 'p5'].includes(entry.id)
        ? { ...entry, stats: { ...entry.stats, [key]: value } }
        : entry,
    );
  const rate = (
    players: typeof pool,
    choiceId: 'shoot' | 'pass' | 'dribble',
    predicate: (eventType: string) => boolean,
  ) => {
    let total = 0;
    let positive = 0;
    for (let seed = 1; seed <= 700; seed += 1) {
      const moments = planInteractiveMoments({ bianchi, neri, players, seed });
      for (const moment of moments.filter((item) => item.kind === 'attack' && item.side === 'bianchi')) {
        const result = simulateMatch({
          bianchi,
          neri,
          players,
          seed,
          interactiveDecisions: [{ momentId: moment.id, choiceId }],
        });
        const event = result.events.find((item) => item.momentId === moment.id);
        if (!event) continue;
        total += 1;
        if (predicate(event.type)) positive += 1;
      }
    }
    return positive / Math.max(1, total);
  };

  it('DRI 90 supera spesso, TIR alto segna molto più di TIR basso', () => {
    const dribble90 = rate(withBianchiStat('DRI', 90), 'dribble', (type) => type === 'goal' || type === 'save');
    const dribble45 = rate(withBianchiStat('DRI', 45), 'dribble', (type) => type === 'goal' || type === 'save');
    expect(dribble90).toBeGreaterThan(0.62);
    expect(dribble90).toBeGreaterThan(dribble45 + 0.28);

    const shoot90 = rate(withBianchiStat('TIR', 90), 'shoot', (type) => type === 'goal');
    const shoot45 = rate(withBianchiStat('TIR', 45), 'shoot', (type) => type === 'goal');
    expect(shoot90).toBeGreaterThan(shoot45 + 0.25);
  });

  it('Passa a compagno TIR 90 segna molto più che a compagno TIR basso', () => {
    // Tutti i possibili destinatari Bianchi hanno lo stesso TIR nel confronto:
    // il destinatario concreto del momento è quello che conclude.
    const passTo90 = rate(withBianchiStat('TIR', 90), 'pass', (type) => type === 'goal');
    const passTo45 = rate(withBianchiStat('TIR', 45), 'pass', (type) => type === 'goal');
    expect(passTo90).toBeGreaterThan(0.42);
    expect(passTo90).toBeGreaterThan(passTo45 + 0.3);
  });
});
