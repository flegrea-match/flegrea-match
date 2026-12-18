import firestoreRules from '../../firestore.rules?raw';
import { describe, expect, it } from 'vitest';
import type { SimulatorPlayer } from './matchSimulator.js';
import {
  bestAutoPick,
  canClaimDisconnectedOpponent,
  dismissedSimulationRoomKeysForReturn,
  expectedTurnUid,
  isSimulationRoomExpired,
  latestFinishedSimulationRoom,
  nextSlotForSide,
  onlineSimulationMinute,
  selectMySimulationRoom,
  simulationRoomResultId,
  simulationRoomRunId,
  simulationRoomSeed,
  validateSimulationRoomPicks,
  type SimulationRoom,
} from './simulationRooms.js';
import type { Role } from './types.js';

function player(id: string, role: Role, overall = 72): SimulatorPlayer {
  return {
    id,
    name: id,
    role,
    favoriteRoles: [role],
    isFixedGoalkeeper: role === 'POR',
    overall,
    provisional: false,
    stats: {},
  };
}

const roles: Role[] = ['POR', 'DIF', 'CEN', 'EST', 'ATT', 'POR', 'DIF', 'CEN', 'EST', 'ATT'];
const pool = roles.map((role, index) => player(`p${index + 1}`, role, 65 + index));

function room(patch: Partial<SimulationRoom> = {}): SimulationRoom {
  return {
    id: 'room-12345678',
    groupId: 'brotherhood',
    hostUid: 'host',
    guestUid: 'guest',
    participantIds: ['host', 'guest'],
    status: 'draft',
    poolPlayerIds: pool.map((entry) => entry.id),
    poolPlayers: pool,
    hostReady: true,
    guestReady: true,
    turnUid: 'host',
    picks: [],
    seed: simulationRoomSeed('room-12345678', 1),
    runId: simulationRoomRunId('room-12345678', 1),
    round: 1,
    scoreBianchi: 0,
    scoreNeri: 0,
    winnerUid: '',
    resultId: '',
    abandonedBy: '',
    hostRematchReady: false,
    guestRematchReady: false,
    tournamentId: '',
    tournamentMatchId: '',
    ...patch,
  };
}

