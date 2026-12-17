import { computeFantavoto } from './fantavoto.js';
import type { PlayerCard } from './playerCard.js';
import type { Role } from './types.js';

/**
 * Simulatore partita stile FIFA/Foot Draft.
 * Logica pura: il motore non accede a Firestore e non modifica
 * statistiche reali; a fine simulazione l'app può salvare solo il
 * risultato aggregabile della Classifica Simulatore separata.
 */

export const SIMULATION_SLOTS = ['POR', 'DIF', 'CEN', 'EST', 'ATT'] as const;
export type SimulationSlot = (typeof SIMULATION_SLOTS)[number];
export type SimulationSide = 'bianchi' | 'neri';

export const SLOT_LABEL: Record<SimulationSlot, string> = {
  POR: 'Portiere',
  DIF: 'Difensore',
  CEN: 'Centrocampista',
  EST: 'Esterno',
  ATT: 'Attaccante',
};

export function chemistryLabel(points: number): string {
  if (points === 3) return 'Intesa perfetta';
  if (points === 2) return 'Buona intesa';
  if (points === 1) return 'Adattato';
  return 'Fuori ruolo';
}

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

export interface SimulationEventIcon {
  emoji: string;
  label: string;
}

/** Icona mostrata accanto ad avatar e frase nella telecronaca. */
export function simulationEventIcon(type: SimulationEventType): SimulationEventIcon {
  switch (type) {
    case 'goal':
      return { emoji: '⚽', label: 'Gol' };
    case 'save':
      return { emoji: '🧤', label: 'Parata' };
    case 'post':
      return { emoji: '🥅', label: 'Palo o traversa' };
    case 'foul':
      return { emoji: '🟨', label: 'Fallo' };
    case 'yellow':
      return { emoji: '🟨', label: 'Cartellino giallo' };
    case 'injury':
      return { emoji: '🩹', label: 'Infortunio' };
    case 'fun':
      return { emoji: '😂', label: 'Evento divertente' };
    case 'chance':
      return { emoji: '😂', label: 'Tiro divertente' };
    case 'kickoff':
      return { emoji: '⏱️', label: 'Calcio d’inizio' };
    case 'half':
      return { emoji: '⏱️', label: 'Fine primo tempo' };
    case 'fulltime':
      return { emoji: '⏱️', label: 'Fine partita' };
  }
}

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
  /** Gol segnato per gli avversari: protagonista e squadra restano suoi. */
  ownGoal?: boolean;
  /** Squadra a cui va il gol (diversa da side solo negli autogol). */
  scoringSide?: SimulationSide;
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

export interface SimulationPlayerLine {
  playerId: string;
  playerName: string;
  side: SimulationSide;
  slot: SimulationSlot;
  goals: number;
  ownGoals: number;
  saves: number;
  /** Parate clamorose conteggiate nel fantavoto: solo portiere fisso. */
  spectacularSaves: number;
  injured: boolean;
  /** Voto simulato 4-10 a mezzi voti, coerente con prestazione/eventi. */
  vote: number;
  /** Stessa formula reale: base + gol/MVP/parate clamorose - autogol. */
  fantavoto: number;
  isMvp: boolean;
}

