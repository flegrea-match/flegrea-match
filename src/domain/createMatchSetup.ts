import {
  getMatchFormations,
  getPitchSlot,
  guestIdForIndex,
  guestIndexFromId,
  pitchSlotIdentity,
  type MatchFormationSource,
} from './matchRoles.js';
import { getMemberCapacity, uniqueIds } from './selection.js';
import type { EightFormation, FiveFormation, MatchMode, Role } from './types.js';

/**
 * Formazione iniziale impostabile dal creatore mentre crea la partita.
 * È solo stato locale finché non pubblica: alla creazione diventa
 * attendance.in / selectedPlayerIds / guestCount e gli override slot.
 */
export interface InitialMatchSetup {
  whiteFormation: FiveFormation;
  blackFormation: FiveFormation;
  brotherhoodFormation: EightFormation;
  /** Presenti/convocati scelti, nell'ordine di selezione (creatore primo). */
  attendanceIn: string[];
  guestCount: number;
  slotOverrides: Record<string, string>;
  guestSlotOverrides: Record<string, string>;
  roleOverrides: Record<string, Role>;
}

export interface InitialMatchSetupInput extends MatchFormationSource {
  mode: MatchMode;
  creatorId: string;
  activePlayerIds: readonly string[];
  attendanceIn?: readonly string[];
  guestCount?: number;
  slotOverrides?: Record<string, string>;
  guestSlotOverrides?: Record<string, string>;
}

export function emptyInitialMatchSetup(creatorId: string): InitialMatchSetup {
  return {
    whiteFormation: '1-1-2-1',
    blackFormation: '1-1-2-1',
    brotherhoodFormation: '1-3-2-2',
    attendanceIn: creatorId ? [creatorId] : [],
    guestCount: 0,
    slotOverrides: {},
    guestSlotOverrides: {},
    roleOverrides: {},
  };
}

function safeGuestCount(mode: MatchMode, guestCount: number | undefined): number {
  if (mode !== '5v5') return 0;
  return Math.min(5, Math.max(0, Math.floor(guestCount ?? 0)));
}

/**
 * Rende coerente la formazione iniziale: creatore sempre incluso e
 * primo, solo membri attivi, capienza in base a formato/esterni,
 * slot validi per il formato, un solo occupante per slot e
 * roleOverrides sempre derivati dagli slot espliciti.
 */
export function normalizeInitialMatchSetup(input: InitialMatchSetupInput): InitialMatchSetup {
  const formations = getMatchFormations(input);
  const guestCount = safeGuestCount(input.mode, input.guestCount);
  const capacity = getMemberCapacity(input.mode, guestCount);
  const active = new Set(input.activePlayerIds);
  const chosen = uniqueIds([...(input.attendanceIn ?? [])]).filter(
    (playerId) => playerId !== input.creatorId && active.has(playerId),
  );
  const attendanceIn = [input.creatorId, ...chosen]
    .filter(Boolean)
    .slice(0, capacity);
  const selected = new Set(attendanceIn);
  const occupiedSlots = new Set<string>();
  const slotOverrides: Record<string, string> = {};
  const roleOverrides: Record<string, Role> = {};

  for (const playerId of attendanceIn) {
    const slot = getPitchSlot(input.mode, input.slotOverrides?.[playerId], formations);
    if (!selected.has(playerId) || !slot || occupiedSlots.has(slot.id)) continue;
    slotOverrides[playerId] = slot.id;
    roleOverrides[playerId] = slot.role;
    occupiedSlots.add(slot.id);
  }

  const guestSlotOverrides: Record<string, string> = {};
  for (let guestIndex = 1; guestIndex <= guestCount; guestIndex += 1) {
    const guestId = guestIdForIndex(guestIndex);
    const slot = getPitchSlot(input.mode, input.guestSlotOverrides?.[guestId], formations);
    if (!slot || occupiedSlots.has(slot.id)) continue;
    guestSlotOverrides[guestId] = slot.id;
    occupiedSlots.add(slot.id);
  }

  return { ...formations, attendanceIn, guestCount, slotOverrides, guestSlotOverrides, roleOverrides };
}

export function toggleInitialAttendance(
  setup: InitialMatchSetup,
  input: Omit<InitialMatchSetupInput, 'attendanceIn' | 'guestCount' | 'slotOverrides' | 'guestSlotOverrides' | 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'>,
  playerId: string,
): InitialMatchSetup {
  // Il creatore è incluso di default e resta convocato.
  if (playerId === input.creatorId) {
    return normalizeInitialMatchSetup({ ...input, ...setup });
  }
  const capacity = getMemberCapacity(input.mode, setup.guestCount);
  const isSelected = setup.attendanceIn.includes(playerId);
  if (!isSelected && setup.attendanceIn.length >= capacity) {
    return normalizeInitialMatchSetup({ ...input, ...setup });
  }
  const attendanceIn = isSelected
    ? setup.attendanceIn.filter((id) => id !== playerId)
    : [...setup.attendanceIn, playerId];
  const slotOverrides = { ...setup.slotOverrides };
  if (isSelected) delete slotOverrides[playerId];
  return normalizeInitialMatchSetup({
    ...input,
    attendanceIn,
    guestCount: setup.guestCount,
    slotOverrides,
    guestSlotOverrides: setup.guestSlotOverrides,
  });
}

