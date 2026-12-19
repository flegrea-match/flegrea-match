import { ROLES } from './constants.js';
import type {
  EightFormation,
  FiveFormation,
  MatchFormation,
  MatchMode,
  MatchRecord,
  Player,
  Role,
} from './types.js';

/**
 * Ruolo, modulo e posizione tattica nella singola partita reale.
 *
 * `favoriteRoles` resta il profilo generale del membro. Sulla partita,
 * `slotOverrides` registra lo slot grafico scelto toccando uno slot
 * libero del campo; `roleOverrides` resta come compatibilità e viene
 * aggiornato con il ruolo derivato dallo slot. Chi non ha scelto uno
 * slot viene assegnato automaticamente agli slot rimasti.
 *
 * I moduli valgono solo per le partite reali: Bianchi e Neri hanno un
 * modulo indipendente nel 5v5, Brotherhood ne ha uno nell'8v8. Le
 * partite legacy senza campi modulo usano i moduli storici.
 */

export const ROLE_ORDER: Record<Role, number> = {
  POR: 0,
  DIF: 1,
  EST: 2,
  CEN: 3,
  ATT: 4,
};

export type PitchTeam = 'white' | 'black' | 'brotherhood';

export const FIVE_FORMATIONS: readonly FiveFormation[] = [
  '1-1-2-1',
  '1-2-1',
  '1-2-2',
  '1-3-1',
  '1-1-1-2',
];

export const EIGHT_FORMATIONS: readonly EightFormation[] = [
  '1-3-2-2',
  '1-3-3-1',
  '1-2-3-2',
  '1-3-1-3',
  '1-2-4-1',
];

export const DEFAULT_FIVE_FORMATION: FiveFormation = '1-1-2-1';
export const DEFAULT_EIGHT_FORMATION: EightFormation = '1-3-2-2';

export interface MatchFormations {
  whiteFormation: FiveFormation;
  blackFormation: FiveFormation;
  brotherhoodFormation: EightFormation;
}

export type MatchFormationSource = Partial<
  Pick<MatchRecord, 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'>
>;

export function isFiveFormation(value: unknown): value is FiveFormation {
  return typeof value === 'string' && (FIVE_FORMATIONS as readonly string[]).includes(value);
}

export function isEightFormation(value: unknown): value is EightFormation {
  return typeof value === 'string' && (EIGHT_FORMATIONS as readonly string[]).includes(value);
}

export function getMatchFormations(source?: MatchFormationSource | null): MatchFormations {
  return {
    whiteFormation: isFiveFormation(source?.whiteFormation)
      ? source.whiteFormation
      : DEFAULT_FIVE_FORMATION,
    blackFormation: isFiveFormation(source?.blackFormation)
      ? source.blackFormation
      : DEFAULT_FIVE_FORMATION,
    brotherhoodFormation: isEightFormation(source?.brotherhoodFormation)
      ? source.brotherhoodFormation
      : DEFAULT_EIGHT_FORMATION,
  };
}

export function formationForTeam(
  source: MatchFormationSource | null | undefined,
  team: PitchTeam,
): MatchFormation {
  const formations = getMatchFormations(source);
  return team === 'white'
    ? formations.whiteFormation
    : team === 'black'
      ? formations.blackFormation
      : formations.brotherhoodFormation;
}

export interface PitchSlotDefinition {
  /** Id canonico per il modulo corrente; i moduli storici conservano gli id legacy. */
  id: string;
  team: PitchTeam;
  /** Indice stabile nella squadra (0 = portiere), usato per conservare gli occupanti. */
  index: number;
  /** Etichetta grafica breve mostrata sul campo. */
  label: string;
  /** Ruolo tattico derivato dallo slot. */
  role: Role;
  /** Coordinate locali alla metà/squadra: x 0..1, y 0 portiere → 1 attacco. */
  x: number;
  y: number;
}

interface SlotTemplate {
  label: string;
  role: Role;
  x: number;
  y: number;
}

const slot = (label: string, role: Role, x: number, y: number): SlotTemplate => ({
  label,
  role,
  x,
  y,
});

