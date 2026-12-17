import type { PlayerCard } from './playerCard.js';
import type { Role } from './types.js';

/**
 * Simulatore partita stile FIFA/Foot Draft.
 * Logica pura e locale: nessun accesso a Firestore e nessuna
 * statistica reale viene letta o modificata dal motore.
 */

export const SIMULATION_SLOTS = ['POR', 'DIF', 'CEN', 'EST', 'ATT'] as const;
export type SimulationSlot = (typeof SIMULATION_SLOTS)[number];
export type SimulationSide = 'bianchi' | 'neri';

export interface SimulatorPlayer {
  id: string;
  name: string;
  role: Role;
  favoriteRoles: Role[];
  isFixedGoalkeeper?: boolean;
  overall: number;
  provisional: boolean;
  stats: Record<string, number>;
}

export interface DraftPick {
  slot: SimulationSlot;
  playerId: string;
}

export interface TeamAssessment {
  rating: number;
  chemistry: number;
  maxChemistry: number;
  attack: number;
  midfield: number;
  defence: number;
  goalkeeper: number;
}

export type SimulationEventType =
  | 'kickoff'
  | 'chance'
  | 'save'
  | 'post'
  | 'goal'
  | 'foul'
  | 'yellow'
  | 'injury'
  | 'fun'
  | 'half'
  | 'fulltime';

export interface SimulationEvent {
  id: string;
  minute: number;
  type: SimulationEventType;
  /** Squadra del protagonista principale mostrato con l'avatar grande. */
  side?: SimulationSide;
  playerId?: string;
  playerName?: string;
  /** Secondo giocatore coinvolto (es. tiratore in una parata), mostrato piccolo. */
  secondarySide?: SimulationSide;
  secondaryPlayerId?: string;
  secondaryPlayerName?: string;
  text: string;
  score: { bianchi: number; neri: number };
}

export interface SimulationStats {
  shots: number;
  shotsOnTarget: number;
  possession: number;
  fouls: number;
  corners: number;
  saves: number;
}

export interface SimulationResult {
  seed: number;
  events: SimulationEvent[];
  score: { bianchi: number; neri: number };
  scorers: Array<{ playerId: string; playerName: string; side: SimulationSide; minute: number }>;
  stats: Record<SimulationSide, SimulationStats>;
  mvp: { playerId: string; playerName: string; side: SimulationSide; rating: number } | null;
  assessments: Record<SimulationSide, TeamAssessment>;
}

export function simulatorPlayerFromCard(
  player: {
    id: string;
    name: string;
    role: Role;
    favoriteRoles: Role[];
    isFixedGoalkeeper?: boolean;
  },
  card: PlayerCard,
): SimulatorPlayer {
  return {
    id: player.id,
    name: player.name,
    role: player.role,
    favoriteRoles: [...player.favoriteRoles],
    isFixedGoalkeeper: player.isFixedGoalkeeper,
    overall: card.overall,
    provisional: card.provisional,
    stats: Object.fromEntries(card.stats.map((stat) => [stat.key, stat.value])),
  };
}