export function setInitialGuestCount(
  setup: InitialMatchSetup,
  input: Omit<InitialMatchSetupInput, 'attendanceIn' | 'guestCount' | 'slotOverrides' | 'guestSlotOverrides' | 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'>,
  guestCount: number,
): InitialMatchSetup {
  return normalizeInitialMatchSetup({
    ...input,
    attendanceIn: setup.attendanceIn,
    guestCount,
    slotOverrides: setup.slotOverrides,
    guestSlotOverrides: setup.guestSlotOverrides,
  });
}

export function moveInitialPlayerToSlot(
  setup: InitialMatchSetup,
  input: Omit<InitialMatchSetupInput, 'attendanceIn' | 'guestCount' | 'slotOverrides' | 'guestSlotOverrides' | 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'>,
  playerId: string,
  slotId: string,
): InitialMatchSetup {
  const occupiedByOther =
    Object.entries(setup.slotOverrides).some(([id, occupied]) => id !== playerId && sameSlot(occupied, slotId)) ||
    Object.values(setup.guestSlotOverrides).some((occupied) => sameSlot(occupied, slotId));
  if (occupiedByOther || !setup.attendanceIn.includes(playerId)) {
    return normalizeInitialMatchSetup({ ...input, ...setup });
  }
  return normalizeInitialMatchSetup({
    ...input,
    attendanceIn: setup.attendanceIn,
    guestCount: setup.guestCount,
    slotOverrides: { ...setup.slotOverrides, [playerId]: slotId },
    guestSlotOverrides: setup.guestSlotOverrides,
  });
}

export function moveInitialGuestToSlot(
  setup: InitialMatchSetup,
  input: Omit<InitialMatchSetupInput, 'attendanceIn' | 'guestCount' | 'slotOverrides' | 'guestSlotOverrides' | 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'>,
  guestId: string,
  slotId: string,
): InitialMatchSetup {
  const guestIndex = guestIndexFromId(guestId);
  const occupiedByOther =
    Object.values(setup.slotOverrides).some((occupied) => sameSlot(occupied, slotId)) ||
    Object.entries(setup.guestSlotOverrides).some(([id, occupied]) => id !== guestId && sameSlot(occupied, slotId));
  if (occupiedByOther || guestIndex === null || guestIndex > setup.guestCount) {
    return normalizeInitialMatchSetup({ ...input, ...setup });
  }
  return normalizeInitialMatchSetup({
    ...input,
    attendanceIn: setup.attendanceIn,
    guestCount: setup.guestCount,
    slotOverrides: setup.slotOverrides,
    guestSlotOverrides: { ...setup.guestSlotOverrides, [guestId]: slotId },
  });
}

export type InitialOccupantChoice =
  | { kind: 'player'; playerId: string }
  | { kind: 'guest'; guestId: string }
  | { kind: 'newGuest' };

function sameSlot(a: string, b: string): boolean {
  const first = pitchSlotIdentity(a);
  const second = pitchSlotIdentity(b);
  return Boolean(first && second && first.team === second.team && first.index === second.index);
}

function slotOccupied(setup: InitialMatchSetup, slotId: string): boolean {
  return (
    Object.values(setup.slotOverrides).some((occupied) => sameSlot(occupied, slotId)) ||
    Object.values(setup.guestSlotOverrides).some((occupied) => sameSlot(occupied, slotId))
  );
}

/**
 * Dal campo: toccando uno slot libero si sceglie un giocatore
 * disponibile (anche non ancora segnato presente) o un esterno.
 * La scelta lo posiziona e, per i membri, lo segna presente.
 */
