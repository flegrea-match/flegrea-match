import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock3,
  DoorOpen,
  Gamepad2,
  LogOut,
  Play,
  RotateCcw,
  Swords,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { StarRating } from '../../components/ui/StarRating';
import {
  INTERACTIVE_CHOICE_MS,
  SLOT_LABEL,
  assessTeam,
  chemistryLabel,
  planInteractiveMoments,
  roleChemistry,
  simulateMatch,
  simulatorKeeperForPicks,
  simulatorStatValue,
  type InteractiveChoiceId,
  type SimulatorPlayer,
} from '../../domain/matchSimulator';
import {
  canClaimDisconnectedOpponent,
  dismissedSimulationRoomKeysForReturn,
  expectedTurnUid,
  isSimulationParticipantOnline,
  isSimulationRoomExpired,
  latestFinishedSimulationRoom,
  nextSlotForSide,
  onlineInteractivePlayback,
  picksForSide,
  selectMySimulationRoom,
  simulationRoomOpponentUid,
  simulationRoomSide,
  simulationRoomTerminalKey,
  type SimulationRoom,
} from '../../domain/simulationRooms';
import {
  buildStoredSimulationResult,
  computeSimulationHeadToHead,
} from '../../domain/simulationStats';
import { deterministicPenaltyShootout, resolveInteractivePenaltyShootout } from '../../domain/simulationTournaments';
import { formatFantavoto } from '../../domain/fantavoto';
import { voteBadgeClass } from '../../domain/voteColor';
import type { Player } from '../../domain/types';
import { InteractiveMomentCard, PenaltyGoal, SimulationDecisionModal, SimulationEventCard, TeamColumn } from './SimulatorShared';

function countdownLabel(targetMs: number | undefined, nowMs: number): string {
  if (!targetMs) return '';
  const seconds = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes ? `${minutes}:${String(rest).padStart(2, '0')}` : `${rest}s`;
}

function pseudoSource(player: SimulatorPlayer): Player {
  return {
    id: player.id,
    uid: player.id,
    name: player.name,
    nick: player.name,
    email: '',
    groupId: 'brotherhood',
    jerseyNumber: 0,
    favoriteRoles: player.favoriteRoles,
    role: player.role,
    avatarUrl: '',
    avatarGradient: 'from-emerald-400 to-cyan-500',
    color: 'from-emerald-400 to-cyan-500',
    isProfileCompleted: true,
    history: [],
  };
}

