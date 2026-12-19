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
  /** Media stelle carta a 0,5 per il draft; null/assente se in attesa o snapshot legacy. */
  skillStars?: number | null;
  weakFootStars?: number | null;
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
  /** Ruolo del secondo giocatore nella scheda, es. tiratore o portiere battuto. */
  secondaryLabel?: string;
  /** Gol segnato per gli avversari: protagonista e squadra restano suoi. */
  ownGoal?: boolean;
  /** Squadra a cui va il gol (diversa da side solo negli autogol). */
  scoringSide?: SimulationSide;
  text: string;
  score: { bianchi: number; neri: number };
  momentId?: string;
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
  interactiveMoments: InteractiveMoment[];
  interactiveDecisions: InteractiveDecision[];
}


export type InteractiveMomentKind = 'attack' | 'defence' | 'goalkeeper' | 'penalty' | 'penaltyKeeper';
export type InteractiveChoiceId =
  | 'shoot' | 'pass' | 'dribble'
  | 'press' | 'delay' | 'slide'
  | 'rush' | 'stay' | 'guess'
  | 'penalty-top-left' | 'penalty-top-center' | 'penalty-top-right'
  | 'penalty-bottom-left' | 'penalty-bottom-center' | 'penalty-bottom-right';

export interface InteractiveChoice {
  id: InteractiveChoiceId;
  label: string;
  /** Vantaggio/rischio in parole, mai percentuali o etichette di scelta corretta. */
  hint: string;
}

export interface InteractiveMoment {
  id: string;
  index: number;
  minute: number;
  /** Squadra che deve decidere: online decide solo il suo sfidante. */
  side: SimulationSide;
  kind: InteractiveMomentKind;
  playerId: string;
  playerName: string;
  slot: SimulationSlot;
  opponentPlayerId: string;
  opponentPlayerName: string;
  teammatePlayerId?: string;
  teammatePlayerName?: string;
  title: string;
  /** Situazione concreta in quell'istante, prima delle scelte. */
  description: string;
  choices: InteractiveChoice[];
}

export type InteractiveDecisionSource =
  | 'manual'
  | 'timeout'
  | 'opponent'
  | 'skipped'
  | 'automatic';

export interface InteractiveDecision {
  momentId: string;
  choiceId: InteractiveChoiceId;
  auto?: boolean;
  /** Origine scelta: solo timeout può essere raccontato come tempo scaduto. */
  source?: InteractiveDecisionSource;
  /** Rigore: tiratore scelto tra i 5 della propria squadra. */
  playerId?: string;
  uid?: string;
  decidedAtMs?: number;
}

export const INTERACTIVE_MOMENT_COUNT = 4;
/** Ogni decisione propria, rigore incluso: popup con 30 secondi reali. */
export const INTERACTIVE_CHOICE_MS = 30000;
export const INTERACTIVE_PENALTY_CHOICE_MS = INTERACTIVE_CHOICE_MS;
/** In Solo l’avversario sceglie subito nel popup di attesa: nessun countdown breve. */
export const INTERACTIVE_SOLO_OPPONENT_DECISION_MS = 0;
/** Animazione/esito dopo la scelta: non consuma il timer del momento dopo. */
export const INTERACTIVE_RESOLUTION_ANIMATION_MS = 900;
/** Gioco effettivo + finestre scelta nel popup in sovraimpressione. */
export const INTERACTIVE_PLAY_MS = 24000;
export const INTERACTIVE_TOTAL_MS =
  INTERACTIVE_PLAY_MS +
  INTERACTIVE_MOMENT_COUNT *
    (INTERACTIVE_CHOICE_MS + INTERACTIVE_RESOLUTION_ANIMATION_MS);

const INTERACTIVE_CHOICES: Record<InteractiveMomentKind, InteractiveChoice[]> = {
  attack: [
    { id: 'shoot', label: 'Tira', hint: 'Conclusione subito' },
    { id: 'pass', label: 'Passa', hint: 'Rischio intercetto' },
    { id: 'dribble', label: 'Dribbla', hint: 'Salta l’uomo' },
  ],
  defence: [
    { id: 'press', label: 'Pressa', hint: 'Aggredisci la palla' },
    { id: 'delay', label: 'Temporeggia', hint: 'Chiudi la porta' },
    { id: 'slide', label: 'Scivolata', hint: 'Palla o fallo' },
  ],
  goalkeeper: [
    { id: 'rush', label: 'Esci', hint: 'Chiudi lo specchio' },
    { id: 'stay', label: 'Resta in porta', hint: 'Proteggi la porta' },
    { id: 'guess', label: 'Intuisci', hint: 'Anticipa l’angolo' },
  ],
  penalty: [
    { id: 'penalty-top-left', label: 'Alto sinistra', hint: 'Angolo difficile per il portiere, più rischio di sbagliare' },
    { id: 'penalty-top-center', label: 'Alto centro', hint: 'Sopra il portiere se resta basso' },
    { id: 'penalty-top-right', label: 'Alto destra', hint: 'Angolo difficile per il portiere, più rischio di sbagliare' },
    { id: 'penalty-bottom-left', label: 'Basso sinistra', hint: 'Rasoterra angolato, il portiere può arrivarci' },
    { id: 'penalty-bottom-center', label: 'Basso centro', hint: 'Più controllo, ma il portiere può restare fermo' },
    { id: 'penalty-bottom-right', label: 'Basso destra', hint: 'Rasoterra angolato, il portiere può arrivarci' },
  ],
  penaltyKeeper: [
    { id: 'penalty-top-left', label: 'Tuffo alto sinistra', hint: 'Copri l’angolo alto' },
    { id: 'penalty-top-center', label: 'Resta alto centro', hint: 'Copri il cucchiaio centrale' },
    { id: 'penalty-top-right', label: 'Tuffo alto destra', hint: 'Copri l’angolo alto' },
    { id: 'penalty-bottom-left', label: 'Tuffo basso sinistra', hint: 'Copri il rasoterra angolato' },
    { id: 'penalty-bottom-center', label: 'Resta basso centro', hint: 'Copri il tiro centrale' },
    { id: 'penalty-bottom-right', label: 'Tuffo basso destra', hint: 'Copri il rasoterra angolato' },
  ],
};

export function interactiveChoicesForKind(kind: InteractiveMomentKind): InteractiveChoice[] {
  return INTERACTIVE_CHOICES[kind].map((choice) => ({ ...choice }));
}

const SIMULATOR_STAT_KEYS = [
  'VEL', 'TIR', 'PAS', 'DRI', 'DIF', 'FIS',
  'TUF', 'PRE', 'RIN', 'RIF', 'POS',
] as const;

/**
 * Una carta ha solo i sei parametri del suo tipo, ma nel draft chiunque
 * può finire nello slot POR (o un portiere può dover tirare). Per i
 * parametri assenti deriviamo un valore coerente da quelli affini già
 * votati, così motore e popup leggono sempre lo stesso numero e non
 * compare mai un trattino al posto di RIF/POS/PRE.
 */
const DERIVED_STAT_SOURCES: Record<string, Array<[string, number]>> = {
  VEL: [['RIF', 0.55], ['TUF', 0.45]],
  TIR: [['RIN', 0.45], ['PRE', 0.3], ['TUF', 0.25]],
  PAS: [['RIN', 0.75], ['POS', 0.25]],
  DRI: [['VEL', 0.65], ['RIF', 0.35]],
  DIF: [['POS', 0.55], ['PRE', 0.45]],
  FIS: [['PRE', 0.55], ['TUF', 0.45]],
  TUF: [['VEL', 0.55], ['FIS', 0.45]],
  PRE: [['FIS', 0.55], ['DIF', 0.45]],
  RIN: [['PAS', 0.7], ['VEL', 0.3]],
  RIF: [['VEL', 0.55], ['DIF', 0.45]],
  POS: [['DIF', 0.65], ['PAS', 0.35]],
};