const FIVE_FORMATION_SLOTS: Record<FiveFormation, readonly SlotTemplate[]> = {
  '1-1-2-1': [
    slot('POR', 'POR', 0.5, 0.04),
    slot('DC', 'DIF', 0.5, 0.3),
    slot('ES', 'EST', 0.17, 0.6),
    slot('ED', 'EST', 0.83, 0.6),
    slot('ATT', 'ATT', 0.5, 0.93),
  ],
  '1-2-1': [
    slot('POR', 'POR', 0.5, 0.04),
    slot('DS', 'DIF', 0.26, 0.34),
    slot('DD', 'DIF', 0.74, 0.34),
    slot('CEN', 'CEN', 0.5, 0.64),
    slot('ATT', 'ATT', 0.5, 0.93),
  ],
  '1-2-2': [
    slot('POR', 'POR', 0.5, 0.04),
    slot('DS', 'DIF', 0.28, 0.34),
    slot('DD', 'DIF', 0.72, 0.34),
    slot('AS', 'ATT', 0.28, 0.84),
    slot('AD', 'ATT', 0.72, 0.84),
  ],
  '1-3-1': [
    slot('POR', 'POR', 0.5, 0.04),
    slot('ES', 'EST', 0.16, 0.5),
    slot('CEN', 'CEN', 0.5, 0.57),
    slot('ED', 'EST', 0.84, 0.5),
    slot('ATT', 'ATT', 0.5, 0.93),
  ],
  '1-1-1-2': [
    slot('POR', 'POR', 0.5, 0.04),
    slot('DC', 'DIF', 0.5, 0.3),
    slot('CEN', 'CEN', 0.5, 0.58),
    slot('AS', 'ATT', 0.3, 0.9),
    slot('AD', 'ATT', 0.7, 0.9),
  ],
};

const EIGHT_FORMATION_SLOTS: Record<EightFormation, readonly SlotTemplate[]> = {
  '1-3-2-2': [
    slot('POR', 'POR', 0.5, 0.04),
    slot('TS', 'DIF', 0.16, 0.3),
    slot('DC', 'DIF', 0.5, 0.3),
    slot('TD', 'DIF', 0.84, 0.3),
    slot('CEN', 'CEN', 0.32, 0.58),
    slot('CEN', 'CEN', 0.68, 0.58),
    slot('ATT', 'ATT', 0.34, 0.9),
    slot('ATT', 'ATT', 0.66, 0.9),
  ],
  '1-3-3-1': [
    slot('POR', 'POR', 0.5, 0.04),
    slot('TS', 'DIF', 0.16, 0.3),
    slot('DC', 'DIF', 0.5, 0.3),
    slot('TD', 'DIF', 0.84, 0.3),
    slot('ES', 'EST', 0.16, 0.58),
    slot('CEN', 'CEN', 0.5, 0.58),
    slot('ED', 'EST', 0.84, 0.58),
    slot('ATT', 'ATT', 0.5, 0.92),
  ],
  '1-2-3-2': [
    slot('POR', 'POR', 0.5, 0.04),
    slot('DS', 'DIF', 0.3, 0.3),
    slot('DD', 'DIF', 0.7, 0.3),
    slot('ES', 'EST', 0.16, 0.58),
    slot('CEN', 'CEN', 0.5, 0.58),
    slot('ED', 'EST', 0.84, 0.58),
    slot('AS', 'ATT', 0.32, 0.9),
    slot('AD', 'ATT', 0.68, 0.9),
  ],
  '1-3-1-3': [
    slot('POR', 'POR', 0.5, 0.04),
    slot('TS', 'DIF', 0.16, 0.3),
    slot('DC', 'DIF', 0.5, 0.3),
    slot('TD', 'DIF', 0.84, 0.3),
    slot('CEN', 'CEN', 0.5, 0.57),
    slot('AS', 'ATT', 0.18, 0.9),
    slot('ATT', 'ATT', 0.5, 0.93),
    slot('AD', 'ATT', 0.82, 0.9),
  ],
  '1-2-4-1': [
    slot('POR', 'POR', 0.5, 0.04),
    slot('DS', 'DIF', 0.3, 0.28),
    slot('DD', 'DIF', 0.7, 0.28),
    slot('ES', 'EST', 0.13, 0.58),
    slot('CEN', 'CEN', 0.38, 0.58),
    slot('CEN', 'CEN', 0.62, 0.58),
    slot('ED', 'EST', 0.87, 0.58),
    slot('ATT', 'ATT', 0.5, 0.92),
  ],
};

