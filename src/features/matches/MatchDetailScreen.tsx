import {
  ArrowLeft,
  CalendarDays,
  Clock,
  MapPin,
  Swords,
  Users,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { AddToCalendarButtons } from '../../components/ui/AddToCalendarButtons';
import { formatPricePerPerson } from '../../domain/locations';
import { getDerivedMatchState } from '../../domain/matchState';
import { getMatchPhase } from '../../domain/matchPhase';
import {
  formationForTeam,
  getEffectiveMatchRole,
  sortPlayersByMatchRole,
} from '../../domain/matchRoles';
import {
  getPlayedPlayerIds,
  getSelectedPlayerIds,
  getSelectionStatus,
  getWaitlistPlayerIds,
} from '../../domain/selection';
import type { Player } from '../../domain/types';
import { MatchVotingSection } from '../voting/MatchVotingSection';
import { MatchManagementSection } from './MatchManagementSection';
import { FormationSelect } from './FormationSelect';
import { MatchPitch } from './MatchPitch';
import { ShareFormationButton } from './ShareFormationButton';
import { BalancedTeamsButton } from './BalancedTeamsButton';
import { MatchVideoSection } from './MatchVideoSection';
import { ResultGoalsSection } from './ResultGoalsSection';
import { MvpSpecialCardSection } from './MvpSpecialCardSection';

export function MatchDetailScreen() {
  const {
    authUser,
    friends,
    now,
    selectedMatch: match,
    closeMatchDetail,
    isAdmin,
    isTestAccountUser,
    handleMatchSlotChange,
    handleGuestSlotChange,
    handleMatchFormationChange,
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
  const phase = getMatchPhase(match, friends, { uid: authUser?.uid, isAdmin }, now);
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
  const mySelectionStatus = authUser
    ? getSelectionStatus(match, authUser.uid)
    : { kind: 'not-confirmed' as const };
  const canChangeFormation =
    !isTestAccountUser &&
    match.status === 'scheduled' &&
    (!state.isEnded || isAdmin) &&
    (isAdmin || match.createdBy === authUser?.uid);
  const title = match.mode === '5v5' ? 'Bianchi vs Neri' : 'Brotherhood vs Esterni';
  const scoreLabels =
    match.mode === '5v5'
      ? { teamA: 'Bianchi', teamB: 'Neri' }
      : { teamA: 'Brotherhood', teamB: 'Esterni' };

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
            {match.mode} • {phase.label}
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
              <p className="mt-1.5 inline-flex rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
                Prossima azione: {phase.nextActionLabel}
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white">
              {phase.label}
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

          {match.status === 'scheduled' && !isTestAccountUser && (
            <AddToCalendarButtons
              match={match}
              confirmedNames={listedPlayers.map((player) => player.name)}
            />
          )}

        </section>

        <MvpSpecialCardSection match={match} players={friends} />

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
          </div>

          {canChangeFormation && (
            <div className="mb-3 flex gap-2.5">
              {match.mode === '5v5' ? (
                <>
                  <FormationSelect
                    mode={match.mode}
                    team="white"
                    value={formationForTeam(match, 'white')}
                    disabled={slotSavingMatchId === match.id}
                    onChange={(formation) =>
                      void handleMatchFormationChange(match.id, 'white', formation)
                    }
                  />
                  <FormationSelect
                    mode={match.mode}
                    team="black"
                    value={formationForTeam(match, 'black')}
                    disabled={slotSavingMatchId === match.id}
                    onChange={(formation) =>
                      void handleMatchFormationChange(match.id, 'black', formation)
                    }
                  />
                </>
              ) : (
                <FormationSelect
                  mode={match.mode}
                  team="brotherhood"
                  value={formationForTeam(match, 'brotherhood')}
                  disabled={slotSavingMatchId === match.id}
                  onChange={(formation) =>
                    void handleMatchFormationChange(match.id, 'brotherhood', formation)
                  }
                />
              )}
            </div>
          )}

          <MatchPitch
            match={match}
            players={pitchPlayers}
            currentUserId={authUser?.uid}
            canManageFormation={!isTestAccountUser}
            editable={match.status === 'scheduled' && (!state.isEnded || isAdmin)}
            slotSaving={slotSavingMatchId === match.id}
            onMovePlayer={(playerId, playerName, slotId, slotLabel) =>
              handleMatchSlotChange(match.id, playerId, slotId, slotLabel, playerName)
            }
            onMoveGuest={(guestId, guestIndex, slotId, slotLabel) =>
              handleGuestSlotChange(match.id, guestId, guestIndex, slotId, slotLabel)
            }
          />

          {!isTestAccountUser && match.mode === '5v5' && match.status === 'scheduled' && (!state.isEnded || isAdmin) && (
            <div className="mt-3">
              <BalancedTeamsButton
                match={match}
                players={pitchPlayers}
                disabled={slotSavingMatchId === match.id}
              />
            </div>
          )}
          {!isTestAccountUser && (
            <div className="mt-3">
              <ShareFormationButton match={match} players={pitchPlayers} />
            </div>
          )}
          {isTestAccountUser && (
            <p className="mt-3 rounded-2xl border border-cyan-300/25 bg-cyan-400/10 px-3 py-2.5 text-center text-xs font-semibold text-cyan-100">
              Account test in sola lettura: formazione visibile, nessuna modifica.
            </p>
          )}
        </section>

        {match.status === 'scheduled' && waitlist.length > 0 && (
          <section className="liquid-glass-subtle rounded-[24px] px-4 py-3">
            <p className="text-[12px] leading-relaxed text-slate-300">
              <strong className="text-amber-300">Lista d’attesa:</strong>{' '}
              {waitlist
                .map(
                  (player, index) =>
                    `${index + 1}. ${player.name} (${getEffectiveMatchRole(match, player)})`,
                )
                .join(' · ')}
            </p>
            {mySelectionStatus.kind === 'waitlist' && (
              <p className="mt-1 text-[11px] text-slate-500">
                Sei in lista d’attesa #{mySelectionStatus.position}: finché non sali tra i convocati non puoi occupare uno slot del campo.
              </p>
            )}
          </section>
        )}

        <MatchVideoSection match={match} />

        <section aria-label="Tabellino partita" className="space-y-4">
          <div className="px-1">
            <h3 className="text-base font-bold text-white">Tabellino partita</h3>
            <p className="text-[12px] text-slate-400">
              Risultato, dichiarazioni gol e pagelle in un unico percorso.
            </p>
          </div>
          <ResultGoalsSection key={`${match.id}-${JSON.stringify(match.goalsByUser)}-${JSON.stringify(match.ownGoalsByUser ?? {})}-${JSON.stringify(match.guestGoalsByGuest ?? {})}-${JSON.stringify(match.guestOwnGoalsByGuest ?? {})}-${JSON.stringify(match.savesByUser ?? {})}-${JSON.stringify(match.penaltySavesByUser ?? {})}`} match={match} />
          <MatchVotingSection match={match} />
        </section>

        <MatchManagementSection
          key={`${match.id}-${match.isoDate}-${match.time}-${match.location}`}
          match={match}
          isEnded={state.isEnded}
        />
      </main>
    </div>
  );
}