export function simulatorStatValue(
  player: Pick<SimulatorPlayer, 'overall' | 'stats'>,
  key: string,
  fallback = player.overall,
): number {
  const direct = player.stats[key];
  if (typeof direct === 'number' && Number.isFinite(direct)) return direct;
  const sources = (DERIVED_STAT_SOURCES[key] ?? []).flatMap(([sourceKey, weight]) => {
    const value = player.stats[sourceKey];
    return typeof value === 'number' && Number.isFinite(value)
      ? [{ value, weight }]
      : [];
  });
  if (!sources.length) return fallback;
  const totalWeight = sources.reduce((sum, source) => sum + source.weight, 0);
  const derived = sources.reduce(
    (sum, source) => sum + source.value * source.weight,
    0,
  ) / totalWeight;
  return Math.min(99, Math.max(40, Math.round(derived)));
}

/**
 * Completa i parametri mancanti di uno snapshot simulatore, anche
 * legacy online/torneo, preservando in testa i sei parametri originali
 * della carta mostrati nel draft.
 */
export function normalizeSimulatorStats(
  stats: Record<string, number>,
  overall: number,
): Record<string, number> {
  const normalized = { ...stats };
  const player = { overall, stats: normalized };
  SIMULATOR_STAT_KEYS.forEach((key) => {
    if (typeof normalized[key] !== 'number' || !Number.isFinite(normalized[key])) {
      normalized[key] = simulatorStatValue(player, key);
    }
  });
  return normalized;
}

/** Portiere effettivo: chi occupa lo slot POR, non chi ha ruolo principale POR. */
export function simulatorKeeperForPicks(
  picks: readonly DraftPick[],
  players: ReadonlyMap<string, SimulatorPlayer> | readonly SimulatorPlayer[],
): SimulatorPlayer | undefined {
  const keeperPick = picks.find((pick) => pick.slot === 'POR');
  if (!keeperPick) return undefined;
  if (Array.isArray(players)) {
    return (players as readonly SimulatorPlayer[]).find(
      (player) => player.id === keeperPick.playerId,
    );
  }
  return (players as ReadonlyMap<string, SimulatorPlayer>).get(keeperPick.playerId);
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
    skillStars: card.skillStars,
    weakFootStars: card.weakFootStars,
    stats: normalizeSimulatorStats(
      Object.fromEntries(card.stats.map((stat) => [stat.key, stat.value])),
      card.overall,
    ),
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
  return simulatorStatValue(player, key, fallback);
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

interface PlacedSimulatorPlayer {
  slot: SimulationSlot;
  player: SimulatorPlayer;
}

function placedBySide(input: {
  bianchi: readonly DraftPick[];
  neri: readonly DraftPick[];
  players: readonly SimulatorPlayer[];
}): Record<SimulationSide, PlacedSimulatorPlayer[]> {
  const byId = new Map(input.players.map((player) => [player.id, player]));
  const place = (picks: readonly DraftPick[]) =>
    picks
      .map((pick) => ({ slot: pick.slot, player: byId.get(pick.playerId) }))
      .filter((entry): entry is PlacedSimulatorPlayer => Boolean(entry.player));
  return { bianchi: place(input.bianchi), neri: place(input.neri) };
}

function hashUnit(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 100000) / 100000;
}

/** Casualità verificabile: dipende solo da seed, momento e scelta. */
export function interactiveOutcomeRoll(
  seed: number,
  momentId: string,
  choiceId: InteractiveChoiceId,
): number {
  return hashUnit(`${seed}:${momentId}:${choiceId}`);
}

export const PENALTY_ZONES: InteractiveChoiceId[] = [
  'penalty-top-left',
  'penalty-top-center',
  'penalty-top-right',
  'penalty-bottom-left',
  'penalty-bottom-center',
  'penalty-bottom-right',
];

/** Zona base del tuffo: nascosta prima del tiro, deterministica da seed e parametri portiere. */
export function penaltyKeeperDiveZone(
  seed: number,
  momentId: string,
  keeper?: SimulatorPlayer,
): InteractiveChoiceId {
  const roll = hashUnit(`${seed}:${momentId}:keeper-dive`);
  const reflexes = keeper ? stat(keeper, 'RIF', keeper.overall) : 70;
  const positioning = keeper ? stat(keeper, 'POS', keeper.overall) : 70;
  const presence = keeper ? stat(keeper, 'PRE', keeper.overall) : 70;
  const cornerBoost = Math.max(-0.035, Math.min(0.055, (reflexes - 70) * 0.0016));
  const topBoost = Math.max(-0.03, Math.min(0.05, (presence - 70) * 0.0014));
  const centerBoost = Math.max(-0.025, Math.min(0.04, (positioning - 70) * 0.0012));
  const weights = [
    0.16 + cornerBoost + topBoost,
    0.08 + centerBoost + topBoost * 0.6,
    0.16 + cornerBoost + topBoost,
    0.24 + cornerBoost - topBoost,
    0.12 + centerBoost - topBoost * 0.6,
    0.24 + cornerBoost - topBoost,
  ].map((weight) => Math.max(0.035, weight));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = roll * total;
  for (let index = 0; index < PENALTY_ZONES.length; index += 1) {
    cursor -= weights[index];
    if (cursor <= 0) return PENALTY_ZONES[index];
  }
  return PENALTY_ZONES[PENALTY_ZONES.length - 1];
}

/**
 * Tuffo effettivo mostrato dopo il tiro. La zona base resta nascosta;
 * riflessi/posizionamento danno al portiere una probabilità deterministica
 * di leggere il tiratore e correggere verso la zona scelta o una vicina.
 */
export function resolvePenaltyDiveZone(input: {
  seed: number;
  momentId: string;
  shooterZone: InteractiveChoiceId;
  shooter: SimulatorPlayer;
  keeper: SimulatorPlayer;
}): InteractiveChoiceId {
  const baseZone = penaltyKeeperDiveZone(input.seed, input.momentId, input.keeper);
  if (baseZone === input.shooterZone) return baseZone;
  const reflexes = stat(input.keeper, 'RIF', input.keeper.overall);
  const positioning = stat(input.keeper, 'POS', input.keeper.overall);
  const presence = stat(input.keeper, 'PRE', input.keeper.overall);
  const shooterSkill = stat(input.shooter, 'TIR');
  const readProbability = Math.min(
    0.52,
    Math.max(
      0.04,
      0.19 +
        (reflexes - 70) * 0.004 +
        (positioning - 70) * 0.003 +
        (presence - 70) * 0.0015 -
        (shooterSkill - 70) * 0.002,
    ),
  );
  const readRoll = hashUnit(`${input.seed}:${input.momentId}:keeper-read:${input.shooterZone}`);
  if (readRoll < readProbability * 0.55) return input.shooterZone;
  if (readRoll < readProbability && !penaltyZonesAdjacent(baseZone, input.shooterZone)) {
    const adjacent = PENALTY_ZONES.filter(
      (zone) => penaltyZonesAdjacent(zone, input.shooterZone) && penaltyZonesAdjacent(zone, baseZone),
    );
    if (adjacent.length) {
      const index = Math.floor(
        hashUnit(`${input.seed}:${input.momentId}:keeper-correct:${input.shooterZone}`) * adjacent.length,
      );
      return adjacent[Math.min(adjacent.length - 1, index)];
    }
    // Correzione parziale: stessa colonna o stessa riga della zona scelta.
    const sameColumn = PENALTY_ZONES.find(
      (zone) =>
        penaltyZonesAdjacent(zone, input.shooterZone) &&
        ((zone.includes('left') && input.shooterZone.includes('left')) ||
          (zone.includes('center') && input.shooterZone.includes('center')) ||
          (zone.includes('right') && input.shooterZone.includes('right'))),
    );
    if (sameColumn) return sameColumn;
  }
  return baseZone;
}

export function penaltyZonesAdjacent(a: InteractiveChoiceId, b: InteractiveChoiceId): boolean {
  const position = (zone: InteractiveChoiceId) => ({
    x: zone.includes('left') ? 0 : zone.includes('center') ? 1 : 2,
    y: zone.includes('top') ? 0 : 1,
  });
  const first = position(a);
  const second = position(b);
  return Math.abs(first.x - second.x) + Math.abs(first.y - second.y) === 1;
}