const LEGACY_SLOT_IDS: Record<PitchTeam, readonly string[]> = {
  white: ['white-por', 'white-dc', 'white-es', 'white-ed', 'white-att'],
  black: ['black-por', 'black-dc', 'black-es', 'black-ed', 'black-att'],
  brotherhood: [
    'brotherhood-por',
    'brotherhood-ts',
    'brotherhood-dc',
    'brotherhood-td',
    'brotherhood-cen-left',
    'brotherhood-cen-right',
    'brotherhood-att-left',
    'brotherhood-att-right',
  ],
};

function isDefaultFormation(team: PitchTeam, formation: MatchFormation): boolean {
  return team === 'brotherhood'
    ? formation === DEFAULT_EIGHT_FORMATION
    : formation === DEFAULT_FIVE_FORMATION;
}

function slotsForTeam(team: PitchTeam, formation: MatchFormation): PitchSlotDefinition[] {
  const templates =
    team === 'brotherhood'
      ? EIGHT_FORMATION_SLOTS[formation as EightFormation]
      : FIVE_FORMATION_SLOTS[formation as FiveFormation];
  return templates.map((template, index) => ({
    ...template,
    id: isDefaultFormation(team, formation)
      ? LEGACY_SLOT_IDS[team][index]
      : `${team}-${index + 1}`,
    team,
    index,
  }));
}

export function getPitchSlots(
  mode: MatchMode,
  source?: MatchFormationSource | null,
): readonly PitchSlotDefinition[] {
  const formations = getMatchFormations(source);
  return mode === '5v5'
    ? [
        ...slotsForTeam('white', formations.whiteFormation),
        ...slotsForTeam('black', formations.blackFormation),
      ]
    : slotsForTeam('brotherhood', formations.brotherhoodFormation);
}

/** Slot del modulo storico: compatibilità per chiamanti/test esistenti. */
export const PITCH_SLOTS: Record<MatchMode, readonly PitchSlotDefinition[]> = {
  '5v5': getPitchSlots('5v5'),
  '8v8': getPitchSlots('8v8'),
};

export interface PitchSlotIdentity {
  team: PitchTeam;
  index: number;
}

/** Identità squadra+indice di id legacy e id generici dei nuovi moduli. */
export function pitchSlotIdentity(slotId: unknown): PitchSlotIdentity | null {
  if (typeof slotId !== 'string') return null;
  for (const team of ['white', 'black', 'brotherhood'] as const) {
    const legacyIndex = LEGACY_SLOT_IDS[team].indexOf(slotId);
    if (legacyIndex >= 0) return { team, index: legacyIndex };
    const generic = new RegExp(`^${team}-([1-8])$`).exec(slotId);
    if (generic) {
      const index = Number(generic[1]) - 1;
      if (index < LEGACY_SLOT_IDS[team].length) return { team, index };
    }
  }
  return null;
}

export function getPitchSlot(
  mode: MatchMode,
  slotId: string | null | undefined,
  source?: MatchFormationSource | null,
): PitchSlotDefinition | null {
  const identity = pitchSlotIdentity(slotId);
  if (!identity) return null;
  if (mode === '5v5' && identity.team === 'brotherhood') return null;
  if (mode === '8v8' && identity.team !== 'brotherhood') return null;
  return (
    getPitchSlots(mode, source).find(
      (slot) => slot.team === identity.team && slot.index === identity.index,
    ) ?? null
  );
}

export function canonicalPitchSlotId(
  mode: MatchMode,
  slotId: string | null | undefined,
  source?: MatchFormationSource | null,
): string | null {
  return getPitchSlot(mode, slotId, source)?.id ?? null;
}