describe('stanze online simulatore', () => {
  it('alterna i turni, assegna slot in ordine e alterna il primo pick in rivincita', () => {
    const first = room();
    expect(expectedTurnUid(first)).toBe('host');
    expect(nextSlotForSide(first.picks, 'bianchi')).toBe('POR');
    const afterHost = room({
      picks: [{ uid: 'host', side: 'bianchi', slot: 'POR', playerId: 'p1', auto: false }],
    });
    expect(expectedTurnUid(afterHost)).toBe('guest');
    expect(nextSlotForSide(afterHost.picks, 'neri')).toBe('POR');
    expect(expectedTurnUid(room({ round: 2 }))).toBe('guest');
    expect(validateSimulationRoomPicks(afterHost)).toBe(true);
  });

  it('rifiuta doppioni, slot fuori ordine e turno sbagliato', () => {
    expect(
      validateSimulationRoomPicks(
        room({
          picks: [
            { uid: 'host', side: 'bianchi', slot: 'POR', playerId: 'p1', auto: false },
            { uid: 'guest', side: 'neri', slot: 'POR', playerId: 'p1', auto: false },
          ],
        }),
      ),
    ).toBe(false);
    expect(
      validateSimulationRoomPicks(
        room({ picks: [{ uid: 'guest', side: 'neri', slot: 'POR', playerId: 'p6', auto: false }] }),
      ),
    ).toBe(false);
    expect(
      validateSimulationRoomPicks(
        room({ picks: [{ uid: 'host', side: 'bianchi', slot: 'ATT', playerId: 'p5', auto: false }] }),
      ),
    ).toBe(false);
  });

  it('auto-pick sceglie intesa ruolo prima dell’overall e salta i già scelti', () => {
    const custom = [
      player('keeper', 'POR', 60),
      player('star', 'ATT', 99),
      player('defender', 'DIF', 90),
    ];
    expect(bestAutoPick(custom, [], 'POR')?.id).toBe('keeper');
    expect(
      bestAutoPick(
        custom,
        [{ uid: 'host', side: 'bianchi', slot: 'POR', playerId: 'keeper', auto: true }],
        'DIF',
      )?.id,
    ).toBe('defender');
  });

  it('seed/run/result deterministici e minuto sincronizzato da startAt', () => {
    expect(simulationRoomSeed('room-12345678', 1)).toBe(simulationRoomSeed('room-12345678', 1));
    expect(simulationRoomSeed('room-12345678', 2)).not.toBe(simulationRoomSeed('room-12345678', 1));
    expect(simulationRoomRunId('room-12345678', 2)).toBe('room-room-12345678-2');
    expect(simulationRoomResultId('room-12345678', 2)).toBe('room_room-12345678_2');
    expect(onlineSimulationMinute(10_000, 9_000)).toBe(0);
    expect(onlineSimulationMinute(10_000, 83_800)).toBe(45);
    expect(onlineSimulationMinute(10_000, 157_600)).toBe(90);
  });

  it('scadenza solo open/ready e claim disconnessione dopo due minuti', () => {
    expect(isSimulationRoomExpired(room({ status: 'open', expiresAtMs: 100 }), 101)).toBe(true);
    expect(isSimulationRoomExpired(room({ status: 'draft', expiresAtMs: 100 }), 101)).toBe(false);
    const live = room({ status: 'live', guestLastSeenAtMs: 1_000 });
    expect(canClaimDisconnectedOpponent(live, 'host', 120_999)).toBe(false);
    expect(canClaimDisconnectedOpponent(live, 'host', 121_000)).toBe(true);
    const endedLive = room({ status: 'live', guestLastSeenAtMs: 1_000, startAtMs: 10_000 });
    expect(canClaimDisconnectedOpponent(endedLive, 'host', 200_000)).toBe(false);
  });

  it('dopo riepilogo torna alle stanze senza far riemergere vecchie chiuse', () => {
    const now = 1_000_000;
    const oldCancelled = room({
      id: 'old-cancelled',
      status: 'cancelled',
      updatedAtMs: now - 60_000,
    });
    const finished = room({
      id: 'finished-room',
      status: 'finished',
      scoreBianchi: 1,
      scoreNeri: 1,
      resultId: 'room_finished-room_1',
      updatedAtMs: now - 10_000,
    });
    expect(selectMySimulationRoom([oldCancelled, finished], 'guest', new Set(), now)?.id).toBe(
      'finished-room',
    );
    const dismissed = new Set(dismissedSimulationRoomKeysForReturn([oldCancelled, finished], 'guest', finished));
    expect(selectMySimulationRoom([oldCancelled, finished], 'guest', dismissed, now)).toBeNull();
    expect(latestFinishedSimulationRoom([oldCancelled, finished], 'guest', now)?.id).toBe('finished-room');
    expect(
      selectMySimulationRoom(
        [finished],
        'guest',
        new Set(),
        now + 31 * 60 * 1000,
      ),
    ).toBeNull();
  });

  it('regole stanze/puntatori presenti e transizioni chiuse', () => {
    expect(firestoreRules).toContain('match /simulationRooms/{roomId}');
    expect(firestoreRules).toContain('match /simulationRoomMembers/{uid}');
    expect(firestoreRules).toContain("'draft>live'");
    expect(firestoreRules).toContain("'live>finished'");
    expect(firestoreRules).toContain("'finished>draft'");
    expect(firestoreRules).not.toContain("'finished>cancelled'");
    expect(firestoreRules).not.toContain("'live>cancelled'");
    expect(firestoreRules).toContain('data.poolPlayers == old.poolPlayers');
    expect(firestoreRules).toContain("resultId == 'room_' + data.roomId");
  });
});
