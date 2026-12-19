import {
  INTERACTIVE_TOTAL_MS,
  SIMULATION_SLOTS,
  interactivePlaybackState,
  roleChemistry,
  type DraftPick,
  type InteractiveChoiceId,
  type InteractiveDecision,
  type InteractiveMoment,
  type SimulationSide,
  type SimulationSlot,
  type SimulatorPlayer,
} from './matchSimulator.js';

/**
 * Stanze online del Simulatore draft (Beta 1.1).
 * Logica pura: Firestore/transazioni stanno nel repository, qui
 * decidiamo turni, slot, scadenza, presenza e scelta automatica.
 */

export const SIMULATION_ROOM_TTL_MS = 10 * 60 * 1000;
export const SIMULATION_PICK_MS = 30 * 1000;
export const SIMULATION_ONLINE_DURATION_MS = INTERACTIVE_TOTAL_MS;
export const SIMULATION_PENALTY_SHOOTOUT_CHOICE_MS = 30 * 1000;
export const SIMULATION_ONLINE_START_DELAY_MS = 3 * 1000;
export const SIMULATION_PRESENCE_ONLINE_MS = 45 * 1000;
export const SIMULATION_DISCONNECT_CLAIM_MS = 2 * 60 * 1000;

export type SimulationRoomStatus =
  | 'open'
  | 'ready'
  | 'draft'
  | 'live'
  | 'finished'
  | 'cancelled'
  | 'expired'
  | 'abandoned';

export interface PenaltyShootoutDecision {
  index: number;
  uid: string;
  side: SimulationSide;
  choiceId: InteractiveChoiceId;
  /** Assente nelle decisioni legacy: vale come scelta del tiratore. */
  role?: 'shooter' | 'keeper';
  /** Tiratore scelto oppure portiere che si butta, secondo role. */
  playerId: string;
  auto?: boolean;
  decidedAtMs?: number;
}

export interface SimulationRoomPick {
  uid: string;
  side: SimulationSide;
  slot: SimulationSlot;
  playerId: string;
  auto: boolean;
}

export interface SimulationRoom {
  id: string;
  groupId: string;
  hostUid: string;
  /** Stringa vuota finché nessuno è entrato nella stanza aperta. */
  guestUid: string;
  participantIds: string[];
  status: SimulationRoomStatus;
  poolPlayerIds: string[];
  /** Snapshot carte al momento della creazione: stessa partita per entrambi. */
  poolPlayers: SimulatorPlayer[];
  hostReady: boolean;
  guestReady: boolean;
  turnUid: string;
  picks: SimulationRoomPick[];
  /** Scelte momenti chiave sincronizzate; assenti nelle stanze legacy. */
  interactiveDecisions?: InteractiveDecision[];
  /** Rigori spareggio torneo dopo pareggio; assenti nelle stanze legacy. */
  penaltyShootoutDecisions?: PenaltyShootoutDecision[];
  penaltyShootoutWinnerUid?: string;
  penaltyScoreBianchi?: number;
  penaltyScoreNeri?: number;
  seed: number;
  runId: string;
  round: number;
  scoreBianchi: number;
  scoreNeri: number;
  winnerUid: string;
  resultId: string;
  abandonedBy: string;
  hostRematchReady: boolean;
  guestRematchReady: boolean;
  /** Vuoti nelle sfide normali; collegano la stanza al torneo da 8. */
  tournamentId: string;
  tournamentMatchId: string;
  createdAtMs?: number;
  updatedAtMs?: number;
  expiresAtMs?: number;
  turnDeadlineAtMs?: number;
  startAtMs?: number;
  hostLastSeenAtMs?: number;
  guestLastSeenAtMs?: number;
}

export function isActiveSimulationRoomStatus(status: SimulationRoomStatus): boolean {
  return status === 'open' || status === 'ready' || status === 'draft' || status === 'live';
}

export function isActiveSimulationRoom(room: SimulationRoom): boolean {
  return isActiveSimulationRoomStatus(room.status);
}

export function simulationRoomSide(room: Pick<SimulationRoom, 'hostUid' | 'guestUid'>, uid: string): SimulationSide | null {
  if (uid === room.hostUid) return 'bianchi';
  if (uid && uid === room.guestUid) return 'neri';
  return null;
}

export function simulationRoomOpponentUid(
  room: Pick<SimulationRoom, 'hostUid' | 'guestUid'>,
  uid: string,
): string {
  if (uid === room.hostUid) return room.guestUid;
  if (uid === room.guestUid) return room.hostUid;
  return '';
}

