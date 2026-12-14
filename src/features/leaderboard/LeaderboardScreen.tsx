import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';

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

  return (
            <div className="space-y-4">
              {/* Intestazione & Filtro Temporale Data Inizio - Data Fine */}
              <div className="liquid-glass rounded-[30px] p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-base font-bold text-white">
                      Classifica Brotherhood
                    </h3>
                    <p className="text-[11px] text-slate-400">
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
                      className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-semibold text-emerald-300 transition-colors"
                    >
                      Reset date
                    </button>
                  )}
                </div>

                {/* Selettore Data Inizio - Data Fine */}
                <div className="grid grid-cols-2 gap-2 mb-3.5 p-2.5 rounded-2xl bg-black/30 border border-white/10">
                  <div className="min-w-0">
                    <label className="block text-[10px] font-medium text-slate-400 mb-1 ml-1">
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
                    <label className="block text-[10px] font-medium text-slate-400 mb-1 ml-1">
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
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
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

                {/* Lista Giocatori della Cerchia */}
                <div className="space-y-2.5">
                  {rankedFriends.length === 0 && (
                    <p className="text-xs text-slate-300 text-center py-4">Nessun profilo completato nel gruppo.</p>
                  )}
                  {rankedFriends.map((player, index) => (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() =>
                        setSelectedPlayerId(
                          selectedPlayerId === player.id ? null : player.id
                        )
                      }
                      className="w-full text-left p-3 rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 transition-all"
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
                              <span className="text-[10px] text-slate-400 font-normal">
                                ({player.role})
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-300/80 mt-0.5">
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
                          <span className="text-[9px] text-slate-400 mt-0.5 block">
                            media voto
                          </span>
                        </div>
                      </div>

                      {/* Dettaglio espandibile: voti ottenuti nelle singole partite */}
                      {selectedPlayerId === player.id && (
                        <div className="mt-3 pt-2.5 border-t border-white/10 space-y-1.5">
                          <span className="text-[10px] font-semibold text-emerald-300 block">
                            Storico Voti Partita (Media dei voti ricevuti in ogni gara):
                          </span>
                          {player.stats.matches.length === 0 && (
                            <p className="text-[11px] text-slate-400">Nessuna partita completata in questo periodo.</p>
                          )}
                          {player.stats.matches.map((m) => (
                            <div
                              key={m.matchId}
                              className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-xl bg-black/30"
                            >
                              <span className="text-slate-300">{m.label}</span>
                              <div className="flex items-center gap-3">
                                <span className="text-emerald-300 font-medium">
                                  {m.goals} gol
                                </span>
                                <span className="font-bold text-white">
                                  Voto: {m.matchVote === null ? '—' : m.matchVote.toFixed(2)}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
  );
}
