import { ROLES } from './constants.js';
import type { MatchMode, MatchRecord, Player, Role } from './types.js';

/**
 * Ruolo e posizione tattica nella singola partita.
 *
 * `favoriteRoles` resta il profilo generale del membro. Sulla partita,
 * `slotOverrides` registra lo slot grafico scelto toccando uno slot
 * libero del campo; `roleOverrides` resta come compatibilità e viene
 * aggiornato con il ruolo derivato dallo slot. Chi non ha scelto uno
 * slot viene assegnato automaticamente agli slot rimasti.
 */

export const ROLE_ORDER: Record<Role, number> = {
  POR: 0,
  DIF: 1,
  EST: 2,
  CEN: 3,
  ATT: 4,
};

export type PitchTeam = 'white' | 'black' | 'brotherhood';

export interface PitchSlotDefinition {
  /** Id stabile salvato in Firestore, es. `white-att`. */
  id: string;
  team: PitchTeam;
  /** Etichetta grafica breve mostrata sul campo. */
  label: string;
  /** Ruolo tattico derivato dallo slot. */
  role: Role;
}

const FIVE_V_FIVE_TEAM_SLOTS: ReadonlyArray<Omit<PitchSlotDefinition, 'id' | 'team'>> = [
  { label: 'POR', role: 'POR' },
  { label: 'DC', role: 'DIF' },
  { label: 'ES', role: 'EST' },
  { label: 'ED', role: 'EST' },
  { label: 'ATT', role: 'ATT' },
];

export const PITCH_SLOTS: Record<MatchMode, readonly PitchSlotDefinition[]> = {
  '5v5': [
    ...FIVE_V_FIVE_TEAM_SLOTS.map((slot) => ({
      ...slot,
      id: `white-${slot.label.toLowerCase()}`,
      team: 'white' as const,
    })),
    ...FIVE_V_FIVE_TEAM_SLOTS.map((slot) => ({
      ...slot,
      id: `black-${slot.label.toLowerCase()}`,
      team: 'black' as const,
    })),
  ],
  '8v8': [
    { id: 'brotherhood-por', team: 'brotherhood', label: 'POR', role: 'POR' },
    { id: 'brotherhood-ts', team: 'brotherhood', label: 'TS', role: 'DIF' },
    { id: 'brotherhood-dc', team: 'brotherhood', label: 'DC', role: 'DIF' },
    { id: 'brotherhood-td', team: 'brotherhood', label: 'TD', role: 'DIF' },
    { id: 'brotherhood-cen-left', team: 'brotherhood', label: 'CEN', role: 'CEN' },
    { id: 'brotherhood-cen-right', team: 'brotherhood', label: 'CEN', role: 'CEN' },
    { id: 'brotherhood-att-left', team: 'brotherhood', label: 'ATT', role: 'ATT' },
    { id: 'brotherhood-att-right', team: 'brotherhood', label: 'ATT', role: 'ATT' },
  ],
};

export function getPitchSlots(mode: MatchMode): readonly PitchSlotDefinition[] {
  return PITCH_SLOTS[mode];
}

export function getPitchSlot(
  mode: MatchMode,
  slotId: string | null | undefined,
): PitchSlotDefinition | null {
  return PITCH_SLOTS[mode].find((slot) => slot.id === slotId) ?? null;
}

export function isPitchSlotId(mode: MatchMode, value: unknown): value is string {
  return typeof value === 'string' && getPitchSlot(mode, value) !== null;
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

type MatchRoleSource = Pick<MatchRecord, 'roleOverrides'> &
  Partial<Pick<MatchRecord, 'mode' | 'slotOverrides'>>;

export function getEffectiveMatchRole(
  match: MatchRoleSource,
  player: Pick<Player, 'id' | 'favoriteRoles' | 'role'>,
): Role {
  if (match.mode) {
    const slot = getPitchSlot(match.mode, match.slotOverrides?.[player.id]);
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
  match: Pick<MatchRecord, 'mode' | 'guestCount' | 'roleOverrides' | 'slotOverrides' | 'guestSlotOverrides'>,
  selectedPlayers: Player[],
  options: { explicitOnly?: boolean } = {},
): PitchSlotAssignment[] {
  const slots = getPitchSlots(match.mode);
  const assignments = new Map<string, PitchSlotAssignment>();
  const assignedPlayerIds = new Set<string>();

  // 1) Scelte esplicite, nell'ordine dei convocati. In caso di dato
  // legacy duplicato vince il primo convocato; la transazione impedisce
  // nuovi duplicati.
  for (const player of selectedPlayers) {
    const slot = getPitchSlot(match.mode, match.slotOverrides?.[player.id]);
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
    const slot = getPitchSlot(match.mode, match.guestSlotOverrides?.[guestId]);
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
  const playerOccupied = Object.entries(match.slotOverrides ?? {}).some(
    ([playerId, occupiedSlotId]) =>
      occupiedSlotId === slotId &&
      !(except?.kind === 'player' && except.playerId === playerId),
  );
  const guestOccupied = Object.entries(match.guestSlotOverrides ?? {}).some(
    ([guestId, occupiedSlotId]) =>
      occupiedSlotId === slotId &&
      !(except?.kind === 'guest' && except.guestId === guestId),
  );
  return playerOccupied || guestOccupied;
}