/** Zona nascosta del tiratore quando a decidere è il portiere. */
export function penaltyShooterZone(
  seed: number,
  momentId: string,
  shooter?: SimulatorPlayer,
): InteractiveChoiceId {
  const roll = hashUnit(`${seed}:${momentId}:shooter-zone`);
  const shooting = shooter ? stat(shooter, 'TIR') : 70;
  // TIR alto cerca più spesso angoli e zone alte; TIR basso resta
  // più centrale/basso. La zona resta nascosta finché il portiere sceglie.
  const cornerBoost = Math.max(-0.035, Math.min(0.055, (shooting - 70) * 0.0018));
  const topBoost = Math.max(-0.03, Math.min(0.05, (shooting - 70) * 0.0015));
  const weights = [
    0.15 + cornerBoost + topBoost,
    0.07 - cornerBoost * 0.5 + topBoost * 0.5,
    0.15 + cornerBoost + topBoost,
    0.23 + cornerBoost - topBoost,
    0.17 - cornerBoost - topBoost * 0.5,
    0.23 + cornerBoost - topBoost,
  ].map((weight) => Math.max(0.03, weight));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = roll * total;
  for (let index = 0; index < PENALTY_ZONES.length; index += 1) {
    cursor -= weights[index];
    if (cursor <= 0) return PENALTY_ZONES[index];
  }
  return PENALTY_ZONES[PENALTY_ZONES.length - 1];
}

export function resolvePenaltyOutcome(input: {
  seed: number;
  momentId: string;
  zone: InteractiveChoiceId;
  shooter: SimulatorPlayer;
  keeper: SimulatorPlayer;
  chemistry?: number;
  /** Tuffo scelto dall’utente/portiere: se presente non viene ricalcolato. */
  diveZone?: InteractiveChoiceId;
}): 'goal' | 'saved' | 'missed' {
  const diveZone = input.diveZone ?? resolvePenaltyDiveZone({
    seed: input.seed,
    momentId: input.momentId,
    shooterZone: input.zone,
    shooter: input.shooter,
    keeper: input.keeper,
  });
  const roll = interactiveOutcomeRoll(input.seed, input.momentId, input.zone);
  const top = input.zone.includes('top');
  const corner = input.zone.includes('left') || input.zone.includes('right');
  const sameZone = diveZone === input.zone;
  const adjacent = penaltyZonesAdjacent(input.zone, diveZone);
  const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value));
  const missProbability = clamp(
    (top && corner ? 0.14 : top ? 0.09 : corner ? 0.06 : 0.03) -
      (stat(input.shooter, 'TIR') - 70) * 0.0022 -
      (input.chemistry ?? 0) * 0.008,
    0.025,
    0.3,
  );
  const saveProbability = clamp(
    (sameZone ? 0.72 : adjacent ? 0.36 : 0.11) +
      (stat(input.keeper, 'RIF', input.keeper.overall) - 70) * 0.003 +
      (stat(input.keeper, 'PRE', input.keeper.overall) - 70) * 0.0018 -
      (stat(input.shooter, 'TIR') - 70) * 0.002,
    0.05,
    0.88,
  );
  return roll < missProbability
    ? 'missed'
    : roll < missProbability + saveProbability
      ? 'saved'
      : 'goal';
}

function pickWeightedEntry(
  entries: readonly PlacedSimulatorPlayer[],
  weight: (entry: PlacedSimulatorPlayer) => number,
  random: () => number,
  avoidIds: ReadonlySet<string>,
): PlacedSimulatorPlayer {
  const preferred = entries.filter((entry) => !avoidIds.has(entry.player.id));
  const candidates = preferred.length ? preferred : entries;
  const weights = candidates.map((entry) => Math.max(0.1, weight(entry)));
  let cursor = random() * weights.reduce((sum, value) => sum + value, 0);
  for (let index = 0; index < candidates.length; index += 1) {
    cursor -= weights[index];
    if (cursor <= 0) return candidates[index];
  }
  return candidates[candidates.length - 1];
}

function interactiveDescription(input: {
  kind: InteractiveMomentKind;
  minute: number;
  protagonist: SimulatorPlayer;
  opponent: SimulatorPlayer;
  teammate?: SimulatorPlayer;
  random: () => number;
}): { title: string; description: string } {
  const { kind, minute, protagonist, opponent, teammate, random } = input;
  if (kind === 'penaltyKeeper') {
    return {
      title: `Rigore avversario al ${minute}'`,
      description: pickText([
        `Rigore per gli avversari: ${opponent.name} è sul dischetto e ${protagonist.name} deve decidere dove buttarsi. Tocca una delle sei caselle della porta.`,
        `${opponent.name} sistema il pallone sul dischetto. ${protagonist.name} lo guarda dalla linea: scegli tu la casella del tuffo.`,
        `Fallo in area e rigore avversario al ${minute}'. ${protagonist.name} resta in porta contro ${opponent.name}: dove si butta?`,
      ], random),
    };
  }
  if (kind === 'penalty') {
    return {
      title: `Rigore al ${minute}'`,
      description: pickText([
        `${protagonist.name} viene steso in area da ${opponent.name}: rigore! Sul dischetto c’è ${protagonist.name}, in porta il portiere rivale. Scegli dove calciarlo.`,
        `Mani in area e rigore assegnato al ${minute}'. ${protagonist.name} sistema il pallone sul dischetto e guarda la porta: tocca una delle sei zone.`,
        `${opponent.name} entra in ritardo su ${protagonist.name} dentro l’area: è rigore. Il portiere rivale ti aspetta sulla linea.`,
      ], random),
    };
  }
  if (kind === 'attack') {
    return {
      title: `Occasione al ${minute}'`,
      description: pickText([
        `Contropiede due contro uno: ${protagonist.name} avanza palla al piede, ${teammate?.name ?? 'un compagno'} è libero sul secondo palo e ${opponent.name} indietreggia verso l’area.`,
        `Cross teso in arrivo: ${protagonist.name} attacca il primo palo, ${opponent.name} è alle sue spalle e il portiere si sta spostando.`,
        `${protagonist.name} riceve al limite con ${opponent.name} addosso e ${teammate?.name ?? 'un compagno'} che taglia in area: spazio per colpire, ma non per pensare troppo.`,
        `Palla vagante in area: ${protagonist.name} ci arriva prima di ${opponent.name}, con ${teammate?.name ?? 'un compagno'} pronto sul rimbalzo.`,
      ], random),
    };
  }
  if (kind === 'defence') {
    return {
      title: `Pericolo al ${minute}'`,
      description: pickText([
        `${opponent.name} entra in area palla al piede e punta ${protagonist.name}: se lo salta, resta solo il portiere.`,
        `Imbucata centrale per ${opponent.name}; ${protagonist.name} è l’ultimo uomo davanti all’area e deve decidere subito.`,
        `${opponent.name} riceve sul lato e carica il tiro: ${protagonist.name} gli è vicino, ma un passo falso apre la porta.`,
        `Cross sul secondo palo in arrivo per ${opponent.name}; ${protagonist.name} deve intervenire prima che colpisca.`,
      ], random),
    };
  }
  return {
    title: `Uno contro uno al ${minute}'`,
    description: pickText([
      `${opponent.name} è solo davanti a ${protagonist.name} e sta per calciare da pochi metri: il portiere deve scegliere come chiudergli lo specchio.`,
      `Tiro ravvicinato in arrivo di ${opponent.name}; ${protagonist.name} è sulla linea e vede partire la conclusione.`,
      `${opponent.name} entra in area e finta il tiro: ${protagonist.name} resta l’ultimo ostacolo prima del gol.`,
      `Palla alta verso il secondo palo per ${opponent.name}; ${protagonist.name} deve decidere se uscire o proteggere la porta.`,
    ], random),
  };
}

/**
 * Quattro momenti chiave deterministici da seed e formazioni.
 * Le squadre decidono a turno; raramente un fallo in area genera
 * un rigore con porta frontale e sei zone. Nessuna percentuale viene esposta.
 */