export function isPitchSlotId(mode: MatchMode, value: unknown): value is string {
  return typeof value === 'string' && getPitchSlot(mode, value) !== null;
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

type MatchRoleSource = Pick<MatchRecord, 'roleOverrides'> &
  Partial<Pick<MatchRecord, 'mode' | 'slotOverrides' | 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'>>;

export function getEffectiveMatchRole(
  match: MatchRoleSource,
  player: Pick<Player, 'id' | 'favoriteRoles' | 'role'>,
): Role {
  if (match.mode) {
    const slot = getPitchSlot(match.mode, match.slotOverrides?.[player.id], match);
    if (slot) return slot.role;
  }
  const override = match.roleOverrides?.[player.id];
  if (isRole(override)) return override;
  return player.favoriteRoles[0] ?? player.role ?? 'CEN';
}

export function sortPlayersByMatchRole(
  match: MatchRoleSource,
  players: Player[],
): Player[] {
  return [...players].sort(
    (a, b) =>
      ROLE_ORDER[getEffectiveMatchRole(match, a)] -
        ROLE_ORDER[getEffectiveMatchRole(match, b)] ||
      a.name.localeCompare(b.name, 'it'),
  );
}

export interface FormationPlayerSlot {
  player: Player;
  /** Posizione prevista dalla lavagna (es. POR, DC, ES, ATT). */
  slotRole: string;
  /** Ruolo scelto dal giocatore per questa partita. */
  effectiveRole: Role;
}

/**
 * Compatibilità con la vecchia assegnazione per sole etichette.
 * La lavagna usa `assignPitchSlots`, che gestisce gli slot reali.
 */
export function assignFormationPlayers(
  match: MatchRoleSource,
  players: Player[],
  slotRoles: string[],
): FormationPlayerSlot[] {
  return sortPlayersByMatchRole(match, players)
    .slice(0, slotRoles.length)
    .map((player, index) => ({
      player,
      slotRole: slotRoles[index],
      effectiveRole: getEffectiveMatchRole(match, player),
    }));
}

export type PitchSlotAssignment =
  | {
      slot: PitchSlotDefinition;
      kind: 'player';
      player: Player;
      effectiveRole: Role;
      /** true se il giocatore ha scelto esplicitamente questo slot. */
      explicit: boolean;
    }
  | {
      slot: PitchSlotDefinition;
      kind: 'guest';
      guestId: string;
      guestIndex: number;
      /** true se l'esterno è stato spostato esplicitamente in questo slot. */
      explicit: boolean;
    }
  | { slot: PitchSlotDefinition; kind: 'empty' };

export type PitchOccupantRef =
  | { kind: 'player'; playerId: string; label: string }
  | { kind: 'guest'; guestId: string; guestIndex: number; label: string };

/** Identità stabile degli esterni temporanei: guest-1 .. guest-5. */
export function guestIdForIndex(guestIndex: number): string {
  return `guest-${guestIndex}`;
}

export function guestIndexFromId(guestId: string): number | null {
  const match = /^guest-([1-5])$/.exec(guestId);
  return match ? Number(match[1]) : null;
}

export function isGuestId(value: unknown): value is string {
  return typeof value === 'string' && guestIndexFromId(value) !== null;
}

function slotPreferenceScore(
  match: MatchRoleSource,
  player: Player,
  slot: PitchSlotDefinition,
  slotIndex: number,
): number {
  const roleDistance = Math.abs(
    ROLE_ORDER[getEffectiveMatchRole(match, player)] - ROLE_ORDER[slot.role],
  );
  return roleDistance * 100 + slotIndex;
}

/**
 * Assegna tutti gli slot grafici della partita.
 *
 * Precedenza: scelte esplicite `slotOverrides` dei convocati ed
 * `guestSlotOverrides` degli esterni, poi auto-assegnazione
 * deterministica degli altri convocati ed esterni. Nel 5v5
 * l'auto-assegnazione cerca di bilanciare Bianchi/Neri senza spostare
 * mai chi ha già uno slot esplicito.
 */
export function assignPitchSlots(
  match: Pick<MatchRecord, 'mode' | 'guestCount' | 'roleOverrides' | 'slotOverrides' | 'guestSlotOverrides' | 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'>,
  selectedPlayers: Player[],
  options: { explicitOnly?: boolean } = {},
): PitchSlotAssignment[] {
  const slots = getPitchSlots(match.mode, match);
  const assignments = new Map<string, PitchSlotAssignment>();
  const assignedPlayerIds = new Set<string>();

  // 1) Scelte esplicite, nell'ordine dei convocati. In caso di dato
  // legacy duplicato vince il primo convocato; la transazione impedisce
  // nuovi duplicati.
  for (const player of selectedPlayers) {
    const slot = getPitchSlot(match.mode, match.slotOverrides?.[player.id], match);
    if (!slot || assignments.has(slot.id)) continue;
    assignments.set(slot.id, {
      slot,
      kind: 'player',
      player,
      effectiveRole: slot.role,
      explicit: true,
    });
    assignedPlayerIds.add(player.id);
  }

  const guestCount = match.mode === '5v5' ? Math.min(5, Math.max(0, match.guestCount)) : 0;

  // 1b) Slot espliciti degli esterni. Se un dato legacy duplica uno
  // slot già preso, l'esterno verrà riassegnato deterministicamente
  // nella fase automatica senza duplicati.
  const assignedGuestIds = new Set<string>();
  for (let guestIndex = 1; guestIndex <= guestCount; guestIndex += 1) {
    const guestId = guestIdForIndex(guestIndex);
    const slot = getPitchSlot(match.mode, match.guestSlotOverrides?.[guestId], match);
    if (!slot || assignments.has(slot.id)) continue;
    assignments.set(slot.id, {
      slot,
      kind: 'guest',
      guestId,
      guestIndex,
      explicit: true,
    });
    assignedGuestIds.add(guestId);
  }

  if (options.explicitOnly) {
    return slots.map(
      (slot) => assignments.get(slot.id) ?? { slot, kind: 'empty' as const },
    );
  }

  const totalOccupants = Math.min(slots.length, selectedPlayers.length + guestCount);
  const teamTargets = new Map<PitchTeam, number>();
  if (match.mode === '5v5') {
    teamTargets.set('white', Math.ceil(totalOccupants / 2));
    teamTargets.set('black', Math.floor(totalOccupants / 2));
  } else {
    teamTargets.set('brotherhood', totalOccupants);
  }

  const teamOccupancy = (team: PitchTeam): number =>
    [...assignments.values()].filter((assignment) => assignment.slot.team === team).length;

  const chooseSlot = (player: Player): PitchSlotDefinition | null => {
    const freeSlots = slots.filter((slot) => !assignments.has(slot.id));
    if (freeSlots.length === 0) return null;
    const balancedSlots = freeSlots.filter(
      (slot) => teamOccupancy(slot.team) < (teamTargets.get(slot.team) ?? 0),
    );
    const candidates = balancedSlots.length > 0 ? balancedSlots : freeSlots;
    return [...candidates].sort(
      (a, b) =>
        slotPreferenceScore(match, player, a, slots.indexOf(a)) -
        slotPreferenceScore(match, player, b, slots.indexOf(b)),
    )[0];
  };

  // 2) Altri convocati, ordinati per ruolo effettivo.
  for (const player of sortPlayersByMatchRole(match, selectedPlayers)) {
    if (assignedPlayerIds.has(player.id)) continue;
    const slot = chooseSlot(player);
    if (!slot) break;
    assignments.set(slot.id, {
      slot,
      kind: 'player',
      player,
      effectiveRole: getEffectiveMatchRole(match, player),
      explicit: false,
    });
    assignedPlayerIds.add(player.id);
  }

  // 3) Esterni senza slot esplicito: primo slot libero sensato in
  // ordine stabile, bilanciando Bianchi/Neri. Nessuna casualità.
  for (let guestIndex = 1; guestIndex <= guestCount; guestIndex += 1) {
    const guestId = guestIdForIndex(guestIndex);
    if (assignedGuestIds.has(guestId)) continue;
    const freeSlots = slots.filter((slot) => !assignments.has(slot.id));
    if (freeSlots.length === 0) break;
    const balancedSlots = freeSlots.filter(
      (slot) => teamOccupancy(slot.team) < (teamTargets.get(slot.team) ?? 0),
    );
    const slot = (balancedSlots.length > 0 ? balancedSlots : freeSlots)[0];
    assignments.set(slot.id, { slot, kind: 'guest', guestId, guestIndex, explicit: false });
    assignedGuestIds.add(guestId);
  }

  return slots.map(
    (slot) => assignments.get(slot.id) ?? { slot, kind: 'empty' as const },
  );
}

export function getOwnPitchAssignment(
  assignments: readonly PitchSlotAssignment[],
  currentUserId: string | null | undefined,
): Extract<PitchSlotAssignment, { kind: 'player' }> | null {
  if (!currentUserId) return null;
  return (
    assignments.find(
      (assignment): assignment is Extract<PitchSlotAssignment, { kind: 'player' }> =>
        assignment.kind === 'player' && assignment.player.id === currentUserId,
    ) ?? null
  );
}

/**
 * Uno slot è spostabile solo se è libero nella lavagna corrente e
 * l'utente è convocato in una partita ancora programmata.
 */
export function canMoveToPitchSlot(
  match: Pick<MatchRecord, 'status'>,
  selectedPlayerIds: readonly string[],
  assignment: PitchSlotAssignment,
  currentUserId: string | null | undefined,
): boolean {
  return (
    match.status === 'scheduled' &&
    Boolean(currentUserId) &&
    selectedPlayerIds.includes(currentUserId as string) &&
    assignment.kind === 'empty'
  );
}

/** Nuova mappa override cambiando solo la chiave del proprietario. */
export function nextRoleOverrides(
  current: MatchRecord['roleOverrides'],
  playerId: string,
  role: Role,
): Record<string, Role> {
  return { ...(current ?? {}), [playerId]: role };
}

/** Nuova mappa slot cambiando solo la chiave del proprietario. */
export function nextSlotOverrides(
  current: MatchRecord['slotOverrides'],
  playerId: string,
  slotId: string,
): Record<string, string> {
  return { ...(current ?? {}), [playerId]: slotId };
}

/** Nuova mappa slot esterni cambiando solo l'esterno selezionato. */
export function nextGuestSlotOverrides(
  current: MatchRecord['guestSlotOverrides'],
  guestId: string,
  slotId: string,
): Record<string, string> {
  return { ...(current ?? {}), [guestId]: slotId };
}

/** Rimuove gli slot di esterni non più presenti dopo una riduzione. */
export function pruneGuestSlotOverrides(
  current: MatchRecord['guestSlotOverrides'],
  guestCount: number,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(current ?? {}).filter(([guestId]) => {
      const guestIndex = guestIndexFromId(guestId);
      return guestIndex !== null && guestIndex <= guestCount;
    }),
  );
}

