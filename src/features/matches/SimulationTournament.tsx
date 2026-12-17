import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock3,
  Crown,
  DoorOpen,
  Download,
  LogOut,
  MessageCircle,
  Play,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import type { SimulatorPlayer } from '../../domain/matchSimulator';
import { buildTournamentVictoryShareModel } from '../../domain/shareTournament';
import {
  isActiveSimulationTournament,
  isSimulationTournamentExpired,
  isTournamentMatchPlayable,
  selectMySimulationTournament,
  tournamentStageLabel,
  type SimulationTournament as Tournament,
  type SimulationTournamentMatch,
  type SimulationTournamentStage,
} from '../../domain/simulationTournaments';
import type { Player } from '../../domain/types';
import { renderTournamentVictoryPng } from '../../infrastructure/share/tournamentVictoryImage';
import { OnlineMatchSimulator } from './OnlineMatchSimulator';

function countdownLabel(targetMs: number | undefined, nowMs: number): string {
  if (!targetMs) return '';
  const seconds = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours) return `${hours}h ${minutes}m`;
  return minutes ? `${minutes}:${String(rest).padStart(2, '0')}` : `${rest}s`;
}

export function SimulationTournament({
  poolPlayers,
  sourceById,
}: {
  poolPlayers: SimulatorPlayer[];
  sourceById: Map<string, Player>;
}) {
  const {
    authUser,
    friends,
    simulationRooms,
    simulationTournaments,
    handleCreateSimulationTournament,
    handleJoinSimulationTournament,
    handleLeaveSimulationTournament,
    handleStartSimulationTournament,
    handleOpenSimulationTournamentMatch,
    handleSyncSimulationTournamentMatch,
    handleExpireSimulationTournament,
  } = useBrotherhood();
  const uid = authUser?.uid ?? '';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openMatch, setOpenMatch] = useState<{
    tournamentId: string;
    matchId: string;
    roomId: string;
  } | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const [showWhatsappFallback, setShowWhatsappFallback] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedTournamentIds, setDismissedTournamentIds] = useState<Set<string>>(
    () => new Set(),
  );
  const expireAttempted = useRef(new Set<string>());
  const syncAttempted = useRef(new Set<string>());

  const friendById = useMemo(
    () => new Map(friends.map((player) => [player.id, player])),
    [friends],
  );
  const storedDismissedTournamentIds = useMemo(() => {
    if (!uid) return new Set<string>();
    try {
      const raw = window.localStorage.getItem(`flegrea-tournament-dismissed:${uid}`);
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
  const dismissedIds = dismissedTournamentIds.size
    ? dismissedTournamentIds
    : storedDismissedTournamentIds;
  const myTournament = useMemo(
    () =>
      selectMySimulationTournament(
        simulationTournaments.filter((tournament) => !dismissedIds.has(tournament.id)),
        uid,
      ),
    [dismissedIds, simulationTournaments, uid],
  );
  const openTournaments = useMemo(
    () =>
      simulationTournaments.filter(
        (tournament) =>
          tournament.status === 'lobby' &&
          !tournament.participantIds.includes(uid) &&
          !isSimulationTournamentExpired(tournament, nowMs),
      ),
    [nowMs, simulationTournaments, uid],
  );
  const finishedTournaments = useMemo(
    () =>
      simulationTournaments
        .filter((tournament) => tournament.status === 'finished')
        .slice(0, 5),
    [simulationTournaments],
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    simulationTournaments
      .filter((tournament) => isSimulationTournamentExpired(tournament, nowMs))
      .forEach((tournament) => {
        if (expireAttempted.current.has(tournament.id)) return;
        expireAttempted.current.add(tournament.id);
        void handleExpireSimulationTournament(tournament.id).catch(() => undefined);
      });
  }, [handleExpireSimulationTournament, nowMs, simulationTournaments]);

  // Avanzamento automatico anche se chi ha finito ha chiuso l'app:
  // il primo partecipante che riapre il torneo sincronizza la stanza.
  useEffect(() => {
    if (!myTournament || myTournament.status !== 'active') return;
    myTournament.matches
      .filter((match) => !match.winnerUid && match.roomId)
      .forEach((match) => {
        const room = simulationRooms.find((item) => item.id === match.roomId);
        if (!room || (room.status !== 'finished' && room.status !== 'abandoned')) return;
        const key = `${myTournament.id}:${match.id}:${room.status}:${room.updatedAtMs ?? 0}`;
        if (syncAttempted.current.has(key)) return;
        syncAttempted.current.add(key);
        void handleSyncSimulationTournamentMatch(myTournament.id, match.id).catch(
          () => undefined,
        );
      });
  }, [handleSyncSimulationTournamentMatch, myTournament, simulationRooms]);

  const run = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : 'Operazione non riuscita. Riprova.',
      );
    } finally {
      setBusy(false);
    }
  };

  const errorBanner = error ? (
    <p
      role="alert"
      className="mb-2 rounded-2xl border border-rose-300/35 bg-rose-500/15 px-3 py-2 text-[11px] font-bold leading-snug text-rose-100"
    >
      {error}
    </p>
  ) : null;

  const nameOf = (playerUid: string) =>
    friendById.get(playerUid)?.name ??
    myTournament?.poolPlayers.find((player) => player.id === playerUid)?.name ??
    'Da definire';

  const shareVictory = async (tournament: Tournament) => {
    if (shareBusy || tournament.championUid !== uid) return;
    const model = buildTournamentVictoryShareModel(tournament, friends);
    if (!model) return;
    setShareBusy(true);
    setShareMessage('');
    setShowWhatsappFallback(false);
    try {
      const blob = await renderTournamentVictoryPng(model);
      const file = new File([blob], model.fileName, { type: 'image/png' });
      // Solo immagine: niente title/text/descrizione precompilata.
      const shareData: ShareData = { files: [file] };
      if (typeof navigator.share === 'function' && navigator.canShare?.(shareData)) {
        await navigator.share(shareData);
        setShareMessage('Foto vittoria condivisa.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = model.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      const opened = window.open('https://wa.me/', '_blank', 'noopener,noreferrer');
      setShowWhatsappFallback(!opened);
      setShareMessage('Immagine PNG scaricata: allegala nella chat WhatsApp.');
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === 'AbortError') return;
      setShareMessage('Condivisione non riuscita: riprova tra un attimo.');
    } finally {
      setShareBusy(false);
    }
  };

  if (openMatch) {
    return (
      <div>
        {errorBanner}
        <button
          type="button"
          onClick={() => setOpenMatch(null)}
          className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-amber-300/35 bg-amber-400/10 py-2 text-xs font-black text-amber-100"
        >
          <Trophy className="h-4 w-4" /> Tabellone torneo
        </button>
        <OnlineMatchSimulator
          poolPlayers={poolPlayers}
          sourceById={sourceById}
          tournamentRoomId={openMatch.roomId}
          onReturnToTournament={() => setOpenMatch(null)}
        />
      </div>
    );
  }

  const matchCard = (tournament: Tournament, match: SimulationTournamentMatch) => {
    const mine = match.playerAUid === uid || match.playerBUid === uid;
    const room = match.roomId
      ? simulationRooms.find((item) => item.id === match.roomId)
      : undefined;
    const roomExpired = room?.status === 'expired' || room?.status === 'cancelled';
    const playable = isTournamentMatchPlayable(match) && tournament.status === 'active';
    const rows = [
      { playerUid: match.playerAUid, score: match.scoreA, penalty: match.penaltyA },
      { playerUid: match.playerBUid, score: match.scoreB, penalty: match.penaltyB },
    ];
    return (
      <article
        key={match.id}
        className={`rounded-2xl border p-2.5 ${
          mine && playable
            ? 'border-amber-300/50 bg-amber-400/10'
            : 'border-white/10 bg-black/25'
        }`}
      >
        <div className="space-y-1">
          {rows.map((row) => {
            const player = friendById.get(row.playerUid);
            const winner = match.winnerUid === row.playerUid && Boolean(row.playerUid);
            const withdrawn = tournament.withdrawnIds.includes(row.playerUid);
            return (
              <div
                key={row.playerUid || `${match.id}-empty-${row.score}`}
                className={`flex min-w-0 items-center gap-2 rounded-xl px-2 py-1.5 ${
                  winner ? 'bg-emerald-400/15' : 'bg-white/[0.03]'
                }`}
              >
                {player ? (
                  <PlayerAvatar
                    name={player.name}
                    color={player.color}
                    avatarUrl={player.avatarUrl}
                    className="h-8 w-8 shrink-0 text-xs"
                  />
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-500">
                    <Users className="h-4 w-4" />
                  </span>
                )}
                <span
                  className={`min-w-0 flex-1 truncate text-[12px] font-black ${
                    winner ? 'text-white' : 'text-slate-300'
                  }`}
                >
                  {row.playerUid ? nameOf(row.playerUid) : 'Da definire'}
                  {row.playerUid === uid ? ' • Tu' : ''}
                  {withdrawn ? ' • ritirato' : ''}
                </span>
                {winner && <Crown className="h-4 w-4 shrink-0 text-amber-300" />}
                <span className="shrink-0 text-sm font-black tabular-nums text-white">
                  {match.winnerUid
                    ? match.forfeitedBy
                      ? winner
                        ? '✓'
                        : '—'
                      : row.score
                    : room && (room.status === 'live' || room.status === 'draft')
                      ? '•'
                      : '—'}
                  {match.winnerUid && (match.penaltyA || match.penaltyB)
                    ? ` (${row.penalty})`
                    : ''}
                </span>
              </div>
            );
          })}
        </div>
        <p className="mt-1.5 text-center text-[10px] font-bold text-slate-400">
          {match.winnerUid
            ? match.forfeitedBy
              ? `Passa ${nameOf(match.winnerUid)} a tavolino`
              : match.penaltyA || match.penaltyB
                ? `Rigori ${match.penaltyA}-${match.penaltyB} • passa ${nameOf(match.winnerUid)}`
                : `Passa ${nameOf(match.winnerUid)}`
            : !match.playerAUid || !match.playerBUid
              ? 'In attesa dei vincitori precedenti'
              : roomExpired
                ? 'Stanza scaduta prima del draft: riaprila quando siete pronti'
                : room?.status === 'live'
                  ? 'Partita simulata in corso'
                  : room?.status === 'draft'
                    ? 'Draft a turni in corso'
                    : room?.status === 'ready'
                      ? 'Stanza aperta: entrate e segnate Pronto'
                      : 'Si gioca quando entrambi siete pronti'}
        </p>
        {mine && playable && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const roomId = await handleOpenSimulationTournamentMatch(
                  tournament.id,
                  match.id,
                );
                setOpenMatch({ tournamentId: tournament.id, matchId: match.id, roomId });
              })
            }
            className="liquid-btn-emerald mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-black text-white disabled:opacity-40"
          >
            <Swords className="h-4 w-4" />
            {roomExpired
              ? 'Riapri sfida'
              : room
                ? 'Entra nella sfida'
                : 'Apri sfida'}
          </button>
        )}
      </article>
    );
  };

  const bracket = (tournament: Tournament) => (
    <div className="space-y-3">
      {(['quarter', 'semi', 'final'] as SimulationTournamentStage[]).map((stage) => (
        <section key={stage}>
          <h5 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-amber-200">
            <Trophy className="h-3.5 w-3.5" /> {tournamentStageLabel(stage)}
          </h5>
          <div className={stage === 'quarter' ? 'grid grid-cols-1 gap-1.5 min-[430px]:grid-cols-2' : 'space-y-1.5'}>
            {tournament.matches
              .filter((match) => match.stage === stage)
              .sort((a, b) => a.index - b.index)
              .map((match) => matchCard(tournament, match))}
          </div>
        </section>
      ))}
    </div>
  );

  if (!myTournament || !isActiveSimulationTournament(myTournament)) {
    const poolAverage = poolPlayers.length
      ? Math.round(poolPlayers.reduce((sum, player) => sum + player.overall, 0) / poolPlayers.length)
      : 0;
    return (
      <div>
        {errorBanner}
        {myTournament?.status === 'finished' && (
          <section className="mb-3 rounded-[24px] border border-amber-300/40 bg-amber-400/10 p-3 text-center">
            <Trophy className="mx-auto h-9 w-9 text-amber-300" />
            <h4 className="mt-1 text-base font-black text-white">
              Campione: {nameOf(myTournament.championUid)}
            </h4>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-300">
              Torneo da 8 concluso. Il tabellone resta nello storico qui sotto.
            </p>
            {myTournament.championUid === uid && (
              <>
                <button
                  type="button"
                  disabled={shareBusy}
                  onClick={() => void shareVictory(myTournament)}
                  className="liquid-btn-emerald mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-black text-white disabled:opacity-40"
                >
                  {shareBusy ? (
                    <Download className="h-4 w-4 animate-pulse" />
                  ) : (
                    <MessageCircle className="h-4 w-4" />
                  )}
                  {shareBusy ? 'Creo foto vittoria…' : 'Condividi foto vittoria su WhatsApp'}
                </button>
                {shareMessage && (
                  <p className="mt-1.5 flex items-center justify-center gap-1 text-[11px] font-bold text-emerald-200">
                    <Check className="h-3.5 w-3.5" /> {shareMessage}
                  </p>
                )}
                {showWhatsappFallback && (
                  <a
                    href="https://wa.me/"
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-300/35 bg-emerald-400/15 py-2.5 text-xs font-bold text-emerald-100"
                  >
                    <MessageCircle className="h-4 w-4" /> Apri WhatsApp
                  </a>
                )}
              </>
            )}
            <div className="mt-3 text-left">{bracket(myTournament)}</div>
          </section>
        )}

        <section className="rounded-[24px] border border-amber-300/25 bg-amber-400/10 p-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-200">
              <Trophy className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-black text-white">Torneo online da 8</h4>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
                Quarti, semifinali e finale. Ogni sfida usa draft a turni e partita
                simulata; pareggio deciso ai rigori.
              </p>
            </div>
          </div>
          <p className="mt-2 truncate text-[10px] font-bold text-slate-400">
            Pool {poolPlayers.length}/10 • media {poolAverage || '—'} •{' '}
            {poolPlayers.map((player) => player.name).join(', ')}
          </p>
          <button
            type="button"
            disabled={busy || poolPlayers.length !== 10}
            onClick={() => void run(() => handleCreateSimulationTournament(poolPlayers))}
            className="liquid-btn-emerald mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-black text-white disabled:opacity-40"
          >
            <DoorOpen className="h-4 w-4" /> Crea torneo
          </button>
          <p className="mt-1.5 text-center text-[10px] font-semibold text-slate-500">
            Solo carte complete • una partecipazione attiva • lobby 30 minuti
          </p>
        </section>

        <h4 className="mt-3 flex items-center gap-1.5 text-[12px] font-black uppercase tracking-wide text-white">
          <Users className="h-4 w-4 text-amber-300" /> Tornei aperti
        </h4>
        {openTournaments.length === 0 ? (
          <p className="mt-1.5 rounded-2xl bg-black/25 px-3 py-2.5 text-center text-[11px] font-semibold text-slate-400">
            Nessun torneo aperto ora. Creane uno e aspetta altri 7 compagni sbloccati.
          </p>
        ) : (
          <div className="mt-1.5 space-y-1.5">
            {openTournaments.map((tournament) => {
              const host = friendById.get(tournament.hostUid);
              return (
                <article
                  key={tournament.id}
                  className="flex min-w-0 items-center gap-2.5 rounded-2xl border border-white/10 bg-black/25 p-2.5"
                >
                  {host && (
                    <PlayerAvatar
                      name={host.name}
                      color={host.color}
                      avatarUrl={host.avatarUrl}
                      className="h-10 w-10 shrink-0 text-sm"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-black text-white">
                      Torneo di {host?.name ?? 'un compagno'}
                    </p>
                    <p className="mt-0.5 text-[10px] font-bold text-slate-400">
                      {tournament.participantIds.length}/8 dentro • scade tra{' '}
                      {countdownLabel(tournament.expiresAtMs, nowMs)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy || tournament.participantIds.length >= 8}
                    onClick={() => void run(() => handleJoinSimulationTournament(tournament.id))}
                    className="liquid-btn-emerald shrink-0 rounded-full px-3 py-2 text-[11px] font-black text-white disabled:opacity-40"
                  >
                    Unisciti
                  </button>
                </article>
              );
            })}
          </div>
        )}

        {finishedTournaments.length > 0 && (
          <>
            <h4 className="mt-3 flex items-center gap-1.5 text-[12px] font-black uppercase tracking-wide text-white">
              <Crown className="h-4 w-4 text-amber-300" /> Storico campioni
            </h4>
            <div className="mt-1.5 space-y-1">
              {finishedTournaments.map((tournament) => (
                <p
                  key={tournament.id}
                  className="truncate rounded-xl bg-black/25 px-2.5 py-1.5 text-[11px] font-bold text-slate-300"
                >
                  🏆 {nameOf(tournament.championUid)}
                  {tournament.finishedAtMs
                    ? ` • ${new Date(tournament.finishedAtMs).toLocaleDateString('it-IT')}`
                    : ''}
                </p>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  const tournament = myTournament;
  const isHost = tournament.hostUid === uid;
  const eliminated = tournament.matches.some((match) => match.loserUid === uid);
  const withdrawn = tournament.withdrawnIds.includes(uid);

  return (
    <div>
      {errorBanner}
      <section className="rounded-[24px] border border-amber-300/30 bg-amber-400/10 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="flex items-center gap-1.5 text-sm font-black text-white">
              <Trophy className="h-4 w-4 text-amber-300" />
              {tournament.status === 'lobby' ? 'Lobby torneo da 8' : 'Torneo online da 8'}
            </h4>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
              {tournament.status === 'lobby'
                ? isHost
                  ? 'Quando siete 8, avvia: sorteggio automatico dei quarti.'
                  : `Aspetta che ${nameOf(tournament.hostUid)} avvii a 8 partecipanti.`
                : eliminated || withdrawn
                  ? 'Sei fuori dal torneo: puoi seguire il tabellone live.'
                  : 'Apri la tua sfida quando vuoi: parte quando entrambi segnate Pronto.'}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/30 px-2 py-1 text-[10px] font-black text-slate-300">
            <Clock3 className="h-3.5 w-3.5" />
            {countdownLabel(tournament.expiresAtMs, nowMs)}
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-4 gap-1.5" aria-label="Partecipanti torneo">
          {Array.from({ length: 8 }, (_, index) => {
            const participantUid = tournament.participantIds[index];
            const player = participantUid ? friendById.get(participantUid) : undefined;
            return (
              <div
                key={participantUid ?? `empty-${index}`}
                className="min-w-0 rounded-2xl border border-white/10 bg-black/25 px-1.5 py-2 text-center"
              >
                {player ? (
                  <PlayerAvatar
                    name={player.name}
                    color={player.color}
                    avatarUrl={player.avatarUrl}
                    className="mx-auto h-9 w-9 text-xs"
                  />
                ) : (
                  <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-slate-500">
                    <Users className="h-4 w-4" />
                  </span>
                )}
                <p className="mt-1 truncate text-[10px] font-black text-white">
                  {participantUid ? nameOf(participantUid) : 'Libero'}
                </p>
                <p className="truncate text-[9px] font-bold text-slate-500">
                  {participantUid === tournament.hostUid
                    ? 'Host'
                    : participantUid === uid
                      ? 'Tu'
                      : participantUid
                        ? 'Dentro'
                        : `${index + 1}/8`}
                </p>
              </div>
            );
          })}
        </div>

        {tournament.status === 'lobby' && isHost && (
          <button
            type="button"
            disabled={busy || tournament.participantIds.length !== 8}
            onClick={() => void run(() => handleStartSimulationTournament(tournament.id))}
            className="liquid-btn-emerald mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-black text-white disabled:opacity-40"
          >
            <Play className="h-4 w-4" />
            {tournament.participantIds.length === 8
              ? 'Avvia torneo e sorteggia'
              : `Avvia torneo (${tournament.participantIds.length}/8)`}
          </button>
        )}

        {confirmLeave ? (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await handleLeaveSimulationTournament(tournament.id);
                  if (tournament.status === 'active') {
                    const next = new Set(dismissedIds);
                    next.add(tournament.id);
                    setDismissedTournamentIds(next);
                    try {
                      window.localStorage.setItem(
                        `flegrea-tournament-dismissed:${uid}`,
                        JSON.stringify([...next].slice(-20)),
                      );
                    } catch {
                      // Dismissione in memoria sufficiente per la sessione.
                    }
                  }
                  setConfirmLeave(false);
                })
              }
              className="rounded-2xl bg-rose-500 py-2.5 text-xs font-black text-white disabled:opacity-40"
            >
              {tournament.status === 'lobby' ? 'Sì, esci' : 'Sì, ritirati'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmLeave(false)}
              className="rounded-2xl border border-white/10 bg-white/[0.06] py-2.5 text-xs font-black text-white"
            >
              Resta
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmLeave(true)}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-300/30 bg-rose-500/10 py-2.5 text-xs font-black text-rose-100 disabled:opacity-40"
          >
            <LogOut className="h-4 w-4" />
            {tournament.status === 'lobby'
              ? isHost
                ? 'Esci e passa host'
                : 'Esci dal torneo'
              : eliminated || withdrawn
                ? 'Lascia il tabellone'
                : 'Ritirati dal torneo'}
          </button>
        )}
        {tournament.status === 'active' && !eliminated && !withdrawn && (
          <p className="mt-1.5 text-center text-[10px] font-semibold text-slate-500">
            Ritiro = avversario passa a tavolino. Stanza scaduta prima del draft = riapribile.
          </p>
        )}
      </section>

      {tournament.status === 'active' && (
        <div className="mt-3">{bracket(tournament)}</div>
      )}
    </div>
  );
}
