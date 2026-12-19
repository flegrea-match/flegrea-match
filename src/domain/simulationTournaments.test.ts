import firestoreRules from '../../firestore.rules?raw';
import { describe, expect, it } from 'vitest';
import { PENALTY_ZONES, SIMULATION_SLOTS, type SimulatorPlayer } from './matchSimulator.js';
import type { PenaltyShootoutDecision, SimulationRoom } from './simulationRooms.js';
import { buildTournamentVictoryShareModel } from './shareTournament.js';
import {
  advanceSimulationTournament,
  createSimulationTournamentBracket,
  resolveInteractivePenaltyShootout,
  drawSimulationTournamentParticipants,
  isSimulationTournamentExpired,
  selectMySimulationTournament,
  simulationTournamentRoomId,
  syncSimulationTournamentRoom,
  tournamentChampionPath,
  withdrawFromSimulationTournament,
  type SimulationTournament,
} from './simulationTournaments.js';
import type { Player, Role } from './types.js';

const participants = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8'];
const roles: Role[] = ['POR', 'DIF', 'CEN', 'EST', 'ATT', 'POR', 'DIF', 'CEN', 'EST', 'ATT'];
const pool: SimulatorPlayer[] = roles.map((role, index) => ({
  id: `p${index + 1}`,
  name: `Pool ${index + 1}`,
  role,
  favoriteRoles: [role],
  isFixedGoalkeeper: role === 'POR',
  overall: 70 + index,
  provisional: false,
  stats: {},
}));

function tournament(patch: Partial<SimulationTournament> = {}): SimulationTournament {
  return {
    id: 'tournament-12345678',
    groupId: 'brotherhood',
    hostUid: 'u1',
    participantIds: participants,
    withdrawnIds: [],
    status: 'active',
    poolPlayerIds: pool.map((player) => player.id),
    poolPlayers: pool,
    matches: createSimulationTournamentBracket(participants, 12345),
    championUid: '',
    seed: 12345,
    createdAtMs: 1_000,
    updatedAtMs: 2_000,
    expiresAtMs: 9_999_999,
    ...patch,
  };
}

function roomFor(
  current: SimulationTournament,
  matchId: string,
  patch: Partial<SimulationRoom> = {},
): SimulationRoom {
  const match = current.matches.find((item) => item.id === matchId)!;
  return {
    id: simulationTournamentRoomId(current.id, matchId),
    groupId: 'brotherhood',
    hostUid: match.playerAUid,
    guestUid: match.playerBUid,
    participantIds: [match.playerAUid, match.playerBUid],
    status: 'finished',
    poolPlayerIds: current.poolPlayerIds,
    poolPlayers: current.poolPlayers,
    hostReady: true,
    guestReady: true,
    turnUid: '',
    picks: [],
    seed: 777,
    runId: `room-${current.id}-${matchId}`,
    round: 1,
    scoreBianchi: 2,
    scoreNeri: 1,
    winnerUid: match.playerAUid,
    resultId: `room_${current.id}_${matchId}_1`,
    abandonedBy: '',
    hostRematchReady: false,
    guestRematchReady: false,
    tournamentId: current.id,
    tournamentMatchId: matchId,
    ...patch,
  };
}

function playMatch(
  current: SimulationTournament,
  matchId: string,
  winnerSide: 'A' | 'B' = 'A',
): SimulationTournament {
  const match = current.matches.find((item) => item.id === matchId)!;
  return advanceSimulationTournament(current, matchId, {
    winnerUid: winnerSide === 'A' ? match.playerAUid : match.playerBUid,
    scoreA: winnerSide === 'A' ? 3 : 1,
    scoreB: winnerSide === 'B' ? 2 : 0,
    resultId: `result-${matchId}`,
    finishedAtMs: 5_000,
  });
}

