import { ChevronRight, Gamepad2, Lock, Star, Swords, Trophy } from 'lucide-react';
import { useMemo } from 'react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { getCardRatingPromptState } from '../../domain/cardRatingPrompt';
import { isActiveSimulationRoom, isSimulationRoomExpired } from '../../domain/simulationRooms';
import { isActiveSimulationTournament, isSimulationTournamentExpired } from '../../domain/simulationTournaments';

/**
 * Riga compatta in Home, sempre della stessa altezza:
 * - se mancano valutazioni carte: due box affiancati, progresso carte
 *   a sinistra e novità Simulatore draft a destra;
 * - se tutte le carte sono valutate: il box carte scompare del tutto
 *   e il Simulatore draft occupa tutta la larghezza orizzontale.
 * Se mancano valutazioni il simulatore si apre comunque sulla sua
 * schermata bloccata.
 */
export function CardRatingPromptBanner() {
  const {
    authUser,
    isTestAccountUser,
    friends,
    cardRatings,
    setActiveTab,
    setSelectedPlayerId,
    simulationRooms,
    simulationTournaments,
    openSimulator,
    now,
  } = useBrotherhood();

  const prompt = useMemo(
    () => getCardRatingPromptState(authUser?.uid, friends, cardRatings),
    [authUser?.uid, cardRatings, friends],
  );

  if (!authUser) return null;

  if (isTestAccountUser) {
    return (
      <section
        aria-label="Simulatore draft account test"
        className="liquid-glass relative flex h-[116px] w-full min-w-0 items-center overflow-hidden rounded-[20px] border border-cyan-300/25 p-2.5"
      >
        <div className="pointer-events-none absolute -left-8 -top-10 h-24 w-24 rounded-full bg-cyan-400/20 blur-2xl" />
        <div className="relative flex min-w-0 flex-1 items-center gap-2.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-300/35 bg-cyan-400/15 text-cyan-200">
            <Lock className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[16px] font-extrabold leading-tight text-white">
              Simulatore draft
            </h3>
            <p className="mt-1 text-[12px] font-bold leading-snug text-cyan-200">
              Account test in sola lettura: niente carte, draft, stanze o torneo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openSimulator('solo')}
            className="inline-flex shrink-0 items-center justify-center gap-1 rounded-full border border-cyan-300/35 bg-cyan-400/15 px-3.5 py-2.5 text-[12px] font-extrabold text-cyan-100 active:scale-[0.98]"
            aria-label="Apri il Simulatore draft in sola lettura account test"
          >
            Apri <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </section>
    );
  }

  const cardsComplete = !prompt;
  const rowHeightClass = 'h-[116px]';
  const nowMs = now;
  const myActiveRoom = simulationRooms.find(
    (room) => isActiveSimulationRoom(room) && room.participantIds.includes(authUser.uid),
  );
  const openRoom = cardsComplete
    ? simulationRooms.find(
        (room) =>
          room.status === 'open' &&
          !room.guestUid &&
          room.hostUid !== authUser.uid &&
          !isSimulationRoomExpired(room, nowMs),
      )
    : undefined;
  const openRoomHost = openRoom ? friends.find((player) => player.id === openRoom.hostUid) : undefined;
  const myTournament = simulationTournaments.find(
    (tournament) =>
      isActiveSimulationTournament(tournament) &&
      tournament.participantIds.includes(authUser.uid) &&
      !tournament.withdrawnIds.includes(authUser.uid) &&
      !tournament.matches.some((match) => match.loserUid === authUser.uid),
  );
  const openTournament = cardsComplete && !myTournament
    ? simulationTournaments.find(
        (tournament) =>
          tournament.status === 'lobby' &&
          tournament.participantIds.length < 8 &&
          !isSimulationTournamentExpired(tournament, nowMs),
      )
    : undefined;
  const openTournamentHost = openTournament
    ? friends.find((player) => player.id === openTournament.hostUid)
    : undefined;
  const tournamentNotice = myTournament ? (
    <button
      type="button"
      onClick={() => openSimulator('tournament')}
      className="liquid-glass flex w-full items-center gap-2 rounded-2xl border border-amber-300/40 bg-amber-400/10 px-3 py-2 text-left active:scale-[0.99]"
    >
      <Trophy className="h-4 w-4 shrink-0 text-amber-200" />
      <span className="min-w-0 flex-1 truncate text-[11px] font-black text-white">
        {myTournament.status === 'lobby'
          ? `Torneo da 8: ${myTournament.participantIds.length}/8 in lobby`
          : 'Torneo da 8 in corso'}
      </span>
      <span className="shrink-0 text-[11px] font-black text-amber-200">Rientra ›</span>
    </button>
  ) : openTournament ? (
    <button
      type="button"
      onClick={() => openSimulator('tournament')}
      className="liquid-glass flex w-full items-center gap-2 rounded-2xl border border-amber-300/35 bg-amber-400/10 px-3 py-2 text-left active:scale-[0.99]"
    >
      <Trophy className="h-4 w-4 shrink-0 text-amber-200" />
      <span className="min-w-0 flex-1 truncate text-[11px] font-black text-white">
        Torneo aperto di {openTournamentHost?.name ?? 'un compagno'} •{' '}
        {openTournament.participantIds.length}/8
      </span>
      <span className="shrink-0 text-[11px] font-black text-amber-200">Unisciti ›</span>
    </button>
  ) : null;
  const roomNotice = tournamentNotice ?? (myActiveRoom ? (
    <button
      type="button"
      onClick={() => openSimulator('online')}
      className="liquid-glass flex w-full items-center gap-2 rounded-2xl border border-cyan-300/35 bg-cyan-400/10 px-3 py-2 text-left active:scale-[0.99]"
    >
      <Swords className="h-4 w-4 shrink-0 text-cyan-200" />
      <span className="min-w-0 flex-1 truncate text-[11px] font-black text-white">
        Sfida online in corso
      </span>
      <span className="shrink-0 text-[11px] font-black text-cyan-200">Rientra ›</span>
    </button>
  ) : openRoom ? (
    <button
      type="button"
      onClick={() => openSimulator('online')}
      className="liquid-glass flex w-full items-center gap-2 rounded-2xl border border-emerald-300/35 bg-emerald-400/10 px-3 py-2 text-left active:scale-[0.99]"
    >
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-70" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" />
      </span>
      <span className="min-w-0 flex-1 truncate text-[11px] font-black text-white">
        Stanza aperta di {openRoomHost?.name ?? 'un compagno'}
      </span>
      <span className="shrink-0 text-[11px] font-black text-emerald-200">Unisciti ›</span>
    </button>
  ) : null);

  if (cardsComplete) {
    return (
      <>
      <section
        aria-label="Novità Simulatore draft"
        className={`liquid-glass relative flex w-full min-w-0 items-center overflow-hidden rounded-[20px] border border-emerald-300/25 p-2.5 ${rowHeightClass}`}
      >
        <div className="pointer-events-none absolute -left-8 -top-10 h-24 w-24 rounded-full bg-emerald-400/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 -right-6 h-28 w-28 rounded-full bg-cyan-400/15 blur-2xl" />
        <div className="relative flex min-w-0 flex-1 items-center gap-2.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-300/35 bg-emerald-400/15 text-emerald-200">
            <Gamepad2 className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="whitespace-nowrap text-[16px] font-extrabold leading-none text-white">
              Simulatore draft
            </h3>
            <p className="mt-1.5 whitespace-nowrap text-[12px] font-bold leading-none text-emerald-200">Novità Beta 1.1</p>
          </div>
          <button
            type="button"
            onClick={() => openSimulator('solo')}
            className="liquid-btn-emerald inline-flex shrink-0 items-center justify-center gap-1 rounded-full px-3.5 py-2.5 text-[12px] font-extrabold text-white active:scale-[0.98]"
            aria-label="Gioca ora al Simulatore draft"
          >
            Gioca ora <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </section>
      {roomNotice}
      </>
    );
  }

  const { ratedCount, parameterRatedCount, totalCount, parameterMissingPlayers, starsPendingPlayers } = prompt;
  const onlyStarsPending = parameterMissingPlayers.length === 0 && starsPendingPlayers.length > 0;
  const progressPercent = totalCount ? Math.round((parameterRatedCount / totalCount) * 100) : 100;

  const openNextPlayer = () => {
    setSelectedPlayerId(prompt.nextPlayer.id);
    setActiveTab('stats');
  };

  return (
    <>
    <div
      className={`grid grid-cols-2 items-stretch gap-2.5 ${rowHeightClass}`}
      aria-label="Carte e simulatore"
    >
      <section
        aria-label="Valuta le carte dei compagni"
        className="liquid-glass relative flex min-w-0 flex-col overflow-hidden rounded-[20px] border border-amber-300/25 p-2.5"
      >
        <div className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-amber-400/20 blur-2xl" />
        <div className="relative flex min-w-0 flex-1 flex-col justify-center">
          <div className="flex items-start gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-300/35 bg-amber-400/15 text-amber-200">
              <Star className="h-4 w-4 fill-amber-300/30" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="whitespace-nowrap text-[11px] font-extrabold leading-none text-white">
                {onlyStarsPending ? 'Aggiungi le stelle' : 'Valuta le carte'}
              </h3>
              <p className="mt-1 text-[10px] font-extrabold leading-none tabular-nums text-amber-200">
                Parametri {parameterRatedCount}/{totalCount}
              </p>
            </div>
          </div>

          <p className="mt-1.5 whitespace-nowrap text-[10px] leading-tight text-slate-300">
            {onlyStarsPending
              ? `Overall già votati · stelle: ${starsPendingPlayers.length}`
              : `Parametri mancanti: ${parameterMissingPlayers.length}${starsPendingPlayers.length ? ` · solo stelle: ${starsPendingPlayers.length}` : ''}`}
          </p>

          <div
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/40"
            role="progressbar"
            aria-label={`Parametri compagni valutati ${parameterRatedCount} su ${totalCount}; carte complete ${ratedCount} su ${totalCount}`}
            aria-valuemin={0}
            aria-valuemax={totalCount}
            aria-valuenow={parameterRatedCount}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <button
            type="button"
            onClick={openNextPlayer}
            className="mt-2 inline-flex w-full items-center justify-center gap-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-2 py-1.5 text-[11px] font-extrabold leading-none text-slate-950 shadow-lg shadow-amber-500/20 active:scale-[0.98]"
          >
            {onlyStarsPending ? 'Aggiungi ora' : 'Valuta ora'} <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </section>

      <section
        aria-label="Novità Simulatore draft"
        className="liquid-glass relative flex min-w-0 flex-col overflow-hidden rounded-[20px] border border-emerald-300/25 p-2.5"
      >
        <div className="pointer-events-none absolute -left-8 -top-10 h-24 w-24 rounded-full bg-emerald-400/20 blur-2xl" />
        <div className="relative flex min-w-0 flex-1 flex-col justify-center">
          <div className="flex items-start gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-300/35 bg-emerald-400/15 text-emerald-200">
              <Gamepad2 className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="whitespace-nowrap text-[11px] font-extrabold leading-none text-white">
                Simulatore draft
              </h3>
              <p className="mt-1 whitespace-nowrap text-[10px] font-bold leading-none text-emerald-200">Novità Beta 1.1</p>
            </div>
          </div>

          <p className="mt-1 whitespace-nowrap text-[10px] leading-tight text-slate-300">
            {onlyStarsPending ? 'Sbloccalo aggiungendo le stelle' : 'Sbloccalo votando le carte'}
          </p>

          <div className="mt-1 flex h-1.5 items-center" aria-hidden="true">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/40">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => openSimulator('solo')}
            className="mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded-full border border-amber-300/35 bg-amber-400/15 px-2 py-1.5 text-[11px] font-extrabold leading-none text-amber-100 active:scale-[0.98]"
            aria-label="Apri il Simulatore draft bloccato finché non completi le carte"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" /> Apri simulatore
          </button>
        </div>
      </section>
    </div>
    {roomNotice}
    </>
  );
}