export function planInteractiveMoments(input: {
  bianchi: readonly DraftPick[];
  neri: readonly DraftPick[];
  players: readonly SimulatorPlayer[];
  seed: number;
  preferredPenaltySide?: SimulationSide;
}): InteractiveMoment[] {
  const placed = placedBySide(input);
  if (placed.bianchi.length !== 5 || placed.neri.length !== 5) return [];
  const random = createSeededRandom((input.seed ^ 0x9e3779b9) >>> 0);
  const startSide: SimulationSide = random() < 0.5 ? 'bianchi' : 'neri';
  const sides: SimulationSide[] = Array.from({ length: INTERACTIVE_MOMENT_COUNT }, (_, index) =>
    index % 2 === 0 ? startSide : startSide === 'bianchi' ? 'neri' : 'bianchi',
  );
  // Il rigore è un evento raro generato da un fallo in area:
  // non compare in ogni partita simulata.
  const kinds = shuffled<InteractiveMomentKind>(
    random() < 0.27
      ? ['penalty', 'attack', 'defence', 'goalkeeper']
      : ['attack', 'defence', 'goalkeeper', 'attack'],
    random,
  );
  if (input.preferredPenaltySide) {
    const penaltyIndex = kinds.indexOf('penalty');
    if (penaltyIndex >= 0 && sides[penaltyIndex] !== input.preferredPenaltySide) {
      const targetIndex = sides.findIndex((side) => side === input.preferredPenaltySide);
      [kinds[penaltyIndex], kinds[targetIndex]] = [kinds[targetIndex], kinds[penaltyIndex]];
    }
  }
  const baseMinutes = [14, 34, 56, 76];
  const usedProtagonists = new Set<string>();

  return kinds.map((plannedKind, index) => {
    // Il rigore raro può essere vissuto da tiratore o da portiere:
    // side resta sempre la squadra che deve decidere nel popup.
    const kind: InteractiveMomentKind =
      plannedKind === 'penalty' && random() < 0.5 ? 'penaltyKeeper' : plannedKind;
    const side = sides[index];
    const other: SimulationSide = side === 'bianchi' ? 'neri' : 'bianchi';
    const minute = baseMinutes[index] + Math.floor(random() * 5) - 2;
    const protagonistEntry =
      kind === 'goalkeeper' || kind === 'penaltyKeeper'
        ? placed[side].find((entry) => entry.slot === 'POR') ?? placed[side][0]
        : pickWeightedEntry(
            placed[side],
            (entry) => {
              if (kind === 'penalty') return shooterWeight(entry.player, entry.slot) + stat(entry.player, 'TIR') / 35;
              if (kind === 'attack') return shooterWeight(entry.player, entry.slot);
              return entry.slot === 'DIF' ? 5 : entry.slot === 'CEN' ? 3.4 : entry.slot === 'EST' ? 2 : 0.4;
            },
            random,
            usedProtagonists,
          );
    usedProtagonists.add(protagonistEntry.player.id);
    const opponentEntry =
      kind === 'penalty'
        ? placed[other].find((entry) => entry.slot === 'POR') ?? placed[other][0]
        : pickWeightedEntry(
            kind === 'penaltyKeeper'
              ? placed[other].filter((entry) => entry.slot !== 'POR')
              : placed[other],
            (entry) => {
              if (kind === 'attack') return entry.slot === 'DIF' ? 5 : entry.slot === 'CEN' ? 3 : entry.slot === 'POR' ? 1.4 : 1;
              if (kind === 'penaltyKeeper') return shooterWeight(entry.player, entry.slot) + stat(entry.player, 'TIR') / 35;
              return shooterWeight(entry.player, entry.slot);
            },
            random,
            new Set(),
          );
    const teammateEntry =
      kind === 'attack'
        ? pickWeightedEntry(
            placed[side].filter((entry) => entry.player.id !== protagonistEntry.player.id),
            (entry) => shooterWeight(entry.player, entry.slot),
            random,
            new Set(),
          )
        : undefined;
    const text = interactiveDescription({
      kind,
      minute,
      protagonist: protagonistEntry.player,
      opponent: opponentEntry.player,
      teammate: teammateEntry?.player,
      random,
    });
    return {
      id: `moment-${index + 1}`,
      index,
      minute,
      side,
      kind,
      playerId: protagonistEntry.player.id,
      playerName: protagonistEntry.player.name,
      slot: protagonistEntry.slot,
      opponentPlayerId: opponentEntry.player.id,
      opponentPlayerName: opponentEntry.player.name,
      teammatePlayerId: teammateEntry?.player.id,
      teammatePlayerName: teammateEntry?.player.name,
      title: text.title,
      description: text.description,
      choices: interactiveChoicesForKind(kind),
    };
  });
}

/**
 * Scelta automatica a tempo scaduto: usa parametri e contesto, con
 * una componente casuale deterministica. Non è una scelta “giusta”
 * garantita e non viene etichettata come tale.
 */