/** true se lo slot è già occupato esplicitamente da un altro occupante. */
export function isPitchSlotExplicitlyOccupied(
  match: Pick<MatchRecord, 'slotOverrides' | 'guestSlotOverrides'>,
  slotId: string,
  except?: PitchOccupantRef,
): boolean {
  const identity = pitchSlotIdentity(slotId);
  const sameSlot = (occupiedSlotId: string) => {
    const occupied = pitchSlotIdentity(occupiedSlotId);
    return Boolean(
      identity && occupied && occupied.team === identity.team && occupied.index === identity.index,
    );
  };
  const playerOccupied = Object.entries(match.slotOverrides ?? {}).some(
    ([playerId, occupiedSlotId]) =>
      sameSlot(occupiedSlotId) &&
      !(except?.kind === 'player' && except.playerId === playerId),
  );
  const guestOccupied = Object.entries(match.guestSlotOverrides ?? {}).some(
    ([guestId, occupiedSlotId]) =>
      sameSlot(occupiedSlotId) &&
      !(except?.kind === 'guest' && except.guestId === guestId),
  );
  return playerOccupied || guestOccupied;
}

/**
 * Rimappa gli occupanti espliciti di una squadra quando cambia modulo.
 * Ogni occupante resta nella stessa squadra e viene assegnato allo slot
 * libero più vicino per ruolo, linea e lato; gli altri team non cambiano.
 * Gli id restituiti sono canonici per i nuovi moduli.
 */