export function picksForSide(
  picks: readonly SimulationRoomPick[],
  side: SimulationSide,
): DraftPick[] {
  return picks
    .filter((pick) => pick.side === side)
    .map((pick) => ({ slot: pick.slot, playerId: pick.playerId }));
}

export function nextSlotForSide(
  picks: readonly SimulationRoomPick[],
  side: SimulationSide,
): SimulationSlot | null {
  const used = new Set(picks.filter((pick) => pick.side === side).map((pick) => pick.slot));
  return SIMULATION_SLOTS.find((slot) => !used.has(slot)) ?? null;
}

/** Primo a scegliere alternato a ogni rivincita: round dispari host. */
export function firstPickerUid(room: Pick<SimulationRoom, 'hostUid' | 'guestUid' | 'round'>): string {
  return room.round % 2 === 1 ? room.hostUid : room.guestUid;
}

export function expectedTurnUid(
  room: Pick<SimulationRoom, 'hostUid' | 'guestUid' | 'round' | 'picks'>,
): string {
  if (!room.guestUid || room.picks.length >= 10) return '';
  const first = firstPickerUid(room);
  const second = first === room.hostUid ? room.guestUid : room.hostUid;
  return room.picks.length % 2 === 0 ? first : second;
}

export function validateSimulationRoomPicks(room: SimulationRoom): boolean {
  if (room.picks.length > 10) return false;
  const poolIds = new Set(room.poolPlayerIds);
  if (poolIds.size !== 10) return false;
  const picked = new Set<string>();
  const slots = new Set<string>();
  for (let index = 0; index < room.picks.length; index += 1) {
    const pick = room.picks[index];
    const side = simulationRoomSide(room, pick.uid);
    if (!side || side !== pick.side) return false;
    if (!poolIds.has(pick.playerId) || picked.has(pick.playerId)) return false;
    const slotKey = `${pick.side}:${pick.slot}`;
    if (slots.has(slotKey)) return false;
    // Lo slot deve essere il prossimo libero di quella squadra e il
    // turno deve alternarsi senza salti.
    const previous = room.picks.slice(0, index);
    if (nextSlotForSide(previous, pick.side) !== pick.slot) return false;
    if (expectedTurnUid({ ...room, picks: previous }) !== pick.uid) return false;
    picked.add(pick.playerId);
    slots.add(slotKey);
  }
  return true;
}

/** Scelta automatica a tempo scaduto: intesa ruolo prima, poi overall. */
export function bestAutoPick(
  poolPlayers: readonly SimulatorPlayer[],
  picks: readonly SimulationRoomPick[],
  slot: SimulationSlot,
): SimulatorPlayer | null {
  const picked = new Set(picks.map((pick) => pick.playerId));
  return (
    poolPlayers
      .filter((player) => !picked.has(player.id))
      .sort(
        (a, b) =>
          roleChemistry(b, slot) * 100 + b.overall - (roleChemistry(a, slot) * 100 + a.overall) ||
          a.name.localeCompare(b.name, 'it'),
      )[0] ?? null
  );
}

/** Seed deterministico da stanza+round: nessuno sceglie il risultato. */
export function simulationRoomSeed(roomId: string, round: number): number {
  let hash = 2166136261;
  const input = `${roomId}:${round}`;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2147483647 || 1;
}

export function simulationRoomRunId(roomId: string, round: number): string {
  return `room-${roomId}-${round}`;
}

export function simulationRoomResultId(roomId: string, round: number): string {
  return `room_${roomId}_${round}`;
}

/** Minuto sincronizzato: si ferma nei momenti chiave interattivi. */
export function onlineSimulationMinute(
  startAtMs: number | undefined,
  nowMs: number,
  moments: readonly InteractiveMoment[] = [],
  decisions: readonly InteractiveDecision[] = [],
): number {
  if (!startAtMs) return 0;
  const elapsed = nowMs - startAtMs;
  if (elapsed <= 0) return 0;
  if (!moments.length) {
    return Math.min(90, (elapsed / SIMULATION_ONLINE_DURATION_MS) * 90);
  }
  return interactivePlaybackState({
    moments,
    elapsedMs: elapsed,
    resolvedAtOffsetByMomentId: Object.fromEntries(
      decisions.map((decision) => [
        decision.momentId,
        decision.decidedAtMs === undefined ? undefined : decision.decidedAtMs - startAtMs,
      ]),
    ),
  }).minute;
}