export interface SimulationResult {
  seed: number;
  events: SimulationEvent[];
  score: { bianchi: number; neri: number };
  scorers: Array<{
    playerId: string;
    playerName: string;
    side: SimulationSide;
    minute: number;
    ownGoal?: boolean;
  }>;
  stats: Record<SimulationSide, SimulationStats>;
  playerLines: SimulationPlayerLine[];
  mvp: {
    playerId: string;
    playerName: string;
    side: SimulationSide;
    rating: number;
    fantavoto: number;
  } | null;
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

function ownGoalText(side: SimulationSide, player: SimulatorPlayer, random: () => number): string {
  const team = side === 'bianchi' ? 'Bianchi' : 'Neri';
  return pickText([
    `AUTOGOL! ${player.name} la devia nella propria porta: gol per i ${team}, mani in testa e silenzio imbarazzato.`,
    `AUTOGOL! ${player.name} prova a spazzare e la manda all’incrocio sbagliato. I ${team} ringraziano.`,
    `AUTOGOL! Retropassaggio assassino di ${player.name}: il pallone rotola in rete e i ${team} esultano increduli.`,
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

function chanceText(
  side: SimulationSide,
  shooter: SimulatorPlayer,
  random: () => number,
  keeper?: SimulatorPlayer,
): string {
  const team = side === 'bianchi' ? 'Bianchi' : 'Neri';
  return pickText([
    `${shooter.name} ha tirato sulle stelle.`,
    `${shooter.name} ha ucciso un piccione in aria.`,
    `${shooter.name} manda la palla in orbita: rientro previsto domani mattina.`,
    `${shooter.name} tira in curva verso il parcheggio: qualcuno vada a recuperarla.`,
    `${shooter.name} ha colpito la luna.`,
    `Tiro altissimo di ${shooter.name}: ${keeper?.name ?? 'il portiere'} guarda passare l’aereo.`,
    `${shooter.name} calcia altissimo: palla sparita in tribuna, qualcuno la sta ancora cercando.`,
    `Occasione ${team}: ${shooter.name} prova il dribbling, lascia un uomo sedere per terra, poi tira addosso al portiere.`,
    `${shooter.name} ci prova dal limite: palla fuori di poco e panchina già in piedi per niente.`,
    `${shooter.name} arriva al tiro stanchissimo: conclusione molle, quasi una carezza al pallone.`,
    `Contropiede ${team}, ${shooter.name} si allunga troppo la palla e l’azione muore sul più bello.`,
    `${shooter.name} chiede il cambio dopo tre minuti: fiato finito, gambe già in sciopero.`,
    `${shooter.name} calcia così forte che il pallone chiede scusa.`,
    `${shooter.name} entra in scivolata e arriva direttamente negli spogliatoi.`,
    `${shooter.name} colpisce di testa, ma il pallone era già passato da un pezzo.`,
    `${shooter.name} esulta prima di tirare, poi sbaglia clamorosamente.`,
    `${shooter.name} prova tunnel e sombrero insieme: palla persa e applausi ironici.`,
    `${shooter.name} viene sostituito dal fiatone: entra in campo solo la stanchezza.`,
    `${shooter.name} dribbla e inciampa sul pallone.`,
  ], random);
}

interface InjuryPlan {
  minute: number;
  side: SimulationSide;
  player: SimulatorPlayer;
  text: string;
}

/** Frasi generiche infortunio (icona 🩹), nome casuale del protagonista. */
export function genericInjuryTexts(player: SimulatorPlayer): string[] {
  return [
    `${player.name} si ferma per i crampi: gambe di legno e richiesta immediata di cambio.`,
    `${player.name} gira la caviglia e deve uscire zoppicando tra gli sfottò affettuosi.`,
    `${player.name} ha finito il fiato: si appoggia alle ginocchia e dichiara forfait.`,
    `${player.name} sente tirare il polpaccio e lascia il campo prima di peggiorare le cose.`,
    `${player.name} sente tirare il polpaccio e chiede pietà.`,
    `${player.name} atterra male: caviglia in vacanza.`,
    `${player.name} prende una pallonata dove non batte il sole.`,
    `${player.name} resta a terra: crampi, orgoglio ferito e zero fiato.`,
  ];
}

/** Interventi killer generici (icona 🟨 fallo/cartellino), nome casuale. */
export function killerTackleTexts(player: SimulatorPlayer): string[] {
  return [
    `Intervento da omicidio di ${player.name}: il pallone si salva, il compagno no.`,
    `${player.name} falcia tutto: avversario, erba e dignità.`,
    `${player.name} si butta in scivolata e resta incastrato nel campo.`,
  ];
}

function injuryText(player: SimulatorPlayer, random: () => number): string {
  const name = normalizedName(player);
  if (name.includes('thomas')) return 'Thomas si è rotto il crociato! Esce tra gli applausi e le mani in testa di tutti.';
  if (name.includes('leone')) return 'Il Leone accusa un dolore al ginocchio.';
  if (name.includes('palumbo')) return 'Palumbo cade a faccia a terra e si rompe il naso.';
  return pickText(genericInjuryTexts(player), random);
}

interface SpecificFunEvent {
  side: SimulationSide;
  player: SimulatorPlayer;
  text: string;
}

function specificFunCandidates(
  allPlaced: ReadonlyArray<{ slot: SimulationSlot; player: SimulatorPlayer; side: SimulationSide }>,
): SpecificFunEvent[] {
  const definitions: Array<{ matches: (name: string) => boolean; text: string }> = [
    {
      matches: (name) => name.includes('giugnostelia') || name.includes('giugno'),
      text: 'Giugno, imperterrito, si mangia la maglietta.',
    },
    { matches: (name) => name.includes('broly'), text: 'Broly butta un bestemmione.' },
    {
      matches: (name) => name.includes('domenico'),
      text: "Domenico punta l'avversario ma spedisce il pallone fuori.",
    },
    {
      matches: (name) => name.includes('walter'),
      text: 'Walter va dritto come un treno nelle piante.',
    },
    {
      matches: (name) => name.includes('antonello') || name.includes('chioc'),
      text: 'Antonello Chioc prova il tacco e finisce seduto a terra.',
    },
    {
      matches: (name) => name.includes('tommaso'),
      text: 'Tommaso parte in contropiede e dimentica il pallone indietro.',
    },
    {
      matches: (name) => name.includes('pavent'),
      text: 'Pavents chiama la palla, poi si sposta e la lascia passare.',
    },
  ];

  return definitions.flatMap((definition) => {
    const entry = allPlaced.find((candidate) =>
      definition.matches(normalizedName(candidate.player)),
    );
    return entry ? [{ side: entry.side, player: entry.player, text: definition.text }] : [];
  });
}

/**
 * Minuti degli eventi giocatore: distribuiti nei due tempi, lontani
 * dall'intervallo e con almeno cinque minuti tra un evento e l'altro.
 * Così la telecronaca respira e non arriva a raffica.
 */
function spacedEventMinutes(count: number, random: () => number): number[] {
  if (count <= 0) return [];
  const firstHalfCount = Math.max(1, Math.round(count * 0.46));
  const secondHalfCount = count - firstHalfCount;
  const buildHalf = (halfCount: number, start: number, end: number): number[] => {
    if (halfCount <= 0) return [];
    if (halfCount === 1) return [Math.round(start + random() * (end - start))];
    return Array.from({ length: halfCount }, (_, index) => {
      const base = start + ((end - start) * index) / (halfCount - 1);
      const jitter = (random() * 2 - 1) * 1.2;
      return Math.round(Math.min(end, Math.max(start, base + jitter)));
    });
  };
  return [...buildHalf(firstHalfCount, 5, 40), ...buildHalf(secondHalfCount, 50, 86)].sort(
    (a, b) => a - b,
  );
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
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

  // L'infortunio resta raro. Il minuto viene assegnato insieme agli altri
  // eventi, così anche lui rispetta le distanze della telecronaca.
  let injury: InjuryPlan | null = null;
  if (random() < 0.26 && allPlaced.length) {
    const special = allPlaced.filter((entry) => {
      const name = normalizedName(entry.player);
      return name.includes('thomas') || name.includes('leone') || name.includes('palumbo');
    });
    const candidates = special.length && random() < 0.72 ? special : allPlaced;
    const chosen = candidates[Math.floor(random() * candidates.length)];
    injury = {
      minute: 0,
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
    return Math.min(
      3.15,
      Math.max(
        0.65,
        1.55 + attackEdge * 0.035 - keeperEdge * 0.018 + chemistryEdge * 0.025 + injuryEdge,
      ),
    );
  };

  const goalsTarget: Record<SimulationSide, number> = {
    bianchi: Math.min(5, poisson(expectedGoals('bianchi'), random)),
    neri: Math.min(5, poisson(expectedGoals('neri'), random)),
  };
  // Tetto complessivo rarissimo da raggiungere: garantisce che anche una
  // partita piena di gol resti dentro le 14 schede di telecronaca.
  while (goalsTarget.bianchi + goalsTarget.neri > 8) {
    if (goalsTarget.bianchi > goalsTarget.neri) goalsTarget.bianchi -= 1;
    else if (goalsTarget.neri > goalsTarget.bianchi) goalsTarget.neri -= 1;
    else if (random() < 0.5) goalsTarget.bianchi -= 1;
    else goalsTarget.neri -= 1;
  }

  // Una sola frase specifica a partita: ruota tra i compagni presenti,
  // invece di far comparire tutte le battute una dietro l'altra.
  const funCandidates = specificFunCandidates(allPlaced);
  const funEvent =
    funCandidates.length && random() < 0.85
      ? funCandidates[Math.floor(random() * funCandidates.length)]
      : null;

  const goalCount = goalsTarget.bianchi + goalsTarget.neri;
  const reservedPlayerEvents = goalCount + (injury ? 1 : 0) + (funEvent ? 1 : 0);
  // 11-14 schede totali, inclusi calcio d'inizio, intervallo e fischio finale.
  const desiredTotalEvents = Math.min(
    14,
    Math.max(11 + Math.floor(random() * 4), reservedPlayerEvents + 3 + 1),
  );
  const extraEventCount = Math.max(0, desiredTotalEvents - 3 - reservedPlayerEvents);

  type PlannedEvent =
    | { kind: 'goal'; side: SimulationSide }
    | { kind: 'extra' }
    | { kind: 'injury' }
    | { kind: 'fun' };
  const plannedEvents = shuffled<PlannedEvent>(
    [
      ...Array.from({ length: goalsTarget.bianchi }, () => ({ kind: 'goal', side: 'bianchi' }) as PlannedEvent),
      ...Array.from({ length: goalsTarget.neri }, () => ({ kind: 'goal', side: 'neri' }) as PlannedEvent),
      ...(injury ? [{ kind: 'injury' } as PlannedEvent] : []),
      ...(funEvent ? [{ kind: 'fun' } as PlannedEvent] : []),
      ...Array.from({ length: extraEventCount }, () => ({ kind: 'extra' }) as PlannedEvent),
    ],
    random,
  );
  const eventMinutes = spacedEventMinutes(plannedEvents.length, random);

  // Se la battuta riguarda proprio l'infortunato, deve uscire prima
  // dell'infortunio: scambiamo i due slot pianificati.
  if (injury && funEvent && injury.player.id === funEvent.player.id) {
    const injuryIndex = plannedEvents.findIndex((event) => event.kind === 'injury');
    const funIndex = plannedEvents.findIndex((event) => event.kind === 'fun');
    if (injuryIndex >= 0 && funIndex > injuryIndex) {
      [plannedEvents[injuryIndex], plannedEvents[funIndex]] = [
        plannedEvents[funIndex],
        plannedEvents[injuryIndex],
      ];
    }
  }
  if (injury) {
    const injuryIndex = plannedEvents.findIndex((event) => event.kind === 'injury');
    injury.minute = eventMinutes[injuryIndex] ?? 45;
  }

  type RawEvent = Omit<SimulationEvent, 'id' | 'score'>;
  const rawEvents: RawEvent[] = [
    { minute: 1, type: 'kickoff', text: 'Calcio d’inizio: Bianchi contro Neri, si gioca!' },
  ];

  // Le statistiche finali possono contare anche tiri non raccontati:
  // la telecronaca mostra solo le azioni principali.
  const backgroundStats = (): SimulationStats => ({
    shots: 3 + Math.floor(random() * 4),
    shotsOnTarget: 1 + Math.floor(random() * 2),
    possession: 50,
    fouls: 2 + Math.floor(random() * 5),
    corners: 1 + Math.floor(random() * 4),
    saves: 0,
  });
  const stats: Record<SimulationSide, SimulationStats> = {
    bianchi: backgroundStats(),
    neri: backgroundStats(),
  };
  const playerPoints = new Map<string, number>();
  const addPoints = (playerId: string, points: number) =>
    playerPoints.set(playerId, (playerPoints.get(playerId) ?? 0) + points);
  const performance = new Map<string, number>();
  const addPerformance = (playerId: string, points: number) =>
    performance.set(playerId, (performance.get(playerId) ?? 0) + points);
  const goalsByPlayer = new Map<string, number>();
  const ownGoalsByPlayer = new Map<string, number>();
  const savesByPlayer = new Map<string, number>();
  const increment = (map: Map<string, number>, playerId: string) =>
    map.set(playerId, (map.get(playerId) ?? 0) + 1);

  const eligibleEntries = (side: SimulationSide, minute: number) => {
    const eligible = placed[side].filter((entry) => isAvailableAt(entry.player.id, minute));
    return eligible.length ? eligible : placed[side];
  };
  const pickShooter = (side: SimulationSide, minute: number): SimulatorPlayer =>
    weightedPlayer(
      eligibleEntries(side, minute).map((entry) => entry.player),
      (player) => {
        const slot = placed[side].find((entry) => entry.player.id === player.id)?.slot ?? 'CEN';
        return shooterWeight(player, slot);
      },
      random,
    );

  plannedEvents.forEach((planned, index) => {
    const minute = eventMinutes[index];

    if (planned.kind === 'goal') {
      const otherSide: SimulationSide = planned.side === 'bianchi' ? 'neri' : 'bianchi';
      // Autogol raro: il gol va alla squadra pianificata, ma il
      // protagonista è un avversario e prende malus voto/fantavoto.
      const isOwnGoal = random() < 0.08;
      if (isOwnGoal) {
        const ownScorer = weightedPlayer(
          eligibleEntries(otherSide, minute).map((entry) => entry.player),
          (player) => {
            const slot = placed[otherSide].find((entry) => entry.player.id === player.id)?.slot;
            return slot === 'DIF' ? 4 : slot === 'POR' ? 2.4 : slot === 'CEN' ? 1.6 : 0.7;
          },
          random,
        );
        stats[planned.side].shots += 1;
        stats[planned.side].shotsOnTarget += 1;
        increment(ownGoalsByPlayer, ownScorer.id);
        addPoints(ownScorer.id, -1.2);
        addPerformance(ownScorer.id, -0.75);
        rawEvents.push({
          minute,
          type: 'goal',
          side: otherSide,
          scoringSide: planned.side,
          ownGoal: true,
          playerId: ownScorer.id,
          playerName: ownScorer.name,
          text: ownGoalText(planned.side, ownScorer, random),
        });
        return;
      }
      const scorer = pickShooter(planned.side, minute);
      stats[planned.side].shots += 1;
      stats[planned.side].shotsOnTarget += 1;
      increment(goalsByPlayer, scorer.id);
      addPoints(scorer.id, 3.2);
      addPerformance(scorer.id, 0.62);
      rawEvents.push({
        minute,
        type: 'goal',
        side: planned.side,
        scoringSide: planned.side,
        playerId: scorer.id,
        playerName: scorer.name,
        text: goalText(planned.side, scorer, random),
      });
      return;
    }

    if (planned.kind === 'injury' && injury) {
      rawEvents.push({
        minute,
        type: 'injury',
        side: injury.side,
        playerId: injury.player.id,
        playerName: injury.player.name,
        text: `${injury.text} ${injury.side === 'bianchi' ? 'Bianchi' : 'Neri'} restano in quattro e devono stringere i denti.`,
      });
      addPoints(injury.player.id, -0.5);
      addPerformance(injury.player.id, -0.38);
      return;
    }

    if (planned.kind === 'fun' && funEvent) {
      rawEvents.push({
        minute,
        type: 'fun',
        side: funEvent.side,
        playerId: funEvent.player.id,
        playerName: funEvent.player.name,
        text: funEvent.text,
      });
      addPerformance(funEvent.player.id, -0.06);
      return;
    }

    // Evento extra: una sola azione raccontata, scelta tra parata, palo,
    // occasione e fallo. La squadra che attacca dipende da attacco/intesa.
    const bianchiWeight =
      50 + (assessments.bianchi.attack - assessments.neri.attack) * 0.8 +
      (assessments.bianchi.chemistry - assessments.neri.chemistry) * 0.7;
    const side: SimulationSide = random() * 100 < bianchiWeight ? 'bianchi' : 'neri';
    const other: SimulationSide = side === 'bianchi' ? 'neri' : 'bianchi';
    const roll = random();

    if (roll < 0.12) {
      const offender = weightedPlayer(
        eligibleEntries(side, minute).map((entry) => entry.player),
        (player) => (player.role === 'DIF' || player.role === 'CEN' ? 2.4 : 1),
        random,
      );
      const yellow = random() < 0.35;
      rawEvents.push({
        minute,
        type: yellow ? 'yellow' : 'foul',
        side,
        playerId: offender.id,
        playerName: offender.name,
        text: yellow
          ? pickText(
              [
                `Cartellino giallo per ${offender.name}: intervento in ritardo e faccia da innocente poco credibile.`,
                `${offender.name} entra come un treno merci: giallo inevitabile.`,
                ...killerTackleTexts(offender),
              ],
              random,
            )
          : pickText(
              [
                `Fallo di ${offender.name}: punizione e proteste contenute, più o meno.`,
                `${offender.name} trattiene l’avversario per la maglia: tutti si fermano protestando e ridendo.`,
                ...killerTackleTexts(offender),
              ],
              random,
            ),
      });
      addPerformance(offender.id, yellow ? -0.28 : -0.12);
      if (yellow) addPoints(offender.id, -0.35);
      return;
    }

    const shooter = pickShooter(side, minute);
    const keeper = placed[other].find((entry) => entry.slot === 'POR')?.player;
    stats[side].shots += 1;

    if (roll < 0.5 && keeper && isAvailableAt(keeper.id, minute)) {
      stats[side].shotsOnTarget += 1;
      stats[other].saves += 1;
      stats[side].corners += 1;
      increment(savesByPlayer, keeper.id);
      addPoints(keeper.id, 0.75);
      addPerformance(keeper.id, 0.42);
      addPerformance(shooter.id, -0.05);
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
    } else if (roll < 0.62) {
      stats[side].shotsOnTarget += 1;
      addPoints(shooter.id, 0.35);
      addPerformance(shooter.id, 0.18);
      rawEvents.push({
        minute,
        type: 'post',
        side,
        playerId: shooter.id,
        playerName: shooter.name,
        text: postText(shooter, random),
      });
    } else {
      addPerformance(shooter.id, -0.09);
      rawEvents.push({
        minute,
        type: 'chance',
        side,
        playerId: shooter.id,
        playerName: shooter.name,
        text: chanceText(side, shooter, random, keeper),
      });
    }
  });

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
    if (event.type === 'goal' && (event.scoringSide ?? event.side)) score[event.scoringSide ?? event.side as SimulationSide] += 1;
    return { ...event, id: `${input.seed}-${index}-${event.minute}-${event.type}`, score: { ...score } };
  });
  const scorers = events
    .filter((event) => event.type === 'goal' && event.side && event.playerId && event.playerName)
    .map((event) => ({
      playerId: event.playerId as string,
      playerName: event.playerName as string,
      side: (event.scoringSide ?? event.side) as SimulationSide,
      minute: event.minute,
      ownGoal: event.ownGoal,
    }));

  const roundHalfVote = (value: number) =>
    Math.min(10, Math.max(4, Math.round(value * 2) / 2));
  const provisionalLines = allPlaced.map((entry) => {
    const otherSide: SimulationSide = entry.side === 'bianchi' ? 'neri' : 'bianchi';
    const conceded = score[otherSide];
    const goalDifference = score[entry.side] - conceded;
    let voteValue =
      5.9 +
      (entry.player.overall - 70) * 0.025 +
      roleChemistry(entry.player, entry.slot) * 0.06 +
      goalDifference * 0.08 +
      (performance.get(entry.player.id) ?? 0) +
      (random() * 0.7 - 0.35);
    if (entry.slot === 'POR') voteValue += conceded === 0 ? 0.35 : -conceded * 0.12;
    if (entry.slot === 'DIF') voteValue -= conceded * 0.05;
    return {
      entry,
      vote: roundHalfVote(voteValue),
      goals: goalsByPlayer.get(entry.player.id) ?? 0,
      ownGoals: ownGoalsByPlayer.get(entry.player.id) ?? 0,
      saves: savesByPlayer.get(entry.player.id) ?? 0,
      performance: performance.get(entry.player.id) ?? 0,
    };
  });
  const mvpLine = [...provisionalLines].sort(
    (a, b) =>
      b.vote - a.vote ||
      b.goals - a.goals ||
      b.performance - a.performance ||
      b.entry.player.overall - a.entry.player.overall ||
      a.entry.player.id.localeCompare(b.entry.player.id),
  )[0];
  const playerLines: SimulationPlayerLine[] = provisionalLines.map((line) => {
    const isMvp = line.entry.player.id === mvpLine?.entry.player.id;
    const spectacularSaves = line.entry.player.isFixedGoalkeeper ? line.saves : 0;
    return {
      playerId: line.entry.player.id,
      playerName: line.entry.player.name,
      side: line.entry.side,
      slot: line.entry.slot,
      goals: line.goals,
      ownGoals: line.ownGoals,
      saves: line.saves,
      spectacularSaves,
      injured: injury?.player.id === line.entry.player.id,
      vote: line.vote,
      fantavoto: computeFantavoto({
        baseVote: line.vote,
        goals: line.goals,
        ownGoals: line.ownGoals,
        isMvp,
        spectacularSaves,
      }).fantavoto,
      isMvp,
    };
  });
  const mvpPlayerLine = playerLines.find((line) => line.isMvp) ?? null;

  return {
    seed: input.seed,
    events,
    score: { ...score },
    scorers,
    stats,
    playerLines,
    mvp: mvpPlayerLine
      ? {
          playerId: mvpPlayerLine.playerId,
          playerName: mvpPlayerLine.playerName,
          side: mvpPlayerLine.side,
          rating: mvpPlayerLine.vote,
          fantavoto: mvpPlayerLine.fantavoto,
        }
      : null,
    assessments,
  };
}