export function remapSlotOverridesForFormationChange(input: {
  mode: MatchMode;
  team: PitchTeam;
  previous: MatchFormationSource;
  next: MatchFormationSource;
  slotOverrides?: Record<string, string>;
  guestSlotOverrides?: Record<string, string>;
  roleOverrides?: Record<string, Role>;
}): {
  slotOverrides: Record<string, string>;
  guestSlotOverrides: Record<string, string>;
  roleOverrides: Record<string, Role>;
} {
  const previousSlots = getPitchSlots(input.mode, input.previous);
  const nextSlots = getPitchSlots(input.mode, input.next);
  const previousById = new Map(previousSlots.map((slot) => [slot.id, slot]));
  const nextTeamSlots = nextSlots.filter((slot) => slot.team === input.team);
  const usedNextIds = new Set<string>();

  type Entry = { kind: 'player' | 'guest'; id: string; previousSlot: PitchSlotDefinition };
  const entries: Entry[] = [];
  const collect = (
    kind: Entry['kind'],
    record: Record<string, string> | undefined,
  ) => {
    for (const [id, slotId] of Object.entries(record ?? {})) {
      const previousSlot = getPitchSlot(input.mode, slotId, input.previous);
      if (previousSlot?.team === input.team) entries.push({ kind, id, previousSlot });
    }
  };
  collect('player', input.slotOverrides);
  collect('guest', input.guestSlotOverrides);
  entries.sort(
    (a, b) =>
      a.previousSlot.index - b.previousSlot.index ||
      a.kind.localeCompare(b.kind) ||
      a.id.localeCompare(b.id),
  );

  const remapped = new Map<string, PitchSlotDefinition>();
  for (const entry of entries) {
    const candidates = nextTeamSlots.filter((slot) => !usedNextIds.has(slot.id));
    const chosen = [...candidates].sort((a, b) => {
      const score = (slot: PitchSlotDefinition) =>
        Math.abs(ROLE_ORDER[slot.role] - ROLE_ORDER[entry.previousSlot.role]) * 100 +
        Math.abs(slot.y - entry.previousSlot.y) * 40 +
        Math.abs(slot.x - entry.previousSlot.x) * 10 +
        Math.abs(slot.index - entry.previousSlot.index);
      return score(a) - score(b) || a.index - b.index;
    })[0];
    if (!chosen) continue;
    usedNextIds.add(chosen.id);
    remapped.set(`${entry.kind}:${entry.id}`, chosen);
  }

  const remapRecord = (
    kind: Entry['kind'],
    record: Record<string, string> | undefined,
  ): Record<string, string> =>
    Object.fromEntries(
      Object.entries(record ?? {}).flatMap(([id, slotId]) => {
        const previousSlot = getPitchSlot(input.mode, slotId, input.previous);
        if (!previousSlot) return [];
        if (previousSlot.team !== input.team) {
          const canonical = getPitchSlot(input.mode, slotId, input.next);
          return canonical ? [[id, canonical.id]] : [];
        }
        const chosen = remapped.get(`${kind}:${id}`);
        return chosen ? [[id, chosen.id]] : [];
      }),
    );

  const slotOverrides = remapRecord('player', input.slotOverrides);
  const guestSlotOverrides = remapRecord('guest', input.guestSlotOverrides);
  const roleOverrides = {
    // Legacy: un ruolo scelto senza slot esplicito non va perso.
    ...Object.fromEntries(
      Object.entries(input.roleOverrides ?? {}).filter(([, role]) => isRole(role)),
    ),
    ...Object.fromEntries(
      Object.entries(slotOverrides).flatMap(([playerId, slotId]) => {
        const slot = nextSlots.find((candidate) => candidate.id === slotId) ?? previousById.get(slotId);
        return slot ? [[playerId, slot.role]] : [];
      }),
    ),
  } as Record<string, Role>;

  return { slotOverrides, guestSlotOverrides, roleOverrides };
}

