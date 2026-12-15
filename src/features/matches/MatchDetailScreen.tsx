import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  Clock,
  MapPin,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { AddToCalendarButtons } from '../../components/ui/AddToCalendarButtons';
import { formatPricePerPerson } from '../../domain/locations';
import { getMatchMvps } from '../../domain/playerInsights';
import { getDerivedMatchState } from '../../domain/matchState';
import { getEffectiveMatchRole, sortPlayersByMatchRole } from '../../domain/matchRoles';
import {
  getMemberCapacity,
  getPlayedPlayerIds,
  getSelectedPlayerIds,
  getSelectionStatus,
  getWaitlistPlayerIds,
} from '../../domain/selection';
import type { Player } from '../../domain/types';
import { MatchVotingSection } from '../voting/MatchVotingSection';
import { MatchManagementSection } from './MatchManagementSection';
import { MatchPitch } from './MatchPitch';
import { MatchVideoSection } from './MatchVideoSection';
import { ResultGoalsSection } from './ResultGoalsSection';
import { canEnterResult } from '../../domain/matchManagement';
import { voteColorClass } from '../../domain/voteColor';

export function MatchDetailScreen() {
  const {
    authUser,
    friends,
    now,
    selectedMatch: match,
    closeMatchDetail,
    openResultEntry,
    isAdmin,
    handleMatchSlotChange,
    handleGuestSlotChange,
    slotSavingMatchId,
  } = useBrotherhood();

  if (!match) {
    return (
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="liquid-glass rounded-[30px] p-6">
          <CalendarDays className="mx-auto mb-3 h-8 w-8 text-emerald-300" />
          <h2 className="text-base font-bold text-white">Partita non trovata</h2>
          <p className="mt-1 text-xs text-slate-300">
            Potrebbe essere stata rimossa o non essere ancora caricata.
          </p>
          <button
            type="button"
            onClick={closeMatchDetail}
            className="liquid-btn-emerald mt-4 rounded-2xl px-4 py-2.5 text-xs font-bold text-white"
          >
            Torna alle partite
          </button>
        </div>
      </div>
    );
  }

  const state = getDerivedMatchState(match, now);
  const playerById = new Map(friends.map((player) => [player.id, player]));
  const selectedIds = getSelectedPlayerIds(match);
  const waitlistIds = getWaitlistPlayerIds(match);
  const hasPlayedList = match.status !== 'scheduled' && Boolean(match.playedPlayerIds?.length);
  const pitchPlayerIds = hasPlayedList ? getPlayedPlayerIds(match) : selectedIds;
  const pitchPlayers = pitchPlayerIds
    .map((id) => playerById.get(id))
    .filter((player): player is Player => Boolean(player));
  const listedPlayers = sortPlayersByMatchRole(match, pitchPlayers);
  const waitlist = waitlistIds
    .map((id) => playerById.get(id))
    .filter((player): player is Player => Boolean(player));
  const capacity = getMemberCapacity(match.mode, match.guestCount);
  const mySelectionStatus = authUser
    ? getSelectionStatus(match, authUser.uid)
    : { kind: 'not-confirmed' as const };
  const title = match.mode === '5v5' ? 'Bianchi vs Neri' : 'Brotherhood vs Esterni';
  const scoreLabels =
    match.mode === '5v5'
      ? { teamA: 'Bianchi', teamB: 'Neri' }
      : { teamA: 'Brotherhood', teamB: 'Esterni' };
  const mvps = getMatchMvps(match);

  return (
    <div className="relative z-10 flex flex-1 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 pb-3 pt-[calc(env(safe-area-inset-top)+12px)]">
        <button
          type="button"
          onClick={closeMatchDetail}
          className="liquid-glass-subtle flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-white transition-transform active:scale-95"
        >
          <ArrowLeft className="h-4 w-4 text-emerald-300" />
          <span>Partite</span>
        </button>
        <div className="min-w-0 px-2 text-center">
          <h2 className="truncate text-sm font-bold text-white">Dettaglio partita</h2>
          <span className="text-[11px] font-medium text-emerald-300">
            {match.mode} • {state.label}
          </span>
        </div>
        <div className="w-[76px] shrink-0" />
      </header>

      <main className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-5 py-4 pb-[calc(env(safe-area-inset-bottom)+32px)]">
        <section className="liquid-glass rounded-[30px] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                  match.mode === '5v5'
                    ? 'border-emerald-300/30 bg-emerald-400/15 text-emerald-200'
                    : 'border-cyan-300/30 bg-cyan-400/15 text-cyan-200'
                }`}
              >
                {match.mode === '5v5' ? <Users className="h-3 w-3" /> : <Swords className="h-3 w-3" />}
                {match.mode} • {title}
              </span>
              <h3 className="mt-2 text-lg font-bold tracking-tight text-white">{match.dateLabel}</h3>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-emerald-300" /> Ore {match.time}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-cyan-300" /> {match.location}
                </span>
              </div>
              {formatPricePerPerson(match, listedPlayers.length + (match.mode === '5v5' ? match.guestCount : 0)) && (
                <p className="mt-1 text-[12px] font-bold text-emerald-300">Quota campo: {formatPricePerPerson(match, listedPlayers.length + (match.mode === '5v5' ? match.guestCount : 0))}</p>
              )}
              <p className="mt-1 text-[11px] text-slate-500">Creata da {match.createdByName}</p>
            </div>
            <span className="shrink-0 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white">
              {state.label}
            </span>
          </div>

          {(match.status !== 'scheduled' || match.resultEntered) && (
            <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3 text-center">
              <div>
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {scoreLabels.teamA}
                </span>
                <span className="text-2xl font-extrabold text-white">{match.score.teamA}</span>
              </div>
              <span className="font-bold text-slate-500">—</span>
              <div>
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {scoreLabels.teamB}
                </span>
                <span className="text-2xl font-extrabold text-white">{match.score.teamB}</span>
              </div>
            </div>
          )}

          {match.status === 'scheduled' && (
            <AddToCalendarButtons
              match={match}
              confirmedNames={listedPlayers.map((player) => player.name)}
            />
          )}

          {mvps.length > 0 && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-amber-300/40 bg-amber-400/15 px-4 py-3">
              <Trophy className="h-6 w-6 shrink-0 text-amber-300" />
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
                  {mvps.length > 1 ? 'MVP condivisi' : 'MVP della partita'}
                </p>
                <p className="truncate text-sm font-bold text-white">
                  {mvps.map((mvp) => playerById.get(mvp.playerId)?.name ?? 'Membro').join(' • ')}
                  <span className={`ml-2 ${voteColorClass(mvps[0].vote)}`}>{mvps[0].vote.toFixed(2)}</span>
                </p>
                <p className="text-[11px] text-amber-100/70">
                  Media più alta; a parità spareggiano i gol, poi MVP condiviso.
                </p>
              </div>
            </div>
          )}

          {canEnterResult(match, authUser?.uid, authUser?.email) && match.status === 'scheduled' && state.isEnded && !match.resultEntered && (
            <button
              type="button"
              onClick={() => openResultEntry(match.id)}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-300/30 bg-amber-400/15 py-3 text-xs font-bold text-amber-100 active:scale-[0.98]"
            >
              <ClipboardList className="h-4 w-4" /> Segna risultato{isAdmin && match.createdBy !== authUser?.uid ? ' (admin)' : ''}
            </button>
          )}
        </section>

        <section className="liquid-glass rounded-[30px] p-4">
          <div className="mb-3 flex items-center justify-between gap-3 px-1">
            <div>
              <h3 className="text-base font-bold text-white">
                {match.mode === '5v5' ? 'Formazione Bianchi vs Neri' : 'Formazione Brotherhood'}
              </h3>
              <p className="text-[12px] text-slate-400">
                {state.isEnded
                  ? isAdmin && match.status === 'scheduled'
                    ? 'Partita terminata: solo tu admin puoi ancora correggere squadre e slot.'
                    : 'Partita terminata: formazione in sola lettura.'
                  : 'Tutti i membri possono formare le squadre: tocca un giocatore o un esterno, poi uno slot libero.'}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
              {listedPlayers.length}/{capacity} {hasPlayedList ? 'giocanti' : 'convocati'}
            </span>
          </div>

          <MatchPitch
            match={match}
            players={pitchPlayers}
            currentUserId={authUser?.uid}
            canManageFormation
            editable={match.status === 'scheduled' && (!state.isEnded || isAdmin)}
            slotSaving={slotSavingMatchId === match.id}
            onMovePlayer={(playerId, playerName, slotId, slotLabel) =>
              handleMatchSlotChange(match.id, playerId, slotId, slotLabel, playerName)
            }
            onMoveGuest={(guestId, guestIndex, slotId, slotLabel) =>
              handleGuestSlotChange(match.id, guestId, guestIndex, slotId, slotLabel)
            }
          />
        </section>

        <section className="liquid-glass-subtle space-y-2 rounded-[24px] p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              {hasPlayedList ? 'Giocanti' : 'Convocati'} {listedPlayers.length}/{capacity}
            </h3>
            {match.status === 'scheduled' && (
              <span className={`rounded-full border px-2.5 py-1 text-[12px] font-bold ${mySelectionStatus.kind === 'selected' ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-200' : mySelectionStatus.kind === 'waitlist' ? 'border-amber-300/40 bg-amber-400/15 text-amber-200' : 'border-white/15 bg-white/10 text-slate-300'}`}>
                {mySelectionStatus.kind === 'selected'
                  ? 'Convocato'
                  : mySelectionStatus.kind === 'waitlist'
                    ? `Lista d’attesa #${mySelectionStatus.position}`
                    : 'Non confermato'}
              </span>
            )}
          </div>
          {listedPlayers.length ? (
            <div className="flex flex-wrap gap-1.5">
              {listedPlayers.map((player) => (
                <span
                  key={player.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[12px] font-semibold text-slate-200"
                >
                  {player.name}
                  <span className="rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                    {getEffectiveMatchRole(match, player)}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[12px] text-slate-300">Nessun convocato ancora.</p>
          )}
          {match.status === 'scheduled' && (
            <>
              <p className="text-[12px] text-slate-400">
                <strong className="text-amber-300">Lista d’attesa:</strong>{' '}
                {waitlist.length
                  ? waitlist
                      .map(
                        (player, index) =>
                          `${index + 1}. ${player.name} (${getEffectiveMatchRole(match, player)})`,
                      )
                      .join(' · ')
                  : 'nessuno'}
              </p>
              <p className="text-[11px] text-slate-500">
                Entrano in campo i primi che confermano; se un convocato si ritira, sale il primo in lista d’attesa.
                {mySelectionStatus.kind === 'waitlist'
                  ? ' Finché sei in lista d’attesa non puoi occupare uno slot del campo.'
                  : ''}
              </p>
            </>
          )}
        </section>

        <MatchManagementSection
          key={`${match.id}-${match.isoDate}-${match.time}-${match.location}`}
          match={match}
          isEnded={state.isEnded}
        />

        <MatchVideoSection match={match} />

        <ResultGoalsSection key={`${match.id}-${JSON.stringify(match.goalsByUser)}-${JSON.stringify(match.ownGoalsByUser ?? {})}-${JSON.stringify(match.guestGoalsByGuest ?? {})}-${JSON.stringify(match.guestOwnGoalsByGuest ?? {})}-${JSON.stringify(match.savesByUser ?? {})}-${JSON.stringify(match.penaltySavesByUser ?? {})}`} match={match} />
        <MatchVotingSection match={match} />
      </main>
    </div>
  );
}
