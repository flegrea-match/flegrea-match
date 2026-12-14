import {
  Check,
  ArrowLeft,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';

export function VotingScreen() {
  const {
    setScreenMode,
    votingMatch,
    votingTargets,
    canVote,
    draftVotes,
    setDraftVotes,
    handleConfirmAllRatings,
    handleCloseVoting,
    matchSaving,
  } = useBrotherhood();

  return (
      <div className="relative z-10 flex-1 flex flex-col overflow-hidden">
        {/* Header Schermata Pagelle */}
        <header className="px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 flex items-center justify-between shrink-0 border-b border-white/10">
          <button
            type="button"
            onClick={() => setScreenMode('app')}
            className="liquid-glass-subtle px-3 py-2 rounded-full text-xs font-semibold text-white flex items-center gap-1.5 active:scale-95 transition-transform"
          >
            <ArrowLeft className="w-4 h-4 text-emerald-300" />
            <span>Indietro</span>
          </button>

          <div className="text-center">
            <h2 className="text-sm font-bold text-white">Pagelle Partita</h2>
            <span className="text-[10px] text-amber-300 font-medium">
              {votingMatch ? `${votingMatch.dateLabel} • ${votingMatch.mode} • ${votingMatch.score.teamA} - ${votingMatch.score.teamB}` : 'Nessuna partita da votare'}
            </span>
          </div>

          <div className="w-16 text-right">
            <span className="text-xs font-bold text-emerald-300">{votingTargets.length} {votingTargets.length === 1 ? 'compagno' : 'compagni'}</span>
          </div>
        </header>

        {/* Lista Giocatori da Votare */}
        <main className="flex-1 overflow-y-auto no-scrollbar px-5 py-4 space-y-3 pb-28">
          <div className="liquid-glass-subtle rounded-2xl p-3.5 text-xs text-slate-300">
            Assegna un voto da <strong className="text-white">4.0</strong> a{' '}
            <strong className="text-white">10.0</strong> ai compagni di{' '}
            <strong className="text-emerald-300">Brotherhood</strong> che hanno giocato (esterni ed esclusi sono fuori). La media dei voti ricevuti formerà il voto ufficiale
            di giornata.
          </div>

          {!votingMatch && (
            <div className="liquid-glass rounded-[24px] p-6 text-center">
              <h3 className="text-sm font-bold text-white">Nessuna pagella in attesa</h3>
              <p className="text-xs text-slate-300 mt-1">Quando verrà inserito il risultato di una partita, qui potrai votare i compagni che hanno giocato.</p>
            </div>
          )}
          {votingMatch && !canVote && (
            <div className="liquid-glass rounded-[24px] p-6 text-center">
              <h3 className="text-sm font-bold text-white">Pagelle non disponibili per te</h3>
              <p className="text-xs text-slate-300 mt-1">
                Non hai giocato questa partita, quindi non puoi votare.
              </p>
            </div>
          )}
          {votingMatch && canVote && votingTargets.length === 0 && (
            <div className="liquid-glass rounded-[24px] p-6 text-center">
              <h3 className="text-sm font-bold text-white">Nessun compagno da votare</h3>
              <p className="text-xs text-slate-300 mt-1">Risulti l’unico membro che ha giocato: puoi completare la partita.</p>
              <button type="button" onClick={() => void handleCloseVoting()} className="liquid-btn-emerald mt-4 px-4 py-2.5 rounded-2xl text-xs font-bold text-white">Completa partita</button>
            </div>
          )}
          {votingTargets.map((friend) => {
              const currentVote = draftVotes[friend.id] || 7.0;
              return (
                <div
                  key={friend.id}
                  className="liquid-glass rounded-[24px] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <PlayerAvatar
                        name={friend.name}
                        color={friend.color}
                        avatarUrl={friend.avatarUrl || undefined}
                        className="w-10 h-10 text-sm shadow-md"
                      />
                      <div>
                        <h4 className="text-sm font-bold text-white">
                          {friend.name}{' '}
                          <span className="text-xs font-normal text-slate-400">
                            ({friend.role})
                          </span>
                        </h4>
                        <span className="text-[11px] text-emerald-300 font-medium">
                          {votingMatch?.goalsByUser[friend.id] ?? 0}{' '}
                          {(votingMatch?.goalsByUser[friend.id] ?? 0) === 1 ? 'gol segnato' : 'gol segnati'}
                        </span>
                      </div>
                    </div>

                    <div className="px-3 py-1.5 rounded-2xl bg-amber-400/20 border border-amber-300/40 text-amber-300 font-extrabold text-base">
                      {currentVote.toFixed(1)}
                    </div>
                  </div>

                  {/* Slider + Tasti rapidi -0.5 / +0.5 */}
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftVotes({
                          ...draftVotes,
                          [friend.id]: Math.max(4, currentVote - 0.5),
                        })
                      }
                      className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-bold flex items-center justify-center shrink-0"
                    >
                      -
                    </button>
                    <input
                      type="range"
                      min="4"
                      max="10"
                      step="0.5"
                      value={currentVote}
                      onChange={(e) =>
                        setDraftVotes({
                          ...draftVotes,
                          [friend.id]: parseFloat(e.target.value),
                        })
                      }
                      className="w-full accent-emerald-400 cursor-pointer h-2"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraftVotes({
                          ...draftVotes,
                          [friend.id]: Math.min(10, currentVote + 0.5),
                        })
                      }
                      className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-bold flex items-center justify-center shrink-0"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
        </main>

        {/* Footer Fisso Conferma Voti: assente per chi non ha giocato. */}
        {canVote && (
        <div className="absolute bottom-0 inset-x-0 p-5 bg-gradient-to-t from-[#070C16] via-[#070C16]/95 to-transparent">
          <button
            type="button"
            disabled={matchSaving || !votingMatch || votingTargets.length === 0}
            onClick={() => void handleConfirmAllRatings()}
            className="liquid-btn-emerald w-full py-3.5 rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Invia Pagelle e Calcola Medie</span>
          </button>
        </div>
        )}
      </div>
  );
}