export function OnlineMatchSimulator({
  poolPlayers,
  sourceById,
  tournamentRoomId,
  onReturnToTournament,
}: {
  poolPlayers: SimulatorPlayer[];
  sourceById: Map<string, Player>;
  /** Se presente, mostra solo questa sfida torneo e torna al tabellone. */
  tournamentRoomId?: string;
  onReturnToTournament?: () => void;
}) {
  const {
    authUser,
    friends,
    simulationRooms,
    simulationTournaments,
    simulationResults,
    handleCreateSimulationRoom,
    handleJoinSimulationRoom,
    handleSetSimulationRoomReady,
    handlePickSimulationRoomPlayer,
    handleAutoPickSimulationRoomPlayer,
    handleLeaveSimulationRoom,
    handleExpireSimulationRoom,
    handleClaimDisconnectedSimulationRoom,
    handleFinalizeSimulationRoom,
    handleSubmitSimulationRoomDecision,
    handleSubmitPenaltyShootoutDecision,
    handleRequestSimulationRoomRematch,
  } = useBrotherhood();
  const uid = authUser?.uid ?? '';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dismissedState, setDismissedState] = useState<{ uid: string; keys: Set<string> }>({
    uid: '',
    keys: new Set(),
  });
  const [summaryRoomKey, setSummaryRoomKey] = useState<string | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const expireAttempted = useRef(new Set<string>());
  const autoPickAttempted = useRef(new Set<string>());
  const finalizeAttempted = useRef(new Set<string>());
  const autoDecisionAttempted = useRef(new Set<string>());
  const autoShootoutAttempted = useRef(new Set<string>());
  const [shootoutSelection, setShootoutSelection] = useState<{ index: number; playerId: string } | null>(null);
  const [showShootoutPicker, setShowShootoutPicker] = useState(false);
  const feedRef = useRef<HTMLDivElement | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());

  const storedDismissedTerminalKeys = useMemo(() => {
    if (!uid) return new Set<string>();
    try {
      const raw = window.localStorage.getItem(`flegrea-simulation-dismissed:${uid}`);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return new Set(
        Array.isArray(parsed)
          ? parsed.filter((item): item is string => typeof item === 'string')
          : [],
      );
    } catch {
      return new Set<string>();
    }
  }, [uid]);
  const dismissedTerminalKeys =
    dismissedState.uid === uid ? dismissedState.keys : storedDismissedTerminalKeys;

  const persistDismissedTerminalKeys = (next: Set<string>) => {
    setDismissedState({ uid, keys: next });
    if (!uid) return;
    try {
      window.localStorage.setItem(
        `flegrea-simulation-dismissed:${uid}`,
        JSON.stringify([...next].slice(-50)),
      );
    } catch {
      // La dismissione in memoria basta per la sessione corrente.
    }
  };

  const archiveTerminalRoomAndReturn = (room: SimulationRoom) => {
    const next = new Set(dismissedTerminalKeys);
    dismissedSimulationRoomKeysForReturn(simulationRooms.filter((item) => !item.tournamentId), uid, room).forEach((key) => next.add(key));
    next.add(simulationRoomTerminalKey(room));
    persistDismissedTerminalKeys(next);
    setSummaryRoomKey(null);
  };

  const myRoom = useMemo(
    () =>
      tournamentRoomId
        ? simulationRooms.find(
            (room) => room.id === tournamentRoomId && room.participantIds.includes(uid),
          ) ?? null
        : selectMySimulationRoom(
            simulationRooms.filter((room) => !room.tournamentId),
            uid,
            dismissedTerminalKeys,
            nowMs,
          ),
    [dismissedTerminalKeys, nowMs, simulationRooms, tournamentRoomId, uid],
  );
  const lastFinishedRoom = useMemo(
    () => latestFinishedSimulationRoom(simulationRooms.filter((room) => !room.tournamentId), uid, nowMs),
    [nowMs, simulationRooms, uid],
  );

  const openRooms = useMemo(
    () =>
      simulationRooms.filter(
        (room) =>
          room.status === 'open' &&
          !room.guestUid &&
          room.hostUid !== uid &&
          !isSimulationRoomExpired(room, nowMs),
      ),
    [nowMs, simulationRooms, uid],
  );

  const friendById = useMemo(() => new Map(friends.map((player) => [player.id, player])), [friends]);
  const roomSourceById = useMemo(() => {
    const map = new Map(sourceById);
    myRoom?.poolPlayers.forEach((player) => {
      if (!map.has(player.id)) map.set(player.id, pseudoSource(player));
    });
    return map;
  }, [myRoom, sourceById]);
  const roomPlayersById = useMemo(
    () => new Map((myRoom?.poolPlayers ?? []).map((player) => [player.id, player])),
    [myRoom],
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), myRoom?.status === 'live' ? 200 : 500);
    return () => window.clearInterval(timer);
  }, [myRoom?.status]);

  useEffect(() => {
    simulationRooms
      .filter((room) => isSimulationRoomExpired(room, nowMs))
      .forEach((room) => {
        if (expireAttempted.current.has(room.id)) return;
        expireAttempted.current.add(room.id);
        void handleExpireSimulationRoom(room.id).catch(() => undefined);
      });
  }, [handleExpireSimulationRoom, nowMs, simulationRooms]);

  useEffect(() => {
    if (!myRoom || myRoom.status !== 'draft' || !myRoom.turnDeadlineAtMs) return;
    if (myRoom.turnDeadlineAtMs > nowMs) return;
    const key = `${myRoom.id}:${myRoom.round}:${myRoom.picks.length}:${myRoom.turnDeadlineAtMs}`;
    if (autoPickAttempted.current.has(key)) return;
    autoPickAttempted.current.add(key);
    void handleAutoPickSimulationRoomPlayer(myRoom.id).catch(() => undefined);
  }, [handleAutoPickSimulationRoomPlayer, myRoom, nowMs]);

  const interactiveMoments = useMemo(() => {
    if (!myRoom || myRoom.picks.length !== 10) return [];
    return planInteractiveMoments({
      bianchi: picksForSide(myRoom.picks, 'bianchi'),
      neri: picksForSide(myRoom.picks, 'neri'),
      players: myRoom.poolPlayers,
      seed: myRoom.seed,
    });
  }, [myRoom]);
  const playback = useMemo(
    () => myRoom ? onlineInteractivePlayback(myRoom, interactiveMoments, nowMs) : null,
    [interactiveMoments, myRoom, nowMs],
  );
  const liveResult = useMemo(() => {
    if (!myRoom || myRoom.picks.length !== 10) return null;
    return simulateMatch({
      bianchi: picksForSide(myRoom.picks, 'bianchi'),
      neri: picksForSide(myRoom.picks, 'neri'),
      players: myRoom.poolPlayers,
      seed: myRoom.seed,
      interactiveDecisions: myRoom.interactiveDecisions ?? [],
    });
  }, [myRoom]);

  const minute = myRoom?.status === 'finished' ? 90 : playback?.minute ?? 0;
  const decidedMomentIds = useMemo(
    () => new Set((myRoom?.interactiveDecisions ?? []).map((decision) => decision.momentId)),
    [myRoom?.interactiveDecisions],
  );
  const visibleEvents = liveResult?.events.filter(
    (event) => event.minute <= Math.floor(minute)
      && (!event.momentId || decidedMomentIds.has(event.momentId) || myRoom?.status === 'finished'),
  ) ?? [];
  const liveScore = visibleEvents.length
    ? visibleEvents[visibleEvents.length - 1].score
    : { bianchi: 0, neri: 0 };

  useEffect(() => {
    feedRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [visibleEvents.length]);

  useEffect(() => {
    if (!myRoom || myRoom.status !== 'live' || !playback || !myRoom.startAtMs) return;
    // A scadenza il momento può non essere più activeMoment: cerca la
    // prima finestra davvero scaduta e non decisa. Mai auto prima dei 30s.
    const elapsedMs = Math.max(0, nowMs - myRoom.startAtMs);
    const expiredWindow = playback.windows.find(
      (window) =>
        !decidedMomentIds.has(window.momentId) &&
        elapsedMs >= window.deadlineOffsetMs,
    );
    const moment = expiredWindow
      ? interactiveMoments.find((item) => item.id === expiredWindow.momentId)
      : undefined;
    if (!moment) return;
    const key = `${myRoom.id}:${myRoom.round}:${moment.id}`;
    if (autoDecisionAttempted.current.has(key)) return;
    autoDecisionAttempted.current.add(key);
    void handleSubmitSimulationRoomDecision(myRoom.id, {
      momentId: moment.id,
      choiceId: moment.choices[0].id,
      auto: true,
    }).catch(() => autoDecisionAttempted.current.delete(key));
  }, [decidedMomentIds, handleSubmitSimulationRoomDecision, interactiveMoments, myRoom, nowMs, playback]);

  useEffect(() => {
    if (!myRoom || myRoom.status !== 'live' || !liveResult || !playback?.finished) return;
    // Prima registra in sequenza eventuali timeout scaduti: la loro
    // registrazione sposta in avanti le finestre successive, che devono
    // nascere con timer intero e non essere saltate dalla finalizzazione.
    if (interactiveMoments.some((moment) => !decidedMomentIds.has(moment.id))) return;
    const key = `${myRoom.id}:${myRoom.round}`;
    if (finalizeAttempted.current.has(key)) return;
    finalizeAttempted.current.add(key);
    const payload = buildStoredSimulationResult({
      groupId: myRoom.groupId,
      creatorUid: myRoom.hostUid,
      runId: myRoom.runId,
      result: liveResult,
      mode: 'online',
      roomId: myRoom.id,
      hostUid: myRoom.hostUid,
      guestUid: myRoom.guestUid,
      round: myRoom.round,
    });
    void handleFinalizeSimulationRoom(myRoom.id, payload).catch((caught: unknown) => {
      finalizeAttempted.current.delete(key);
      setError(caught instanceof Error ? caught.message : 'Registrazione sfida non riuscita.');
    });
  }, [decidedMomentIds, handleFinalizeSimulationRoom, interactiveMoments, liveResult, myRoom, playback?.finished]);

  useEffect(() => {
    if (!myRoom?.tournamentId || myRoom.status !== 'finished' || myRoom.scoreBianchi !== myRoom.scoreNeri || myRoom.penaltyShootoutWinnerUid) return;
    const state = resolveInteractivePenaltyShootout({
      seed: myRoom.seed,
      hostUid: myRoom.hostUid,
      guestUid: myRoom.guestUid,
      picks: myRoom.picks,
      poolPlayers: myRoom.poolPlayers,
      decisions: myRoom.penaltyShootoutDecisions ?? [],
    });
    if (state.decided) return;
    const startedAt = state.currentKickStartedAtMs ?? myRoom.updatedAtMs ?? nowMs;
    if (nowMs < startedAt + 30000) return;
    const key = `${myRoom.id}:${state.nextIndex}:${startedAt}`;
    if (autoShootoutAttempted.current.has(key)) return;
    autoShootoutAttempted.current.add(key);
    void handleSubmitPenaltyShootoutDecision(myRoom.id, {
      choiceId: 'penalty-bottom-left',
      auto: true,
    }).catch(() => autoShootoutAttempted.current.delete(key));
  }, [handleSubmitPenaltyShootoutDecision, myRoom, nowMs]);

  const run = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? caught.message : 'Operazione non riuscita. Riprova.');
    } finally {
      setBusy(false);
    }
  };

  const errorBanner = error ? (
    <p role="alert" className="mb-2 rounded-2xl border border-rose-300/35 bg-rose-500/15 px-3 py-2 text-[11px] font-bold leading-snug text-rose-100">
      {error}
    </p>
  ) : null;

  if (!myRoom && tournamentRoomId) {
    return (
      <div className="rounded-[24px] border border-white/10 bg-black/25 p-4 text-center">
        {errorBanner}
        <p className="text-sm font-black text-white">Apro la sfida torneo…</p>
        <p className="mt-1 text-[11px] font-semibold text-slate-400">
          Se la stanza è scaduta prima del draft, dal tabellone puoi riaprirla.
        </p>
        <button
          type="button"
          onClick={onReturnToTournament}
          className="liquid-btn-emerald mt-3 w-full rounded-2xl py-2.5 text-sm font-black text-white"
        >
          Torna al tabellone
        </button>
      </div>
    );
  }

  if (!myRoom) {
    const poolAverage = poolPlayers.length
      ? Math.round(poolPlayers.reduce((sum, player) => sum + player.overall, 0) / poolPlayers.length)
      : 0;
    const recentChallenges = simulationResults.filter((result) => result.mode === 'online').slice(0, 5);
    return (
      <div>
        {errorBanner}
        <section className="rounded-[24px] border border-emerald-300/25 bg-emerald-400/10 p-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/15 text-emerald-200">
              <Swords className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-black text-white">Stanze online</h4>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
                Crea una stanza: un compagno online la vede, tocca Unisciti e fate il draft a turni senza doppioni.
              </p>
            </div>
          </div>
          <p className="mt-2 truncate text-[10px] font-bold text-slate-400">
            Pool {poolPlayers.length}/10 • media {poolAverage || '—'} • {poolPlayers.map((player) => player.name).join(', ')}
          </p>
          <button
            type="button"
            disabled={busy || poolPlayers.length !== 10}
            onClick={() => void run(() => handleCreateSimulationRoom(poolPlayers))}
            className="liquid-btn-emerald mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-black text-white disabled:opacity-40"
          >
            <DoorOpen className="h-4 w-4" /> Crea stanza
          </button>
          <p className="mt-1.5 text-center text-[10px] font-semibold text-slate-500">
            Una stanza attiva per utente • scade dopo 10 minuti senza avversario
          </p>
        </section>

        {lastFinishedRoom && (
          <section className="mt-3 rounded-[24px] border border-amber-300/30 bg-amber-400/10 p-3">
            <p className="text-sm font-black text-white">
              Ultima sfida: {friendById.get(lastFinishedRoom.hostUid)?.name ?? 'Bianchi'}{' '}
              {lastFinishedRoom.scoreBianchi}-{lastFinishedRoom.scoreNeri}{' '}
              {friendById.get(lastFinishedRoom.guestUid)?.name ?? 'Neri'}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-300">
              Risultato registrato. Puoi rientrare nella stanza per riepilogo e rivincita.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const next = new Set(dismissedTerminalKeys);
                next.delete(simulationRoomTerminalKey(lastFinishedRoom));
                persistDismissedTerminalKeys(next);
                setSummaryRoomKey(`${lastFinishedRoom.id}:${lastFinishedRoom.round}`);
              }}
              className="liquid-btn-emerald mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-black text-white disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" /> Rientra nella stanza
            </button>
          </section>
        )}

        <h4 className="mt-3 flex items-center gap-1.5 text-[12px] font-black uppercase tracking-wide text-white">
          <Users className="h-4 w-4 text-emerald-300" /> Stanze aperte
        </h4>
        {openRooms.length === 0 ? (
          <p className="mt-1.5 rounded-2xl bg-black/25 px-3 py-2.5 text-center text-[11px] font-semibold text-slate-400">
            Nessuna stanza aperta ora. Creane una e aspetta un compagno.
          </p>
        ) : (
          <div className="mt-1.5 space-y-1.5">
            {openRooms.map((room) => {
              const host = friendById.get(room.hostUid);
              const online = isSimulationParticipantOnline(room.hostLastSeenAtMs, nowMs);
              const average = Math.round(
                room.poolPlayers.reduce((sum, player) => sum + player.overall, 0) / room.poolPlayers.length,
              );
              return (
                <article key={room.id} className="flex min-w-0 items-center gap-2.5 rounded-2xl border border-white/10 bg-black/25 p-2.5">
                  {host && <PlayerAvatar name={host.name} color={host.color} avatarUrl={host.avatarUrl} className="h-10 w-10 shrink-0 text-sm" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-black text-white">Stanza di {host?.name ?? 'un compagno'}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] font-bold text-slate-400">
                      <span className={online ? 'text-emerald-300' : 'text-slate-500'}>
                        {online ? '● Online' : '○ Non online'}
                      </span>
                      <span>Pool media {average}</span>
                      <span>Scade tra {countdownLabel(room.expiresAtMs, nowMs)}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(() => handleJoinSimulationRoom(room.id))}
                    className="liquid-btn-emerald shrink-0 rounded-full px-3 py-2 text-[11px] font-black text-white disabled:opacity-40"
                  >
                    Unisciti
                  </button>
                </article>
              );
            })}
          </div>
        )}

        {recentChallenges.length > 0 && (
          <>
            <h4 className="mt-3 flex items-center gap-1.5 text-[12px] font-black uppercase tracking-wide text-white">
              <Trophy className="h-4 w-4 text-amber-300" /> Sfide recenti
            </h4>
            <div className="mt-1.5 space-y-1">
              {recentChallenges.map((result) => (
                <p key={result.id} className="truncate rounded-xl bg-black/25 px-2.5 py-1.5 text-[11px] font-bold text-slate-300">
                  {friendById.get(result.hostUid)?.name ?? 'Host'} {result.scoreBianchi}-{result.scoreNeri}{' '}
                  {friendById.get(result.guestUid)?.name ?? 'Ospite'}
                  {result.winnerUid ? ` • Vince ${friendById.get(result.winnerUid)?.name ?? ''}` : ' • Pareggio'}
                </p>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  const room: SimulationRoom = myRoom;
  const host = friendById.get(room.hostUid);
  const guest = room.guestUid ? friendById.get(room.guestUid) : undefined;
  const opponentUid = simulationRoomOpponentUid(room, uid);
  const opponent = opponentUid ? friendById.get(opponentUid) : undefined;
  const opponentLastSeen = opponentUid === room.hostUid ? room.hostLastSeenAtMs : room.guestLastSeenAtMs;
  const opponentOnline = isSimulationParticipantOnline(opponentLastSeen, nowMs);
  const mySide = simulationRoomSide(room, uid);
  const myReady = uid === room.hostUid ? room.hostReady : room.guestReady;
  const opponentReady = uid === room.hostUid ? room.guestReady : room.hostReady;
  const myRematchReady = uid === room.hostUid ? room.hostRematchReady : room.guestRematchReady;
  const opponentRematchReady = uid === room.hostUid ? room.guestRematchReady : room.hostRematchReady;
  const bianchiPicks = picksForSide(room.picks, 'bianchi');
  const neriPicks = picksForSide(room.picks, 'neri');
  const bianchiAssessment = assessTeam(bianchiPicks, roomPlayersById);
  const neriAssessment = assessTeam(neriPicks, roomPlayersById);
  const turnUid = room.status === 'draft' ? expectedTurnUid(room) : '';
  const turnSide = simulationRoomSide(room, turnUid);
  const turnSlot = turnSide ? nextSlotForSide(room.picks, turnSide) : null;
  const pickedIds = new Set(room.picks.map((pick) => pick.playerId));
  const availablePlayers = turnSlot
    ? room.poolPlayers
        .filter((player) => !pickedIds.has(player.id))
        .sort(
          (a, b) =>
            roleChemistry(b, turnSlot) * 100 + b.overall - (roleChemistry(a, turnSlot) * 100 + a.overall),
        )
    : [];
  const roomKey = `${room.id}:${room.round}`;
  const showSummary =
    room.status === 'finished' &&
    (summaryRoomKey === roomKey ||
      // Rigori spareggio: apri subito riepilogo/popup, così il timer 30s
      // non scorre mentre l'utente è ancora sulla schermata fine partita.
      Boolean(
        room.tournamentId &&
          room.scoreBianchi === room.scoreNeri &&
          !room.penaltyShootoutWinnerUid,
      ));
  const headToHead = opponentUid
    ? computeSimulationHeadToHead(simulationResults, uid, opponentUid)
    : null;
  const currentResultRegistered = simulationResults.some((result) => result.id === room.resultId);
  const tournamentMatch = room.tournamentId
    ? simulationTournaments
        .find((tournament) => tournament.id === room.tournamentId)
        ?.matches.find((match) => match.id === room.tournamentMatchId)
    : undefined;
  const isTournamentDraw =
    Boolean(room.tournamentId) &&
    room.status === 'finished' &&
    room.scoreBianchi === room.scoreNeri;
  const interactiveShootout = isTournamentDraw
    ? resolveInteractivePenaltyShootout({
        seed: room.seed,
        hostUid: room.hostUid,
        guestUid: room.guestUid,
        picks: room.picks,
        poolPlayers: room.poolPlayers,
        decisions: room.penaltyShootoutDecisions ?? [],
      })
    : null;
  const legacyShootout =
    isTournamentDraw &&
    !(room.penaltyShootoutDecisions?.length) &&
    !room.penaltyShootoutWinnerUid &&
    tournamentMatch?.winnerUid
      ? deterministicPenaltyShootout({
          seed: room.seed,
          tournamentId: room.tournamentId,
          matchId: room.tournamentMatchId,
          playerAUid: room.hostUid,
          playerBUid: room.guestUid,
        })
      : null;
  const penaltyShootout = legacyShootout ?? (interactiveShootout?.decided
    ? {
        winnerUid: interactiveShootout.winnerUid,
        penaltyA: interactiveShootout.penaltyA,
        penaltyB: interactiveShootout.penaltyB,
      }
    : null);
  const shootoutDecisions = room.penaltyShootoutDecisions ?? [];
  const shootoutStartedAtMs =
    interactiveShootout?.currentKickStartedAtMs ?? room.updatedAtMs ?? nowMs;
  const shootoutRemainingMs = interactiveShootout && !interactiveShootout.decided && !legacyShootout
    ? Math.max(0, shootoutStartedAtMs + 30000 - nowMs)
    : 0;
  const shootoutShooter = interactiveShootout
    ? room.poolPlayers.find((player) => player.id === (shootoutSelection?.index === interactiveShootout.nextIndex ? shootoutSelection.playerId : interactiveShootout.defaultShooterPlayerId))
    : undefined;
  const shootoutKeeper = interactiveShootout
    ? room.poolPlayers.find((player) => player.id === interactiveShootout.keeperPlayerId)
    : undefined;
  const lastShootoutKick = interactiveShootout?.kicks[interactiveShootout.kicks.length - 1];
  const lastShootoutDecision = shootoutDecisions[shootoutDecisions.length - 1];
  const showLastShootoutKick = Boolean(
    lastShootoutKick &&
    lastShootoutDecision?.decidedAtMs &&
    nowMs - lastShootoutDecision.decidedAtMs < 1400,
  );
  const shootoutRole = interactiveShootout
    ? uid === interactiveShootout.nextShooterUid
      ? 'shooter'
      : uid === interactiveShootout.nextKeeperUid
        ? 'keeper'
        : null
    : null;
  const ownShootoutDecision = shootoutRole === 'shooter'
    ? interactiveShootout?.pendingShooterDecision
    : shootoutRole === 'keeper'
      ? interactiveShootout?.pendingKeeperDecision
      : undefined;
  const opponentShootoutDecision = shootoutRole === 'shooter'
    ? interactiveShootout?.pendingKeeperDecision
    : shootoutRole === 'keeper'
      ? interactiveShootout?.pendingShooterDecision
      : undefined;

  const participantCard = (
    player: Player | undefined,
    label: string,
    ready: boolean,
    online: boolean,
    isMe: boolean,
  ) => (
    <div className="min-w-0 rounded-2xl border border-white/10 bg-black/25 p-2.5 text-center">
      {player ? (
        <PlayerAvatar name={player.name} color={player.color} avatarUrl={player.avatarUrl} className="mx-auto h-11 w-11 text-base" />
      ) : (
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-slate-400">
          <Users className="h-5 w-5" />
        </span>
      )}
      <p className="mt-1 truncate text-[12px] font-black text-white">{player?.name ?? 'In attesa…'}</p>
      <p className="text-[10px] font-bold text-slate-400">{label}{isMe ? ' • Tu' : ''}</p>
      <p className={`mt-1 text-[10px] font-black ${ready ? 'text-emerald-300' : 'text-slate-500'}`}>
        {ready ? '✓ Pronto' : 'Non pronto'} • {online ? 'Online' : 'Offline'}
      </p>
    </div>
  );

  return (
    <div className={room.status === 'live' || room.status === 'finished' ? 'flex min-h-0 flex-1 flex-col' : ''}>
      {errorBanner}

      {(room.status === 'open' || room.status === 'ready') && (
        <div>
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-black text-white">
              {room.status === 'open' ? 'Stanza aperta' : 'Sfida trovata'}
            </h4>
            <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2 py-1 text-[10px] font-black text-slate-300">
              <Clock3 className="h-3.5 w-3.5" /> {countdownLabel(room.expiresAtMs, nowMs)}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-slate-400">
            {room.status === 'open'
              ? 'La stanza è visibile ai compagni sbloccati. Appena uno tocca Unisciti, segnate entrambi Pronto.'
              : 'Quando siete entrambi pronti parte il draft a turni: 30 secondi a scelta, niente doppioni.'}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {participantCard(host, 'Bianchi', room.hostReady, isSimulationParticipantOnline(room.hostLastSeenAtMs, nowMs), uid === room.hostUid)}
            {participantCard(guest, 'Neri', room.guestReady, isSimulationParticipantOnline(room.guestLastSeenAtMs, nowMs), uid === room.guestUid)}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => handleSetSimulationRoomReady(room.id, !myReady))}
            className={`mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-black disabled:opacity-40 ${
              myReady ? 'border border-emerald-300/40 bg-emerald-400/15 text-emerald-100' : 'liquid-btn-emerald text-white'
            }`}
          >
            {myReady ? <Check className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {myReady ? 'Pronto — tocca per annullare' : 'Sono pronto'}
          </button>
          {room.guestUid && !opponentReady && (
            <p className="mt-1.5 text-center text-[11px] font-semibold text-slate-400">
              In attesa che {opponent?.name ?? 'l’avversario'} segni Pronto…
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => handleLeaveSimulationRoom(room.id))}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-300/30 bg-rose-500/10 py-2.5 text-xs font-black text-rose-100 disabled:opacity-40"
          >
            <X className="h-4 w-4" /> {room.tournamentId ? 'Ritirati dalla sfida' : uid === room.hostUid ? 'Chiudi stanza' : 'Esci dalla stanza'}
          </button>
        </div>
      )}

      {room.status === 'draft' && (
        <div>
          <div className="rounded-[24px] border border-white/10 bg-black/30 px-3 py-2.5 text-center">
            <p className="text-[11px] font-black uppercase tracking-wide text-slate-400">
              Draft a turni • Scelta {room.picks.length + 1}/10
            </p>
            <p className="mt-0.5 text-sm font-black text-white">
              {turnUid === uid
                ? `Tocca a te: scegli il ${turnSlot ? SLOT_LABEL[turnSlot].toLowerCase() : ''} (${turnSlot})`
                : `Tocca a ${friendById.get(turnUid)?.name ?? 'avversario'}: ${turnSlot}`}
            </p>
            <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 text-[11px] font-black text-amber-200">
              <Clock3 className="h-3.5 w-3.5" /> {countdownLabel(room.turnDeadlineAtMs, nowMs)}
              <span className="font-semibold text-amber-100/70">poi scelta automatica migliore</span>
            </p>
            <p className="mt-1 flex items-center justify-center gap-1 text-[10px] font-bold text-slate-400">
              {opponentOnline ? <Wifi className="h-3.5 w-3.5 text-emerald-300" /> : <WifiOff className="h-3.5 w-3.5 text-rose-300" />}
              {opponent?.name ?? 'Avversario'} {opponentOnline ? 'online' : 'offline'}
            </p>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <TeamColumn title={`Bianchi • ${host?.name ?? ''}`} side="bianchi" picks={bianchiPicks} playersById={roomPlayersById} sourceById={roomSourceById} />
            <TeamColumn title={`Neri • ${guest?.name ?? ''}`} side="neri" picks={neriPicks} playersById={roomPlayersById} sourceById={roomSourceById} />
          </div>

          <h5 className="mt-2.5 text-[11px] font-black uppercase tracking-wide text-white">
            Disponibili per {turnSlot} {turnUid === uid ? '— tocca per scegliere' : ''}
          </h5>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            {availablePlayers.map((player) => {
              const source = roomSourceById.get(player.id);
              const chemistry = turnSlot ? roleChemistry(player, turnSlot) : 0;
              return (
                <button
                  key={player.id}
                  type="button"
                  disabled={busy || turnUid !== uid}
                  onClick={() => void run(() => handlePickSimulationRoomPlayer(room.id, player.id))}
                  className="flex min-w-0 items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-2.5 py-2 text-left transition enabled:active:scale-[0.98] disabled:opacity-55"
                >
                  {source && <PlayerAvatar name={source.name} color={source.color} avatarUrl={source.avatarUrl} className="h-8 w-8 shrink-0 text-xs" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-black text-white">{player.name}</span>
                    <span className="block truncate text-[10px] font-bold text-slate-400">
                      {player.role} • {chemistryLabel(chemistry)} +{chemistry}
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold text-slate-300">
                        Skill <StarRating value={player.skillStars ?? null} label="Skill Moves" starClassName="h-3 w-3" />
                      </span>
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold text-slate-300">
                        Weak Foot <StarRating value={player.weakFootStars ?? null} label="Weak Foot (piede debole)" starClassName="h-3 w-3" />
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 text-[13px] font-black text-amber-200">{player.overall}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {(room.status === 'live' || (room.status === 'finished' && !showSummary)) && liveResult && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 rounded-[24px] border border-white/10 bg-gradient-to-r from-white/[0.09] via-black/35 to-slate-500/[0.12] px-3 py-2.5 text-center">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="min-w-0">
                <div className="truncate text-[12px] font-black uppercase text-white">Bianchi • {host?.name}</div>
                <div className="text-[10px] font-bold text-slate-400">{bianchiAssessment.rating} • intesa {bianchiAssessment.chemistry}</div>
              </div>
              <div>
                <div className="text-[30px] font-black leading-none text-white">
                  {room.status === 'finished' ? `${room.scoreBianchi} - ${room.scoreNeri}` : `${liveScore.bianchi} - ${liveScore.neri}`}
                </div>
                <div className="mt-1 text-[11px] font-black uppercase tracking-widest text-emerald-300">
                  {room.status === 'finished' ? 'Fine partita' : minute <= 0 ? 'Si parte…' : `${Math.min(90, Math.floor(minute))}'`}
                </div>
              </div>
              <div className="min-w-0">
                <div className="truncate text-[12px] font-black uppercase text-slate-200">Neri • {guest?.name}</div>
                <div className="text-[10px] font-bold text-slate-400">{neriAssessment.rating} • intesa {neriAssessment.chemistry}</div>
              </div>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-emerald-400 transition-[width] duration-200" style={{ width: `${Math.min(100, (minute / 90) * 100)}%` }} />
            </div>
            <p className="mt-1.5 flex items-center justify-center gap-1 text-[10px] font-bold text-slate-400">
              {opponentOnline ? <Wifi className="h-3.5 w-3.5 text-emerald-300" /> : <WifiOff className="h-3.5 w-3.5 text-rose-300" />}
              {opponent?.name ?? 'Avversario'} {opponentOnline ? 'online' : 'offline — la partita continua sincronizzata'}
            </p>
          </div>
          <div className="mt-2 grid shrink-0 grid-cols-2 gap-2">
            <TeamColumn title="Bianchi" side="bianchi" picks={bianchiPicks} playersById={roomPlayersById} sourceById={roomSourceById} />
            <TeamColumn title="Neri" side="neri" picks={neriPicks} playersById={roomPlayersById} sourceById={roomSourceById} />
          </div>
          {room.status === 'live' && playback?.activeMoment && (
            <SimulationDecisionModal label={`${playback.activeMoment.title}: decisione entro 30 secondi`}>
              <InteractiveMomentCard
                moment={playback.activeMoment}
                seed={room.seed}
                sourceById={roomSourceById}
                ownTeamPlayers={picksForSide(room.picks, playback.activeMoment.side)
                  .map((pick) => roomPlayersById.get(pick.playerId))
                  .filter((player): player is SimulatorPlayer => Boolean(player))}
                allPlayers={[...roomPlayersById.values()]}
                ownKeeperPlayer={simulatorKeeperForPicks(
                  picksForSide(room.picks, playback.activeMoment.side),
                  roomPlayersById,
                )}
                rivalKeeperPlayer={simulatorKeeperForPicks(
                  picksForSide(
                    room.picks,
                    playback.activeMoment.side === 'bianchi' ? 'neri' : 'bianchi',
                  ),
                  roomPlayersById,
                )}
                opponentPlayer={roomPlayersById.get(playback.activeMoment.opponentPlayerId)}
                viewerSide={mySide ?? 'bianchi'}
                decision={(room.interactiveDecisions ?? []).find((decision) => decision.momentId === playback.activeMoment?.id)}
                canDecide={(playback.activeMoment.side === 'bianchi' ? room.hostUid : room.guestUid) === uid}
                decidingLabel={
                  (playback.activeMoment.side === 'bianchi' ? room.hostUid : room.guestUid) === uid
                    ? 'Decidi tu • tua squadra'
                    : `Turno avversario • ${opponent?.name ?? 'Avversario'} sta decidendo`
                }
                remainingMs={playback.remainingMs}
                showTimer
                timerDurationMs={
                  playback.windows.find(
                    (window) => window.momentId === playback.activeMoment?.id,
                  )?.decisionWindowMs ?? INTERACTIVE_CHOICE_MS
                }
                onChoose={(choiceId: InteractiveChoiceId, playerId?: string) => {
                  if (!playback.activeMoment) return;
                  void handleSubmitSimulationRoomDecision(room.id, {
                    momentId: playback.activeMoment.id,
                    choiceId,
                    playerId,
                  }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Scelta non sincronizzata.'));
                }}
              />
            </SimulationDecisionModal>
          )}
          <div ref={feedRef} className="mt-2 min-h-[104px] flex-1 space-y-1.5 overflow-y-auto overscroll-contain pr-1 no-scrollbar" aria-live="polite">
            {[...visibleEvents].reverse().map((event) => (
              <SimulationEventCard key={event.id} event={event} sourceById={roomSourceById} />
            ))}
          </div>
          {room.status === 'finished' && (
            <button
              type="button"
              onClick={() => setSummaryRoomKey(roomKey)}
              className="liquid-btn-emerald mt-2 w-full shrink-0 rounded-2xl py-3 text-sm font-black text-white"
            >
              {room.tournamentId && room.scoreBianchi === room.scoreNeri && !room.penaltyShootoutWinnerUid ? 'Rigori di spareggio' : 'Prosegui'}
            </button>
          )}
        </div>
      )}

      {showSummary && liveResult && (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-[22px] border border-amber-300/30 bg-amber-400/10 p-3 no-scrollbar">
          <div className="mb-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
            <span className="truncate text-[12px] font-black uppercase text-white">Bianchi • {host?.name}</span>
            <span className="text-[30px] font-black leading-none text-white">{room.scoreBianchi} - {room.scoreNeri}</span>
            <span className="truncate text-[12px] font-black uppercase text-slate-200">Neri • {guest?.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-300" />
            <h4 className="text-sm font-black text-white">
              {penaltyShootout
                ? penaltyShootout.winnerUid === uid
                  ? 'Pareggio, vinci ai rigori!'
                  : `Pareggio, ${friendById.get(penaltyShootout.winnerUid)?.name ?? 'l’avversario'} vince ai rigori`
                : !room.winnerUid
                  ? 'Pareggio'
                  : room.winnerUid === uid
                    ? 'Hai vinto la sfida!'
                    : `Vince ${friendById.get(room.winnerUid)?.name ?? 'l’avversario'}`}
            </h4>
          </div>
          {headToHead && opponent && (
            <p className="mt-1 text-[11px] font-bold text-slate-300">
              Sfide con {opponent.name}: {headToHead.aWins} vittorie tue • {headToHead.draws} pareggi • {headToHead.bWins} sue
              {!currentResultRegistered ? ' • registrazione in corso…' : ''}
            </p>
          )}
          {penaltyShootout && (
            <p className="mt-1 text-[12px] font-black text-amber-100">
              Rigori: {host?.name ?? 'Bianchi'} {penaltyShootout.penaltyA}-
              {penaltyShootout.penaltyB} {guest?.name ?? 'Neri'} • passa{' '}
              {friendById.get(penaltyShootout.winnerUid)?.name ?? 'il vincitore'}
              {tournamentMatch?.winnerUid === penaltyShootout.winnerUid
                ? ' • tabellone aggiornato'
                : ''}
            </p>
          )}
          {interactiveShootout && !legacyShootout && (!interactiveShootout.decided || showLastShootoutKick) && (
            <SimulationDecisionModal label="Rigori di spareggio: decisione entro 30 secondi">
            <section className="max-h-full min-h-0 w-full overflow-y-auto overscroll-contain rounded-[22px] border border-amber-300/40 bg-black/30 p-3 [-webkit-overflow-scrolling:touch] sm:p-4" aria-live="polite">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h5 className="text-[13px] font-black text-white">Rigori di spareggio • {interactiveShootout.penaltyA}-{interactiveShootout.penaltyB}</h5>
                  <p className="mt-0.5 text-[11px] font-semibold leading-snug text-slate-200">
                    {interactiveShootout.decided
                      ? `${friendById.get(interactiveShootout.winnerUid)?.name ?? 'Vincitore'} passa il turno ai rigori.`
                      : ownShootoutDecision
                        ? `Scelta registrata. Aspetta ${opponent?.name ?? 'l’avversario'}: le scelte restano nascoste fino all’esito.`
                        : shootoutRole === 'shooter'
                          ? `Tocca a te tirare: ${shootoutShooter?.name ?? 'tiratore'} contro ${shootoutKeeper?.name ?? 'portiere rivale'}. Cambia tiratore o tocca uno dei 6 punti.`
                          : shootoutRole === 'keeper'
                            ? `Tocca a te parare: ${shootoutKeeper?.name ?? 'portiere'} contro ${shootoutShooter?.name ?? 'tiratore rivale'}. Tocca una delle 6 caselle per buttarti.`
                            : `${shootoutShooter?.name ?? ''} contro ${shootoutKeeper?.name ?? ''}: tiratore e portiere stanno scegliendo.`}
                  </p>
                </div>
                {!interactiveShootout.decided && (
                  <span className="shrink-0 rounded-full bg-amber-300 px-2.5 py-1 text-[12px] font-black text-slate-950">
                    {Math.ceil(shootoutRemainingMs / 1000)}s
                  </span>
                )}
              </div>
              {!interactiveShootout.decided && (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/40">
                  <div
                    className="h-full rounded-full bg-amber-300 transition-[width] duration-200"
                    style={{ width: `${Math.min(100, (shootoutRemainingMs / 30000) * 100)}%` }}
                  />
                </div>
              )}
              <div className="mt-2">
                <PenaltyGoal
                  keeperName={showLastShootoutKick && lastShootoutKick ? lastShootoutKick.keeperPlayerName : shootoutKeeper?.name ?? 'Portiere'}
                  keeperSource={roomSourceById.get(showLastShootoutKick && lastShootoutKick ? lastShootoutKick.keeperPlayerId : shootoutKeeper?.id ?? '')}
                  shooterName={showLastShootoutKick && lastShootoutKick ? lastShootoutKick.shooterPlayerName : shootoutShooter?.name ?? 'Tiratore'}
                  shooterSource={roomSourceById.get(showLastShootoutKick && lastShootoutKick ? lastShootoutKick.shooterPlayerId : shootoutShooter?.id ?? '')}
                  selectedZone={showLastShootoutKick
                    ? lastShootoutKick?.choiceId
                    : shootoutRole === 'shooter'
                      ? ownShootoutDecision?.choiceId
                      : undefined}
                  diveZone={showLastShootoutKick
                    ? lastShootoutKick?.diveZone
                    : shootoutRole === 'keeper'
                      ? ownShootoutDecision?.choiceId
                      : undefined}
                  shooterBadge={
                    (showLastShootoutKick ? lastShootoutKick?.uid : interactiveShootout.nextShooterUid) === uid
                      ? 'TU • TIRATORE'
                      : 'AVVERSARIO • TIRATORE'
                  }
                  keeperBadge={
                    (showLastShootoutKick ? lastShootoutKick?.keeperUid : interactiveShootout.nextKeeperUid) === uid
                      ? 'TU • PORTIERE'
                      : 'AVVERSARIO • PORTIERE'
                  }
                  actionLabel={shootoutRole === 'keeper' ? 'Buttati' : 'Tira'}
                  disabled={interactiveShootout.decided || !shootoutRole || Boolean(ownShootoutDecision) || showLastShootoutKick}
                  onZone={(zone) => {
                    void handleSubmitPenaltyShootoutDecision(room.id, {
                      choiceId: zone,
                      playerId: shootoutRole === 'keeper' ? shootoutKeeper?.id : shootoutShooter?.id,
                      role: shootoutRole ?? undefined,
                    }).then(() => {
                      setShootoutSelection(null);
                      setShowShootoutPicker(false);
                    }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Rigore non sincronizzato.'));
                  }}
                />
              </div>
              {!interactiveShootout.decided && !showLastShootoutKick && opponentShootoutDecision && !ownShootoutDecision && (
                <p className="mt-2 text-center text-[11px] font-bold text-amber-100">
                  L’avversario ha scelto: tocca a te, la sua scelta resta nascosta.
                </p>
              )}
              {shootoutRole === 'shooter' && !ownShootoutDecision && !interactiveShootout.decided && !showLastShootoutKick && (
                <button
                  type="button"
                  onClick={() => setShowShootoutPicker((current) => !current)}
                  className="mt-2 w-full rounded-2xl border border-white/15 bg-white/[0.07] py-2 text-[12px] font-black text-white"
                >
                  Cambia tiratore • {shootoutShooter?.name} • TIR {shootoutShooter ? simulatorStatValue(shootoutShooter, 'TIR') : '—'}
                </button>
              )}
              {showShootoutPicker && interactiveShootout.nextSide && shootoutRole === 'shooter' && !ownShootoutDecision && (
                <div className="mt-1.5 grid grid-cols-5 gap-1" aria-label="Scegli tiratore rigore spareggio">
                  {picksForSide(room.picks, interactiveShootout.nextSide).map((pick) => {
                    const player = roomPlayersById.get(pick.playerId);
                    const source = roomSourceById.get(pick.playerId);
                    if (!player) return null;
                    const selected = player.id === shootoutShooter?.id;
                    const alreadyKicked = interactiveShootout.usedShooterPlayerIds.includes(player.id);
                    return (
                      <button
                        key={player.id}
                        type="button"
                        disabled={alreadyKicked}
                        onClick={() => { setShootoutSelection({ index: interactiveShootout.nextIndex, playerId: player.id }); setShowShootoutPicker(false); }}
                        aria-pressed={selected}
                        className={`min-w-0 rounded-2xl border px-1 py-1.5 text-center disabled:opacity-35 ${selected ? 'border-amber-200 bg-amber-300/25' : 'border-white/10 bg-black/25'}`}
                      >
                        {source && <PlayerAvatar name={source.name} color={source.color} avatarUrl={source.avatarUrl} className="mx-auto h-8 w-8 text-[10px]" />}
                        <span className="mt-0.5 block truncate text-[9px] font-black text-white">{player.name}</span>
                        <span className="block text-[9px] font-bold text-amber-200">{alreadyKicked ? 'Già tirato' : `TIR ${simulatorStatValue(player, 'TIR')}`}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {interactiveShootout.kicks.length > 0 && (
                <div className="mt-2 space-y-1">
                  {interactiveShootout.kicks.map((kick) => (
                    <p key={kick.index} className="rounded-xl bg-black/25 px-2.5 py-1.5 text-[11px] font-bold text-slate-200">
                      {kick.index + 1}. {kick.shooterPlayerName} • {kick.outcome === 'goal' ? '⚽ Gol' : kick.outcome === 'saved' ? `🧤 Parata di ${kick.keeperPlayerName}` : '❌ Fuori'}
                    </p>
                  ))}
                </div>
              )}
            </section>
            </SimulationDecisionModal>
          )}
          {liveResult.mvp && (
            <p className="mt-1.5 text-[12px] font-bold text-amber-100">
              MVP simulato: {liveResult.mvp.playerName} • voto {liveResult.mvp.rating.toFixed(1).replace('.', ',')} • FV {formatFantavoto(liveResult.mvp.fantavoto)}
            </p>
          )}
          <p className="mt-1 text-[11px] leading-snug text-slate-300">
            <span className="font-black text-white">Marcatori:</span>{' '}
            {liveResult.scorers.length
              ? liveResult.scorers.map((scorer) => `${scorer.minute}' ${scorer.playerName}`).join(' • ')
              : 'nessun gol'}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <TeamColumn title="Bianchi" side="bianchi" picks={bianchiPicks} playersById={roomPlayersById} sourceById={roomSourceById} />
            <TeamColumn title="Neri" side="neri" picks={neriPicks} playersById={roomPlayersById} sourceById={roomSourceById} />
          </div>
          <h5 className="mt-3 text-[11px] font-black uppercase tracking-wide text-white">
            Pagelle simulate • Classifica Simulatore aggiornata
          </h5>
          <div className="mt-1.5 space-y-1.5">
            {[...liveResult.playerLines]
              .sort((a, b) => b.fantavoto - a.fantavoto || b.vote - a.vote)
              .map((line) => {
                const source = roomSourceById.get(line.playerId);
                return (
                  <div key={line.playerId} className="flex min-w-0 items-center gap-2.5 rounded-2xl bg-black/25 px-2.5 py-2">
                    {source && <PlayerAvatar name={source.name} color={source.color} avatarUrl={source.avatarUrl} className="h-9 w-9 shrink-0 text-xs" />}
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[13px] font-black leading-tight text-white">
                        {line.isMvp ? '🏆 ' : ''}{line.playerName}
                      </span>
                      <span className="mt-0.5 block text-[10px] font-bold text-slate-400">
                        {line.side === 'bianchi' ? 'Bianchi' : 'Neri'} • {line.slot}
                        {line.goals ? ` • ${line.goals} gol` : ''}
                        {line.ownGoals ? ` • ${line.ownGoals} autogol` : ''}
                        {line.injured ? ' • 🩹' : ''}
                      </span>
                    </span>
                    <span className={`shrink-0 rounded-xl border px-2 py-1 text-[11px] font-black ${voteBadgeClass(line.fantavoto)}`}>
                      {line.vote.toFixed(1).replace('.', ',')} • FV {formatFantavoto(line.fantavoto)}
                    </span>
                  </div>
                );
              })}
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1.5 text-center text-[10px] font-bold text-slate-300">
            <div className="rounded-xl bg-black/25 px-1 py-1.5">Tiri<br /><span className="text-[12px] font-black text-white">{liveResult.stats.bianchi.shots}-{liveResult.stats.neri.shots}</span></div>
            <div className="rounded-xl bg-black/25 px-1 py-1.5">In porta<br /><span className="text-[12px] font-black text-white">{liveResult.stats.bianchi.shotsOnTarget}-{liveResult.stats.neri.shotsOnTarget}</span></div>
            <div className="rounded-xl bg-black/25 px-1 py-1.5">Possesso<br /><span className="text-[12px] font-black text-white">{liveResult.stats.bianchi.possession}-{liveResult.stats.neri.possession}%</span></div>
            <div className="rounded-xl bg-black/25 px-1 py-1.5">Parate<br /><span className="text-[12px] font-black text-white">{liveResult.stats.bianchi.saves}-{liveResult.stats.neri.saves}</span></div>
          </div>
          {!room.tournamentId && (
          <button
            type="button"
            disabled={busy || myRematchReady}
            onClick={() => void run(() => handleRequestSimulationRoomRematch(room.id))}
            className="liquid-btn-emerald mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-black text-white disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" />
            {myRematchReady
              ? `Rivincita chiesta — aspetto ${opponent?.name ?? 'avversario'}`
              : opponentRematchReady
                ? 'Accetta rivincita'
                : 'Rivincita'}
          </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              room.tournamentId
                ? onReturnToTournament?.()
                : void run(async () => {
                    try {
                      await handleLeaveSimulationRoom(room.id);
                    } finally {
                      archiveTerminalRoomAndReturn(room);
                    }
                  })
            }
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] py-2.5 text-xs font-black text-white disabled:opacity-40"
          >
            <Gamepad2 className="h-4 w-4" />{' '}
            {room.tournamentId ? 'Torna al tabellone' : 'Torna alle stanze'}
          </button>
        </div>
      )}

      {(room.status === 'abandoned' || room.status === 'cancelled' || room.status === 'expired') && (
        <div className="rounded-[24px] border border-rose-300/30 bg-rose-500/10 p-4 text-center">
          <LogOut className="mx-auto h-8 w-8 text-rose-200" />
          <h4 className="mt-2 text-sm font-black text-white">
            {room.status === 'expired'
              ? 'Stanza scaduta'
              : room.status === 'cancelled'
                ? 'Stanza chiusa'
                : room.abandonedBy === uid
                  ? 'Hai abbandonato la sfida'
                  : `${opponent?.name ?? 'L’avversario'} ha abbandonato`}
          </h4>
          <p className="mt-1 text-[11px] leading-snug text-slate-300">
            {room.status === 'abandoned' && room.winnerUid === uid
              ? 'Vittoria a tavolino nella sfida: nessun voto simulato registrato per una partita non finita.'
              : 'Nessun risultato registrato per una sfida non finita.'}
          </p>
          <button
            type="button"
            onClick={() =>
              room.tournamentId ? onReturnToTournament?.() : archiveTerminalRoomAndReturn(room)
            }
            className="liquid-btn-emerald mt-3 w-full rounded-2xl py-2.5 text-sm font-black text-white"
          >
            {room.tournamentId ? 'Torna al tabellone' : 'Torna alle stanze'}
          </button>
        </div>
      )}

      {(room.status === 'draft' || room.status === 'live') && (
        <div className="mt-2 shrink-0">
          {canClaimDisconnectedOpponent(room, uid, nowMs) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => handleClaimDisconnectedSimulationRoom(room.id))}
              className="mb-1.5 w-full rounded-2xl border border-amber-300/40 bg-amber-400/15 py-2.5 text-xs font-black text-amber-100 disabled:opacity-40"
            >
              {opponent?.name ?? 'Avversario'} offline da oltre 2 minuti — chiudi per abbandono
            </button>
          )}
          {confirmAbandon ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => handleLeaveSimulationRoom(room.id))}
                className="rounded-2xl bg-rose-500 py-2.5 text-xs font-black text-white disabled:opacity-40"
              >
                Sì, abbandona
              </button>
              <button
                type="button"
                onClick={() => setConfirmAbandon(false)}
                className="rounded-2xl border border-white/10 bg-white/[0.06] py-2.5 text-xs font-black text-white"
              >
                Resta in sfida
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmAbandon(true)}
              className="w-full py-1 text-[11px] font-bold text-rose-200/80"
            >
              Abbandona sfida
            </button>
          )}
          <span className="sr-only">La tua squadra: {mySide === 'bianchi' ? 'Bianchi' : 'Neri'}</span>
        </div>
      )}
    </div>
  );
}
