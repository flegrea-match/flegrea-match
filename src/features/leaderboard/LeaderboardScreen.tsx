import { useEffect } from 'react';
import { Shield, X } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { isAdminEmail } from '../../domain/matchManagement';
import type { RankedPlayer } from '../../domain/types';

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
  filterStartDate,
  filterEndDate,
  onClose,
}: {
  player: RankedPlayer;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="player-popup-name"
        className="liquid-glass relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-[32px] p-6 text-center"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="Chiudi scheda giocatore"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>

        <PlayerAvatar
          name={player.name}
          color={player.color}
          avatarUrl={player.avatarUrl || undefined}
          className="mx-auto h-28 w-28 text-4xl shadow-2xl ring-2 ring-emerald-300/50"
        />
        <h3 id="player-popup-name" className="mt-4 text-xl font-extrabold tracking-tight text-white">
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
        <div className="mt-2 grid grid-cols-3 gap-2 rounded-3xl border border-white/10 bg-black/30 p-4">
          <div>
            <span className="block text-2xl font-extrabold text-white">{player.stats.presenze}</span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Presenze</span>
          </div>
          <div>
            <span className="block text-2xl font-extrabold text-emerald-300">{player.stats.gol}</span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Gol</span>
          </div>
          <div>
            <span className="block text-2xl font-extrabold text-amber-300">
              {player.stats.mediaVoto.toFixed(2)}
            </span>
            <span className="mt-0.5 block text-[12px] text-slate-400">Media Voto</span>
          </div>
        </div>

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
                  className="flex items-center justify-between rounded-xl bg-black/30 px-2.5 py-1.5 text-[12px]"
                >
                  <span className="text-slate-300">{match.label}</span>
                  <span className="flex items-center gap-3">
                    <span className="font-medium text-emerald-300">{match.goals} gol</span>
                    <span className="font-bold text-white">
                      Voto: {match.matchVote === null ? '—' : match.matchVote.toFixed(2)}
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
  } = useBrotherhood();

  const selectedPlayer =
    rankedFriends.find((player) => player.id === selectedPlayerId) ?? null;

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

                {/* Filtri ordinamento decrescente per le 3 metriche */}
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Ordina per (dal più alto al più basso)
                </p>
                <div className="grid grid-cols-3 gap-2 mb-4" role="group" aria-label="Ordina classifica">
                  {([
                    { key: 'mediaVoto', label: 'Media Voto' },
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

                {/* Lista Giocatori: tap apre la scheda popup */}
                <div className="space-y-2.5">
                  {rankedFriends.length === 0 && (
                    <p className="text-xs text-slate-300 text-center py-4">Nessun profilo completato nel gruppo.</p>
                  )}
                  {rankedFriends.map((player, index) => (
                    <button
                      key={player.id}
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={`Apri scheda di ${player.name}`}
                      onClick={() => setSelectedPlayerId(player.id)}
                      className="w-full text-left p-3 rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 transition-all active:scale-[0.99]"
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
                            <p className="text-xs font-bold text-white">
                              {player.name}{' '}
                              <span className="text-[11px] text-slate-400 font-normal">
                                ({player.role})
                              </span>
                            </p>
                            <p className="text-[12px] text-slate-300/80 mt-0.5">
                              <strong className="text-white">
                                {player.stats.presenze}
                              </strong>{' '}
                              presenze •{' '}
                              <strong className="text-emerald-300">
                                {player.stats.gol}
                              </strong>{' '}
                              gol
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="px-2.5 py-1 rounded-xl bg-amber-400/15 border border-amber-300/30 text-xs font-extrabold text-amber-300 block">
                            {player.stats.mediaVoto.toFixed(2)}
                          </span>
                          <span className="text-[10px] text-slate-400 mt-0.5 block">
                            media voto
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
                  filterStartDate={filterStartDate}
                  filterEndDate={filterEndDate}
                  onClose={() => setSelectedPlayerId(null)}
                />
              )}
            </div>
  );
}
