import {
  CalendarPlus,
  Check,
  ChevronRight,
  ClipboardList,
  Clock,
  Flame,
  HelpCircle,
  MapPin,
  MessageCircle,
  Star,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { AddToCalendarButtons } from '../../components/ui/AddToCalendarButtons';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { PollSection } from '../polls/PollSection';
import { PushPromptBanner } from './PushPromptBanner';
import { CardRatingPromptBanner } from './CardRatingPromptBanner';
import { getDerivedMatchState } from '../../domain/matchState';
import { getMatchPhase } from '../../domain/matchPhase';
import { canEnterResult } from '../../domain/matchManagement';
import { formatVotingCountdown, formatVotingDeadline } from '../../domain/voting';
import { getPlayedPlayerIds } from '../../domain/selection';
import { getEffectiveMatchRole } from '../../domain/matchRoles';
import { formatMatchCountdown } from '../../domain/matchState';
import type { MatchRecord } from '../../domain/types';
import { gennaroWhatsappUrl, isInnaroLocation } from '../../domain/whatsappBooking';
import { voteColorClass } from '../../domain/voteColor';

/**
 * Countdown live della partita in Home: tick locale ogni secondo,
 * così si ri-renderizza solo questa pillola e non tutta la schermata.
 */
function MatchCountdown({ match }: { match: MatchRecord }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [match.id, match.isoDate, match.time]);

  const label = formatMatchCountdown(match, nowMs);
  if (!label) return null;
  const inProgress = label.startsWith('In corso');
  return (
    <span
      role="timer"
      aria-label={label}
      className={`flex w-full items-center justify-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-center text-sm font-semibold tabular-nums ${
        inProgress ? 'text-amber-200/90' : 'text-slate-400'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${inProgress ? 'animate-pulse bg-amber-300' : 'bg-emerald-300/70'}`} />
      {label}
    </span>
  );
}