export function autoInteractiveChoice(input: {
  moment: InteractiveMoment;
  protagonist: SimulatorPlayer;
  opponent: SimulatorPlayer;
  teammate?: SimulatorPlayer;
  seed: number;
}): InteractiveChoiceId {
  const { moment, protagonist, opponent, teammate, seed } = input;
  const jitter = (choiceId: InteractiveChoiceId) =>
    hashUnit(`${seed}:${moment.id}:auto:${choiceId}`) * 14;
  const scores = new Map<InteractiveChoiceId, number>();
  if (moment.kind === 'attack') {
    scores.set('shoot', stat(protagonist, 'TIR') + jitter('shoot'));
    scores.set('pass', stat(protagonist, 'PAS') * 0.72 + (teammate ? stat(teammate, 'TIR') * 0.38 : 24) + jitter('pass'));
    scores.set('dribble', stat(protagonist, 'DRI') * 0.72 + stat(protagonist, 'VEL') * 0.34 - stat(opponent, 'DIF', opponent.overall) * 0.16 + jitter('dribble'));
  } else if (moment.kind === 'defence') {
    scores.set('press', stat(protagonist, 'VEL') * 0.55 + stat(protagonist, 'FIS') * 0.45 + jitter('press'));
    scores.set('delay', stat(protagonist, 'DIF') * 0.78 + protagonist.overall * 0.3 + jitter('delay'));
    scores.set('slide', stat(protagonist, 'DIF') * 0.62 + stat(protagonist, 'FIS') * 0.42 + jitter('slide'));
  } else if (moment.kind === 'goalkeeper') {
    scores.set('rush', stat(protagonist, 'PRE', protagonist.overall) * 0.62 + stat(protagonist, 'VEL', 60) * 0.38 + jitter('rush'));
    scores.set('stay', stat(protagonist, 'RIF', protagonist.overall) * 0.62 + stat(protagonist, 'POS', protagonist.overall) * 0.42 + jitter('stay'));
    scores.set('guess', stat(protagonist, 'RIF', protagonist.overall) * 0.72 + jitter('guess'));
  } else if (moment.kind === 'penaltyKeeper') {
    return penaltyKeeperDiveZone(seed, moment.id, protagonist);
  } else {
    // Scadenza rigore: zona casuale ponderata deterministica,
    // non la zona apparentemente migliore.
    const roll = hashUnit(`${seed}:${moment.id}:auto-penalty-zone`);
    const weights = [0.17, 0.1, 0.17, 0.22, 0.12, 0.22];
    let cursor = roll;
    for (let index = 0; index < PENALTY_ZONES.length; index += 1) {
      cursor -= weights[index];
      if (cursor <= 0) return PENALTY_ZONES[index];
    }
    return PENALTY_ZONES[PENALTY_ZONES.length - 1];
  }
  return [...scores.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

export interface InteractivePlaybackWindow {
  momentId: string;
  startsAtOffsetMs: number;
  deadlineOffsetMs: number;
  endsAtOffsetMs: number;
  /** Durata decisionale: 30s per chi decide; 0 per l’avversario Solo, senza countdown. */
  decisionWindowMs: number;
}

export interface InteractivePlaybackState {
  minute: number;
  activeMoment: InteractiveMoment | null;
  /** Millisecondi alla scadenza scelta o alla fine animazione esito. */
  remainingMs: number;
  finished: boolean;
  totalDurationMs: number;
  /** Offset reale di inizio/scadenza/fine animazione per ciascun momento. */
  windows: InteractivePlaybackWindow[];
}

/**
 * Orologio condiviso solo/online: il minuto si ferma nei momenti chiave.
 * Ogni finestra nasce dopo animazione precedente + segmento di gioco e
 * ha sempre la sua durata intera: il timer non eredita tempo, velocità
 * o ritardi del momento precedente. Se una risoluzione viene registrata
 * tardi, la finestra successiva si ancora a quella registrazione.
 */
export function interactivePlaybackState(input: {
  moments: readonly InteractiveMoment[];
  elapsedMs: number;
  resolvedAtOffsetByMomentId?: Readonly<Record<string, number | undefined>>;
  decisionWindowMsByMomentId?: Readonly<Record<string, number | undefined>>;
}): InteractivePlaybackState {
  const moments = [...input.moments].sort((a, b) => a.minute - b.minute);
  const windows: InteractivePlaybackWindow[] = [];
  let cursorMs = 0;
  let previousMinute = 0;
  for (const moment of moments) {
    const startsAtOffsetMs =
      cursorMs + ((moment.minute - previousMinute) / 90) * INTERACTIVE_PLAY_MS;
    const requestedWindowMs = input.decisionWindowMsByMomentId?.[moment.id];
    const decisionWindowMs =
      typeof requestedWindowMs === 'number' && requestedWindowMs >= 0
        ? requestedWindowMs
        : INTERACTIVE_CHOICE_MS;
    const deadlineOffsetMs = startsAtOffsetMs + decisionWindowMs;
    const suppliedResolvedAt = input.resolvedAtOffsetByMomentId?.[moment.id];
    const resolvedAt =
      suppliedResolvedAt === undefined
        ? undefined
        : Math.max(startsAtOffsetMs, suppliedResolvedAt);
    const endsAtOffsetMs =
      resolvedAt === undefined
        ? deadlineOffsetMs +
          (decisionWindowMs === 0 ? INTERACTIVE_RESOLUTION_ANIMATION_MS : 0)
        : Math.max(
            startsAtOffsetMs + 700,
            resolvedAt + INTERACTIVE_RESOLUTION_ANIMATION_MS,
          );
    windows.push({
      momentId: moment.id,
      startsAtOffsetMs,
      deadlineOffsetMs,
      endsAtOffsetMs,
      decisionWindowMs,
    });
    cursorMs = endsAtOffsetMs;
    previousMinute = moment.minute;
  }
  const totalDurationMs = cursorMs + ((90 - previousMinute) / 90) * INTERACTIVE_PLAY_MS;
  let minute = 90;
  let activeMoment: InteractiveMoment | null = null;
  let remainingMs = 0;
  let segmentStartMs = 0;
  let segmentStartMinute = 0;
  for (let index = 0; index < moments.length; index += 1) {
    const moment = moments[index];
    const window = windows[index];
    if (input.elapsedMs < window.startsAtOffsetMs) {
      minute =
        segmentStartMinute +
        ((input.elapsedMs - segmentStartMs) / INTERACTIVE_PLAY_MS) * 90;
      break;
    }
    if (input.elapsedMs < window.endsAtOffsetMs) {
      activeMoment = moment;
      minute = moment.minute;
      const resolvedAt = input.resolvedAtOffsetByMomentId?.[moment.id];
      remainingMs = Math.max(
        0,
        (resolvedAt === undefined ? window.deadlineOffsetMs : window.endsAtOffsetMs) -
          input.elapsedMs,
      );
      break;
    }
    segmentStartMs = window.endsAtOffsetMs;
    segmentStartMinute = moment.minute;
    if (index === moments.length - 1) {
      minute =
        input.elapsedMs >= totalDurationMs
          ? 90
          : segmentStartMinute +
            ((input.elapsedMs - segmentStartMs) / INTERACTIVE_PLAY_MS) * 90;
    }
  }
  if (!moments.length) {
    minute = Math.min(90, (input.elapsedMs / INTERACTIVE_PLAY_MS) * 90);
  }
  return {
    minute: Math.min(90, Math.max(0, minute)),
    activeMoment,
    remainingMs,
    finished: input.elapsedMs >= totalDurationMs,
    totalDurationMs,
    windows,
  };
}

function plannedMinutesAvoidingMoments(
  count: number,
  random: () => number,
  momentMinutes: readonly number[],
): number[] {
  if (count <= 0) return [];
  const candidates = [
    ...Array.from({ length: 36 }, (_, index) => index + 5),
    ...Array.from({ length: 37 }, (_, index) => index + 50),
  ].filter((minute) => momentMinutes.every((moment) => Math.abs(minute - moment) >= 5));
  const shuffledCandidates = shuffled(candidates, random);
  const selected: number[] = [];
  const visit = (startIndex: number): boolean => {
    if (selected.length === count) return true;
    for (let index = startIndex; index < shuffledCandidates.length; index += 1) {
      const minute = shuffledCandidates[index];
      if (selected.every((chosen) => Math.abs(chosen - minute) >= 5)) {
        selected.push(minute);
        if (visit(index + 1)) return true;
        selected.pop();
      }
    }
    return false;
  };
  if (visit(0)) return selected.sort((a, b) => a - b);
  return spacedEventMinutes(count, random);
}

export function simulateMatch(input: {
  bianchi: readonly DraftPick[];
  neri: readonly DraftPick[];
  players: readonly SimulatorPlayer[];
  seed: number;
  interactiveDecisions?: readonly InteractiveDecision[];
  preferredPenaltySide?: SimulationSide;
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
  const interactiveMoments = planInteractiveMoments({
    bianchi: input.bianchi,
    neri: input.neri,
    players: input.players,
    seed: input.seed,
    preferredPenaltySide: input.preferredPenaltySide,
  });
  const suppliedDecisions = new Map(
    (input.interactiveDecisions ?? []).map((decision) => [decision.momentId, decision]),
  );
  const interactiveDecisions: InteractiveDecision[] = interactiveMoments.map((moment) => {
    const supplied = suppliedDecisions.get(moment.id);
    if (supplied && moment.choices.some((choice) => choice.id === supplied.choiceId)) {
      const validShooter =
        moment.kind === 'penalty' &&
        supplied.playerId &&
        placed[moment.side].some((entry) => entry.player.id === supplied.playerId);
      return {
        ...supplied,
        auto: supplied.auto === true,
        source: supplied.source ?? (supplied.auto ? 'automatic' : 'manual'),
        playerId:
          moment.kind === 'penalty'
            ? validShooter
              ? supplied.playerId
              : moment.playerId
            : undefined,
      };
    }
    const protagonist = playersById.get(moment.playerId) as SimulatorPlayer;
    const opponent = playersById.get(moment.opponentPlayerId) as SimulatorPlayer;
    const teammate = moment.teammatePlayerId
      ? playersById.get(moment.teammatePlayerId)
      : undefined;
    return {
      momentId: moment.id,
      choiceId: autoInteractiveChoice({
        moment,
        protagonist,
        opponent,
        teammate,
        seed: input.seed,
      }),
      auto: true,
      source: 'automatic',
      playerId: moment.kind === 'penalty' ? moment.playerId : undefined,
    };
  });
  // L'infortunio resta raro. Il minuto viene assegnato insieme agli altri
  // eventi, così anche lui rispetta le distanze della telecronaca.
  let injury: InjuryPlan | null = null;
  if (random() < 0.26 && allPlaced.length) {
    const available = allPlaced;
    const special = available.filter((entry) => {
      const name = normalizedName(entry.player);
      return name.includes('thomas') || name.includes('leone') || name.includes('palumbo');
    });
    const candidates = special.length && random() < 0.72 ? special : available;
    if (candidates.length) {
      const chosen = candidates[Math.floor(random() * candidates.length)];
      injury = {
        minute: 0,
        side: chosen.side,
        player: chosen.player,
        text: injuryText(chosen.player, random),
      };
    }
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
    bianchi: Math.min(3, poisson(expectedGoals('bianchi') * 0.78, random)),
    neri: Math.min(3, poisson(expectedGoals('neri') * 0.78, random)),
  };
  // Tetto complessivo rarissimo da raggiungere: garantisce che anche una
  // partita piena di gol resti dentro le 14 schede di telecronaca.
  while (goalsTarget.bianchi + goalsTarget.neri > 5) {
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
  const reservedPlayerEvents = goalCount + (injury ? 1 : 0) + (funEvent ? 1 : 0) + interactiveMoments.length;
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
  const eventMinutes = plannedMinutesAvoidingMoments(plannedEvents.length, random, interactiveMoments.map((moment) => moment.minute));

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
    const injuryPlayerId = injury.player.id;
    const injurySide = injury.side;
    let injuryIndex = plannedEvents.findIndex((event) => event.kind === 'injury');
    const lastInteractiveMinute = Math.max(
      0,
      ...interactiveMoments
        .filter(
          (moment) =>
            moment.playerId === injuryPlayerId ||
            moment.opponentPlayerId === injuryPlayerId ||
            moment.teammatePlayerId === injuryPlayerId ||
            // Il portiere può parare/subire in ogni momento, anche se
            // non è protagonista/opponent dichiarato nella descrizione.
            placed[injurySide].some(
              (entry) => entry.slot === 'POR' && entry.player.id === injuryPlayerId,
            ),
        )
        .map((moment) => moment.minute),
    );
    if ((eventMinutes[injuryIndex] ?? 0) <= lastInteractiveMinute) {
      const swapIndex = plannedEvents.findIndex(
        (_event, index) => index !== injuryIndex && (eventMinutes[index] ?? 0) > lastInteractiveMinute,
      );
      if (swapIndex >= 0) {
        [plannedEvents[injuryIndex], plannedEvents[swapIndex]] = [
          plannedEvents[swapIndex],
          plannedEvents[injuryIndex],
        ];
        injuryIndex = swapIndex;
      } else {
        plannedEvents[injuryIndex] = { kind: 'extra' };
        injury = null;
      }
    }
    if (injury) injury.minute = eventMinutes[injuryIndex] ?? 45;
  }

  if (injury && funEvent && funEvent.player.id === injury.player.id) {
    const funIndex = plannedEvents.findIndex((event) => event.kind === 'fun');
    if (funIndex >= 0 && (eventMinutes[funIndex] ?? 0) > injury.minute) {
      plannedEvents[funIndex] = { kind: 'extra' };
    }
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

  const runningScore = { bianchi: 0, neri: 0 };
  const clampProbability = (value: number, min = 0.07, max = 0.8) =>
    Math.min(max, Math.max(min, value));

  const processInteractiveMoment = (moment: InteractiveMoment) => {
    const decision = interactiveDecisions.find((item) => item.momentId === moment.id) as InteractiveDecision;
    const choice = moment.choices.find((item) => item.id === decision.choiceId) as InteractiveChoice;
    let protagonist = playersById.get(moment.playerId) as SimulatorPlayer;
    let protagonistSlot = moment.slot;
    if (moment.kind === 'penalty' && decision.playerId) {
      const selected = placed[moment.side].find((entry) => entry.player.id === decision.playerId);
      if (selected) {
        protagonist = selected.player;
        protagonistSlot = selected.slot;
      }
    }
    const opponent = playersById.get(moment.opponentPlayerId) as SimulatorPlayer;
    const teammate = moment.teammatePlayerId ? playersById.get(moment.teammatePlayerId) : undefined;
    const otherSide: SimulationSide = moment.side === 'bianchi' ? 'neri' : 'bianchi';
    const roll = interactiveOutcomeRoll(input.seed, moment.id, decision.choiceId);
    const chemistry = roleChemistry(protagonist, protagonistSlot);
    const scoreContext =
      runningScore[moment.side] < runningScore[otherSide]
        ? 0.025
        : runningScore[moment.side] > runningScore[otherSide]
          ? -0.015
          : 0;
    const choicePrefix =
      decision.source === 'timeout'
        ? `Tempo scaduto, scelta automatica: ${choice.label}.`
        : decision.source === 'opponent'
          ? `Scelta avversaria: ${choice.label}.`
          : decision.auto
            ? `Scelta automatica: ${choice.label}.`
            : `Scelta: ${choice.label}.`;

    const registerGoal = (scorer: SimulatorPlayer, side: SimulationSide, text: string) => {
      if (runningScore[side] >= 5) {
        stats[side].shots += 1;
        stats[side].shotsOnTarget += 1;
        rawEvents.push({
          minute: moment.minute,
          momentId: moment.id,
          type: 'post',
          side,
          playerId: scorer.id,
          playerName: scorer.name,
          secondarySide: side === moment.side ? otherSide : moment.side,
          secondaryPlayerId: scorer.id === protagonist.id ? opponent.id : protagonist.id,
          secondaryPlayerName: scorer.id === protagonist.id ? opponent.name : protagonist.name,
          secondaryLabel: 'Confronto con',
          text: `${choicePrefix} ${scorer.name} colpisce il palo: il punteggio resta ${runningScore.bianchi}-${runningScore.neri}.`,
        });
        return;
      }
      stats[side].shots += 1;
      stats[side].shotsOnTarget += 1;
      increment(goalsByPlayer, scorer.id);
      addPoints(scorer.id, 3.2);
      addPerformance(scorer.id, 0.62);
      if (scorer.id !== protagonist.id) addPerformance(protagonist.id, 0.28);
      runningScore[side] += 1;
      const secondaryLabel =
        scorer.id !== protagonist.id && scorer.id !== opponent.id
          ? 'Assist di'
          : moment.kind === 'penalty' || moment.kind === 'penaltyKeeper' || moment.kind === 'goalkeeper'
            ? 'Portiere battuto:'
            : 'Difensore superato:';
      rawEvents.push({
        minute: moment.minute,
        momentId: moment.id,
        type: 'goal',
        side,
        scoringSide: side,
        playerId: scorer.id,
        playerName: scorer.name,
        secondarySide: scorer.id === protagonist.id ? otherSide : moment.side,
        secondaryPlayerId: scorer.id === protagonist.id ? opponent.id : protagonist.id,
        secondaryPlayerName: scorer.id === protagonist.id ? opponent.name : protagonist.name,
        secondaryLabel,
        text: `${choicePrefix} ${text}`,
      });
    };
    const registerSave = (
      keeper: SimulatorPlayer,
      keeperSide: SimulationSide,
      shooter: SimulatorPlayer,
      shooterSide: SimulationSide,
      text: string,
    ) => {
      stats[shooterSide].shots += 1;
      stats[shooterSide].shotsOnTarget += 1;
      stats[keeperSide].saves += 1;
      increment(savesByPlayer, keeper.id);
      addPoints(keeper.id, 0.85);
      addPerformance(keeper.id, 0.48);
      addPerformance(shooter.id, -0.08);
      rawEvents.push({
        minute: moment.minute,
        momentId: moment.id,
        type: 'save',
        side: keeperSide,
        playerId: keeper.id,
        playerName: keeper.name,
        secondarySide: shooterSide,
        secondaryPlayerId: shooter.id,
        secondaryPlayerName: shooter.name,
        secondaryLabel: 'Tiro di',
        text: `${choicePrefix} ${text}`,
      });
    };
    const registerChance = (
      player: SimulatorPlayer,
      side: SimulationSide,
      text: string,
      performanceDelta = -0.08,
      type: SimulationEventType = 'chance',
    ) => {
      addPerformance(player.id, performanceDelta);
      rawEvents.push({
        minute: moment.minute,
        momentId: moment.id,
        type,
        side,
        playerId: player.id,
        playerName: player.name,
        secondarySide: side === moment.side ? otherSide : moment.side,
        secondaryPlayerId: player.id === protagonist.id ? opponent.id : protagonist.id,
        secondaryPlayerName: player.id === protagonist.id ? opponent.name : protagonist.name,
        secondaryLabel: 'Confronto con',
        text: `${choicePrefix} ${text}`,
      });
    };
    const keeperFor = (side: SimulationSide) =>
      placed[side].find((entry) => entry.slot === 'POR')?.player as SimulatorPlayer;

    if (moment.kind === 'penalty') {
      const keeper = opponent;
      const zone = decision.choiceId;
      const zoneLabel = choice.label.toLowerCase();
      const outcome = resolvePenaltyOutcome({
        seed: input.seed,
        momentId: moment.id,
        zone,
        shooter: protagonist,
        keeper,
        chemistry,
      });
      if (outcome === 'missed') {
        stats[moment.side].shots += 1;
        registerChance(
          protagonist,
          moment.side,
          `${protagonist.name} calcia ${zoneLabel}: palla fuori di un soffio. Rigore sbagliato!`,
          -0.42,
        );
      } else if (outcome === 'saved') {
        registerSave(
          keeper,
          otherSide,
          protagonist,
          moment.side,
          `${keeper.name} intuisce la traiettoria ${zoneLabel} e para il rigore di ${protagonist.name}!`,
        );
        addPerformance(protagonist.id, -0.3);
      } else {
        registerGoal(
          protagonist,
          moment.side,
          `GOL ${moment.side === 'bianchi' ? 'Bianchi' : 'Neri'}! ${protagonist.name} trasforma il rigore calciando ${zoneLabel}, ${keeper.name} non ci arriva.`,
        );
      }
      return;
    }

    if (moment.kind === 'penaltyKeeper') {
      const keeper = protagonist;
      const shooter = opponent;
      const diveZone = decision.choiceId;
      const diveLabel = choice.label.toLowerCase();
      const shooterZone = penaltyShooterZone(input.seed, moment.id, shooter);
      const shooterZoneLabel =
        interactiveChoicesForKind('penalty').find((item) => item.id === shooterZone)?.label.toLowerCase() ??
        shooterZone;
      const outcome = resolvePenaltyOutcome({
        seed: input.seed,
        momentId: moment.id,
        zone: shooterZone,
        shooter,
        keeper,
        diveZone,
      });
      if (outcome === 'missed') {
        stats[otherSide].shots += 1;
        registerChance(
          shooter,
          otherSide,
          `${shooter.name} calcia ${shooterZoneLabel} mentre ${keeper.name} si butta ${diveLabel.replace('tuffo ', '')}: palla fuori! Rigore avversario sbagliato.`,
          -0.42,
        );
      } else if (outcome === 'saved') {
        registerSave(
          keeper,
          moment.side,
          shooter,
          otherSide,
          `${keeper.name} si butta ${diveLabel.replace('tuffo ', '')} e para il rigore di ${shooter.name}!`,
        );
        addPerformance(shooter.id, -0.3);
      } else {
        registerGoal(
          shooter,
          otherSide,
          `GOL ${otherSide === 'bianchi' ? 'Bianchi' : 'Neri'}! ${shooter.name} trasforma il rigore calciando ${shooterZoneLabel}; ${keeper.name} si era buttato ${diveLabel.replace('tuffo ', '')}.`,
        );
      }
      return;
    }

    if (moment.kind === 'attack') {
      const keeper = keeperFor(otherSide);
      if (decision.choiceId === 'shoot') {
        const goalProbability = clampProbability(
          0.42 +
            (stat(protagonist, 'TIR') - 70) * 0.008 -
            ((stat(keeper, 'RIF', keeper.overall) + stat(keeper, 'POS', keeper.overall)) / 2 - 70) * 0.005 +
            chemistry * 0.01 +
            scoreContext,
          0.12,
          0.82,
        );
        if (roll < goalProbability) {
          registerGoal(protagonist, moment.side, goalText(moment.side, protagonist, () => roll));
        } else if (roll < goalProbability + 0.32) {
          registerSave(keeper, otherSide, protagonist, moment.side, saveText(protagonist, keeper, () => roll));
        } else if (roll < goalProbability + 0.48) {
          stats[moment.side].shots += 1;
          stats[moment.side].shotsOnTarget += 1;
          registerChance(protagonist, moment.side, postText(protagonist, () => roll), 0.16, 'post');
        } else {
          stats[moment.side].shots += 1;
          registerChance(protagonist, moment.side, chanceText(moment.side, protagonist, () => roll, keeper));
        }
        return;
      }
      if (decision.choiceId === 'pass') {
        if (!teammate) {
          registerChance(
            protagonist,
            moment.side,
            `${protagonist.name} cerca il compagno, ma la linea di passaggio si chiude: occasione sfumata.`,
            -0.14,
          );
          return;
        }
        const passProbability = clampProbability(
          0.8 +
            (stat(protagonist, 'PAS') - 70) * 0.006 +
            chemistry * 0.012 -
            (stat(opponent, 'DIF', opponent.overall) - 70) * 0.004,
          0.38,
          0.96,
        );
        if (roll >= passProbability) {
          registerChance(
            protagonist,
            moment.side,
            `${opponent.name} legge il passaggio per ${teammate.name} e intercetta: occasione sfumata.`,
            -0.18,
          );
          return;
        }
        const goalProbability = clampProbability(
          0.48 +
            (stat(teammate, 'TIR') - 70) * 0.012 -
            ((stat(keeper, 'RIF', keeper.overall) + stat(keeper, 'POS', keeper.overall)) / 2 - 70) * 0.005 +
            scoreContext,
          0.08,
          0.88,
        );
        const shotRoll = interactiveOutcomeRoll(input.seed, `${moment.id}-pass-shot`, decision.choiceId);
        if (shotRoll < goalProbability) {
          registerGoal(
            teammate,
            moment.side,
            `Passaggio perfetto di ${protagonist.name} e GOL di ${teammate.name} sul secondo palo!`,
          );
        } else if (shotRoll < goalProbability + 0.3) {
          registerSave(
            keeper,
            otherSide,
            teammate,
            moment.side,
            `${protagonist.name} serve ${teammate.name}, ma ${keeper.name} si supera e para da due passi.`,
          );
          addPerformance(protagonist.id, 0.18);
        } else {
          stats[moment.side].shots += 1;
          registerChance(
            teammate,
            moment.side,
            `${protagonist.name} mette ${teammate.name} davanti alla porta, ma la conclusione finisce fuori.`,
            -0.12,
          );
          addPerformance(protagonist.id, 0.14);
        }
        return;
      }
      const dribbleProbability = clampProbability(
        0.68 +
          (stat(protagonist, 'DRI') - 70) * 0.009 +
          (stat(protagonist, 'VEL') - stat(opponent, 'VEL')) * 0.002 -
          (stat(opponent, 'DIF', opponent.overall) - 70) * 0.007 +
          chemistry * 0.008,
        0.16,
        0.95,
      );
      if (roll >= dribbleProbability) {
        registerChance(
          protagonist,
          moment.side,
          `${opponent.name} non abbocca alla finta e ruba palla a ${protagonist.name}: azione fermata.`,
          -0.16,
        );
        return;
      }
      const goalProbability = clampProbability(
        0.48 +
          (stat(protagonist, 'TIR') - 70) * 0.007 -
          ((stat(keeper, 'RIF', keeper.overall) + stat(keeper, 'POS', keeper.overall)) / 2 - 70) * 0.005 +
          scoreContext,
        0.16,
        0.84,
      );
      const shotRoll = interactiveOutcomeRoll(input.seed, `${moment.id}-dribble-shot`, decision.choiceId);
      if (shotRoll < goalProbability) {
        registerGoal(
          protagonist,
          moment.side,
          `${protagonist.name} salta ${opponent.name} e segna: dribbling riuscito e gol da applausi!`,
        );
      } else if (shotRoll < goalProbability + 0.38) {
        registerSave(
          keeper,
          otherSide,
          protagonist,
          moment.side,
          `${protagonist.name} salta ${opponent.name}, ma ${keeper.name} gli chiude la porta in faccia.`,
        );
        addPerformance(protagonist.id, 0.16);
      } else {
        stats[moment.side].shots += 1;
        registerChance(
          protagonist,
          moment.side,
          `${protagonist.name} supera ${opponent.name}, poi calcia fuori: che occasione buttata.`,
          0.02,
        );
      }
      return;
    }

    if (moment.kind === 'defence') {
      const keeper = keeperFor(moment.side);
      const opponentGoal = (quality: number, text: string) => {
        const goalProbability = clampProbability(
          quality +
            (stat(opponent, 'TIR') - 70) * 0.008 -
            ((stat(keeper, 'RIF', keeper.overall) + stat(keeper, 'POS', keeper.overall)) / 2 - 70) * 0.005 -
            scoreContext,
          0.06,
          0.82,
        );
        const shotRoll = interactiveOutcomeRoll(input.seed, `${moment.id}-opponent-shot`, decision.choiceId);
        if (shotRoll < goalProbability) {
          registerGoal(opponent, otherSide, text);
          addPerformance(protagonist.id, -0.28);
        } else if (shotRoll < goalProbability + 0.48) {
          registerSave(
            keeper,
            moment.side,
            opponent,
            otherSide,
            `${opponent.name} calcia a botta sicura, ma ${keeper.name} salva i ${moment.side === 'bianchi' ? 'Bianchi' : 'Neri'}.`,
          );
          addPerformance(protagonist.id, 0.08);
        } else {
          stats[otherSide].shots += 1;
          registerChance(
            opponent,
            otherSide,
            `${opponent.name} ha la palla del gol, ma la manda fuori: sospiro di sollievo.`,
            -0.14,
          );
          addPerformance(protagonist.id, 0.12);
        }
      };
      if (decision.choiceId === 'press') {
        const successProbability = clampProbability(
          0.62 +
            (stat(protagonist, 'VEL') - 70) * 0.005 +
            (stat(protagonist, 'FIS') - 70) * 0.004 +
            (stat(protagonist, 'DIF') - 70) * 0.004 -
            (stat(opponent, 'DRI') - 70) * 0.007 +
            chemistry * 0.008,
          0.2,
          0.94,
        );
        if (roll < successProbability) {
          registerChance(
            protagonist,
            moment.side,
            `${protagonist.name} aggredisce ${opponent.name}, gli ruba palla e fa ripartire i suoi.`,
            0.34,
          );
        } else {
          opponentGoal(
            0.36,
            `${opponent.name} salta la pressione di ${protagonist.name} e segna davanti al portiere.`,
          );
        }
        return;
      }
      if (decision.choiceId === 'delay') {
        const successProbability = clampProbability(
          0.7 +
            (stat(protagonist, 'DIF') - 70) * 0.007 +
            (stat(protagonist, 'FIS') - 70) * 0.003 +
            chemistry * 0.01 -
            (stat(opponent, 'DRI') - 70) * 0.005 -
            (stat(opponent, 'VEL') - 70) * 0.003,
          0.3,
          0.96,
        );
        if (roll < successProbability) {
          registerChance(
            protagonist,
            moment.side,
            `${protagonist.name} temporeggia, chiude la linea di tiro e costringe ${opponent.name} a tornare indietro.`,
            0.26,
          );
        } else {
          opponentGoal(
            0.26,
            `${opponent.name} trova comunque lo spiraglio e batte ${keeper.name}.`,
          );
        }
        return;
      }
      const successProbability = clampProbability(
        0.66 +
          (stat(protagonist, 'DIF') - 70) * 0.007 +
          (stat(protagonist, 'FIS') - 70) * 0.004 +
          (stat(protagonist, 'VEL') - stat(opponent, 'VEL')) * 0.002 -
          (stat(opponent, 'DRI') - 70) * 0.006 +
          chemistry * 0.008,
        0.24,
        0.95,
      );
      if (roll < successProbability) {
        registerChance(
          protagonist,
          moment.side,
          `Scivolata pulita di ${protagonist.name}: palla allontanata e ${opponent.name} fermato sul più bello.`,
          0.38,
        );
      } else if (roll < successProbability + 0.18) {
        const yellow = interactiveOutcomeRoll(input.seed, `${moment.id}-card`, decision.choiceId) < 0.55;
        registerChance(
          protagonist,
          moment.side,
          yellow
            ? `Scivolata in ritardo di ${protagonist.name} su ${opponent.name}: cartellino giallo e punizione pericolosa.`
            : `Intervento duro di ${protagonist.name} su ${opponent.name}: fallo, ma niente cartellino.`,
          yellow ? -0.3 : -0.16,
          yellow ? 'yellow' : 'foul',
        );
      } else {
        opponentGoal(
          0.42,
          `${protagonist.name} va a vuoto in scivolata e ${opponent.name} segna indisturbato.`,
        );
      }
      return;
    }

    // Portiere: protagonista è il portiere, opponent il tiratore.
    const keeper = protagonist;
    const shooter = opponent;
    const keeperSkill =
      chemistry * 0.008 -
      (stat(shooter, 'TIR') - 70) * 0.006 -
      scoreContext;
    if (decision.choiceId === 'rush') {
      const saveProbability = clampProbability(
        0.6 + keeperSkill + (stat(keeper, 'PRE', keeper.overall) - 70) * 0.007 + (stat(keeper, 'VEL', 60) - 60) * 0.004,
        0.22,
        0.94,
      );
      if (roll < saveProbability) {
        registerSave(
          keeper,
          moment.side,
          shooter,
          otherSide,
          `${keeper.name} esce coraggioso e soffoca il tiro di ${shooter.name} tra le braccia.`,
        );
      } else if (roll < saveProbability + 0.22) {
        registerGoal(
          shooter,
          otherSide,
          `${shooter.name} vede ${keeper.name} uscire e lo supera con un pallonetto delizioso.`,
        );
        addPerformance(keeper.id, -0.3);
      } else {
        stats[otherSide].shots += 1;
        registerChance(
          shooter,
          otherSide,
          `${keeper.name} esce e costringe ${shooter.name} ad allungarsi troppo: palla fuori.`,
          -0.1,
        );
        addPerformance(keeper.id, 0.18);
      }
      return;
    }
    if (decision.choiceId === 'guess') {
      const saveProbability = clampProbability(0.64 + keeperSkill + (stat(keeper, 'RIF', keeper.overall) - 70) * 0.008 + (stat(keeper, 'PRE', keeper.overall) - 70) * 0.003, 0.2, 0.94);
      if (roll < saveProbability) {
        registerSave(
          keeper,
          moment.side,
          shooter,
          otherSide,
          `${keeper.name} intuisce l’angolo e vola a togliere il tiro di ${shooter.name} dall’incrocio!`,
        );
      } else if (roll < saveProbability + 0.3) {
        registerGoal(
          shooter,
          otherSide,
          `${keeper.name} si tuffa da una parte, ${shooter.name} calcia dall’altra: gol.`,
        );
        addPerformance(keeper.id, -0.24);
      } else {
        stats[otherSide].shots += 1;
        stats[otherSide].shotsOnTarget += 1;
        registerChance(shooter, otherSide, postText(shooter, () => roll), 0.12, 'post');
      }
      return;
    }
    const saveProbability = clampProbability(0.64 + keeperSkill + (stat(keeper, 'POS', keeper.overall) - 70) * 0.007 + (stat(keeper, 'RIF', keeper.overall) - 70) * 0.005, 0.26, 0.95);
    if (roll < saveProbability) {
      registerSave(
        keeper,
        moment.side,
        shooter,
        otherSide,
        `${keeper.name} resta in porta, aspetta e respinge il tiro ravvicinato di ${shooter.name}.`,
      );
    } else if (roll < saveProbability + 0.24) {
      registerGoal(
        shooter,
        otherSide,
        `${shooter.name} calcia forte e preciso: ${keeper.name} ci arriva tardi e la palla entra.`,
      );
      addPerformance(keeper.id, -0.2);
    } else {
      stats[otherSide].shots += 1;
      registerChance(
        shooter,
        otherSide,
        `${keeper.name} resta fermo e guarda il tiro di ${shooter.name} uscire di poco.`,
        -0.08,
      );
      addPerformance(keeper.id, 0.1);
    }
  };

  const timeline: Array<
    | { minute: number; planned: PlannedEvent; plannedIndex: number }
    | { minute: number; moment: InteractiveMoment }
  > = [
    ...plannedEvents.map((planned, plannedIndex) => ({
      minute: eventMinutes[plannedIndex],
      planned,
      plannedIndex,
    })),
    ...interactiveMoments.map((moment) => ({ minute: moment.minute,
        momentId: moment.id, moment })),
  ].sort((a, b) => a.minute - b.minute);

  timeline.forEach((item) => {
    if ('moment' in item) {
      processInteractiveMoment(item.moment);
      return;
    }
    const planned = item.planned;
    const index = item.plannedIndex;
    const minute = eventMinutes[index];

    if (planned.kind === 'goal') {
      const otherSide: SimulationSide = planned.side === 'bianchi' ? 'neri' : 'bianchi';
      if (runningScore[planned.side] >= 5) {
        const shooter = pickShooter(planned.side, minute);
        stats[planned.side].shots += 1;
        stats[planned.side].shotsOnTarget += 1;
        rawEvents.push({
          minute,
          type: 'post',
          side: planned.side,
          playerId: shooter.id,
          playerName: shooter.name,
          text: postText(shooter, random),
        });
        return;
      }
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
        runningScore[planned.side] += 1;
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
      runningScore[planned.side] += 1;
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
        secondaryLabel: 'Tiro di',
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
    interactiveMoments,
    interactiveDecisions,
  };
}