/** RNG deterministico: stessa seed = stessa partita simulata. */
export function createSeededRandom(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const ADJACENT_ROLES: Record<Role, Role[]> = {
  POR: [],
  DIF: ['CEN'],
  EST: ['CEN', 'ATT'],
  CEN: ['DIF', 'EST', 'ATT'],
  ATT: ['EST', 'CEN'],
};

/** 0-3 punti intesa per ruolo, come nelle carte draft. */
export function roleChemistry(player: SimulatorPlayer, slot: SimulationSlot): number {
  if (slot === 'POR') {
    if (player.isFixedGoalkeeper || player.role === 'POR') return 3;
    if (player.favoriteRoles.includes('POR')) return 2;
    return 0;
  }
  if (player.isFixedGoalkeeper || player.role === 'POR') return 0;
  if (player.role === slot) return 3;
  if (player.favoriteRoles.includes(slot)) return 2;
  if (ADJACENT_ROLES[slot].includes(player.role)) return 1;
  return 0;
}

function stat(player: SimulatorPlayer, key: string, fallback = player.overall): number {
  return player.stats[key] ?? fallback;
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

export function assessTeam(
  picks: readonly DraftPick[],
  playersById: ReadonlyMap<string, SimulatorPlayer>,
): TeamAssessment {
  const placed = picks
    .map((pick) => ({ pick, player: playersById.get(pick.playerId) }))
    .filter((entry): entry is { pick: DraftPick; player: SimulatorPlayer } => Boolean(entry.player));
  const chemistry = placed.reduce(
    (sum, entry) => sum + roleChemistry(entry.player, entry.pick.slot),
    0,
  );
  const bySlot = new Map(placed.map((entry) => [entry.pick.slot, entry.player]));
  const keeper = bySlot.get('POR');
  const attackPlayers = placed.filter((entry) => entry.pick.slot === 'ATT' || entry.pick.slot === 'EST');
  const midfieldPlayers = placed.filter((entry) => entry.pick.slot === 'CEN' || entry.pick.slot === 'EST');
  const defencePlayers = placed.filter((entry) => entry.pick.slot === 'DIF' || entry.pick.slot === 'CEN');

  return {
    rating: Math.round(average(placed.map((entry) => entry.player.overall))),
    chemistry,
    maxChemistry: SIMULATION_SLOTS.length * 3,
    attack: Math.round(
      average(
        attackPlayers.map(
          (entry) =>
            entry.player.overall * 0.45 +
            stat(entry.player, 'TIR') * 0.3 +
            stat(entry.player, 'VEL') * 0.15 +
            stat(entry.player, 'DRI') * 0.1,
        ),
      ) || average(placed.map((entry) => entry.player.overall)),
    ),
    midfield: Math.round(
      average(
        midfieldPlayers.map(
          (entry) =>
            entry.player.overall * 0.4 +
            stat(entry.player, 'PAS') * 0.35 +
            stat(entry.player, 'DRI') * 0.25,
        ),
      ) || average(placed.map((entry) => entry.player.overall)),
    ),
    defence: Math.round(
      average(
        defencePlayers.map(
          (entry) =>
            entry.player.overall * 0.45 +
            stat(entry.player, 'DIF') * 0.35 +
            stat(entry.player, 'FIS') * 0.2,
        ),
      ) || average(placed.map((entry) => entry.player.overall)),
    ),
    goalkeeper: keeper
      ? Math.round(
          keeper.overall * 0.35 +
            stat(keeper, 'RIF', keeper.overall) * 0.3 +
            stat(keeper, 'POS', keeper.overall) * 0.2 +
            stat(keeper, 'PRE', keeper.overall) * 0.15,
        )
      : 45,
  };
}

/**
 * Tre proposte per lo slot corrente. Il ruolo giusto pesa, ma non è
 * garantito: il draft deve lasciare scelte vere e qualche sorpresa.
 */
export function draftOptions(input: {
  pool: readonly SimulatorPlayer[];
  pickedIds: ReadonlySet<string>;
  slot: SimulationSlot;
  seed: number;
}): SimulatorPlayer[] {
  const random = createSeededRandom(input.seed);
  const remaining = input.pool.filter((player) => !input.pickedIds.has(player.id));
  return remaining
    .map((player) => ({
      player,
      score:
        random() * 100 +
        roleChemistry(player, input.slot) * 18 +
        Math.max(0, player.overall - 65) * 0.35,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(3, remaining.length))
    .map((entry) => entry.player);
}

/** Assegna i 5 avversari rimasti agli slot nel modo più sensato. */
export function assignBestSlots(players: readonly SimulatorPlayer[]): DraftPick[] {
  const slots = [...SIMULATION_SLOTS];
  let best: DraftPick[] = [];
  let bestScore = -Infinity;

  const visit = (index: number, used: Set<string>, picks: DraftPick[], score: number) => {
    if (index === slots.length) {
      if (score > bestScore) {
        bestScore = score;
        best = [...picks];
      }
      return;
    }
    const slot = slots[index];
    players.forEach((player) => {
      if (used.has(player.id)) return;
      used.add(player.id);
      picks.push({ slot, playerId: player.id });
      visit(index + 1, used, picks, score + roleChemistry(player, slot) * 12 + player.overall);
      picks.pop();
      used.delete(player.id);
    });
  };

  visit(0, new Set(), [], 0);
  return best;
}

function poisson(lambda: number, random: () => number): number {
  const limit = Math.exp(-lambda);
  let product = 1;
  let count = 0;
  do {
    count += 1;
    product *= random();
  } while (product > limit && count < 12);
  return count - 1;
}

function weightedPlayer(
  players: readonly SimulatorPlayer[],
  weight: (player: SimulatorPlayer) => number,
  random: () => number,
): SimulatorPlayer {
  const weights = players.map((player) => Math.max(0.1, weight(player)));
  let cursor = random() * weights.reduce((sum, value) => sum + value, 0);
  for (let index = 0; index < players.length; index += 1) {
    cursor -= weights[index];
    if (cursor <= 0) return players[index];
  }
  return players[players.length - 1];
}

function shooterWeight(player: SimulatorPlayer, slot: SimulationSlot): number {
  const roleWeight = slot === 'ATT' ? 5 : slot === 'EST' ? 3.4 : slot === 'CEN' ? 2.2 : slot === 'DIF' ? 0.8 : 0.05;
  return roleWeight * (0.55 + stat(player, 'TIR') / 100) * (0.7 + player.overall / 160);
}


function normalizedName(player: SimulatorPlayer): string {
  return player.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function pickText(templates: readonly string[], random: () => number): string {
  return templates[Math.min(templates.length - 1, Math.floor(random() * templates.length))];
}

function goalText(side: SimulationSide, scorer: SimulatorPlayer, random: () => number): string {
  const team = side === 'bianchi' ? 'Bianchi' : 'Neri';
  return pickText([
    `GOL ${team}! ${scorer.name} segna in rovesciata e resta a terra a guardare il cielo come un eroe.`,
    `GOL ${team}! ${scorer.name} ha sfondato la porta: rete da controllare, esultanza validissima.`,
    `GOL ${team}! Tiro di ${scorer.name} che piega la traversa e poi entra lo stesso. Fisica in lacrime.`,
    `GOL ${team}! ${scorer.name} lascia il difensore sedere per terra e la mette nell’angolino.`,
    `GOL ${team}! ${scorer.name} segna ed esulta stile Mertens: lingua fuori, mani basse, zero vergogna.`,
    `GOL ${team}! ${scorer.name} calcia così forte che il pallone chiede ufficialmente il cambio.`,
    `GOL ${team}! ${scorer.name} trova l’incrocio e la panchina invade mezzo campo.`,
  ], random);
}

function saveText(shooter: SimulatorPlayer, keeper: SimulatorPlayer, random: () => number): string {
  const templates = [
    `${keeper.name} ha parato con la faccia! Rimane in piedi, ma lo sguardo dice tutto.`,
    `${shooter.name} calcia a botta sicura, ${keeper.name} vola come Superman e la toglie dall’incrocio.`,
    `Parata assurda di ${keeper.name}: ci arriva con la punta delle dita e poi fa finta che fosse tutto calcolato.`,
    `${keeper.name} respinge il tiro di ${shooter.name} e urla alla difesa come se avesse segnato lui.`,
    `${shooter.name} era già in esultanza, ma ${keeper.name} gli rovina la festa con una parata da copertina.`,
  ];
  if (normalizedName(keeper).includes('thomas')) {
    templates.unshift('Thomas ha parato con la faccia! Rimane in piedi, ma lo sguardo dice tutto.');
    templates.unshift('Thomas ha parato con la faccia! Rimane in piedi, ma lo sguardo dice tutto.');
  }
  return pickText(templates, random);
}

function postText(shooter: SimulatorPlayer, random: () => number): string {
  return pickText([
    `Palo di ${shooter.name}! Il palo trema ancora e chiede pietà.`,
    `${shooter.name} piega la traversa: il ferro sta ancora vibrando.`,
    `Clang! ${shooter.name} centra il palo pieno e si mette le mani in testa.`,
    `${shooter.name} sfiora il gol: palo, rimbalzo strano e tutti fermi a guardare.`,
  ], random);
}

function chanceText(side: SimulationSide, shooter: SimulatorPlayer, random: () => number): string {
  const team = side === 'bianchi' ? 'Bianchi' : 'Neri';
  return pickText([
    `${shooter.name} calcia altissimo: palla sparita in tribuna, qualcuno la sta ancora cercando.`,
    `Occasione ${team}: ${shooter.name} prova il dribbling, lascia un uomo sedere per terra, poi tira addosso al portiere.`,
    `${shooter.name} ci prova dal limite: palla fuori di poco e panchina già in piedi per niente.`,
    `${shooter.name} arriva al tiro stanchissimo: conclusione molle, quasi una carezza al pallone.`,
    `Contropiede ${team}, ${shooter.name} si allunga troppo la palla e l’azione muore sul più bello.`,
  ], random);
}

interface InjuryPlan {
  minute: number;
  side: SimulationSide;
  player: SimulatorPlayer;
  text: string;
}

function injuryText(player: SimulatorPlayer, random: () => number): string {
  const name = normalizedName(player);
  if (name.includes('thomas')) return 'Thomas si è rotto il crociato! Esce tra gli applausi e le mani in testa di tutti.';
  if (name.includes('leone')) return 'Il Leone accusa un dolore al ginocchio.';
  if (name.includes('palumbo')) return 'Palumbo cade a faccia a terra e si rompe il naso.';
  return pickText([
    `${player.name} si ferma per i crampi: gambe di legno e richiesta immediata di cambio.`,
    `${player.name} gira la caviglia e deve uscire zoppicando tra gli sfottò affettuosi.`,
    `${player.name} ha finito il fiato: si appoggia alle ginocchia e dichiara forfait.`,
    `${player.name} sente tirare il polpaccio e lascia il campo prima di peggiorare le cose.`,
  ], random);
}

export function simulateMatch(input: {
  bianchi: readonly DraftPick[];
  neri: readonly DraftPick[];
  players: readonly SimulatorPlayer[];
  seed: number;
}): SimulationResult {
  const playersById = new Map(input.players.map((player) => [player.id, player]));
  const assessments = {
    bianchi: assessTeam(input.bianchi, playersById),
    neri: assessTeam(input.neri, playersById),
  };
  const random = createSeededRandom(input.seed);
  const placed: Record<SimulationSide, Array<{ slot: SimulationSlot; player: SimulatorPlayer }>> = {
    bianchi: input.bianchi
      .map((pick) => ({ slot: pick.slot, player: playersById.get(pick.playerId) }))
      .filter((entry): entry is { slot: SimulationSlot; player: SimulatorPlayer } => Boolean(entry.player)),
    neri: input.neri
      .map((pick) => ({ slot: pick.slot, player: playersById.get(pick.playerId) }))
      .filter((entry): entry is { slot: SimulationSlot; player: SimulatorPlayer } => Boolean(entry.player)),
  };

  const allPlaced = [
    ...placed.bianchi.map((entry) => ({ ...entry, side: 'bianchi' as SimulationSide })),
    ...placed.neri.map((entry) => ({ ...entry, side: 'neri' as SimulationSide })),
  ];
  let injury: InjuryPlan | null = null;
  if (random() < 0.26 && allPlaced.length) {
    const special = allPlaced.filter((entry) => {
      const name = normalizedName(entry.player);
      return name.includes('thomas') || name.includes('leone') || name.includes('palumbo');
    });
    const candidates = special.length && random() < 0.72 ? special : allPlaced;
    const chosen = candidates[Math.floor(random() * candidates.length)];
    injury = {
      minute: 18 + Math.floor(random() * 62),
      side: chosen.side,
      player: chosen.player,
      text: injuryText(chosen.player, random),
    };
  }
  const isAvailableAt = (playerId: string, minute: number) =>
    !injury || injury.player.id !== playerId || minute <= injury.minute;

  const expectedGoals = (side: SimulationSide): number => {
    const other: SimulationSide = side === 'bianchi' ? 'neri' : 'bianchi';
    const attackEdge = assessments[side].attack - assessments[other].defence;
    const keeperEdge = assessments[other].goalkeeper - 68;
    const chemistryEdge = assessments[side].chemistry - assessments[other].chemistry;
    const injuryEdge = injury ? (injury.side === side ? -0.22 : 0.28) : 0;
    return Math.min(3.15, Math.max(0.65, 1.55 + attackEdge * 0.035 - keeperEdge * 0.018 + chemistryEdge * 0.025 + injuryEdge));
  };

  const goalsTarget: Record<SimulationSide, number> = {
    bianchi: Math.min(5, poisson(expectedGoals('bianchi'), random)),
    neri: Math.min(5, poisson(expectedGoals('neri'), random)),
  };

  type RawEvent = Omit<SimulationEvent, 'id' | 'score'>;
  const rawEvents: RawEvent[] = [
    { minute: 1, type: 'kickoff', text: 'Calcio d’inizio: Bianchi contro Neri, si gioca!' },
  ];
  const stats: Record<SimulationSide, SimulationStats> = {
    bianchi: { shots: 0, shotsOnTarget: 0, possession: 50, fouls: 0, corners: 0, saves: 0 },
    neri: { shots: 0, shotsOnTarget: 0, possession: 50, fouls: 0, corners: 0, saves: 0 },
  };
  const playerPoints = new Map<string, number>();
  const addPoints = (playerId: string, points: number) =>
    playerPoints.set(playerId, (playerPoints.get(playerId) ?? 0) + points);

  const usedMinutes = new Set<number>();
  const nextMinute = (preferred?: number): number => {
    let minute = preferred ?? 2 + Math.floor(random() * 88);
    minute = Math.min(90, Math.max(2, minute));
    while (usedMinutes.has(minute) && minute < 90) minute += 1;
    while (usedMinutes.has(minute) && minute > 2) minute -= 1;
    usedMinutes.add(minute);
    return minute;
  };

  (['bianchi', 'neri'] as SimulationSide[]).forEach((side) => {
    const other: SimulationSide = side === 'bianchi' ? 'neri' : 'bianchi';
    const keeper = placed[other].find((entry) => entry.slot === 'POR')?.player;
    for (let goalIndex = 0; goalIndex < goalsTarget[side]; goalIndex += 1) {
      const minute = nextMinute();
      const eligible = placed[side].filter((entry) => isAvailableAt(entry.player.id, minute));
      const scorerEntry = weightedPlayer(
        (eligible.length ? eligible : placed[side]).map((entry) => entry.player),
        (player) => {
          const slot = placed[side].find((entry) => entry.player.id === player.id)?.slot ?? 'CEN';
          return shooterWeight(player, slot);
        },
        random,
      );
      stats[side].shots += 1;
      stats[side].shotsOnTarget += 1;
      addPoints(scorerEntry.id, 3.2);
      rawEvents.push({
        minute,
        type: 'goal',
        side,
        playerId: scorerEntry.id,
        playerName: scorerEntry.name,
        text: goalText(side, scorerEntry, random),
      });
      void keeper;
    }

    const extraShots = 5 + Math.floor(random() * 6) + Math.round(Math.max(0, assessments[side].attack - 68) / 8);
    for (let shotIndex = 0; shotIndex < extraShots; shotIndex += 1) {
      const minute = nextMinute();
      const eligible = placed[side].filter((entry) => isAvailableAt(entry.player.id, minute));
      const shooter = weightedPlayer(
        (eligible.length ? eligible : placed[side]).map((entry) => entry.player),
        (player) => {
          const slot = placed[side].find((entry) => entry.player.id === player.id)?.slot ?? 'CEN';
          return shooterWeight(player, slot);
        },
        random,
      );
      const roll = random();
      stats[side].shots += 1;
      if (roll < 0.42 && keeper && isAvailableAt(keeper.id, minute)) {
        stats[side].shotsOnTarget += 1;
        stats[other].saves += 1;
        addPoints(keeper.id, 0.75);
        rawEvents.push({
          minute,
          type: 'save',
          // Il protagonista della parata è il portiere; il tiratore è il secondo avatar.
          side: other,
          playerId: keeper.id,
          playerName: keeper.name,
          secondarySide: side,
          secondaryPlayerId: shooter.id,
          secondaryPlayerName: shooter.name,
          text: saveText(shooter, keeper, random),
        });
        stats[side].corners += 1;
      } else if (roll < 0.54) {
        stats[side].shotsOnTarget += 1;
        addPoints(shooter.id, 0.35);
        rawEvents.push({
          minute,
          type: 'post',
          side,
          playerId: shooter.id,
          playerName: shooter.name,
          text: postText(shooter, random),
        });
      } else {
        rawEvents.push({
          minute,
          type: 'chance',
          side,
          playerId: shooter.id,
          playerName: shooter.name,
          text: chanceText(side, shooter, random),
        });
      }
    }

    const fouls = 2 + Math.floor(random() * 5);
    stats[side].fouls = fouls;
    for (let foulIndex = 0; foulIndex < Math.min(3, fouls); foulIndex += 1) {
      const minute = nextMinute();
      const eligible = placed[side].filter((entry) => isAvailableAt(entry.player.id, minute));
      const offender = weightedPlayer(
        (eligible.length ? eligible : placed[side]).map((entry) => entry.player),
        (player) => (player.role === 'DIF' || player.role === 'CEN' ? 2.4 : 1),
        random,
      );
      const yellow = random() < 0.28;
      rawEvents.push({
        minute,
        type: yellow ? 'yellow' : 'foul',
        side,
        playerId: offender.id,
        playerName: offender.name,
        text: yellow
          ? pickText([
              `Cartellino giallo per ${offender.name}: intervento in ritardo e faccia da innocente poco credibile.`,
              `${offender.name} entra come un treno merci: giallo inevitabile.`,
            ], random)
          : pickText([
              `Fallo di ${offender.name}: punizione e proteste contenute, più o meno.`,
              `${offender.name} trattiene l’avversario per la maglia: l’arbitro fischia ridendo.`,
            ], random),
      });
      if (yellow) addPoints(offender.id, -0.35);
    }
  });

  if (injury) {
    usedMinutes.add(injury.minute);
    rawEvents.push({
      minute: injury.minute,
      type: 'injury',
      side: injury.side,
      playerId: injury.player.id,
      playerName: injury.player.name,
      text: `${injury.text} ${injury.side === 'bianchi' ? 'Bianchi' : 'Neri'} restano in quattro e devono stringere i denti.`,
    });
    addPoints(injury.player.id, -0.5);
  }

  const giugno = allPlaced.find((entry) => {
    const name = normalizedName(entry.player);
    return name.includes('giugnostelia') || name.includes('giugno');
  });
  if (giugno && random() < 0.72) {
    const minute = nextMinute();
    if (isAvailableAt(giugno.player.id, minute)) {
      rawEvents.push({
        minute,
        type: 'fun',
        side: giugno.side,
        playerId: giugno.player.id,
        playerName: giugno.player.name,
        text: 'Giugno, imperterrito, si mangia la maglietta.',
      });
    }
  }

  const broly = allPlaced.find((entry) => normalizedName(entry.player).includes('broly'));
  if (broly && random() < 0.72) {
    const minute = nextMinute();
    if (isAvailableAt(broly.player.id, minute)) {
      rawEvents.push({
        minute,
        type: 'fun',
        side: broly.side,
        playerId: broly.player.id,
        playerName: broly.player.name,
        text: 'Broly butta un bestemmione.',
      });
    }
  }

  const domenico = allPlaced.find((entry) => normalizedName(entry.player).includes('domenico'));
  if (domenico && random() < 0.72) {
    const minute = nextMinute();
    if (isAvailableAt(domenico.player.id, minute)) {
      rawEvents.push({
        minute,
        type: 'fun',
        side: domenico.side,
        playerId: domenico.player.id,
        playerName: domenico.player.name,
        text: "Domenico punta l'avversario ma spedisce il pallone fuori.",
      });
    }
  }

  const walter = allPlaced.find((entry) => normalizedName(entry.player).includes('walter'));
  if (walter && random() < 0.72) {
    const minute = nextMinute();
    if (isAvailableAt(walter.player.id, minute)) {
      rawEvents.push({
        minute,
        type: 'fun',
        side: walter.side,
        playerId: walter.player.id,
        playerName: walter.player.name,
        text: 'Walter va dritto come un treno nelle piante.',
      });
    }
  }

  const antonelloChioc = allPlaced.find((entry) => {
    const name = normalizedName(entry.player);
    return name.includes('antonello') || name.includes('chioc');
  });
  if (antonelloChioc && random() < 0.72) {
    const minute = nextMinute();
    if (isAvailableAt(antonelloChioc.player.id, minute)) {
      rawEvents.push({
        minute,
        type: 'fun',
        side: antonelloChioc.side,
        playerId: antonelloChioc.player.id,
        playerName: antonelloChioc.player.name,
        text: 'Antonello Chioc prova il tacco e finisce seduto a terra.',
      });
    }
  }

  const tommaso = allPlaced.find((entry) => normalizedName(entry.player).includes('tommaso'));
  if (tommaso && random() < 0.72) {
    const minute = nextMinute();
    if (isAvailableAt(tommaso.player.id, minute)) {
      rawEvents.push({
        minute,
        type: 'fun',
        side: tommaso.side,
        playerId: tommaso.player.id,
        playerName: tommaso.player.name,
        text: 'Tommaso parte in contropiede e dimentica il pallone indietro.',
      });
    }
  }

  const pavents = allPlaced.find((entry) => normalizedName(entry.player).includes('pavent'));
  if (pavents && random() < 0.72) {
    const minute = nextMinute();
    if (isAvailableAt(pavents.player.id, minute)) {
      rawEvents.push({
        minute,
        type: 'fun',
        side: pavents.side,
        playerId: pavents.player.id,
        playerName: pavents.player.name,
        text: 'Pavents chiama la palla, poi si sposta e la lascia passare.',
      });
    }
  }

  const possessionEdge =
    (assessments.bianchi.midfield - assessments.neri.midfield) * 0.45 +
    (assessments.bianchi.chemistry - assessments.neri.chemistry) * 0.35 +
    (random() * 8 - 4);
  stats.bianchi.possession = Math.round(Math.min(68, Math.max(32, 50 + possessionEdge)));
  stats.neri.possession = 100 - stats.bianchi.possession;

  rawEvents.push({ minute: 45, type: 'half', text: 'Fine primo tempo: squadre negli spogliatoi.' });
  rawEvents.push({ minute: 90, type: 'fulltime', text: 'Triplice fischio: partita simulata conclusa.' });
  rawEvents.sort((a, b) => a.minute - b.minute || (a.type === 'goal' ? -1 : 1));

  const score = { bianchi: 0, neri: 0 };
  const events = rawEvents.map((event, index) => {
    if (event.type === 'goal' && event.side) score[event.side] += 1;
    return { ...event, id: `${input.seed}-${index}-${event.minute}-${event.type}`, score: { ...score } };
  });
  const scorers = events
    .filter((event) => event.type === 'goal' && event.side && event.playerId && event.playerName)
    .map((event) => ({
      playerId: event.playerId as string,
      playerName: event.playerName as string,
      side: event.side as SimulationSide,
      minute: event.minute,
    }));

  const mvpCandidate = [...placed.bianchi, ...placed.neri]
    .map((entry) => {
      const side: SimulationSide = placed.bianchi.some((item) => item.player.id === entry.player.id)
        ? 'bianchi'
        : 'neri';
      const points = (playerPoints.get(entry.player.id) ?? 0) + entry.player.overall / 100;
      return { entry, side, points };
    })
    .sort((a, b) => b.points - a.points)[0];

  return {
    seed: input.seed,
    events,
    score: { ...score },
    scorers,
    stats,
    mvp: mvpCandidate
      ? {
          playerId: mvpCandidate.entry.player.id,
          playerName: mvpCandidate.entry.player.name,
          side: mvpCandidate.side,
          rating: Math.min(10, Math.round((6.4 + mvpCandidate.points * 0.55) * 10) / 10),
        }
      : null,
    assessments,
  };
}
