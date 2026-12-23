import {
  CalendarDays,
  ChevronRight,
  Clock,
  MapPin,
  Plus,
  Swords,
  Gamepad2,
  Users,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import {
  getDerivedMatchState,
  type DerivedMatchStateKind,
} from '../../domain/matchState';
import {
  getMemberCapacity,
  getSelectedPlayerIds,
  getWaitlistPlayerIds,
} from '../../domain/selection';
import { getMatchPhase } from '../../domain/matchPhase';
import type { MatchRecord } from '../../domain/types';

const STATE_BADGE: Record<DerivedMatchStateKind, string> = {
  scheduled: 'bg-emerald-400/15 border-emerald-300/40 text-emerald-200',
  inProgress: 'bg-cyan-400/15 border-cyan-300/40 text-cyan-200',
  ended: 'bg-amber-400/15 border-amber-300/40 text-amber-200',
  voting: 'bg-amber-400/20 border-amber-300/50 text-amber-100',
  completed: 'bg-white/10 border-white/20 text-slate-200',
};

function MatchListCard({ match, now }: { match: MatchRecord; now: number }) {
  const { openMatchDetail, friends, authUser, isAdmin } = useBrotherhood();
  const state = getDerivedMatchState(match, now);
  const phase = getMatchPhase(match, friends, { uid: authUser?.uid, isAdmin }, now);
  const capacity = getMemberCapacity(match.mode, match.guestCount);
  const selectedCount = getSelectedPlayerIds(match).length;
  const waitlistCount = getWaitlistPlayerIds(match).length;
  const title = match.mode === '5v5' ? 'Bianchi vs Neri' : 'Brotherhood vs Esterni';
  const scoreLabel =
    match.status === 'scheduled' && !match.resultEntered
      ? null
      : match.mode === '5v5'
        ? `Bianchi ${match.score.teamA} - ${match.score.teamB} Neri`
        : `Brotherhood ${match.score.teamA} - ${match.score.teamB} Esterni`;

  return (
    <button
      type="button"
      onClick={() => openMatchDetail(match.id)}
      aria-label={`Apri partita ${match.mode} del ${match.dateLabel}, ${phase.label}`}
      className="liquid-glass w-full rounded-[28px] p-4 text-left transition active:scale-[0.99]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
              match.mode === '5v5'
                ? 'border-emerald-300/30 bg-emerald-400/15 text-emerald-300'
                : 'border-cyan-300/30 bg-cyan-400/15 text-cyan-300'
            }`}
          >
            {match.mode === '5v5' ? <Users className="h-5 w-5" /> : <Swords className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-base font-extrabold tracking-tight text-white">
              {match.dateLabel}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 text-[12px] font-semibold text-slate-300">
              <span className={match.mode === '5v5' ? 'text-emerald-300' : 'text-cyan-300'}>
                {match.mode}
              </span>
              <span className="text-slate-500">•</span>
              <span className="truncate">{title}</span>
              <Clock className="ml-1 h-3 w-3 shrink-0 text-emerald-300" />
              <span>Ore {match.time}</span>
            </p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-slate-400">
              <MapPin className="h-3 w-3 shrink-0 text-cyan-300" />
              <span className="truncate">{match.location}</span>
            </p>
          </div>
        </div>
        <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-slate-400" />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${STATE_BADGE[state.kind]}`}>
          {phase.label}
        </span>
        <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-slate-300">
          {selectedCount}/{capacity} convocati
          {waitlistCount > 0 ? ` • ${waitlistCount} in attesa` : ''}
          {match.mode === '5v5' && match.guestCount > 0
            ? ` • ${match.guestCount} ${match.guestCount === 1 ? 'esterno' : 'esterni'}`
            : ''}
        </span>
        <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-slate-300">
          {phase.nextActionLabel}
        </span>
        {scoreLabel && (
          <span className="rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
            {scoreLabel}
          </span>
        )}
      </div>
    </button>
  );
}

export function MatchesScreen() {
  const { setScreenMode, openSimulator, simulationRooms, simulationTournaments, authUser, isTestAccountUser, sortedMatches, now } = useBrotherhood();
  const hasActiveRoom = simulationRooms.some((room) => authUser && room.participantIds.includes(authUser.uid) && ['open','ready','draft','live'].includes(room.status));
  const hasActiveTournament = simulationTournaments.some(
    (tournament) =>
      authUser &&
      (tournament.status === 'lobby' || tournament.status === 'active') &&
      tournament.participantIds.includes(authUser.uid),
  );

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <h2 className="text-base font-bold text-white">Partite</h2>
          <p className="mt-0.5 text-[12px] text-slate-400">
            Dalla più recente alla più vecchia. Tocca una partita per formazione e pagelle.
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-bold text-slate-300">
          {sortedMatches.length} {sortedMatches.length === 1 ? 'partita' : 'partite'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-black/25 p-1" role="tablist" aria-label="Sezione partite">
        <button
          type="button"
          role="tab"
          aria-selected={true}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-400 py-2.5 text-xs font-black text-slate-950 transition"
        >
          <Users className="h-4 w-4" /> Partite reali
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={false}
          onClick={() => openSimulator(hasActiveTournament ? 'tournament' : hasActiveRoom ? 'online' : 'solo')}
          className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-black text-slate-300 transition active:scale-[0.98]"
        >
          <Gamepad2 className="h-4 w-4" /> Simulatore draft
        </button>
      </div>

      {!isTestAccountUser && (
        <button
          type="button"
          onClick={() => setScreenMode('createMatch')}
          className="liquid-btn-emerald flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-bold text-white transition-transform active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>Crea Nuova Partita</span>
        </button>
      )}

      {sortedMatches.length === 0 ? (
        <section className="liquid-glass rounded-[30px] p-6 text-center">
          <CalendarDays className="mx-auto mb-3 h-9 w-9 text-emerald-300" />
          <h3 className="text-base font-bold text-white">Nessuna partita ancora</h3>
          <p className="mt-1 text-xs text-slate-300/80">
            {isTestAccountUser
              ? 'Account test in sola lettura: le partite compariranno qui quando verranno create.'
              : 'Crea la prima partita: comparirà qui in cima e potrai aprire formazione e pagelle.'}
          </p>
          {!isTestAccountUser && (
            <button
              type="button"
              onClick={() => setScreenMode('createMatch')}
              className="liquid-btn-emerald mt-4 rounded-2xl px-4 py-2.5 text-xs font-bold text-white"
            >
              Crea partita
            </button>
          )}
        </section>
      ) : (
        <div className="space-y-3">
          {sortedMatches.map((match) => (
            <MatchListCard key={match.id} match={match} now={now} />
          ))}
        </div>
      )}
    </div>
  );
}
