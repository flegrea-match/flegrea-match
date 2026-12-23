import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  FastForward,
  Gamepad2,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Trophy,
  Undo2,
  Users,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import {
  INTERACTIVE_CHOICE_MS,
  INTERACTIVE_SOLO_OPPONENT_DECISION_MS,
  SIMULATION_SLOTS,
  SLOT_LABEL,
  assessTeam,
  assignBestSlots,
  autoInteractiveChoice,
  draftOptions,
  interactivePlaybackState,
  simulateMatch,
  simulatorKeeperForPicks,
  simulatorPlayerFromCard,
  type DraftPick,
  type InteractiveChoiceId,
  type InteractiveDecision,
  type SimulationResult,
  type SimulatorPlayer,
} from '../../domain/matchSimulator';
import { computePlayerCard } from '../../domain/playerCard';
import { buildStoredSimulationResult } from '../../domain/simulationStats';
import { formatFantavoto } from '../../domain/fantavoto';
import { voteBadgeClass } from '../../domain/voteColor';
import { getSelectedPlayerIds } from '../../domain/selection';
import { getCardRatingPromptState } from '../../domain/cardRatingPrompt';
import { DraftCard, InteractiveMomentCard, SimulationDecisionModal, SimulationEventCard, TeamColumn } from './SimulatorShared';
import { OnlineMatchSimulator } from './OnlineMatchSimulator';
import { SimulationTournament } from './SimulationTournament';

type SimulatorPhase = 'pool' | 'draft' | 'manual' | 'ready' | 'live' | 'finished' | 'summary';