export function HomeScreen() {
  const {
    setScreenMode,
    setActiveTab,
    authUser,
    profile,
    isAdmin,
    isTestAccountUser,
    friends,
    upcomingMatch,
    sortedMatches,
    openVotingMatches,
    resultCandidate,
    myRsvp,
    guestCount,
    openMatchDetail,
    handleRsvpChange,
    handleGuestCountChange,
    coreConfirmed,
    memberCapacity,
    selectedPlayerIds,
    waitlistPlayerIds,
    mySelectionStatus,
    totalReadyMatch,
    maxPlayersMatch,
    myStats,
    dataError,
    now,
  } = useBrotherhood();

  const playerById = new Map(friends.map((player) => [player.id, player]));
  const selectedPlayers = selectedPlayerIds
    .map((id) => playerById.get(id))
    .filter((player): player is NonNullable<typeof player> => Boolean(player));
  const waitlistPlayers = waitlistPlayerIds
    .map((id) => playerById.get(id))
    .filter((player): player is NonNullable<typeof player> => Boolean(player));
  const canManageUpcoming = isAdmin;
  const gennaroUrl = upcomingMatch
    ? gennaroWhatsappUrl(upcomingMatch, new Date(now))
    : null;
  const upcomingIsInnaro = upcomingMatch ? isInnaroLocation(upcomingMatch.location) : false;
  const pendingResultMatches = isTestAccountUser
    ? []
    : sortedMatches.filter(
        (match) =>
          match.status === 'scheduled' &&
      getDerivedMatchState(match, now).isEnded &&
      (isAdmin ||
        canEnterResult(match, authUser?.uid, authUser?.email) ||
        getPlayedPlayerIds(match).includes(authUser?.uid ?? '')),
  );

  return (
    <>
      <div className="flex items-center gap-3 px-1">
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          aria-label="Vai al tuo profilo"
          className="shrink-0 rounded-full ring-2 ring-emerald-300/40 transition-transform active:scale-95"
        >
          <PlayerAvatar
            name={profile?.name || 'Membro'}
            color={profile?.avatarGradient || 'from-emerald-400 to-cyan-500'}
            avatarUrl={profile?.avatarUrl || undefined}
            className="h-11 w-11 text-base"
          />
        </button>
        <div className="min-w-0">
          <span className="text-[12px] text-slate-400 block">Spogliatoio attivo</span>
          <h3 className="truncate text-base font-bold text-white">
            Ciao, {profile?.name || 'membro'}
            {isAdmin && (
              <span className="ml-2 align-middle rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                Admin
              </span>
            )}
            {isTestAccountUser && (
              <span className="ml-2 align-middle rounded-full border border-cyan-300/40 bg-cyan-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cyan-200">
                Account test
              </span>
            )}
          </h3>
        </div>
      </div>

      <PushPromptBanner key={authUser?.uid ?? 'anon'} />
      {isTestAccountUser && (
        <div className="rounded-2xl border border-cyan-300/30 bg-cyan-400/10 p-3 text-xs font-semibold leading-relaxed text-cyan-100">
          Account test in sola lettura: puoi navigare e vedere i dati da non
          admin, ma non sei un giocatore Brotherhood e non partecipi a
          partite, carte, sondaggi, pagelle o simulatore.
        </div>
      )}
      <CardRatingPromptBanner />

      {dataError && (
        <div role="alert" className="rounded-2xl bg-rose-500/15 border border-rose-400/30 p-3 text-xs text-rose-100">
          Dati non aggiornati: {dataError}
        </div>
      )}

      {pendingResultMatches.map((match) => {
        const phase = getMatchPhase(match, friends, { uid: authUser?.uid, isAdmin }, now);
        return (
          <button
            key={`result-goals-${match.id}`}
            type="button"
            onClick={() => openMatchDetail(match.id)}
            className="liquid-glass w-full rounded-[28px] border border-emerald-300/25 p-4 text-left active:scale-[0.99]"
          >
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              {phase.label}
            </span>
            <span className="mt-1 block text-sm font-extrabold text-white">
              {match.dateLabel} • {match.location}
            </span>
            <span className="mt-1 flex items-center justify-between gap-3 text-xs font-semibold text-slate-300">
              <span>{phase.nextActionLabel}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-emerald-300" />
            </span>
          </button>
        );
      })}

      {openVotingMatches.length > 0 && (
        <section className="space-y-3" aria-label="Pagelle aperte">
          {openVotingMatches.map((match) => {
            const labels =
              match.mode === '8v8'
                ? { teamA: 'Brotherhood', teamB: 'Esterni' }
                : { teamA: 'Bianchi', teamB: 'Neri' };
            const playedIds = getPlayedPlayerIds(match);
            const votedIds = (match.votedPlayerIds ?? []).filter((id) =>
              playedIds.includes(id),
            );
            const canVoteThisMatch = Boolean(authUser && playedIds.includes(authUser.uid));
            const hasVotedThisMatch = Boolean(
              authUser && votedIds.includes(authUser.uid),
            );
            const progressPercent = playedIds.length
              ? (votedIds.length / playedIds.length) * 100
              : 0;
            return (
              <article
                key={match.id}
                className="relative overflow-hidden rounded-[28px] border border-amber-300/40 bg-amber-400/[0.08] p-4 shadow-[0_18px_50px_rgba(245,158,11,0.12)] liquid-glass"
              >
                <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-amber-400/25 blur-2xl" />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/20 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-100">
                      <Flame className="h-3.5 w-3.5 text-amber-300" />
                      Pagelle aperte • {match.mode}
                    </div>
                    <h3 className="text-base font-extrabold text-white">
                      {labels.teamA}{' '}
                      <span className="text-emerald-300">
                        {match.score.teamA} - {match.score.teamB}
                      </span>{' '}
                      {labels.teamB}
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-200">
                      <span>{match.dateLabel} • ore {match.time}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-cyan-200">
                        <MapPin className="h-3.5 w-3.5" /> {match.location}
                      </span>
                    </p>
                    {match.votingDeadlineAtMs ? (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-black/25 px-2.5 py-1 text-[12px] font-bold text-amber-100">
                        <Clock className="h-3.5 w-3.5" />
                        {formatVotingCountdown(match.votingDeadlineAtMs, now)} • scade{' '}
                        {formatVotingDeadline(match.votingDeadlineAtMs)}
                      </p>
                    ) : (
                      <p className="mt-1 text-[12px] font-semibold text-amber-200">
                        Si chiudono da sole se tutti votano tutti
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="text-base font-extrabold text-white">
                      {votedIds.length}/{playedIds.length}
                    </span>
                    <span className="block text-[11px] text-slate-300">hanno votato</span>
                  </div>
                </div>

                <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-black/40">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <p className="relative mt-1.5 text-[11px] text-slate-300">
                  {votedIds.length
                    ? `Copertura esplicita ${votedIds.length}/${playedIds.length}. Hanno votato: ${votedIds
                        .map((id) => playerById.get(id)?.name ?? 'Membro')
                        .join(', ')}`
                    : 'Copertura esplicita 0 votanti. A scadenza i voti mancanti valgono 6 e le pagelle si finalizzano da sole.'}
                </p>

                <div className="relative mt-3 space-y-2">
                  {!canVoteThisMatch ? (
                    <div className="rounded-2xl border border-white/15 bg-white/10 px-3 py-2.5 text-center text-xs font-semibold text-slate-200">
                      {isTestAccountUser
                        ? 'Account test in sola lettura: puoi vedere le pagelle, ma non votare.'
                        : 'Non hai giocato questa partita, quindi non puoi votare.'}
                    </div>
                  ) : hasVotedThisMatch ? (
                    <>
                      <div className="flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-2.5 text-xs font-bold text-emerald-100">
                        <Check className="h-4 w-4" /> Hai già votato in segreto
                      </div>
                      <button
                        type="button"
                        onClick={() => openMatchDetail(match.id)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-amber-300/35 bg-amber-400/15 px-4 py-2.5 text-xs font-extrabold text-amber-100 active:scale-[0.98]"
                      >
                        Modifica voti <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openMatchDetail(match.id)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 active:scale-[0.98]"
                    >
                      <Star className="h-4 w-4 fill-slate-950" /> Vota ora
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {!upcomingMatch ? (
        <section className="liquid-glass rounded-[32px] p-6 text-center">
          <CalendarPlus className="w-9 h-9 text-emerald-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white">Nessuna partita in programma</h3>
          <p className="text-xs text-slate-300/80 mt-1">
            {isTestAccountUser
              ? 'Account test in sola lettura: la prossima partita comparirà qui quando verrà creata.'
              : 'Crea la prima partita e invita il gruppo a segnare la presenza.'}
          </p>
          {!isTestAccountUser && (
            <button
              type="button"
              onClick={() => setScreenMode('createMatch')}
              className="liquid-btn-emerald mt-4 px-4 py-2.5 rounded-2xl text-xs font-bold text-white"
            >
              Crea partita
            </button>
          )}
          {resultCandidate && (
            <button
              type="button"
              onClick={() => openMatchDetail(resultCandidate.id)}
              className="mt-2.5 w-full py-2.5 rounded-2xl bg-white/10 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
            >
              <ClipboardList className="w-3.5 h-3.5" /> Apri partita terminata: risultato e gol
            </button>
          )}
        </section>
      ) : (
        <section className="liquid-glass rounded-[32px] p-4 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[12px] font-semibold ${
                upcomingMatch.mode === '5v5'
                  ? 'bg-emerald-400/15 border-emerald-300/30 text-emerald-300'
                  : 'bg-cyan-400/15 border-cyan-300/30 text-cyan-300'
              }`}
            >
              {upcomingMatch.mode === '5v5' ? (
                <>
                  <Users className="w-3.5 h-3.5" /> Sfida Interna • 5v5
                </>
              ) : (
                <>
                  <Swords className="w-3.5 h-3.5" /> Noi vs Esterni • 8v8
                </>
              )}
            </span>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full border bg-white/10 border-white/10 text-white">
              {selectedPlayerIds.length}/{memberCapacity} Convocati
            </span>
          </div>

          <h3 className="text-xl font-bold leading-tight text-white tracking-tight">{upcomingMatch.dateLabel}</h3>
          <div className="flex items-center gap-1.5 mt-1.5 text-xs">
            <span className="inline-flex shrink-0 items-center gap-1 font-bold text-white">
              <Clock className="w-3.5 h-3.5 shrink-0 text-emerald-400" /> Ore {upcomingMatch.time}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 font-bold text-white">
              <MapPin className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
              <span className={upcomingIsInnaro ? 'whitespace-nowrap' : 'max-w-[5.5rem] truncate'}>{upcomingMatch.location}</span>
            </span>
            {upcomingIsInnaro && gennaroUrl && !isTestAccountUser && (
              <a
                href={gennaroUrl}
                target="_blank"
                rel="noreferrer"
                className="ml-auto inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-emerald-300/40 bg-emerald-400/15 px-1.5 py-0.5 text-[10.5px] font-bold text-emerald-200 transition active:scale-95"
                aria-label="Prenota il campo Innaro su WhatsApp con Gennaro"
              >
                <MessageCircle className="h-3 w-3 shrink-0" /> Prenota su WhatsApp
              </a>
            )}
            {upcomingIsInnaro && !gennaroUrl && isAdmin && (
              <span className="ml-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-300/30 bg-amber-400/10 px-2 py-1 text-[11px] font-semibold text-amber-200">
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp Gennaro: numero da inserire
              </span>
            )}
          </div>
          <p className="text-[11px] leading-tight text-slate-400 mt-0.5">Creata da {upcomingMatch.createdByName}</p>
          <p className="mt-1.5 inline-flex rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
            {getMatchPhase(upcomingMatch, friends, { uid: authUser?.uid, isAdmin }, now).label}
            {' · '}
            {getMatchPhase(upcomingMatch, friends, { uid: authUser?.uid, isAdmin }, now).nextActionLabel}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded-full border text-[12px] font-bold ${mySelectionStatus.kind === 'selected' ? 'bg-emerald-400/15 border-emerald-300/40 text-emerald-200' : mySelectionStatus.kind === 'waitlist' ? 'bg-amber-400/15 border-amber-300/40 text-amber-200' : 'bg-white/10 border-white/15 text-slate-300'}`}>
              {isTestAccountUser
                ? 'Sola lettura'
                : mySelectionStatus.kind === 'selected'
                  ? 'Convocato'
                  : mySelectionStatus.kind === 'waitlist'
                    ? `Lista d’attesa #${mySelectionStatus.position}`
                    : 'Non confermato'}
            </span>
            <span className="text-[12px] text-slate-400">
              {totalReadyMatch}/{maxPlayersMatch} in campo
              {upcomingMatch.mode === '5v5' && guestCount > 0 ? ` (inclusi ${guestCount} esterni)` : ''}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-1 gap-1 text-[12px] leading-snug">
            <p className="text-slate-300">
              <strong className="text-emerald-300">Convocati ({selectedPlayers.length}/{memberCapacity}):</strong>{' '}
              {selectedPlayers.length
                ? selectedPlayers
                    .map((player) => `${player.name} (${getEffectiveMatchRole(upcomingMatch, player)})`)
                    .join(', ')
                : 'nessuno ancora'}
            </p>
            <p className="text-slate-400">
              <strong className="text-amber-300">Lista d’attesa:</strong>{' '}
              {waitlistPlayers.length
                ? waitlistPlayers
                    .map(
                      (player, index) =>
                        `${index + 1}. ${player.name} (${getEffectiveMatchRole(upcomingMatch, player)})`,
                    )
                    .join(' · ')
                : 'nessuno'}
            </p>
          </div>

          {isTestAccountUser ? (
            <p className="mt-3 rounded-2xl border border-cyan-300/25 bg-cyan-400/10 px-3 py-2.5 text-center text-xs font-semibold text-cyan-100">
              Account test: presenze e convocati sono in sola lettura.
            </p>
          ) : (
          <div className="mt-3">
            <p className="text-[12px] text-slate-400 mb-1.5 font-medium">La tua presenza:</p>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => void handleRsvpChange('in')}
                className={`py-2 px-1 rounded-2xl text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-1 ${myRsvp === 'in' ? 'liquid-btn-emerald text-white scale-[1.02]' : 'bg-white/5 border border-white/10 text-slate-300'}`}
              >
                <Check className="w-3 h-3 shrink-0" /> Ci sono
              </button>
              <button
                type="button"
                onClick={() => void handleRsvpChange('maybe')}
                className={`py-2 px-1 rounded-2xl text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-1 ${myRsvp === 'maybe' ? 'bg-amber-500/80 border border-amber-300/60 text-white scale-[1.02]' : 'bg-white/5 border border-white/10 text-slate-300'}`}
              >
                <HelpCircle className="w-3 h-3 shrink-0" /> In dubbio
              </button>
              <button
                type="button"
                onClick={() => void handleRsvpChange('out')}
                className={`py-2 px-1 rounded-2xl text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-1 ${myRsvp === 'out' ? 'bg-rose-500/80 border border-rose-300/60 text-white scale-[1.02]' : 'bg-white/5 border border-white/10 text-slate-300'}`}
              >
                <X className="w-3 h-3 shrink-0" /> Assente
              </button>
            </div>
          </div>
          )}

          {upcomingMatch.mode === '5v5' && (
            <div className="mt-3 p-2.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-white block">
                  {selectedPlayerIds.length}/{memberCapacity} Brotherhood + {guestCount} {guestCount === 1 ? 'esterno' : 'esterni'}
                </span>
                <span className="text-[11px] text-slate-400">{coreConfirmed} confermati · esterni riducono i posti</span>
              </div>
              {canManageUpcoming ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Rimuovi un esterno"
                  onClick={() => void handleGuestCountChange(upcomingMatch.id, Math.max(0, guestCount - 1))}
                  className="w-7 h-7 rounded-xl bg-white/10 text-xs font-bold"
                >
                  -
                </button>
                <span className="w-5 text-center text-xs font-bold text-emerald-300">{guestCount}</span>
                <button
                  type="button"
                  aria-label="Aggiungi un esterno"
                  onClick={() => void handleGuestCountChange(upcomingMatch.id, Math.min(5, guestCount + 1))}
                  className="w-7 h-7 rounded-xl bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-xs font-bold"
                >
                  +
                </button>
              </div>
              ) : (
                <span className="text-[11px] text-slate-500">Gestiti da creatore/admin</span>
              )}
            </div>
          )}

          <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center -space-x-2 min-w-0">
              {selectedPlayers.slice(0, 5).map((player) => (
                <PlayerAvatar
                  key={player.id}
                  name={player.name}
                  color={player.color}
                  avatarUrl={player.avatarUrl || undefined}
                  className="w-8 h-8 border-2 border-[#0E1626] text-[12px]"
                />
              ))}
              {selectedPlayers.length === 0 && (
                <span className="text-[12px] text-slate-400">Nessun convocato</span>
              )}
              {upcomingMatch.mode === '5v5' && guestCount > 0 && (
                <div className="w-8 h-8 rounded-full bg-slate-800 border-2 border-dashed border-slate-500 flex items-center justify-center text-[10px] font-bold text-slate-300">
                  +{guestCount}E
                </div>
              )}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
onClick={() => openMatchDetail(upcomingMatch.id)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300"
              >
                Formazioni <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="mt-2 w-full">
            <MatchCountdown key={`${upcomingMatch.id}-${upcomingMatch.isoDate}-${upcomingMatch.time}`} match={upcomingMatch} />
          </div>
          {!isTestAccountUser && (
          <div className="mt-2 flex justify-end">
            <AddToCalendarButtons
              compact
              match={upcomingMatch}
              confirmedNames={selectedPlayers.map((player) => player.name)}
            />
          </div>
          )}
        </section>
      )}

      <PollSection />

      {!isTestAccountUser && (
      <section>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            I tuoi numeri in Brotherhood
          </h4>
          <span className="text-[12px] text-emerald-300 font-medium">Aggiornati live</span>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <div className="liquid-glass-subtle rounded-[24px] p-3.5 text-center">
            <span className="text-[11px] font-medium text-slate-400 block">Presenze</span>
            <span className="text-2xl font-extrabold text-white mt-0.5 block">{myStats.presenze}</span>
            <span className="text-[11px] text-slate-400 mt-0.5 block">partite</span>
          </div>
          <div className="liquid-glass-subtle rounded-[24px] p-3.5 text-center">
            <span className="text-[11px] font-medium text-slate-400 block">Gol Segnati</span>
            <span className="text-2xl font-extrabold text-emerald-300 mt-0.5 block">{myStats.gol}</span>
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              {(myStats.gol / Math.max(1, myStats.presenze)).toFixed(1)} / gara
            </span>
          </div>
          <div className="liquid-glass-subtle rounded-[24px] p-3.5 text-center">
            <span className="text-[11px] font-medium text-slate-400 block">Media Voto</span>
            <span className={`text-2xl font-extrabold mt-0.5 block ${voteColorClass(myStats.presenze > 0 ? myStats.mediaVoto : null)}`}>
              {myStats.mediaVoto.toFixed(2)}
            </span>
            <span className="text-[11px] text-slate-400 mt-0.5 block">su {myStats.presenze} gare</span>
          </div>
        </div>
        {myStats.presenze === 0 && (
          <p className="text-[12px] text-slate-400 text-center mt-2">
            Le statistiche partiranno dalla prima partita completata.
          </p>
        )}
      </section>
      )}
    </>
  );
}
