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
  SIMULATION_SLOTS,
  assessTeam,
  assignBestSlots,
  draftOptions,
  roleChemistry,
  simulateMatch,
  simulationEventIcon,
  simulatorPlayerFromCard,
  type DraftPick,
  type SimulationEvent,
  type SimulationResult,
  type SimulationSide,
  type SimulationSlot,
  type SimulatorPlayer,
} from '../../domain/matchSimulator';
import { computePlayerCard } from '../../domain/playerCard';
import { buildStoredSimulationResult } from '../../domain/simulationStats';
import { formatFantavoto } from '../../domain/fantavoto';
import { voteBadgeClass } from '../../domain/voteColor';
import { getSelectedPlayerIds } from '../../domain/selection';
import { getCardRatingPromptState } from '../../domain/cardRatingPrompt';
import type { Player } from '../../domain/types';

type SimulatorPhase = 'pool' | 'draft' | 'manual' | 'ready' | 'live' | 'finished' | 'summary';

const SLOT_LABEL: Record<SimulationSlot, string> = {
  POR: 'Portiere',
  DIF: 'Difensore',
  CEN: 'Centrocampista',
  EST: 'Esterno',
  ATT: 'Attaccante',
};

function chemistryLabel(points: number): string {
  if (points === 3) return 'Intesa perfetta';
  if (points === 2) return 'Buona intesa';
  if (points === 1) return 'Adattato';
  return 'Fuori ruolo';
}

function tierClasses(overall: number): string {
  if (overall >= 80) return 'border-amber-300/60 bg-gradient-to-b from-amber-300/30 via-amber-500/15 to-slate-950/70';
  if (overall >= 70) return 'border-slate-200/40 bg-gradient-to-b from-slate-200/25 via-slate-400/10 to-slate-950/70';
  if (overall >= 60) return 'border-orange-300/40 bg-gradient-to-b from-orange-400/25 via-orange-700/10 to-slate-950/70';
  return 'border-rose-300/40 bg-gradient-to-b from-rose-500/25 via-rose-900/10 to-slate-950/70';
}

function DraftCard({
  player,
  source,
  slot,
  onPick,
}: {
  player: SimulatorPlayer;
  source: Player;
  slot: SimulationSlot;
  onPick: () => void;
}) {
  const chemistry = roleChemistry(player, slot);
  const mainStats = Object.entries(player.stats).slice(0, 6);
  return (
    <button
      type="button"
      onClick={onPick}
      className={`simulator-draft-card min-w-0 rounded-[22px] border p-2 text-left shadow-xl transition active:scale-[0.97] ${tierClasses(player.overall)}`}
      aria-label={`Scegli ${player.name}, overall ${player.overall}, ${chemistryLabel(chemistry)}`}
    >
      <div className="flex items-start justify-between gap-1">
        <div>
          <div className="text-[23px] font-black leading-none text-white">
            {player.overall}
            {player.provisional ? <span className="align-top text-sm">*</span> : null}
          </div>
          <div className="mt-1 text-[11px] font-black tracking-widest text-emerald-200">{player.role}</div>
        </div>
        <PlayerAvatar
          name={source.name}
          color={source.color}
          avatarUrl={source.avatarUrl}
          className="h-11 w-11 border-2 border-white/25 text-base"
        />
      </div>
      <div className="mt-1.5 truncate text-[12px] font-black uppercase tracking-tight text-white">{player.name}</div>
      <div className="mt-1 flex items-center justify-between gap-1 text-[10px] font-bold">
        <span className={chemistry >= 2 ? 'text-emerald-300' : chemistry === 1 ? 'text-amber-300' : 'text-rose-300'}>
          {chemistryLabel(chemistry)}
        </span>
        <span className="rounded-full bg-black/35 px-1.5 py-0.5 text-white">+{chemistry} intesa</span>
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-x-1 gap-y-0.5 border-t border-white/15 pt-1.5 text-[10px] font-bold text-slate-200">
        {mainStats.map(([key, value]) => (
          <span key={key} className="whitespace-nowrap">
            {value} {key}
          </span>
        ))}
      </div>
    </button>
  );
}