describe('torneo online da 8', () => {
  it('sorteggio deterministico e tabellone quarti/semifinali/finale', () => {
    const first = drawSimulationTournamentParticipants(participants, 12345);
    expect(first).toEqual(drawSimulationTournamentParticipants(participants, 12345));
    expect(new Set(first).size).toBe(8);
    const bracket = createSimulationTournamentBracket(participants, 12345);
    expect(bracket.map((match) => match.id)).toEqual([
      'qf1', 'qf2', 'qf3', 'qf4', 'sf1', 'sf2', 'final',
    ]);
    expect(bracket.slice(0, 4).every((match) => match.playerAUid && match.playerBUid)).toBe(true);
    expect(bracket.slice(4).every((match) => !match.playerAUid && !match.playerBUid)).toBe(true);
    expect(() => createSimulationTournamentBracket(participants.slice(0, 7), 1)).toThrow(/8/);
  });

  it('vincitore avanza automaticamente fino a campione, idempotente', () => {
    let current = tournament();
    current = playMatch(current, 'qf1');
    const qf1Winner = current.matches[0].winnerUid;
    expect(current.matches.find((match) => match.id === 'sf1')?.playerAUid).toBe(qf1Winner);
    const repeated = playMatch(current, 'qf1', 'B');
    expect(repeated.matches[0].winnerUid).toBe(qf1Winner);

    current = playMatch(current, 'qf2', 'B');
    current = playMatch(current, 'qf3');
    current = playMatch(current, 'qf4', 'B');
    expect(current.matches.find((match) => match.id === 'sf1')?.status).toBe('ready');
    expect(current.matches.find((match) => match.id === 'sf2')?.status).toBe('ready');
    current = playMatch(current, 'sf1');
    current = playMatch(current, 'sf2', 'B');
    current = playMatch(current, 'final');
    expect(current.status).toBe('finished');
    expect(current.championUid).toBe(current.matches.at(-1)?.winnerUid);
    expect(tournamentChampionPath(current)).toHaveLength(3);
  });

  it('pareggio torneo aspetta rigori interattivi, poi avanza con punteggio rigori', () => {
    const current = tournament();
    const match = current.matches[0];
    const pending = syncSimulationTournamentRoom(
      current,
      roomFor(current, 'qf1', { scoreBianchi: 1, scoreNeri: 1, winnerUid: '' }),
      6_000,
    );
    expect(pending.matches[0].winnerUid).toBe('');
    expect(pending.matches[0].status).toBe('live');
    const synced = syncSimulationTournamentRoom(
      current,
      roomFor(current, 'qf1', {
        scoreBianchi: 1,
        scoreNeri: 1,
        winnerUid: '',
        penaltyShootoutWinnerUid: match.playerAUid,
        penaltyScoreBianchi: 4,
        penaltyScoreNeri: 3,
      }),
      6_000,
    );
    expect(synced.matches[0].winnerUid).toBe(match.playerAUid);
    expect(synced.matches[0].penaltyA).toBe(4);
    expect(synced.matches[0].penaltyB).toBe(3);
  });

  it('rigori spareggio: tiratore e portiere scelgono insieme, cambia tiratore e determinismo', () => {
    const picks = [
      ...SIMULATION_SLOTS.map((slot, index) => ({ uid: 'u1', side: 'bianchi' as const, slot, playerId: `p${index + 1}`, auto: false })),
      ...SIMULATION_SLOTS.map((slot, index) => ({ uid: 'u2', side: 'neri' as const, slot, playerId: `p${index + 6}`, auto: false })),
    ];
    const decisions: PenaltyShootoutDecision[] = [];
    let state = resolveInteractivePenaltyShootout({
      seed: 777, hostUid: 'u1', guestUid: 'u2', picks, poolPlayers: pool, decisions,
    });
    expect(state.nextUid).toBe('u1');
    expect(state.nextShooterUid).toBe('u1');
    expect(state.nextKeeperUid).toBe('u2');
    expect(state.keeperPlayerId).toBe('p6');
    // Una sola delle due scelte non risolve il rigore.
    const pendingOnly = resolveInteractivePenaltyShootout({
      seed: 777,
      hostUid: 'u1',
      guestUid: 'u2',
      picks,
      poolPlayers: pool,
      decisions: [{
        index: 0, uid: 'u1', side: 'bianchi', choiceId: 'penalty-bottom-left',
        role: 'shooter', playerId: 'p4', decidedAtMs: 1000,
      }],
    });
    expect(pendingOnly.kicks).toHaveLength(0);
    expect(pendingOnly.pendingShooterDecision?.choiceId).toBe('penalty-bottom-left');
    expect(pendingOnly.nextKeeperUid).toBe('u2');
    for (let index = 0; index < 40 && !state.decided; index += 1) {
      if (!state.nextSide) break;
      decisions.push(
        {
          index: state.nextIndex,
          uid: state.nextShooterUid,
          side: state.nextSide,
          choiceId: PENALTY_ZONES[index % PENALTY_ZONES.length],
          role: 'shooter',
          playerId: index === 0 ? 'p4' : state.defaultShooterPlayerId,
          auto: index > 8,
          decidedAtMs: 1000 + index * 2,
        },
        {
          index: state.nextIndex,
          uid: state.nextKeeperUid,
          side: state.nextSide,
          choiceId: PENALTY_ZONES[(index + 2) % PENALTY_ZONES.length],
          role: 'keeper',
          playerId: state.keeperPlayerId,
          auto: index > 8,
          decidedAtMs: 1001 + index * 2,
        },
      );
      state = resolveInteractivePenaltyShootout({
        seed: 777, hostUid: 'u1', guestUid: 'u2', picks, poolPlayers: pool, decisions,
      });
    }
    expect(state.decided).toBe(true);
    expect(state.kicks[0].shooterPlayerId).toBe('p4');
    expect(state.kicks[0].keeperUid).toBe('u2');
    expect(state.kicks[0].diveZone).toBe(PENALTY_ZONES[2]);
    expect(state.kicks.map((kick) => kick.side)).toEqual(
      state.kicks.map((_, index) => index % 2 === 0 ? 'bianchi' : 'neri'),
    );
    expect(resolveInteractivePenaltyShootout({
      seed: 777, hostUid: 'u1', guestUid: 'u2', picks, poolPlayers: pool, decisions,
    })).toEqual(state);
    expect(firestoreRules).toContain('interactiveDecisions');
    expect(firestoreRules).toContain('penaltyShootoutDecisions');
  });

  it('abbandono stanza e ritiro fanno passare avversario senza bloccare', () => {
    const current = tournament();
    const abandoned = syncSimulationTournamentRoom(
      current,
      roomFor(current, 'qf1', {
        status: 'abandoned',
        scoreBianchi: 0,
        scoreNeri: 0,
        winnerUid: current.matches[0].playerBUid,
        abandonedBy: current.matches[0].playerAUid,
        resultId: '',
      }),
    );
    expect(abandoned.matches[0].status).toBe('forfeit');
    expect(abandoned.matches.find((match) => match.id === 'sf1')?.playerAUid).toBe(
      current.matches[0].playerBUid,
    );

    const withdrawnUid = current.matches[1].playerAUid;
    const withdrawn = withdrawFromSimulationTournament(current, withdrawnUid);
    expect(withdrawn.withdrawnIds).toContain(withdrawnUid);
    expect(withdrawn.matches[1].winnerUid).toBe(current.matches[1].playerBUid);
    expect(withdrawn.matches[1].forfeitedBy).toBe(withdrawnUid);
  });

  it('ritiro prima di conoscere avversario scatta a tabellone completo', () => {
    let current = tournament();
    current = playMatch(current, 'qf1');
    const sf1 = current.matches.find((match) => match.id === 'sf1')!;
    current = withdrawFromSimulationTournament(current, sf1.playerAUid);
    expect(current.matches.find((match) => match.id === 'sf1')?.winnerUid).toBe('');
    current = playMatch(current, 'qf2');
    const decidedSf1 = current.matches.find((match) => match.id === 'sf1')!;
    expect(decidedSf1.winnerUid).toBe(current.matches[1].winnerUid);
    expect(decidedSf1.forfeitedBy).toBe(sf1.playerAUid);
    expect(current.matches.find((match) => match.id === 'final')?.playerAUid).toBe(
      decidedSf1.winnerUid,
    );
  });

  it('scadenza e selezione torneo attivo/storico', () => {
    const lobby = tournament({ status: 'lobby', matches: [], expiresAtMs: 100 });
    expect(isSimulationTournamentExpired(lobby, 101)).toBe(true);
    const finished = tournament({
      status: 'finished',
      championUid: 'u1',
      updatedAtMs: 3_000,
    });
    expect(selectMySimulationTournament([finished, lobby], 'u1')?.id).toBe(lobby.id);
    expect(selectMySimulationTournament([finished], 'u1')?.status).toBe('finished');
  });

  it('foto vittoria contiene tabellone completo, non solo percorso campione', () => {
    let current = tournament();
    for (const matchId of ['qf1', 'qf2', 'qf3', 'qf4', 'sf1', 'sf2', 'final']) {
      current = playMatch(current, matchId);
    }
    const players = participants.map((uid, index) => ({
      id: uid,
      uid,
      name: `Giocatore ${index + 1}`,
      nick: `Giocatore ${index + 1}`,
      email: '',
      groupId: 'brotherhood',
      jerseyNumber: index + 1,
      favoriteRoles: ['CEN'],
      role: 'CEN',
      avatarUrl: uid === current.championUid ? '/avatars/messi.webp' : '',
      avatarGradient: 'from-amber-400 to-orange-600',
      color: 'from-amber-400 to-orange-600',
      isProfileCompleted: true,
      history: [],
    })) as Player[];
    const model = buildTournamentVictoryShareModel(current, players);
    expect(model?.width).toBe(1080);
    expect(model?.height).toBe(1350);
    expect(model?.quarterFinals).toHaveLength(4);
    expect(model?.semiFinals).toHaveLength(2);
    expect(model?.final?.stage).toBe('final');
    expect(model?.championName).toContain('Giocatore');
    expect(model?.quarterFinals.every((match) => match.playerAName && match.playerBName)).toBe(true);
    expect(model?.fileName).toMatch(/\.png$/);
  });

  it('regole tornei/puntatori e stanza torneo presenti', () => {
    expect(firestoreRules).toContain('match /simulationTournaments/{tournamentId}');
    expect(firestoreRules).toContain('match /simulationTournamentMembers/{uid}');
    expect(firestoreRules).toContain("'lobby>active'");
    expect(firestoreRules).toContain("'active>finished'");
    expect(firestoreRules).toContain("'ready>abandoned'");
    expect(firestoreRules).toContain("'expired>ready'");
    expect(firestoreRules).toContain("roomId == 'tournament-'");
    expect(firestoreRules).toContain("'qf1', 'qf2', 'qf3', 'qf4', 'sf1', 'sf2', 'final'");
  });
});
