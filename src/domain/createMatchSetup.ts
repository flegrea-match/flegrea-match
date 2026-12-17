import { getPitchSlot, guestIdForIndex, guestIndexFromId } from './matchRoles.js';
import { getMemberCapacity, uniqueIds } from './selection.js';
import type { MatchMode, Role } from './types.js';

/**
 * Formazione iniziale impostabile dal creatore mentre crea la partita.
 * È solo stato locale finché non pubblica: alla creazione diventa
 * attendance.in / selectedPlayerIds / guestCount e gli override slot.
 */
export interface InitialMatchSetup {
  /** Presenti/convocati scelti, nell'ordine di selezione (creatore primo). */
  attendanceIn: string[];
  guestCount: number;
  slotOverrides: Record<string, string>;
  guestSlotOverrides: Record<string, string>;
  roleOverrides: Record<string, Role>;
}

export interface InitialMatchSetupInput {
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
    const slot = getPitchSlot(input.mode, input.slotOverrides?.[playerId]);
    if (!selected.has(playerId) || !slot || occupiedSlots.has(slot.id)) continue;
    slotOverrides[playerId] = slot.id;
    roleOverrides[playerId] = slot.role;
    occupiedSlots.add(slot.id);
  }

  const guestSlotOverrides: Record<string, string> = {};
  for (let guestIndex = 1; guestIndex <= guestCount; guestIndex += 1) {
    const guestId = guestIdForIndex(guestIndex);
    const slot = getPitchSlot(input.mode, input.guestSlotOverrides?.[guestId]);
    if (!slot || occupiedSlots.has(slot.id)) continue;
    guestSlotOverrides[guestId] = slot.id;
    occupiedSlots.add(slot.id);
  }

  return { attendanceIn, guestCount, slotOverrides, guestSlotOverrides, roleOverrides };
}

export function toggleInitialAttendance(
  setup: InitialMatchSetup,
  input: Omit<InitialMatchSetupInput, 'attendanceIn' | 'guestCount' | 'slotOverrides' | 'guestSlotOverrides'>,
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
  input: Omit<InitialMatchSetupInput, 'attendanceIn' | 'guestCount' | 'slotOverrides' | 'guestSlotOverrides'>,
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
  input: Omit<InitialMatchSetupInput, 'attendanceIn' | 'guestCount' | 'slotOverrides' | 'guestSlotOverrides'>,
  playerId: string,
  slotId: string,
): InitialMatchSetup {
  const occupiedByOther =
    Object.entries(setup.slotOverrides).some(([id, occupied]) => id !== playerId && occupied === slotId) ||
    Object.values(setup.guestSlotOverrides).includes(slotId);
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
  input: Omit<InitialMatchSetupInput, 'attendanceIn' | 'guestCount' | 'slotOverrides' | 'guestSlotOverrides'>,
  guestId: string,
  slotId: string,
): InitialMatchSetup {
  const guestIndex = guestIndexFromId(guestId);
  const occupiedByOther =
    Object.values(setup.slotOverrides).includes(slotId) ||
    Object.entries(setup.guestSlotOverrides).some(([id, occupied]) => id !== guestId && occupied === slotId);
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