function TeamColumn({
  title,
  side,
  picks,
  playersById,
  sourceById,
}: {
  title: string;
  side: SimulationSide;
  picks: DraftPick[];
  playersById: Map<string, SimulatorPlayer>;
  sourceById: Map<string, Player>;
}) {
  const assessment = assessTeam(picks, playersById);
  return (
    <section className="min-w-0 rounded-[22px] border border-white/10 bg-black/25 p-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className={`text-[12px] font-black uppercase tracking-wide ${side === 'bianchi' ? 'text-white' : 'text-slate-300'}`}>
          {title}
        </h4>
        <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-black text-white">
          {assessment.rating} • {assessment.chemistry}/{assessment.maxChemistry}
        </span>
      </div>
      <div className="mt-1.5 space-y-1">
        {SIMULATION_SLOTS.map((slot) => {
          const pick = picks.find((entry) => entry.slot === slot);
          const player = pick ? playersById.get(pick.playerId) : undefined;
          const source = pick ? sourceById.get(pick.playerId) : undefined;
          return (
            <div key={slot} className="flex min-w-0 items-center gap-1.5 rounded-lg bg-white/[0.05] px-1.5 py-1">
              <span className="w-7 shrink-0 text-[9px] font-black tracking-wide text-emerald-300">{slot}</span>
              {player && source ? (
                <>
                  <PlayerAvatar name={source.name} color={source.color} avatarUrl={source.avatarUrl} className="h-6 w-6 shrink-0 text-[9px]" />
                  <span className="min-w-0 flex-1 break-words text-[11px] font-bold leading-tight text-white">{player.name}</span>
                  <span className="shrink-0 text-[11px] font-black text-amber-200">{player.overall}</span>
                </>
              ) : (
                <span className="text-[11px] font-semibold text-slate-500">Da scegliere</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function sideAvatarClasses(side?: SimulationSide): string {
  return side === 'bianchi'
    ? 'border-2 border-white shadow-[0_0_0_2px_rgba(255,255,255,0.35)]'
    : 'border-2 border-slate-950 shadow-[0_0_0_2px_rgba(148,163,184,0.75)]';
}

function sideLabel(side?: SimulationSide): string {
  return side === 'bianchi' ? 'Bianchi' : side === 'neri' ? 'Neri' : 'Partita';
}

function SimulationEventCard({
  event,
  sourceById,
}: {
  event: SimulationEvent;
  sourceById: Map<string, Player>;
}) {
  const protagonist = event.playerId ? sourceById.get(event.playerId) : undefined;
  const secondary = event.secondaryPlayerId ? sourceById.get(event.secondaryPlayerId) : undefined;
  const protagonistName = event.playerName ?? protagonist?.name;
  const secondaryName = event.secondaryPlayerName ?? secondary?.name;
  const eventIcon = simulationEventIcon(event.type);

  return (
    <article
      className={`rounded-2xl border px-2.5 py-2 ${
        event.type === 'goal'
          ? 'border-emerald-300/50 bg-emerald-400/15'
          : 'border-white/10 bg-black/25'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div className="relative shrink-0" aria-hidden={!protagonistName}>
          {protagonistName ? (
            <PlayerAvatar
              name={protagonistName}
              color={protagonist?.color ?? 'from-emerald-400 to-cyan-500'}
              avatarUrl={protagonist?.avatarUrl}
              className={`h-10 w-10 text-sm ${sideAvatarClasses(event.side)}`}
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-white/30 text-[9px] font-black text-white">
              <span className="flex h-full flex-1 items-center justify-center bg-white text-slate-950">B</span>
              <span className="flex h-full flex-1 items-center justify-center bg-slate-950">N</span>
            </div>
          )}
          <span
            role="img"
            aria-label={eventIcon.label}
            title={eventIcon.label}
            className="absolute -bottom-1.5 -left-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-white/25 bg-slate-950 text-[13px] leading-none shadow-lg"
          >
            {eventIcon.emoji}
          </span>
          {secondaryName && (
            <div
              className="absolute -bottom-1 -right-1 rounded-full bg-slate-950 p-[1px]"
              title={`${secondaryName} • ${sideLabel(event.secondarySide)}`}
            >
              <PlayerAvatar
                name={secondaryName}
                color={secondary?.color ?? 'from-slate-400 to-slate-600'}
                avatarUrl={secondary?.avatarUrl}
                className={`h-[18px] w-[18px] text-[8px] ${sideAvatarClasses(event.secondarySide)}`}
              />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-[12px] font-black text-white">
              {protagonistName ?? 'Bianchi contro Neri'}
            </span>
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide ${
                event.side === 'bianchi'
                  ? 'bg-white text-slate-950'
                  : event.side === 'neri'
                    ? 'bg-slate-950 text-white ring-1 ring-slate-400/70'
                    : 'bg-white/10 text-slate-200'
              }`}
            >
              {sideLabel(event.side)}
            </span>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black ${
                event.type === 'goal' ? 'bg-emerald-400 text-slate-950' : 'bg-white/10 text-slate-200'
              }`}
            >
              {event.minute}'
            </span>
            {event.type === 'goal' && (
              <span className="shrink-0 text-[12px] font-black text-white">
                {event.score.bianchi}-{event.score.neri}
              </span>
            )}
          </div>
          {secondaryName && (
            <div className="mt-0.5 truncate text-[10px] font-bold text-slate-400">
              Tiro di {secondaryName} • {sideLabel(event.secondarySide)}
            </div>
          )}
          <p className="mt-0.5 text-[12px] font-semibold leading-snug text-slate-100">{event.text}</p>
        </div>
      </div>
    </article>
  );
}

export function MatchSimulator({ onBack }: { onBack: () => void }) {
  const {
    friends,
    cardRatings,
    sortedMatches,
    now,
    authUser,
    handleSaveSimulationResult,
    setActiveTab,
    setSelectedPlayerId,
  } = useBrotherhood();
  const activePlayers = useMemo(
    () => friends.filter((player) => !player.suspended && player.isProfileCompleted),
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

  const [phase, setPhase] = useState<SimulatorPhase>('pool');
  const [poolIds, setPoolIds] = useState<string[]>([]);
  const [picks, setPicks] = useState<DraftPick[]>([]);
  const [manualIds, setManualIds] = useState<string[]>([]);
  const [draftSeed, setDraftSeed] = useState(() => Date.now());
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [minute, setMinute] = useState(0);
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
  const visibleEvents = result?.events.filter((event) => event.minute <= Math.floor(minute)) ?? [];
  const liveScore = visibleEvents.length
    ? visibleEvents[visibleEvents.length - 1].score
    : { bianchi: 0, neri: 0 };

  useEffect(() => {
    if (!playing || phase !== 'live' || ratingGate) return;
    const timer = window.setInterval(() => {
      setMinute((current) => {
        const next = current + (90 / 40) * 0.1 * speed;
        if (next >= 90) {
          setPlaying(false);
          setPhase('finished');
          return 90;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [phase, playing, ratingGate, speed]);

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
    setResult(null);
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
    setResult(null);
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
    const simulation = simulateMatch({
      bianchi: picks,
      neri: opponents,
      players: pool,
      seed: Date.now(),
    });
    setResult(simulation);
    setRunId(
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    setSaveStatus('idle');
    setSaveError(null);
    saveAttemptedRunId.current = null;
    setMinute(0);
    setSpeed(1);
    setPlaying(true);
    setPhase('live');
  };

  const skipToEnd = () => {
    setMinute(90);
    setPlaying(false);
    setPhase('finished');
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
          Foot Draft • 90 minuti in circa 40 secondi
        </p>
      </div>
      <span className="shrink-0 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-black text-emerald-200">
        SOLO GIOCO
      </span>
    </header>
  );

  if (ratingGate) {
    const progressPercent = Math.round((ratingGate.ratedCount / ratingGate.totalCount) * 100);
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
                Valuta tutte le carte per giocare
              </h3>
              <p className="mx-auto mt-1 max-w-sm text-center text-xs leading-relaxed text-slate-300">
                Per usare il simulatore devi prima valutare i 6 parametri di tutti gli altri membri attivi.
                Appena completi l’ultima carta, il draft si sblocca subito.
              </p>

              <div className="mt-4 rounded-2xl bg-black/25 p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-extrabold text-white">Compagni valutati</span>
                  <span className="text-sm font-black tabular-nums text-amber-200">
                    {ratingGate.ratedCount}/{ratingGate.totalCount}
                  </span>
                </div>
                <div
                  className="mt-2 h-2 overflow-hidden rounded-full bg-black/45"
                  role="progressbar"
                  aria-label={`Compagni valutati ${ratingGate.ratedCount} su ${ratingGate.totalCount}`}
                  aria-valuemin={0}
                  aria-valuemax={ratingGate.totalCount}
                  aria-valuenow={ratingGate.ratedCount}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] font-bold text-slate-300">
                  {ratingGate.remainingCount === 1
                    ? `Manca solo ${ratingGate.nextPlayer.name}.`
                    : `Ti mancano ${ratingGate.remainingCount} compagni. Prossimo: ${ratingGate.nextPlayer.name}.`}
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
                    <span className="min-w-0 flex-1 break-words text-[12px] font-black leading-tight text-white">{player.name}</span>
                    <Star className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={openNextPlayer}
                className="mt-4 flex w-full items-center justify-center gap-1 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 active:scale-[0.98]"
              >
                Valuta ora {ratingGate.nextPlayer.name} <ChevronRight className="h-4 w-4" />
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

  const isMatchPhase = phase === 'live' || phase === 'finished';
  const isSummaryPhase = phase === 'summary';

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

      {phase === 'pool' && (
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

      {phase === 'draft' && (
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

      {phase === 'manual' && (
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

      {(phase === 'ready' || phase === 'live' || phase === 'finished') && (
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
              <button type="button" onClick={startSimulation} className="liquid-btn-emerald mt-3 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5.5 text-sm font-black text-white">
                <Play className="h-4 w-4" /> Simula partita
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

          {phase === 'summary' && result && (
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