export function onlineInteractivePlayback(
  room: Pick<SimulationRoom, 'startAtMs' | 'interactiveDecisions'>,
  moments: readonly InteractiveMoment[],
  nowMs: number,
) {
  const startAtMs = room.startAtMs ?? nowMs;
  return interactivePlaybackState({
    moments,
    elapsedMs: Math.max(0, nowMs - startAtMs),
    resolvedAtOffsetByMomentId: Object.fromEntries(
      (room.interactiveDecisions ?? []).map((decision) => [
        decision.momentId,
        decision.decidedAtMs === undefined ? undefined : decision.decidedAtMs - startAtMs,
      ]),
    ),
  });
}

export function isSimulationRoomExpired(room: SimulationRoom, nowMs: number): boolean {
  return (
    (room.status === 'open' || room.status === 'ready') &&
    Boolean(room.expiresAtMs && room.expiresAtMs <= nowMs)
  );
}

export function isSimulationParticipantOnline(
  lastSeenAtMs: number | undefined,
  nowMs: number,
): boolean {
  return Boolean(lastSeenAtMs && nowMs - lastSeenAtMs <= SIMULATION_PRESENCE_ONLINE_MS);
}

export function canClaimDisconnectedOpponent(
  room: SimulationRoom,
  uid: string,
  nowMs: number,
): boolean {
  if (room.status !== 'draft' && room.status !== 'live') return false;
  // A partita simulata finita si finalizza: mai chiuderla per abbandono.
  if (room.status === 'live' && room.startAtMs && nowMs >= room.startAtMs + SIMULATION_ONLINE_DURATION_MS) return false;
  const opponent = simulationRoomOpponentUid(room, uid);
  if (!opponent) return false;
  const lastSeen = opponent === room.hostUid ? room.hostLastSeenAtMs : room.guestLastSeenAtMs;
  return Boolean(lastSeen && nowMs - lastSeen >= SIMULATION_DISCONNECT_CLAIM_MS);
}

export const SIMULATION_TERMINAL_ROOM_VISIBLE_MS = 30 * 60 * 1000;

export function simulationRoomTerminalKey(
  room: Pick<SimulationRoom, 'id' | 'round' | 'status'>,
): string {
  return `${room.id}:${room.round}:${room.status}`;
}

function roomUpdatedAtMs(room: SimulationRoom): number {
  return room.updatedAtMs ?? room.createdAtMs ?? 0;
}

/**
 * Stanza da mostrare all'utente: prima quella attiva, poi solo la
 * terminale più recente non archiviata. Una vecchia stanza chiusa
 * non deve riemergere dopo il riepilogo di una sfida finita.
 */
export function selectMySimulationRoom(
  rooms: readonly SimulationRoom[],
  uid: string,
  dismissedTerminalKeys: ReadonlySet<string>,
  nowMs: number,
): SimulationRoom | null {
  if (!uid) return null;
  const mine = rooms
    .filter((room) => room.participantIds.includes(uid))
    .sort((a, b) => roomUpdatedAtMs(b) - roomUpdatedAtMs(a));
  return (
    mine.find((room) => isActiveSimulationRoom(room)) ??
    mine.find(
      (room) =>
        !isActiveSimulationRoom(room) &&
        !dismissedTerminalKeys.has(simulationRoomTerminalKey(room)) &&
        roomUpdatedAtMs(room) > nowMs - SIMULATION_TERMINAL_ROOM_VISIBLE_MS,
    ) ??
    null
  );
}

/** Archivia la terminale corrente e tutte le più vecchie già superate. */
export function dismissedSimulationRoomKeysForReturn(
  rooms: readonly SimulationRoom[],
  uid: string,
  current: SimulationRoom,
): string[] {
  const currentUpdatedAt = roomUpdatedAtMs(current);
  return rooms
    .filter(
      (room) =>
        room.participantIds.includes(uid) &&
        !isActiveSimulationRoom(room) &&
        roomUpdatedAtMs(room) <= currentUpdatedAt,
    )
    .map(simulationRoomTerminalKey);
}

export function latestFinishedSimulationRoom(
  rooms: readonly SimulationRoom[],
  uid: string,
  nowMs: number,
): SimulationRoom | null {
  return (
    rooms
      .filter(
        (room) =>
          room.participantIds.includes(uid) &&
          room.status === 'finished' &&
          roomUpdatedAtMs(room) > nowMs - SIMULATION_TERMINAL_ROOM_VISIBLE_MS,
      )
      .sort((a, b) => roomUpdatedAtMs(b) - roomUpdatedAtMs(a))[0] ?? null
  );
}