export function placeInitialOccupantAtSlot(
  setup: InitialMatchSetup,
  input: Omit<InitialMatchSetupInput, 'attendanceIn' | 'guestCount' | 'slotOverrides' | 'guestSlotOverrides' | 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'>,
  choice: InitialOccupantChoice,
  slotId: string,
): InitialMatchSetup {
  const normalized = normalizeInitialMatchSetup({ ...input, ...setup });
  if (slotOccupied(normalized, slotId) || !getPitchSlot(input.mode, slotId, normalized)) return normalized;

  if (choice.kind === 'player') {
    if (!input.activePlayerIds.includes(choice.playerId)) return normalized;
    if (normalized.slotOverrides[choice.playerId]) return normalized;
    const capacity = getMemberCapacity(input.mode, normalized.guestCount);
    if (
      !normalized.attendanceIn.includes(choice.playerId) &&
      normalized.attendanceIn.length >= capacity
    ) {
      return normalized;
    }
    return normalizeInitialMatchSetup({
      ...input,
      attendanceIn: normalized.attendanceIn.includes(choice.playerId)
        ? normalized.attendanceIn
        : [...normalized.attendanceIn, choice.playerId],
      guestCount: normalized.guestCount,
      slotOverrides: { ...normalized.slotOverrides, [choice.playerId]: slotId },
      guestSlotOverrides: normalized.guestSlotOverrides,
    });
  }

  if (choice.kind === 'guest') {
    const guestIndex = guestIndexFromId(choice.guestId);
    if (
      guestIndex === null ||
      guestIndex > normalized.guestCount ||
      normalized.guestSlotOverrides[choice.guestId]
    ) {
      return normalized;
    }
    return moveInitialGuestToSlot(normalized, input, choice.guestId, slotId);
  }

  // Nuovo esterno direttamente dallo slot: aumenta guestCount solo
  // se la capienza membri resta coerente con i presenti già scelti.
  if (input.mode !== '5v5' || normalized.guestCount >= 5) return normalized;
  const nextGuestCount = normalized.guestCount + 1;
  if (normalized.attendanceIn.length > getMemberCapacity(input.mode, nextGuestCount)) {
    return normalized;
  }
  const guestId = guestIdForIndex(nextGuestCount);
  return normalizeInitialMatchSetup({
    ...input,
    attendanceIn: normalized.attendanceIn,
    guestCount: nextGuestCount,
    slotOverrides: normalized.slotOverrides,
    guestSlotOverrides: { ...normalized.guestSlotOverrides, [guestId]: slotId },
  });
}

/**
 * Rimuove un occupante dal campo. Un membro non creatore esce anche
 * dai presenti; il creatore resta presente ma senza slot. Rimuovendo
 * un esterno, guestCount cala e gli esterni successivi vengono
 * rinumerati senza perdere i loro slot.
 */
export function removeInitialOccupant(
  setup: InitialMatchSetup,
  input: Omit<InitialMatchSetupInput, 'attendanceIn' | 'guestCount' | 'slotOverrides' | 'guestSlotOverrides' | 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'>,
  occupant: { kind: 'player'; playerId: string } | { kind: 'guest'; guestId: string },
): InitialMatchSetup {
  const normalized = normalizeInitialMatchSetup({ ...input, ...setup });
  if (occupant.kind === 'player') {
    const slotOverrides = { ...normalized.slotOverrides };
    delete slotOverrides[occupant.playerId];
    return normalizeInitialMatchSetup({
      ...input,
      attendanceIn:
        occupant.playerId === input.creatorId
          ? normalized.attendanceIn
          : normalized.attendanceIn.filter((id) => id !== occupant.playerId),
      guestCount: normalized.guestCount,
      slotOverrides,
      guestSlotOverrides: normalized.guestSlotOverrides,
    });
  }

  const guestIndex = guestIndexFromId(occupant.guestId);
  if (guestIndex === null || guestIndex > normalized.guestCount) return normalized;
  const guestSlotOverrides: Record<string, string> = {};
  for (let index = 1; index <= normalized.guestCount; index += 1) {
    if (index === guestIndex) continue;
    const slotId = normalized.guestSlotOverrides[guestIdForIndex(index)];
    if (!slotId) continue;
    const nextIndex = index > guestIndex ? index - 1 : index;
    guestSlotOverrides[guestIdForIndex(nextIndex)] = slotId;
  }
  return normalizeInitialMatchSetup({
    ...input,
    attendanceIn: normalized.attendanceIn,
    guestCount: Math.max(0, normalized.guestCount - 1),
    slotOverrides: normalized.slotOverrides,
    guestSlotOverrides,
  });
}

/** Sostituisce l'occupante di uno slot con un disponibile o un esterno. */
export function replaceInitialOccupant(
  setup: InitialMatchSetup,
  input: Omit<InitialMatchSetupInput, 'attendanceIn' | 'guestCount' | 'slotOverrides' | 'guestSlotOverrides' | 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'>,
  current: { kind: 'player'; playerId: string } | { kind: 'guest'; guestId: string },
  replacement: InitialOccupantChoice,
  slotId: string,
): InitialMatchSetup {
  const normalized = normalizeInitialMatchSetup({ ...input, ...setup });
  const currentSlot =
    current.kind === 'player'
      ? normalized.slotOverrides[current.playerId]
      : normalized.guestSlotOverrides[current.guestId];
  if (!currentSlot || !sameSlot(currentSlot, slotId)) return normalized;
  const withoutCurrent = removeInitialOccupant(normalized, input, current);
  const placed = placeInitialOccupantAtSlot(withoutCurrent, input, replacement, slotId);
  // Se la sostituzione non è possibile (capienza), non perdere l'occupante.
  return slotOccupied(placed, slotId) ? placed : normalized;
}
