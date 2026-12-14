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
  Plus,
  Star,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { canManageMatchOperations } from '../../domain/matchManagement';
import { getEffectiveMatchRole } from '../../domain/matchRoles';
import { formatMatchCountdown } from '../../domain/matchState';
import type { MatchRecord } from '../../domain/types';
import { gennaroWhatsappUrl, isInnaroLocation } from '../../domain/whatsappBooking';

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
    profile,
    authUser,
    isAdmin,
    friends,
    upcomingMatch,
    votingMatch,
    resultCandidate,
    myRsvp,
    guestCount,
    hasVotedLastMatch,
    votingProgress,
    openMatchDetail,
    handleRsvpChange,
    handleGuestCountChange,
    handleCloseVoting,
    openResultEntry,
    coreConfirmed,
    memberCapacity,
    selectedPlayerIds,
    waitlistPlayerIds,
    mySelectionStatus,
    canVote,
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
  const votingLabels =
    votingMatch?.mode === '8v8'
      ? { teamA: 'Brotherhood', teamB: 'Esterni' }
      : { teamA: 'Bianchi', teamB: 'Neri' };

  const canManageUpcoming = upcomingMatch
    ? canManageMatchOperations(upcomingMatch, authUser?.uid, authUser?.email)
    : false;
  const gennaroUrl = upcomingMatch
    ? gennaroWhatsappUrl(upcomingMatch, new Date(now))
    : null;
  const upcomingIsInnaro = upcomingMatch ? isInnaroLocation(upcomingMatch.location) : false;

  return (
    <>
      <div className="flex items-center justify-between px-1">
        <div>
          <span className="text-[12px] text-slate-400 block">Spogliatoio attivo</span>
          <h3 className="text-base font-bold text-white">
            Ciao, {profile?.name || 'membro'}
            {isAdmin && (
              <span className="ml-2 align-middle rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                Admin
              </span>
            )}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setScreenMode('createMatch')}
          className="liquid-btn-emerald px-3.5 py-2 rounded-full text-xs font-bold text-white flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nuova Partita</span>
        </button>
      </div>

      {dataError && (
        <div role="alert" className="rounded-2xl bg-rose-500/15 border border-rose-400/30 p-3 text-xs text-rose-100">
          Dati non aggiornati: {dataError}
        </div>
      )}

      {votingMatch && (
        <section className="relative overflow-hidden rounded-[28px] p-4 liquid-glass border-amber-300/30">
          <div className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full bg-amber-400/20 blur-2xl" />
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/30 text-[11px] font-semibold text-amber-200 uppercase tracking-wider mb-1.5">
                <Flame className="w-3 h-3 text-amber-300" />
                <span>Pagelle Partita • {votingMatch.mode}</span>
              </div>
              <h3 className="text-sm font-bold text-white">
                {votingLabels.teamA}{' '}
                <span className="text-emerald-300">
                  {votingMatch.score.teamA} - {votingMatch.score.teamB}
                </span>{' '}
                {votingLabels.teamB}
              </h3>
              <p className="text-xs text-slate-300/80 mt-0.5">
                {votingMatch.dateLabel} • Vota i compagni che hanno giocato
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-xs font-bold text-white">
                {votingProgress.submitted}/{votingProgress.total}
              </span>
              <span className="block text-[11px] text-slate-400">voti dati</span>
            </div>
          </div>

          <div className="w-full h-1.5 bg-black/40 rounded-full overflow-hidden mt-3 mb-3">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 rounded-full transition-all duration-500"
              style={{
                width: `${votingProgress.total ? (votingProgress.submitted / votingProgress.total) * 100 : 0}%`,
              }}
            />
          </div>

          {!canVote ? (
            <div className="py-2.5 px-3 rounded-2xl bg-white/10 border border-white/15 text-slate-200 text-xs font-medium text-center">
              Non hai giocato questa partita, quindi non puoi votare.
            </div>
          ) : !hasVotedLastMatch ? (
            <button
              type="button"
              onClick={() => openMatchDetail(votingMatch.id)}
              className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-amber-400/90 to-orange-500/90 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <Star className="w-3.5 h-3.5 fill-slate-950" />
              <span>Vota i compagni che hanno giocato</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="space-y-2">
              <div className="py-2 px-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-medium flex items-center justify-center gap-1.5">
                <Check className="w-4 h-4" />
                <span>Voti inviati! Medie aggiornate in Classifica.</span>
              </div>
{canManageMatchOperations(votingMatch, authUser?.uid, authUser?.email) && (
              <button
                type="button"
                onClick={() => void handleCloseVoting()}
                className="w-full py-2 px-3 rounded-2xl bg-white/10 border border-white/15 text-white text-xs font-semibold"
              >
                Chiudi pagelle e completa la partita
              </button>
              )}
            </div>
          )}
        </section>
      )}

      {!upcomingMatch ? (
        <section className="liquid-glass rounded-[32px] p-6 text-center">
          <CalendarPlus className="w-9 h-9 text-emerald-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white">Nessuna partita in programma</h3>
          <p className="text-xs text-slate-300/80 mt-1">
            Crea la prima partita e invita il gruppo a segnare la presenza.
          </p>
          <button
            type="button"
            onClick={() => setScreenMode('createMatch')}
            className="liquid-btn-emerald mt-4 px-4 py-2.5 rounded-2xl text-xs font-bold text-white"
          >
            Crea partita
          </button>
          {resultCandidate && (
            <button
              type="button"
              onClick={() => openMatchDetail(resultCandidate.id)}
              className="mt-2.5 w-full py-2.5 rounded-2xl bg-white/10 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
            >
              <ClipboardList className="w-3.5 h-3.5" /> Apri partita terminata e inserisci risultato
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
            {upcomingIsInnaro && gennaroUrl && (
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
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded-full border text-[12px] font-bold ${mySelectionStatus.kind === 'selected' ? 'bg-emerald-400/15 border-emerald-300/40 text-emerald-200' : mySelectionStatus.kind === 'waitlist' ? 'bg-amber-400/15 border-amber-300/40 text-amber-200' : 'bg-white/10 border-white/15 text-slate-300'}`}>
              {mySelectionStatus.kind === 'selected'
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
{canManageUpcoming && (
              <button
                type="button"
                onClick={() => openResultEntry(upcomingMatch.id)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300"
              >
                <ClipboardList className="w-3.5 h-3.5" /> Risultato
              </button>
              )}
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
        </section>
      )}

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
            <span className="text-2xl font-extrabold text-amber-300 mt-0.5 block">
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
    </>
  );
}
