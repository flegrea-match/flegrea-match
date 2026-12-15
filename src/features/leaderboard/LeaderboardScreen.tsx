import { useEffect, useState } from 'react';
import { Check, Scale, Shield, Trophy, X } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { PlayerInsightsCard } from '../../components/ui/PlayerInsightsCard';
import { GoalkeeperStatsCard, MuroBadge } from '../../components/ui/GoalkeeperStatsCard';
import { computeHeadToHead, type PlayerInsights } from '../../domain/playerInsights';
import { isAdminEmail } from '../../domain/matchManagement';
import type { RankedPlayer } from '../../domain/types';
import { formatFantavoto } from '../../domain/fantavoto';
import { voteBadgeClass, voteColorClass } from '../../domain/voteColor';

function formatFilterDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return year && month && day ? `${day}/${month}/${year}` : isoDate;
}

/**
 * Popup scheda giocatore da Classifiche: avatar grande, numero/nome,
 * ruoli preferiti, email, badge admin e statistiche coerenti con il
 * filtro date corrente (le stats arrivano già filtrate da rankPlayers).
 * Chiusura con X, tap fuori o tasto Esc; nessuna modifica da qui.
 */
function PlayerInfoPopup({
  player,
  insights,
  filterStartDate,
  filterEndDate,
  onClose,
}: {
  player: RankedPlayer;
  insights: PlayerInsights | undefined;
  filterStartDate: string;
  filterEndDate: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const filterActive = Boolean(filterStartDate || filterEndDate);
  const filterLabel = filterActive
    ? `Statistiche ${filterStartDate ? `dal ${formatFilterDate(filterStartDate)}` : ''}${
        filterStartDate && filterEndDate ? ' ' : ''
      }${filterEndDate ? `al ${formatFilterDate(filterEndDate)}` : ''}`
    : 'Statistiche · intero storico';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/60 px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="player-popup-name"
        className="liquid-glass relative box-border max-h-[calc(var(--app-height)-env(safe-area-inset-top)-env(safe-area-inset-bottom)-24px)] w-[min(24rem,calc(100vw-24px))] min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain rounded-[32px] p-5 text-center sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="Chiudi scheda giocatore"
          className="sticky top-0 z-10 ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-slate-900/80 text-slate-200 backdrop-blur transition active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>

        <PlayerAvatar
          name={player.name}
          color={player.color}
          avatarUrl={player.avatarUrl || undefined}
          className="mx-auto h-28 w-28 text-4xl shadow-2xl ring-2 ring-emerald-300/50"
        />
        <h3 id="player-popup-name" className="mt-4 break-words px-8 text-xl font-extrabold tracking-tight text-white">
          #{player.jerseyNumber} {player.name}
        </h3>
        <p className="mt-1 text-sm font-medium text-emerald-300">
          Ruoli preferiti: {player.favoriteRoles.length ? player.favoriteRoles.join(' • ') : player.role}
        </p>
        <p className="mt-1 break-all text-sm text-slate-300/80">{player.email}</p>

        {isAdminEmail(player.email) && (
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-300/50 bg-amber-400/15 px-3.5 py-1.5 text-[12px] font-extrabold uppercase tracking-wider text-amber-200">
            <Shield className="h-3.5 w-3.5" /> Admin dell’app
          </span>
        )}

        <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {filterLabel}
        </p>
        <div className="mt-2 grid grid-cols-[repeat(3,minmax(0,1fr))] gap-1.5 rounded-3xl border border-white/10 bg-black/30 p-3 sm:gap-2 sm:p-4">
          <div>
            <span className="block text-2xl font-extrabold text-white">{player.stats.presenze}</span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Presenze</span>
          </div>
          <div>
            <span className="block text-2xl font-extrabold text-emerald-300">{player.stats.gol}</span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Gol</span>
          </div>
          <div>
            <span className={`block text-2xl font-extrabold ${voteColorClass(player.stats.presenze > 0 ? player.stats.mediaVoto : null)}`}>
              {player.stats.mediaVoto.toFixed(2)}
            </span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Media Voto</span>
          </div>
          <div>
            <span className={`block text-2xl font-extrabold ${voteColorClass(player.stats.presenze > 0 ? player.stats.mediaFantavoto : null)}`}>
              {formatFantavoto(player.stats.mediaFantavoto)}
            </span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Media Fantavoto</span>
          </div>
          <div>
            <span className="block text-2xl font-extrabold text-amber-200">
              {player.stats.mvpCount}
            </span>
            <span className="mt-0.5 block text-[12px] text-slate-400">MVP</span>
          </div>
          <div>
            <span className="block text-2xl font-extrabold text-rose-300">{player.stats.autogol}</span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Autogol</span>
          </div>
        </div>

        <div className="mt-3">
          <PlayerInsightsCard insights={insights} compact />
        </div>
        {player.isFixedGoalkeeper && (
          <div className="mt-3">
            <GoalkeeperStatsCard stats={player.stats.goalkeeper} playerName={player.name} />
          </div>
        )}

        <div className="mt-4 text-left">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Storico voti partita
          </span>
          {player.stats.matches.length === 0 ? (
            <p className="mt-1.5 text-[12px] text-slate-400">
              Nessuna partita completata in questo periodo.
            </p>
          ) : (
            <div className="mt-1.5 max-h-32 space-y-1.5 overflow-y-auto pr-0.5">
              {player.stats.matches.map((match) => (
                <div
                  key={match.matchId}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-black/30 px-2.5 py-1.5 text-[12px]"
                >
                  <span className="min-w-0 truncate text-left text-slate-300">{match.label}</span>
                  <span className="flex shrink-0 items-center gap-2 sm:gap-3">
                    <span className="font-medium text-emerald-300">{match.goals} gol{match.ownGoals > 0 ? ` • ${match.ownGoals} autogol` : ''}</span>
                    <span className={`font-bold ${voteColorClass(match.matchVote, 'text-white')}`}>
                      Voto: {match.matchVote === null ? '—' : match.matchVote.toFixed(2)}
                    </span>
                    <span className={`font-extrabold ${voteColorClass(match.fantavoto, 'text-white')}`}>
                      FV {formatFantavoto(match.fantavoto)}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


function ComparePlayersModal({
  first,
  second,
  onClose,
}: {
  first: RankedPlayer;
  second: RankedPlayer;
  onClose: () => void;
}) {
  const { matches, playerInsightsById } = useBrotherhood();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const firstInsights = playerInsightsById[first.id];
  const secondInsights = playerInsightsById[second.id];
  const headToHead = computeHeadToHead(first.id, second.id, matches);
  const rows: Array<{ label: string; first: string; second: string; firstVote?: number | null; secondVote?: number | null }> = [
    { label: 'Presenze', first: String(first.stats.presenze), second: String(second.stats.presenze) },
    { label: 'Gol', first: String(first.stats.gol), second: String(second.stats.gol) },
    { label: 'Media voto', first: first.stats.mediaVoto.toFixed(2), second: second.stats.mediaVoto.toFixed(2), firstVote: first.stats.presenze > 0 ? first.stats.mediaVoto : null, secondVote: second.stats.presenze > 0 ? second.stats.mediaVoto : null },
    { label: 'Media fantavoto', first: formatFantavoto(first.stats.mediaFantavoto), second: formatFantavoto(second.stats.mediaFantavoto), firstVote: first.stats.presenze > 0 ? first.stats.mediaFantavoto : null, secondVote: second.stats.presenze > 0 ? second.stats.mediaFantavoto : null },
    { label: 'MVP', first: String(first.stats.mvpCount), second: String(second.stats.mvpCount) },
    { label: 'Autogol', first: String(first.stats.autogol), second: String(second.stats.autogol) },
    {
      label: 'Miglior voto',
      first: firstInsights?.bestVote?.toFixed(2) ?? '—',
      second: secondInsights?.bestVote?.toFixed(2) ?? '—',
      firstVote: firstInsights?.bestVote ?? null,
      secondVote: secondInsights?.bestVote ?? null,
    },
    {
      label: 'Presenze consecutive',
      first: String(firstInsights?.attendanceStreak ?? 0),
      second: String(secondInsights?.attendanceStreak ?? 0),
    },
    {
      label: 'Forma ultime 5',
      first: firstInsights?.form.map((entry) => entry.result).join(' ') || '—',
      second: secondInsights?.form.map((entry) => entry.result).join(' ') || '—',
    },
    ...(first.isFixedGoalkeeper || second.isFixedGoalkeeper
      ? [
          {
            label: 'Clean sheet portiere',
            first: first.stats.goalkeeper ? String(first.stats.goalkeeper.cleanSheets) : '—',
            second: second.stats.goalkeeper ? String(second.stats.goalkeeper.cleanSheets) : '—',
          },
          {
            label: 'Parate clamorose / rigori',
            first: first.stats.goalkeeper
              ? `${first.stats.goalkeeper.saves} / ${first.stats.goalkeeper.penaltySaves}`
              : '—',
            second: second.stats.goalkeeper
              ? `${second.stats.goalkeeper.saves} / ${second.stats.goalkeeper.penaltySaves}`
              : '—',
          },
          {
            label: 'Badge Muro',
            first: first.stats.goalkeeper ? String(first.stats.goalkeeper.muroCount) : '—',
            second: second.stats.goalkeeper ? String(second.stats.goalkeeper.muroCount) : '—',
          },
        ]
      : []),
  ];

  const header = (player: RankedPlayer) => (
    <div className="min-w-0 text-center">
      <PlayerAvatar
        name={player.name}
        color={player.color}
        avatarUrl={player.avatarUrl || undefined}
        className="mx-auto h-16 w-16 text-xl shadow-xl ring-2 ring-emerald-300/40"
      />
      <p className="mt-2 truncate text-sm font-extrabold text-white">
        #{player.jerseyNumber} {player.name}
      </p>
      <p className="truncate text-[11px] font-semibold text-emerald-300">
        {player.favoriteRoles.join(' • ') || player.role}
      </p>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/60 px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Confronto tra ${first.name} e ${second.name}`}
        className="liquid-glass relative box-border max-h-[calc(var(--app-height)-env(safe-area-inset-top)-env(safe-area-inset-bottom)-24px)] w-[min(25rem,calc(100vw-24px))] min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain rounded-[32px] p-4 sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="Chiudi confronto"
          className="sticky top-0 z-10 ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-slate-900/80 text-slate-200 backdrop-blur transition active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
        <h3 className="-mt-10 flex items-center justify-center gap-1.5 px-10 text-center text-base font-extrabold text-white">
          <Scale className="h-4 w-4 text-emerald-300" /> Confronto diretto
        </h3>

        <div className="mt-4 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2 sm:gap-3">
          {header(first)}
          {header(second)}
        </div>

        <div className="mt-4 overflow-hidden rounded-3xl border border-white/10 bg-black/25">
          {rows.map((row) => (
            <div key={row.label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] items-center gap-1.5 border-b border-white/[0.06] px-2 py-2 last:border-b-0 sm:gap-2 sm:px-3">
              <span className={`min-w-0 break-words text-center text-sm font-extrabold ${voteColorClass(row.firstVote, 'text-white')}`}>{row.first}</span>
              <span className="min-w-0 break-words text-center text-[10px] font-bold uppercase leading-tight tracking-wide text-slate-400 sm:text-[11px]">
                {row.label}
              </span>
              <span className={`min-w-0 break-words text-center text-sm font-extrabold ${voteColorClass(row.secondVote, 'text-white')}`}>{row.second}</span>
            </div>
          ))}
        </div>

        <div className="mt-3 rounded-3xl border border-white/10 bg-black/25 p-3.5 text-xs leading-relaxed text-slate-300">
          <p className="flex items-center gap-1.5 font-bold text-white">
            <Trophy className="h-4 w-4 text-amber-300" /> Testa a testa 5v5
          </p>
          {headToHead.reliableMatches > 0 ? (
            <>
              <p className="mt-1.5">
                Da avversari ({headToHead.asOpponents.matches}): {first.name}{' '}
                <strong className="text-white">{headToHead.asOpponents.firstWins}</strong> vittorie,{' '}
                {headToHead.asOpponents.draws} pareggi, {second.name}{' '}
                <strong className="text-white">{headToHead.asOpponents.secondWins}</strong> vittorie.
              </p>
              <p className="mt-1">
                Insieme ({headToHead.together.matches}): {headToHead.together.wins} vittorie,{' '}
                {headToHead.together.draws} pareggi, {headToHead.together.losses} sconfitte.
              </p>
            </>
          ) : (
            <p className="mt-1.5">
              Nessuna partita 5v5 con slot espliciti di entrambi: il testa a testa non è ancora
              derivabile in modo affidabile.
            </p>
          )}
          {headToHead.unreliableMatches > 0 && (
            <p className="mt-1 text-[11px] text-slate-500">
              {headToHead.unreliableMatches} partite insieme escluse perché senza slot espliciti
              di entrambi.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function LeaderboardScreen() {
  const {
    filterStartDate,
    setFilterStartDate,
    filterEndDate,
    setFilterEndDate,
    sortBy,
    setSortBy,
    selectedPlayerId,
    setSelectedPlayerId,
    rankedFriends,
    playerInsightsById,
  } = useBrotherhood();
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const comparePlayers = compareIds
    .map((id) => rankedFriends.find((player) => player.id === id))
    .filter((player): player is RankedPlayer => Boolean(player));
  const toggleComparePlayer = (playerId: string) => {
    setCompareIds((current) =>
      current.includes(playerId)
        ? current.filter((id) => id !== playerId)
        : [...current.slice(-1), playerId],
    );
  };

  const selectedPlayer =
    rankedFriends.find((player) => player.id === selectedPlayerId) ?? null;
  const fixedGoalkeepers = rankedFriends.filter((player) => player.isFixedGoalkeeper);

  return (
            <div className="space-y-4">
              {/* Intestazione & Filtro Temporale Data Inizio - Data Fine */}
              <div className="liquid-glass rounded-[30px] p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-base font-bold text-white">
                      Classifica Brotherhood
                    </h3>
                    <p className="text-[12px] text-slate-400">
                      {filterStartDate || filterEndDate
                        ? 'Intervallo personalizzato attivo'
                        : 'Intero storico • Solo membri fissi'}
                    </p>
                  </div>

                  {(filterStartDate || filterEndDate) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterStartDate('');
                        setFilterEndDate('');
                      }}
                      className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-emerald-300 transition-colors"
                    >
                      Reset date
                    </button>
                  )}
                </div>

                {/* Selettore Data Inizio - Data Fine */}
                <div className="grid grid-cols-2 gap-2 mb-3.5 p-2.5 rounded-2xl bg-black/30 border border-white/10">
                  <div className="min-w-0">
                    <label className="block text-[11px] font-medium text-slate-400 mb-1 ml-1">
                      Data inizio
                    </label>
                    <input
                      type="date"
                      value={filterStartDate}
                      max={filterEndDate || undefined}
                      onChange={(e) => setFilterStartDate(e.target.value)}
                      className="liquid-input liquid-date-time px-2.5 py-1.5 rounded-xl text-white"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[11px] font-medium text-slate-400 mb-1 ml-1">
                      Data fine
                    </label>
                    <input
                      type="date"
                      value={filterEndDate}
                      min={filterStartDate || undefined}
                      onChange={(e) => setFilterEndDate(e.target.value)}
                      className="liquid-input liquid-date-time px-2.5 py-1.5 rounded-xl text-white"
                    />
                  </div>
                </div>

                {/* Filtri ordinamento decrescente */}
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Ordina per (dal più alto al più basso)
                </p>
                <div className="grid grid-cols-2 gap-2 mb-4 sm:grid-cols-4" role="group" aria-label="Ordina classifica">
                  {([
                    { key: 'mediaVoto', label: 'Media Voto' },
                    { key: 'mediaFantavoto', label: 'Fantavoto' },
                    { key: 'gol', label: 'Gol fatti' },
                    { key: 'presenze', label: 'Presenze' },
                  ] as const).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      aria-pressed={sortBy === tab.key}
                      onClick={() => setSortBy(tab.key)}
                      className={`py-2 rounded-xl text-xs font-bold transition-all ${
                        sortBy === tab.key
                          ? 'liquid-btn-emerald text-white'
                          : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-[12px] text-slate-400">
                    {compareMode
                      ? `Scegli 2 giocatori da confrontare (${compareIds.length}/2).`
                      : 'Tocca un giocatore per la scheda, oppure confrontane due.'}
                  </p>
                  <button
                    type="button"
                    aria-pressed={compareMode}
                    onClick={() => {
                      setCompareMode((value) => !value);
                      setCompareIds([]);
                    }}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-bold transition active:scale-95 ${
                      compareMode
                        ? 'border-emerald-300/50 bg-emerald-400/20 text-emerald-100'
                        : 'border-white/15 bg-white/10 text-slate-200'
                    }`}
                  >
                    <Scale className="h-3.5 w-3.5" /> {compareMode ? 'Annulla' : 'Confronta'}
                  </button>
                </div>

                {fixedGoalkeepers.map((fixedGoalkeeper) =>
                  fixedGoalkeeper.stats.goalkeeper ? (
                    <button
                      key={fixedGoalkeeper.id}
                      type="button"
                      onClick={() => setSelectedPlayerId(fixedGoalkeeper.id)}
                      className="mb-3 block w-full text-left active:scale-[0.99]"
                      aria-label={`Apri statistiche portiere fisso di ${fixedGoalkeeper.name}`}
                    >
                      <GoalkeeperStatsCard
                        stats={fixedGoalkeeper.stats.goalkeeper}
                        playerName={fixedGoalkeeper.name}
                      />
                    </button>
                  ) : null,
                )}

                {/* Lista Giocatori: tap apre la scheda popup o seleziona per confronto */}
                <div className="space-y-2.5">
                  {rankedFriends.length === 0 && (
                    <p className="text-xs text-slate-300 text-center py-4">Nessun profilo completato nel gruppo.</p>
                  )}
                  {rankedFriends.map((player, index) => (
                    <button
                      key={player.id}
                      type="button"
                      aria-haspopup={compareMode ? undefined : 'dialog'}
                      aria-pressed={compareMode ? compareIds.includes(player.id) : undefined}
                      aria-label={compareMode ? `Seleziona ${player.name} per il confronto` : `Apri scheda di ${player.name}`}
                      onClick={() =>
                        compareMode ? toggleComparePlayer(player.id) : setSelectedPlayerId(player.id)
                      }
                      className={`w-full text-left p-3 rounded-2xl border transition-all active:scale-[0.99] ${
                        compareMode && compareIds.includes(player.id)
                          ? 'border-emerald-300/60 bg-emerald-400/15'
                          : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-bold text-slate-400 w-4">
                            #{index + 1}
                          </span>
                          <PlayerAvatar
                            name={player.name}
                            color={player.color}
                            avatarUrl={player.avatarUrl || undefined}
                            className="w-9 h-9 text-xs shadow"
                          />
                          <div>
                            <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-white">
                              <span>{player.name}</span>
                              <span className="text-[11px] text-slate-400 font-normal">
                                ({player.role})
                              </span>
                              {player.isFixedGoalkeeper && (
                                <MuroBadge count={player.stats.goalkeeper?.muroCount ?? 0} />
                              )}
                            </p>
                            <p className="text-[12px] text-slate-300/80 mt-0.5">
                              <strong className="text-white">
                                {player.stats.presenze}
                              </strong>{' '}
                              presenze •{' '}
                              <strong className="text-emerald-300">
                                {player.stats.gol}
                              </strong>{' '}
                              gol{player.stats.autogol > 0 ? <> • <strong className="text-rose-300">{player.stats.autogol}</strong> autogol</> : null} •{' '}
                              <strong className="text-amber-300">{player.stats.mvpCount}</strong> MVP
                              {player.stats.goalkeeper && (
                                <>
                                  {' '}• <strong className="text-cyan-200">{player.stats.goalkeeper.cleanSheets}</strong> clean sheet •{' '}
                                  <strong className="text-cyan-200">{player.stats.goalkeeper.saves}</strong> parate clamorose
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        {compareMode && compareIds.includes(player.id) && (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-slate-950">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <div className="text-right">
                          <span className={`px-2.5 py-1 rounded-xl border text-xs font-extrabold block ${voteBadgeClass(player.stats.presenze > 0 ? (sortBy === 'mediaFantavoto' ? player.stats.mediaFantavoto : player.stats.mediaVoto) : null)}`}>
                            {sortBy === 'mediaFantavoto' ? formatFantavoto(player.stats.mediaFantavoto) : player.stats.mediaVoto.toFixed(2)}
                          </span>
                          <span className="text-[10px] text-slate-400 mt-0.5 block">
                            {sortBy === 'mediaFantavoto' ? 'media fantavoto' : 'media voto'}
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {selectedPlayer && (
                <PlayerInfoPopup
                  player={selectedPlayer}
                  insights={playerInsightsById[selectedPlayer.id]}
                  filterStartDate={filterStartDate}
                  filterEndDate={filterEndDate}
                  onClose={() => setSelectedPlayerId(null)}
                />
              )}
              {compareMode && comparePlayers.length === 2 && (
                <ComparePlayersModal
                  first={comparePlayers[0]}
                  second={comparePlayers[1]}
                  onClose={() => setCompareIds([])}
                />
              )}
            </div>
  );
}