export function MatchSimulator({ onBack }: { onBack: () => void }) {
  const {
    friends,
    cardRatings,
    sortedMatches,
    now,
    authUser,
    isTestAccountUser,
    simulationRooms,
    simulatorLaunchMode,
    handleSaveSimulationResult,
    setActiveTab,
    setSelectedPlayerId,
  } = useBrotherhood();
  const activePlayers = useMemo(
    () => friends.filter((player) => !player.suspended && player.isProfileCompleted && !player.isTestAccount),
    [friends],
  );
  const ratingGate = useMemo(
    () => getCardRatingPromptState(authUser?.uid, friends, cardRatings),
    [authUser?.uid, cardRatings, friends],
  );
  const sourceById = useMemo(() => new Map(activePlayers.map((player) => [player.id, player])), [activePlayers]);
  const simulatorPlayers = useMemo(
    () =>
      activePlayers.map((player) =>
        simulatorPlayerFromCard(
          player,
          computePlayerCard({
            favoriteRoles: player.favoriteRoles,
            isFixedGoalkeeper: player.isFixedGoalkeeper,
            ratings: cardRatings,
            targetUid: player.id,
          }),
        ),
      ),
    [activePlayers, cardRatings],
  );
  const playersById = useMemo(
    () => new Map(simulatorPlayers.map((player) => [player.id, player])),
    [simulatorPlayers],
  );

  const initialPool = useMemo(() => {
    const nextMatch = [...sortedMatches]
      .filter((match) => match.mode === '5v5' && new Date(`${match.isoDate}T${match.time}`).getTime() >= now - 60 * 60 * 1000)
      .sort((a, b) => `${a.isoDate}T${a.time}`.localeCompare(`${b.isoDate}T${b.time}`))[0];
    const selected = nextMatch ? getSelectedPlayerIds(nextMatch).filter((id) => sourceById.has(id)) : [];
    const filled = [...selected];
    activePlayers.forEach((player) => {
      if (filled.length < 10 && !filled.includes(player.id)) filled.push(player.id);
    });
    return filled.slice(0, 10);
  }, [activePlayers, now, sortedMatches, sourceById]);

  const [mode, setMode] = useState<'solo' | 'online' | 'tournament'>(simulatorLaunchMode);
  const [phase, setPhase] = useState<SimulatorPhase>('pool');
  const [poolIds, setPoolIds] = useState<string[]>([]);
  const [picks, setPicks] = useState<DraftPick[]>([]);
  const [manualIds, setManualIds] = useState<string[]>([]);
  const [draftSeed, setDraftSeed] = useState(() => Date.now());
  const [simulationSeed, setSimulationSeed] = useState<number | null>(null);
  const [simulationPool, setSimulationPool] = useState<SimulatorPlayer[]>([]);
  const [interactiveDecisions, setInteractiveDecisions] = useState<InteractiveDecision[]>([]);
  const [resolvedOffsets, setResolvedOffsets] = useState<Record<string, number>>({});
  const [elapsedMs, setElapsedMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveAttemptedRunId = useRef<string | null>(null);

  const validPoolIds = poolIds.filter((id) => sourceById.has(id));
  const effectivePoolIds = validPoolIds.length ? validPoolIds : initialPool;
  const pool = effectivePoolIds
    .map((id) => playersById.get(id))
    .filter((player): player is SimulatorPlayer => Boolean(player));
  const pickedIds = useMemo(() => new Set(picks.map((pick) => pick.playerId)), [picks]);
  const currentSlot = SIMULATION_SLOTS[Math.min(picks.length, SIMULATION_SLOTS.length - 1)];
  const options = useMemo(
    () =>
      phase === 'draft' && picks.length < 5
        ? draftOptions({ pool, pickedIds, slot: currentSlot, seed: draftSeed + picks.length * 7919 })
        : [],
    [currentSlot, draftSeed, phase, pickedIds, picks.length, pool],
  );
  const opponents = useMemo(() => {
    if (picks.length !== 5) return [];
    return assignBestSlots(pool.filter((player) => !pickedIds.has(player.id)));
  }, [pickedIds, picks.length, pool]);
  const myAssessment = assessTeam(picks, playersById);
  const opponentAssessment = assessTeam(opponents, playersById);
  const result = useMemo<SimulationResult | null>(() => {
    if (simulationSeed === null || picks.length !== 5 || opponents.length !== 5 || simulationPool.length !== 10) return null;
    return simulateMatch({
      bianchi: picks,
      neri: opponents,
      players: simulationPool,
      seed: simulationSeed,
      interactiveDecisions,
      preferredPenaltySide: 'bianchi',
    });
  }, [interactiveDecisions, opponents, picks, simulationPool, simulationSeed]);
  const playback = useMemo(
    () => interactivePlaybackState({
      moments: result?.interactiveMoments ?? [],
      elapsedMs,
      resolvedAtOffsetByMomentId: resolvedOffsets,
      decisionWindowMsByMomentId: Object.fromEntries(
        (result?.interactiveMoments ?? []).map((moment) => [
          moment.id,
          moment.side === 'bianchi'
            ? INTERACTIVE_CHOICE_MS
            : INTERACTIVE_SOLO_OPPONENT_DECISION_MS,
        ]),
      ),
    }),
    [elapsedMs, resolvedOffsets, result?.interactiveMoments],
  );
  const minute = phase === 'finished' || phase === 'summary' ? 90 : playback.minute;
  const decidedMomentIds = useMemo(
    () => new Set(interactiveDecisions.map((decision) => decision.momentId)),
    [interactiveDecisions],
  );
  const visibleEvents = result?.events.filter(
    (event) => event.minute <= Math.floor(minute)
      && (!event.momentId || decidedMomentIds.has(event.momentId) || phase === 'finished' || phase === 'summary'),
  ) ?? [];
  const liveScore = visibleEvents.length
    ? visibleEvents[visibleEvents.length - 1].score
    : { bianchi: 0, neri: 0 };

  useEffect(() => {
    if (!playing || phase !== 'live' || ratingGate || !result) return;
    const timer = window.setInterval(() => {
      // Nel popup il timer è sempre reale, anche a velocità 2x. Quando il
      // segmento di gioco raggiunge un momento, ci fermiamo esattamente
      // alla sua apertura: la velocità non consuma mai il timer.
      const proposedElapsed = elapsedMs + (playback.activeMoment ? 100 : 100 * speed);
      const nextWindow = playback.windows.find(
        (item) => item.startsAtOffsetMs > elapsedMs && item.startsAtOffsetMs <= proposedElapsed,
      );
      const nextElapsed = nextWindow ? nextWindow.startsAtOffsetMs : proposedElapsed;
      setElapsedMs(nextElapsed);
      if (nextElapsed >= playback.totalDurationMs) {
        setInteractiveDecisions(result.interactiveDecisions);
        setPlaying(false);
        setPhase('finished');
        return;
      }
      const moment = playback.activeMoment;
      if (!moment || decidedMomentIds.has(moment.id)) return;
      const windowState = playback.windows.find((item) => item.momentId === moment.id);
      if (!windowState) return;
      // Proprio turno: auto solo a 30s scaduti. Turno avversario Solo:
      // scelta immediata nel popup di attesa, senza countdown breve.
      if (nextElapsed < windowState.deadlineOffsetMs) return;
      const protagonist = simulationPool.find((player) => player.id === moment.playerId);
      const opponent = simulationPool.find((player) => player.id === moment.opponentPlayerId);
      const teammate = moment.teammatePlayerId
        ? simulationPool.find((player) => player.id === moment.teammatePlayerId)
        : undefined;
      if (!protagonist || !opponent || simulationSeed === null) return;
      const choiceId = autoInteractiveChoice({
        moment,
        protagonist,
        opponent,
        teammate,
        seed: simulationSeed,
      });
      const resolvedAt = windowState.deadlineOffsetMs;
      setResolvedOffsets((current) => ({ ...current, [moment.id]: resolvedAt }));
      setInteractiveDecisions((current) => current.some((decision) => decision.momentId === moment.id)
        ? current
        : [...current, {
            momentId: moment.id,
            choiceId,
            auto: true,
            source: moment.side === 'neri' ? 'opponent' : 'timeout',
            playerId: moment.kind === 'penalty' ? moment.playerId : undefined,
          }]);
    }, 100);
    return () => window.clearInterval(timer);
  }, [decidedMomentIds, elapsedMs, phase, playback, playing, ratingGate, result, simulationPool, simulationSeed, speed]);

  useEffect(() => {
    feedRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [visibleEvents.length]);

  useEffect(() => {
    if ((phase !== 'finished' && phase !== 'summary') || !result || !runId || !authUser) return;
    if (saveAttemptedRunId.current === runId) return;
    saveAttemptedRunId.current = runId;
    setSaveStatus('saving');
    setSaveError(null);
    handleSaveSimulationResult(
      buildStoredSimulationResult({
        groupId: 'brotherhood',
        creatorUid: authUser.uid,
        runId,
        result,
      }),
    )
      .then(() => setSaveStatus('saved'))
      .catch((error: unknown) => {
        setSaveStatus('error');
        setSaveError(error instanceof Error && error.message ? error.message : 'Errore sconosciuto durante il salvataggio.');
      });
  }, [authUser, handleSaveSimulationResult, phase, result, runId, saveStatus]);

  const startDraft = () => {
    if (ratingGate) return;
    setPicks([]);
    setManualIds([]);
    setSimulationSeed(null);
    setSimulationPool([]);
    setInteractiveDecisions([]);
    setResolvedOffsets({});
    setElapsedMs(0);
    setRunId(null);
    setSaveStatus('idle');
    setSaveError(null);
    saveAttemptedRunId.current = null;
    setDraftSeed(Date.now());
    setPhase('draft');
  };

  const startManual = () => {
    if (ratingGate) return;
    setPicks([]);
    setManualIds([]);
    setSimulationSeed(null);
    setSimulationPool([]);
    setInteractiveDecisions([]);
    setResolvedOffsets({});
    setElapsedMs(0);
    setRunId(null);
    setSaveStatus('idle');
    setSaveError(null);
    saveAttemptedRunId.current = null;
    setPhase('manual');
  };

  const chooseDraftPlayer = (player: SimulatorPlayer) => {
    const next = [...picks, { slot: currentSlot, playerId: player.id }];
    setPicks(next);
    if (next.length === 5) setPhase('ready');
  };

  const toggleManual = (playerId: string) => {
    setManualIds((current) => {
      if (current.includes(playerId)) return current.filter((id) => id !== playerId);
      if (current.length >= 5) return current;
      return [...current, playerId];
    });
  };

  const confirmManual = () => {
    const selected = manualIds
      .map((id) => playersById.get(id))
      .filter((player): player is SimulatorPlayer => Boolean(player));
    setPicks(assignBestSlots(selected));
    setPhase('ready');
  };

  const startSimulation = () => {
    if (ratingGate) return;
    setSimulationSeed(Date.now());
    setSimulationPool(pool);
    setInteractiveDecisions([]);
    setResolvedOffsets({});
    setRunId(
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    setSaveStatus('idle');
    setSaveError(null);
    saveAttemptedRunId.current = null;
    setElapsedMs(0);
    setSpeed(1);
    setPlaying(true);
    setPhase('live');
  };

  const skipToEnd = () => {
    if (result) {
      setInteractiveDecisions(
        result.interactiveDecisions.map((decision) =>
          decidedMomentIds.has(decision.momentId)
            ? decision
            : { ...decision, auto: true, source: 'skipped' as const },
        ),
      );
    }
    setElapsedMs(playback.totalDurationMs);
    setPlaying(false);
    setPhase('finished');
  };

  const chooseInteractive = (choiceId: InteractiveChoiceId, playerId?: string) => {
    const moment = playback.activeMoment;
    if (!moment || moment.side !== 'bianchi' || decidedMomentIds.has(moment.id)) return;
    setResolvedOffsets((current) => ({ ...current, [moment.id]: elapsedMs }));
    setInteractiveDecisions((current) => [...current, {
      momentId: moment.id,
      choiceId,
      auto: false,
      source: 'manual',
      playerId: moment.kind === 'penalty' ? playerId ?? moment.playerId : undefined,
    }]);
  };

  const shellHeader = (
    <header className="flex shrink-0 items-center gap-2.5 px-3 pb-2 pt-[calc(env(safe-area-inset-top)+32px)]">
      <button
        type="button"
        onClick={onBack}
        aria-label="Torna alle partite"
        className="liquid-glass-subtle flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-transform active:scale-95"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>
      <div className="min-w-0 flex-1">
        <h2 className="flex items-center gap-1.5 truncate text-[16px] font-black tracking-tight text-white">
          <Sparkles className="h-4 w-4 shrink-0 text-emerald-300" /> Simulatore partita
        </h2>
        <p className="truncate text-[11px] font-semibold text-slate-400">
          {mode === 'tournament' ? 'Torneo da 8 • quarti, semifinali e finale' : mode === 'online' ? 'Stanze online • draft a turni in tempo reale' : 'Foot Draft • 90 minuti interattivi'}
        </p>
      </div>
      <span className="shrink-0 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-black text-emerald-200">
        SOLO GIOCO
      </span>
    </header>
  );

  if (isTestAccountUser) {
    return (
      <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Simulatore draft account test">
        {shellHeader}
        <main className="min-h-0 flex-1 overflow-y-auto px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-1 no-scrollbar">
          <section className="liquid-glass relative overflow-hidden rounded-[26px] border border-cyan-300/25 p-5 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/35 bg-cyan-400/15 text-cyan-200">
              <Lock className="h-6 w-6" />
            </span>
            <h3 className="mt-3 text-base font-black text-white">Simulatore in sola lettura</h3>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-300">
              FlegreaTester esiste solo per vedere l’app da non admin: non è
              nel pool draft, non può creare o unirsi a stanze/torneo e non
              rientra nella Classifica Simulatore.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-4 w-full rounded-2xl border border-white/10 bg-white/[0.05] py-2.5 text-xs font-bold text-slate-200"
            >
              Torna alle partite
            </button>
          </section>
        </main>
      </div>
    );
  }

  if (ratingGate) {
    const progressPercent = Math.round((ratingGate.parameterRatedCount / ratingGate.totalCount) * 100);
    const onlyStarsPending = ratingGate.parameterMissingPlayers.length === 0 && ratingGate.starsPendingPlayers.length > 0;
    const openNextPlayer = () => {
      setSelectedPlayerId(ratingGate.nextPlayer.id);
      setActiveTab('stats');
      onBack();
    };
    return (
      <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Simulatore draft bloccato">
        {shellHeader}
        <main className="min-h-0 flex-1 overflow-y-auto px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-1 no-scrollbar">
          <section className="liquid-glass relative overflow-hidden rounded-[26px] border border-amber-300/25 p-4">
            <div className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-amber-400/20 blur-2xl" />
            <div className="relative">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-400/15 text-amber-200">
                <Lock className="h-6 w-6" />
              </span>
              <h3 className="mt-3 text-center text-base font-black text-white">
                {onlyStarsPending ? 'Aggiungi le stelle per giocare' : 'Valuta tutte le carte per giocare'}
              </h3>
              <p className="mx-auto mt-1 max-w-sm text-center text-xs leading-relaxed text-slate-300">
                {onlyStarsPending
                  ? 'Overall e parametri sono già votati: mancano solo Skill Moves e Weak Foot a stelle. Appena le aggiungi a tutti, il draft si sblocca subito.'
                  : 'Per usare il simulatore devi prima valutare tutti gli altri membri attivi: 6 parametri più Skill e Piede debole a stelle. Appena completi l’ultima carta, il draft si sblocca subito.'}
              </p>

              <div className="mt-4 rounded-2xl bg-black/25 p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-extrabold text-white">Parametri valutati</span>
                  <span className="text-sm font-black tabular-nums text-amber-200">
                    {ratingGate.parameterRatedCount}/{ratingGate.totalCount}
                  </span>
                </div>
                <div
                  className="mt-2 h-2 overflow-hidden rounded-full bg-black/45"
                  role="progressbar"
                  aria-label={`Parametri compagni valutati ${ratingGate.parameterRatedCount} su ${ratingGate.totalCount}; carte complete ${ratingGate.ratedCount} su ${ratingGate.totalCount}`}
                  aria-valuemin={0}
                  aria-valuemax={ratingGate.totalCount}
                  aria-valuenow={ratingGate.parameterRatedCount}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] font-bold text-slate-300">
                  {onlyStarsPending
                    ? `Solo stelle mancanti per ${ratingGate.starsPendingPlayers.length} ${ratingGate.starsPendingPlayers.length === 1 ? 'compagno' : 'compagni'}. Prossimo: ${ratingGate.nextPlayer.name}.`
                    : `Parametri mancanti: ${ratingGate.parameterMissingPlayers.length}${ratingGate.starsPendingPlayers.length ? ` · solo stelle: ${ratingGate.starsPendingPlayers.length}` : ''}. Prossimo: ${ratingGate.nextPlayer.name}.`}
                </p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-1.5" aria-label="Compagni ancora da valutare">
                {ratingGate.missingPlayers.map((player) => (
                  <div
                    key={player.id}
                    className={`flex min-w-0 items-center gap-2 rounded-2xl border px-2.5 py-2 ${
                      player.id === ratingGate.nextPlayer.id
                        ? 'border-amber-300/50 bg-amber-400/15'
                        : 'border-white/10 bg-white/[0.04]'
                    }`}
                  >
                    <PlayerAvatar name={player.name} color={player.color} avatarUrl={player.avatarUrl} className="h-7 w-7 shrink-0 text-xs" />
                    <span className="min-w-0 flex-1 break-words text-[12px] font-black leading-tight text-white">
                      {player.name}
                      <span className="block text-[9px] font-bold text-slate-400">
                        {ratingGate.starsPendingPlayers.some((entry) => entry.id === player.id) ? 'Solo stelle' : 'Parametri + stelle'}
                      </span>
                    </span>
                    <Star className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={openNextPlayer}
                className="mt-4 flex w-full items-center justify-center gap-1 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 active:scale-[0.98]"
              >
                {onlyStarsPending ? 'Aggiungi stelle a' : 'Valuta ora'} {ratingGate.nextPlayer.name} <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onBack}
                className="mt-2 w-full rounded-2xl border border-white/10 bg-white/[0.05] py-2.5 text-xs font-bold text-slate-200"
              >
                Torna alle partite
              </button>
            </div>
          </section>
        </main>
      </div>
    );
  }

  if (activePlayers.length < 10) {
    return (
      <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Simulatore draft">
        {shellHeader}
        <main className="min-h-0 flex-1 overflow-y-auto px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-1 no-scrollbar">
          <section className="liquid-glass rounded-[26px] p-5 text-center">
            <Gamepad2 className="mx-auto h-9 w-9 text-emerald-300" />
            <h3 className="mt-2 text-base font-black text-white">Simulatore draft</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Servono 10 membri attivi per draft e partita simulata. Ora ce ne sono {activePlayers.length}.
            </p>
          </section>
        </main>
      </div>
    );
  }

  const myOnlineRoom = simulationRooms.find(
    (room) => authUser && room.participantIds.includes(authUser.uid) &&
      (room.status === 'live' || room.status === 'finished'),
  );
  const isMatchPhase =
    mode === 'online' || mode === 'tournament' ? Boolean(myOnlineRoom) : phase === 'live' || phase === 'finished';
  const isSummaryPhase = mode === 'solo' && phase === 'summary';

  return (
    <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Simulatore draft">
      {shellHeader}
      <main
        className={`min-h-0 flex-1 px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-1 ${
          isMatchPhase || isSummaryPhase ? 'flex flex-col overflow-hidden' : 'overflow-y-auto overscroll-contain no-scrollbar'
        }`}
      >
        <section
          className={`liquid-glass overflow-hidden rounded-[26px] p-3 ${
            isMatchPhase || isSummaryPhase ? 'flex min-h-0 flex-1 flex-col' : ''
          }`}
        >
        <div className="mb-2 grid shrink-0 grid-cols-3 gap-1 rounded-2xl border border-white/10 bg-black/30 p-1" role="tablist" aria-label="Modalità simulatore">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'solo'}
            onClick={() => setMode('solo')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${mode === 'solo' ? 'bg-emerald-400 text-slate-950' : 'text-slate-300'}`}
          >
            <Gamepad2 className="h-4 w-4" /> Solo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'online'}
            onClick={() => setMode('online')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${mode === 'online' ? 'bg-emerald-400 text-slate-950' : 'text-slate-300'}`}
          >
            <Users className="h-4 w-4" /> Stanze
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'tournament'}
            onClick={() => setMode('tournament')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${mode === 'tournament' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'}`}
          >
            <Trophy className="h-4 w-4" /> Torneo
          </button>
        </div>

      {mode === 'online' && (
        <OnlineMatchSimulator poolPlayers={pool} sourceById={sourceById} />
      )}

      {mode === 'tournament' && (
        <SimulationTournament poolPlayers={pool} sourceById={sourceById} />
      )}

      {mode === 'solo' && phase === 'pool' && (
        <div>
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-black text-white">Pool da 10 giocatori</h4>
            <span className="text-[11px] font-bold text-slate-400">{effectivePoolIds.length}/10 scelti</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Tocca per cambiare i 10 del pool.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {simulatorPlayers.map((player) => {
              const source = sourceById.get(player.id);
              const selected = effectivePoolIds.includes(player.id);
              if (!source) return null;
              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() =>
                    setPoolIds(
                      selected
                        ? effectivePoolIds.filter((id) => id !== player.id)
                        : effectivePoolIds.length < 10
                          ? [...effectivePoolIds, player.id]
                          : effectivePoolIds,
                    )
                  }
                  className={`flex min-w-0 items-center gap-2 rounded-2xl border px-2.5 py-1.5 text-left transition active:scale-[0.98] ${
                    selected
                      ? 'border-emerald-300/50 bg-emerald-400/15'
                      : 'border-white/10 bg-white/[0.04] opacity-65'
                  }`}
                >
                  <PlayerAvatar name={source.name} color={source.color} avatarUrl={source.avatarUrl} className="h-7 w-7 text-xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-black text-white">{player.name}</span>
                    <span className="text-[10px] font-bold text-slate-400">{player.role} • Overall {player.overall}{player.provisional ? '*' : ''}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={effectivePoolIds.length !== 10}
            onClick={startDraft}
            className="liquid-btn-emerald mt-3 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-black text-white disabled:opacity-40"
          >
            <Shuffle className="h-4 w-4" /> Inizia il draft
          </button>
          <button
            type="button"
            disabled={effectivePoolIds.length !== 10}
            onClick={startManual}
            className="mt-2 w-full rounded-2xl border border-white/10 bg-white/[0.05] py-2.5 text-xs font-bold text-slate-200 disabled:opacity-40"
          >
            Oppure scegli manualmente i tuoi 5
          </button>
        </div>
      )}

      {mode === 'solo' && phase === 'draft' && (
        <div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-black/25 px-2 py-1.5">
              <div className="text-[10px] font-black uppercase tracking-wide text-slate-400">Slot</div>
              <div className="text-sm font-black text-white">{picks.length + 1}/5 • {currentSlot}</div>
            </div>
            <div className="rounded-2xl bg-black/25 px-2 py-1.5">
              <div className="text-[10px] font-black uppercase tracking-wide text-slate-400">Valutazione</div>
              <div className="text-sm font-black text-amber-200">{picks.length ? myAssessment.rating : '—'}</div>
            </div>
            <div className="rounded-2xl bg-black/25 px-2 py-1.5">
              <div className="text-[10px] font-black uppercase tracking-wide text-slate-400">Intesa</div>
              <div className="text-sm font-black text-emerald-300">{myAssessment.chemistry}/{myAssessment.maxChemistry}</div>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-black text-white">Scegli il tuo {SLOT_LABEL[currentSlot].toLowerCase()}</h4>
              <p className="text-[11px] text-slate-400">Una carta tra tre. Gli altri restano nel pool.</p>
            </div>
            {picks.length > 0 && (
              <button
                type="button"
                onClick={() => setPicks((current) => current.slice(0, -1))}
                className="flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-bold text-slate-200"
              >
                <Undo2 className="h-3.5 w-3.5" /> Indietro
              </button>
            )}
          </div>

          <div className="mt-2 grid grid-cols-3 gap-2">
            {options.map((player) => {
              const source = sourceById.get(player.id);
              return source ? (
                <DraftCard key={player.id} player={player} source={source} slot={currentSlot} onPick={() => chooseDraftPlayer(player)} />
              ) : null;
            })}
          </div>

          <div className="mt-2">
            <TeamColumn title="La tua squadra" side="bianchi" picks={picks} playersById={playersById} sourceById={sourceById} />
          </div>
          <button type="button" onClick={() => setPhase('pool')} className="mt-1.5 w-full py-0.5 text-[11px] font-bold text-slate-400">
            Cambia pool da 10
          </button>
        </div>
      )}

      {mode === 'solo' && phase === 'manual' && (
        <div>
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-white">Scegli i tuoi 5</h4>
            <span className="text-[11px] font-bold text-slate-400">{manualIds.length}/5</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Gli slot vengono assegnati automaticamente nel modo più sensato.</p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {pool.map((player) => {
              const source = sourceById.get(player.id);
              const selected = manualIds.includes(player.id);
              if (!source) return null;
              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => toggleManual(player.id)}
                  className={`flex min-w-0 items-center gap-2 rounded-2xl border px-2.5 py-1.5 text-left ${
                    selected ? 'border-emerald-300/50 bg-emerald-400/15' : 'border-white/10 bg-white/[0.04]'
                  }`}
                >
                  <PlayerAvatar name={source.name} color={source.color} avatarUrl={source.avatarUrl} className="h-7 w-7 text-xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-black text-white">{player.name}</span>
                    <span className="text-[10px] font-bold text-slate-400">{player.role} • {player.overall}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={manualIds.length !== 5}
            onClick={confirmManual}
            className="liquid-btn-emerald mt-3 w-full rounded-2xl py-2.5 text-sm font-black text-white disabled:opacity-40"
          >
            Conferma formazione
          </button>
          <button type="button" onClick={startDraft} className="mt-2 w-full py-1 text-[11px] font-bold text-emerald-300">
            Torna al draft con 3 carte
          </button>
        </div>
      )}

      {mode === 'solo' && (phase === 'ready' || phase === 'live' || phase === 'finished') && (
        <div className={isMatchPhase ? 'flex min-h-0 flex-1 flex-col' : ''}>
          <div className="shrink-0 rounded-[24px] border border-white/10 bg-gradient-to-r from-white/[0.09] via-black/35 to-slate-500/[0.12] px-3 py-2.5 text-center">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="min-w-0">
                <div className="truncate text-[12px] font-black uppercase tracking-wide text-white">Bianchi</div>
                <div className="text-[10px] font-bold text-slate-400">{myAssessment.rating} • intesa {myAssessment.chemistry}</div>
              </div>
              <div>
                <div className="text-[30px] font-black leading-none tracking-tight text-white">
                  {phase === 'ready' ? 'VS' : `${liveScore.bianchi} - ${liveScore.neri}`}
                </div>
                <div className="mt-1 text-[11px] font-black uppercase tracking-widest text-emerald-300">
                  {phase === 'ready' ? 'Pronti' : phase === 'finished' ? 'Fine partita' : `${Math.min(90, Math.floor(minute))}'`}
                </div>
              </div>
              <div className="min-w-0">
                <div className="truncate text-[12px] font-black uppercase tracking-wide text-slate-200">Neri</div>
                <div className="text-[10px] font-bold text-slate-400">{opponentAssessment.rating} • intesa {opponentAssessment.chemistry}</div>
              </div>
            </div>
            {phase !== 'ready' && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-emerald-400 transition-[width] duration-100" style={{ width: `${Math.min(100, (minute / 90) * 100)}%` }} />
              </div>
            )}
          </div>

          <div className="mt-2 grid shrink-0 grid-cols-2 gap-2">
            <TeamColumn title="Bianchi" side="bianchi" picks={picks} playersById={playersById} sourceById={sourceById} />
            <TeamColumn title="Neri" side="neri" picks={opponents} playersById={playersById} sourceById={sourceById} />
          </div>

          {phase === 'ready' && (
            <>
              <button type="button" onClick={startSimulation} className="liquid-btn-emerald mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-center text-sm font-black leading-none text-white">
                <Play className="h-4 w-4 shrink-0" /> Simula partita
              </button>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" onClick={startDraft} className="rounded-2xl border border-white/10 bg-white/[0.05] py-2.5 text-xs font-bold text-slate-200">
                  Rifai draft
                </button>
                <button type="button" onClick={() => setPhase('pool')} className="rounded-2xl border border-white/10 bg-white/[0.05] py-2.5 text-xs font-bold text-slate-200">
                  Cambia pool
                </button>
              </div>
            </>
          )}

          {phase === 'live' && (
            <div className="mt-2 grid shrink-0 grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPlaying((current) => !current)}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] py-2 text-xs font-black text-white"
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {playing ? 'Pausa' : 'Riprendi'}
              </button>
              <button
                type="button"
                onClick={() => setSpeed((current) => (current === 1 ? 2 : 1))}
                className="rounded-2xl border border-white/10 bg-white/[0.06] py-2 text-xs font-black text-white"
              >
                Velocità {speed}x
              </button>
              <button
                type="button"
                onClick={skipToEnd}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] py-2 text-xs font-black text-white"
              >
                <FastForward className="h-4 w-4" /> Risultato
              </button>
            </div>
          )}

          {phase === 'live' && result && playback.activeMoment && (
            <SimulationDecisionModal
              label={
                playback.activeMoment.side === 'bianchi'
                  ? `${playback.activeMoment.title}: hai 30 secondi per decidere`
                  : `${playback.activeMoment.title}: sta decidendo l’avversario`
              }
            >
              <InteractiveMomentCard
                moment={playback.activeMoment}
                seed={simulationSeed ?? 0}
                sourceById={sourceById}
                ownTeamPlayers={(playback.activeMoment.side === 'bianchi' ? picks : opponents)
                  .map((pick) => simulationPool.find((player) => player.id === pick.playerId))
                  .filter((player): player is SimulatorPlayer => Boolean(player))}
                allPlayers={simulationPool}
                ownKeeperPlayer={simulatorKeeperForPicks(
                  playback.activeMoment.side === 'bianchi' ? picks : opponents,
                  simulationPool,
                )}
                rivalKeeperPlayer={simulatorKeeperForPicks(
                  playback.activeMoment.side === 'bianchi' ? opponents : picks,
                  simulationPool,
                )}
                opponentPlayer={simulationPool.find(
                  (player) => player.id === playback.activeMoment?.opponentPlayerId,
                )}
                decision={interactiveDecisions.find((decision) => decision.momentId === playback.activeMoment?.id)}
                canDecide={playback.activeMoment.side === 'bianchi'}
                decidingLabel={
                  playback.activeMoment.side === 'bianchi'
                    ? 'Decidi tu • Bianchi'
                    : 'Turno avversario • aspetta'
                }
                showTimer={playback.activeMoment.side === 'bianchi'}
                remainingMs={playback.remainingMs}
                timerDurationMs={
                  playback.windows.find(
                    (window) => window.momentId === playback.activeMoment?.id,
                  )?.decisionWindowMs ?? INTERACTIVE_CHOICE_MS
                }
                viewerSide="bianchi"
                onChoose={chooseInteractive}
              />
            </SimulationDecisionModal>
          )}

          {result && phase !== 'ready' && (
            <div ref={feedRef} className="mt-2 min-h-[104px] flex-1 space-y-1.5 overflow-y-auto overscroll-contain pr-1 no-scrollbar" aria-live="polite">
              {[...visibleEvents].reverse().map((event) => (
                <SimulationEventCard key={event.id} event={event} sourceById={sourceById} />
              ))}
            </div>
          )}

          {phase === 'finished' && result && (
            <button
              type="button"
              onClick={() => setPhase('summary')}
              className="liquid-btn-emerald mt-2 w-full shrink-0 rounded-2xl py-3 text-sm font-black text-white"
            >
              Prosegui
            </button>
          )}
        </div>
      )}

          {mode === 'solo' && phase === 'summary' && result && (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-[22px] border border-amber-300/30 bg-amber-400/10 p-3 no-scrollbar">
              <div className="mb-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
                <span className="text-[12px] font-black uppercase tracking-wide text-white">Bianchi</span>
                <span className="text-[30px] font-black leading-none text-white">{result.score.bianchi} - {result.score.neri}</span>
                <span className="text-[12px] font-black uppercase tracking-wide text-slate-200">Neri</span>
              </div>
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-300" />
                <h4 className="text-sm font-black text-white">
                  {result.score.bianchi === result.score.neri
                    ? 'Pareggio simulato'
                    : result.score.bianchi > result.score.neri
                      ? 'Vincono i tuoi Bianchi'
                      : 'Vincono i Neri'}
                </h4>
              </div>
              {result.mvp && (
                <p className="mt-1.5 text-[12px] font-bold text-amber-100">
                  MVP simulato: {result.mvp.playerName} • voto {result.mvp.rating.toFixed(1).replace('.', ',')} • FV {formatFantavoto(result.mvp.fantavoto)}
                </p>
              )}
              <div className="mt-1 text-[11px] leading-snug text-slate-300">
                <span className="font-black text-white">Marcatori:</span>{' '}
                {result.scorers.length
                  ? result.scorers.map((scorer) => `${scorer.minute}' ${scorer.playerName}`).join(' • ')
                  : 'nessun gol'}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <TeamColumn title="Bianchi" side="bianchi" picks={picks} playersById={playersById} sourceById={sourceById} />
                <TeamColumn title="Neri" side="neri" picks={opponents} playersById={playersById} sourceById={sourceById} />
              </div>
              <div className="mt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="text-[11px] font-black uppercase tracking-wide text-white">Pagelle simulate</h5>
                  <span className="text-[10px] font-bold text-slate-300">
                    {saveStatus === 'saving'
                      ? 'Salvataggio classifica…'
                      : saveStatus === 'saved'
                        ? 'Classifica Simulatore aggiornata'
                        : saveStatus === 'error'
                          ? 'Salvataggio non riuscito'
                          : 'Classifica Simulatore separata'}
                  </span>
                </div>
                <div className="mt-1.5 space-y-1.5">
                  {[...result.playerLines]
                    .sort((a, b) => b.fantavoto - a.fantavoto || b.vote - a.vote)
                    .map((line) => {
                      const source = sourceById.get(line.playerId);
                      return (
                        <div key={line.playerId} className="flex min-w-0 items-center gap-2.5 rounded-2xl bg-black/25 px-2.5 py-2">
                          {source && (
                            <PlayerAvatar name={source.name} color={source.color} avatarUrl={source.avatarUrl} className="h-9 w-9 shrink-0 text-xs" />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block break-words text-[13px] font-black leading-tight text-white">
                              {line.isMvp ? '🏆 ' : ''}{line.playerName}
                            </span>
                            <span className="mt-0.5 block break-words text-[10px] font-bold leading-tight text-slate-400">
                              {line.side === 'bianchi' ? 'Bianchi' : 'Neri'} • {line.slot}
                              {line.goals ? ` • ${line.goals} gol` : ''}
                              {line.ownGoals ? ` • ${line.ownGoals} autogol` : ''}
                              {line.spectacularSaves ? ` • ${line.spectacularSaves} parate` : ''}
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
                {saveStatus === 'error' && saveError && (
                  <p className="mt-1.5 break-words rounded-xl bg-rose-500/10 px-2.5 py-1.5 text-[10px] font-bold leading-snug text-rose-100">{saveError}</p>
                )}
                {saveStatus === 'error' && (
                  <button
                    type="button"
                    onClick={() => {
                      saveAttemptedRunId.current = null;
                      setSaveError(null);
                      setSaveStatus('idle');
                      // Forza un nuovo tentativo dell'effetto di salvataggio.
                      setRunId((current) => current);
                    }}
                    className="mt-1.5 w-full rounded-xl border border-rose-300/40 bg-rose-500/15 py-1.5 text-[11px] font-black text-rose-100"
                  >
                    Riprova salvataggio classifica
                  </button>
                )}
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5 text-center text-[10px] font-bold text-slate-300">
                <div className="rounded-xl bg-black/25 px-1 py-1.5">Tiri<br /><span className="text-[12px] font-black text-white">{result.stats.bianchi.shots}-{result.stats.neri.shots}</span></div>
                <div className="rounded-xl bg-black/25 px-1 py-1.5">In porta<br /><span className="text-[12px] font-black text-white">{result.stats.bianchi.shotsOnTarget}-{result.stats.neri.shotsOnTarget}</span></div>
                <div className="rounded-xl bg-black/25 px-1 py-1.5">Possesso<br /><span className="text-[12px] font-black text-white">{result.stats.bianchi.possession}-{result.stats.neri.possession}%</span></div>
                <div className="rounded-xl bg-black/25 px-1 py-1.5">Parate<br /><span className="text-[12px] font-black text-white">{result.stats.bianchi.saves}-{result.stats.neri.saves}</span></div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <button type="button" onClick={startSimulation} className="liquid-btn-emerald flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-black text-white">
                  <RotateCcw className="h-4 w-4" /> Rigioca
                </button>
                <button type="button" onClick={startDraft} className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] py-2 text-xs font-black text-white">
                  <Users className="h-4 w-4" /> Cambia draft
                </button>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
