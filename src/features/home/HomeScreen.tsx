import {
  Users,
  MapPin,
  Clock,
  Check,
  X,
  HelpCircle,
  Star,
  ChevronRight,
  Flame,
  Swords,
  Plus,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';

export function HomeScreen() {
  const {
    setScreenMode,
    setActiveTab,
    playerName,
    friends,
    upcomingMatch,
    myRsvp,
    guestCount,
    setGuestCount,
    hasVotedLastMatch,
    setPitchMode,
    triggerToast,
    handleRsvpChange,
    coreConfirmed,
    totalReadyMatch,
    maxPlayersMatch,
    myStats,
  } = useBrotherhood();

  return (
            <>
              {/* INTESTAZIONE RAPIDA CON TASTO CREA PARTITA PER TUTTI I GIOCATORI */}
              <div className="flex items-center justify-between px-1">
                <div>
                  <span className="text-[11px] text-slate-400 block">
                    Spogliatoio attivo
                  </span>
                  <h3 className="text-base font-bold text-white">
                    Ciao, {playerName || 'Domenico'}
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

              {/* 1. BANNER PAGELLE POST-PARTITA (Solo pulsante che apre la schermata dedicata) */}
              <section className="relative overflow-hidden rounded-[28px] p-4 liquid-glass border-amber-300/30">
                <div className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full bg-amber-400/20 blur-2xl" />
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/30 text-[10px] font-semibold text-amber-200 uppercase tracking-wider mb-1.5">
                      <Flame className="w-3 h-3 text-amber-300" />
                      <span>Pagelle Partita • 5v5 Interna</span>
                    </div>
                    <h3 className="text-sm font-bold text-white">
                      Bianchi <span className="text-emerald-300">9 - 7</span> Neri
                    </h3>
                    <p className="text-xs text-slate-300/80 mt-0.5">
                      Giovedì 11 Dic • Vota i compagni di Brotherhood
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-xs font-bold text-white">
                      {hasVotedLastMatch ? '8/8' : '7/8'}
                    </span>
                    <span className="block text-[10px] text-slate-400">voti dati</span>
                  </div>
                </div>

                <div className="w-full h-1.5 bg-black/40 rounded-full overflow-hidden mt-3 mb-3">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 rounded-full transition-all duration-500"
                    style={{ width: hasVotedLastMatch ? '100%' : '87.5%' }}
                  />
                </div>

                {!hasVotedLastMatch ? (
                  <button
                    type="button"
                    onClick={() => setScreenMode('voting')}
                    className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-amber-400/90 to-orange-500/90 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7)] active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    <Star className="w-3.5 h-3.5 fill-slate-950" />
                    <span>Vota gli amici presenti</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <div className="py-2 px-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-medium flex items-center justify-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>Voti inviati! Medie aggiornate in Classifica.</span>
                  </div>
                )}
              </section>

              {/* 2. PROSSIMA PARTITA IN PROGRAMMA */}
              <section className="liquid-glass rounded-[32px] p-5 relative overflow-hidden">
                <div className="flex items-center justify-between mb-3">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-semibold ${
                      upcomingMatch.mode === '5v5'
                        ? 'bg-emerald-400/15 border-emerald-300/30 text-emerald-300'
                        : 'bg-cyan-400/15 border-cyan-300/30 text-cyan-300'
                    }`}
                  >
                    {upcomingMatch.mode === '5v5' ? (
                      <>
                        <Users className="w-3.5 h-3.5" />
                        <span>Sfida Interna • 5v5</span>
                      </>
                    ) : (
                      <>
                        <Swords className="w-3.5 h-3.5" />
                        <span>Noi vs Esterni • 8v8</span>
                      </>
                    )}
                  </span>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                      totalReadyMatch === maxPlayersMatch
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                        : 'bg-white/10 border-white/10 text-white'
                    }`}
                  >
                    {totalReadyMatch}/{maxPlayersMatch} Giocatori
                  </span>
                </div>

                <h3 className="text-xl font-bold text-white tracking-tight">
                  {upcomingMatch.dateLabel}
                </h3>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" />
                    Ore {upcomingMatch.time}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                    {upcomingMatch.location}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Creata da {upcomingMatch.createdBy}
                </p>

                {/* Bottoni Presenza */}
                <div className="mt-4">
                  <p className="text-[11px] text-slate-400 mb-2 font-medium">
                    La tua presenza:
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => handleRsvpChange('in')}
                      className={`py-2.5 px-2 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        myRsvp === 'in'
                          ? 'liquid-btn-emerald text-white scale-[1.02]'
                          : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Ci sono</span>
                    </button>

                    <button
                      onClick={() => handleRsvpChange('maybe')}
                      className={`py-2.5 px-2 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        myRsvp === 'maybe'
                          ? 'bg-amber-500/80 border border-amber-300/60 text-white scale-[1.02]'
                          : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>In dubbio</span>
                    </button>

                    <button
                      onClick={() => handleRsvpChange('out')}
                      className={`py-2.5 px-2 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        myRsvp === 'out'
                          ? 'bg-rose-500/80 border border-rose-300/60 text-white scale-[1.02]'
                          : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Assente</span>
                    </button>
                  </div>
                </div>

                {/* Sezione Esterni / Ospiti Temporanei (solo per 5v5, da 0 a 5) */}
                {upcomingMatch.mode === '5v5' && (
                  <div className="mt-4 p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-white block">
                        {coreConfirmed} Brotherhood + {guestCount}{' '}
                        {guestCount === 1 ? 'esterno' : 'esterni'}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Puoi aggiungere da 0 a 5 esterni per arrivare a 10
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setGuestCount(Math.max(0, guestCount - 1))}
                        className="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center justify-center"
                      >
                        -
                      </button>
                      <span className="w-5 text-center text-xs font-bold text-emerald-300">
                        {guestCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (guestCount < 5) {
                            setGuestCount(guestCount + 1);
                            triggerToast('Esterno aggiunto alla distinta!');
                          }
                        }}
                        className="w-7 h-7 rounded-xl bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-xs font-bold flex items-center justify-center"
                      >
                        +
                      </button>
                    </div>
                  </div>
                )}

                {/* Footer Card Partita */}
                <div className="mt-4 pt-3.5 border-t border-white/10 flex items-center justify-between">
                  <div className="flex items-center -space-x-2">
                    {friends.slice(0, 5).map((p) => (
                      <PlayerAvatar
                        key={p.id}
                        name={p.name}
                        color={p.color}
                        avatarUrl={p.avatarUrl}
                        className="w-8 h-8 border-2 border-[#0E1626] text-[11px]"
                      />
                    ))}
                    {upcomingMatch.mode === '5v5' && guestCount > 0 && (
                      <div className="w-8 h-8 rounded-full bg-slate-800 border-2 border-dashed border-slate-500 flex items-center justify-center text-[9px] font-bold text-slate-300">
                        +{guestCount}E
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      setPitchMode(upcomingMatch.mode);
                      setActiveTab('matches');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200 transition-colors"
                  >
                    <span>Formazioni</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </section>

              {/* 3. LE TUE 3 STATISTICHE CHIAVE (Presenze, Gol, Media Voto) */}
              <section>
                <div className="flex items-center justify-between mb-2.5 px-1">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    I tuoi numeri in Brotherhood
                  </h4>
                  <span className="text-[11px] text-emerald-300 font-medium">
                    Aggiornati live
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="liquid-glass-subtle rounded-[24px] p-3.5 text-center">
                    <span className="text-[10px] font-medium text-slate-400 block">
                      Presenze
                    </span>
                    <span className="text-2xl font-extrabold text-white mt-0.5 block">
                      {myStats.presenze}
                    </span>
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      partite
                    </span>
                  </div>

                  <div className="liquid-glass-subtle rounded-[24px] p-3.5 text-center">
                    <span className="text-[10px] font-medium text-slate-400 block">
                      Gol Segnati
                    </span>
                    <span className="text-2xl font-extrabold text-emerald-300 mt-0.5 block">
                      {myStats.gol}
                    </span>
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      {(myStats.gol / Math.max(1, myStats.presenze)).toFixed(1)} / gara
                    </span>
                  </div>

                  <div className="liquid-glass-subtle rounded-[24px] p-3.5 text-center">
                    <span className="text-[10px] font-medium text-slate-400 block">
                      Media Voto
                    </span>
                    <span className="text-2xl font-extrabold text-amber-300 mt-0.5 block">
                      {myStats.mediaVoto.toFixed(2)}
                    </span>
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      su {myStats.presenze} gare
                    </span>
                  </div>
                </div>
              </section>
            </>
  );
}
