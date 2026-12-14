import {
  Swords,
  Plus,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';

export function MatchesScreen() {
  const {
    setScreenMode,
    playerName,
    pitchMode,
    setPitchMode,
  } = useBrotherhood();

  return (
            <div className="space-y-4">
              {/* Tasto Crea Nuova Partita anche nella sezione Partite */}
              <button
                type="button"
                onClick={() => setScreenMode('createMatch')}
                className="liquid-btn-emerald w-full py-3 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Crea Nuova Partita</span>
              </button>

              {/* Switcher Modalità Partita */}
              <div className="relative grid grid-cols-2 p-1 rounded-full bg-black/40 border border-white/10">
                <div
                  className={`absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-full ios-liquid-lens transition-transform duration-300 ${
                    pitchMode === '8v8' ? 'translate-x-[calc(100%+4px)]' : 'translate-x-0'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setPitchMode('5v5')}
                  className={`relative z-10 py-2 text-xs font-semibold rounded-full transition-colors ${
                    pitchMode === '5v5' ? 'text-white' : 'text-slate-400'
                  }`}
                >
                  5v5 Sfida Interna
                </button>
                <button
                  type="button"
                  onClick={() => setPitchMode('8v8')}
                  className={`relative z-10 py-2 text-xs font-semibold rounded-full transition-colors ${
                    pitchMode === '8v8' ? 'text-white' : 'text-slate-400'
                  }`}
                >
                  8v8 Noi vs Esterni
                </button>
              </div>

              {pitchMode === '5v5' ? (
                <div className="liquid-glass rounded-[30px] p-4 space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <div>
                      <h3 className="text-base font-bold text-white">
                        Bianchi vs Neri (1-1-2-1)
                      </h3>
                      <p className="text-[11px] text-slate-300">
                        POR • Difensore Centrale • 2 Esterni • Attaccante
                      </p>
                    </div>
                    <span className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold">
                      5 vs 5
                    </span>
                  </div>

                  {/* CAMPO 5v5 VERTICALE CON DISPOSIZIONE TATTICA 1-1-2-1 PER ENTRAMBE LE SQUADRE */}
                  <div className="relative h-[470px] w-full rounded-[24px] bg-gradient-to-b from-emerald-900/60 via-emerald-800/45 to-emerald-950/85 border border-emerald-400/35 overflow-hidden px-3 py-3 flex flex-col justify-between">
                    {/* Linee regolamentari campo */}
                    <div className="pointer-events-none absolute inset-2.5 rounded-[18px] border border-white/20" />
                    <div className="pointer-events-none absolute inset-x-2.5 top-1/2 border-t border-white/25" />
                    <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/25" />
                    {/* Area rigore alta (Bianchi) */}
                    <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 w-32 h-12 border-b border-x border-white/20 rounded-b-xl" />
                    {/* Area rigore bassa (Neri) */}
                    <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 w-32 h-12 border-t border-x border-white/20 rounded-t-xl" />

                    {/* ================= SQUADRA BIANCHI (METÀ CAMPO ALTA) ================= */}
                    <div className="relative z-10 h-[47%] flex flex-col justify-between pt-0.5">
                      <span className="absolute top-0 left-1 text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/90 text-slate-950 shadow">
                        Bianchi
                      </span>

                      {/* 1. Portiere Bianchi */}
                      <div className="flex justify-center">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-white text-slate-950 border-2 border-amber-300 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                            AN
                          </div>
                          <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                            Andrea • POR
                          </span>
                        </div>
                      </div>

                      {/* 2. Difensore Centrale Bianchi */}
                      <div className="flex justify-center">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-white text-slate-950 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                            MA
                          </div>
                          <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                            Marco • DC
                          </span>
                        </div>
                      </div>

                      {/* 3. Due Esterni Bianchi (Sinistro e Destro) */}
                      <div className="flex justify-between px-4">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-white text-slate-950 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                            DO
                          </div>
                          <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                            {playerName || 'Dom'} • ES
                          </span>
                        </div>
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-white text-slate-950 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                            DA
                          </div>
                          <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                            Davide • ED
                          </span>
                        </div>
                      </div>

                      {/* 4. Attaccante Bianchi */}
                      <div className="flex justify-center">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-white/25 border border-dashed border-white text-white font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                            EST
                          </div>
                          <span className="text-[9px] font-semibold text-amber-200 bg-black/60 px-1.5 rounded mt-0.5">
                            Esterno 1 • ATT
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* ================= SQUADRA NERI (METÀ CAMPO BASSA) ================= */}
                    <div className="relative z-10 h-[47%] flex flex-col justify-between pb-0.5">
                      <span className="absolute bottom-0 right-1 text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-950 border border-emerald-400/60 text-emerald-300 shadow">
                        Neri
                      </span>

                      {/* 4. Attaccante Neri */}
                      <div className="flex justify-center">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-slate-950 border border-emerald-400 text-emerald-300 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                            MT
                          </div>
                          <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                            Matteo • ATT
                          </span>
                        </div>
                      </div>

                      {/* 3. Due Esterni Neri (Sinistro e Destro) */}
                      <div className="flex justify-between px-4">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-slate-950 border border-emerald-400 text-emerald-300 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                            LU
                          </div>
                          <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                            Luca • ES
                          </span>
                        </div>
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-slate-950 border border-emerald-400 text-emerald-300 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                            SI
                          </div>
                          <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                            Simone • ED
                          </span>
                        </div>
                      </div>

                      {/* 2. Difensore Centrale Neri */}
                      <div className="flex justify-center">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-slate-950 border border-emerald-400 text-emerald-300 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                            GI
                          </div>
                          <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                            Giuseppe • DC
                          </span>
                        </div>
                      </div>

                      {/* 1. Portiere Neri */}
                      <div className="flex justify-center">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-slate-950 border-2 border-amber-400 text-amber-300 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                            EST
                          </div>
                          <span className="text-[9px] font-semibold text-amber-200 bg-black/60 px-1.5 rounded mt-0.5">
                            Esterno 2 • POR
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="liquid-glass rounded-[30px] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-white">
                        Brotherhood vs Esterni
                      </h3>
                      <p className="text-[11px] text-slate-300">
                        8 del gruppo tutti nella stessa squadra • Ogni 3-4 mesi
                      </p>
                    </div>
                    <span className="text-[11px] px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300 font-semibold">
                      8 vs 8
                    </span>
                  </div>

                  {/* Campo 8v8: Tutti gli 8 amici schierati insieme */}
                  <div className="relative h-[430px] w-full rounded-[24px] bg-gradient-to-b from-cyan-950/65 via-emerald-900/45 to-emerald-950/85 border border-cyan-400/35 overflow-hidden px-3 py-3 flex flex-col justify-between">
                    {/* Linee regolamentari campo */}
                    <div className="pointer-events-none absolute inset-2.5 rounded-[18px] border border-white/20" />
                    <div className="pointer-events-none absolute inset-x-2.5 top-[34%] border-t border-white/25" />
                    <div className="pointer-events-none absolute left-1/2 top-[34%] -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/25" />
                    <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 w-36 h-12 border-t border-x border-white/20 rounded-t-xl" />

                    {/* Metà campo avversaria (Esterni) */}
                    <div className="relative z-10 h-[31%] flex flex-col items-center justify-center text-center pt-1">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/25 border border-rose-400/40 text-[10px] font-bold text-rose-200 shadow">
                        <Swords className="w-3 h-3" />
                        Avversari Esterni (8 giocatori)
                      </span>
                      <p className="text-[10px] text-slate-300/80 mt-1.5 max-w-[230px]">
                        Squadra esterna non censita • Si registra solo il punteggio finale
                      </p>
                    </div>

                    {/* La nostra formazione a 8 (1 POR - 3 DIF - 2 CEN - 2 ATT) */}
                    <div className="relative z-10 h-[66%] flex flex-col justify-between pb-1">
                      <span className="self-end text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 shadow">
                        Brotherhood (3-2-2)
                      </span>

                      {/* 4. Attacco (2 Punte) */}
                      <div className="flex justify-center gap-12">
                        {[
                          { initials: 'MT', label: 'Matteo • ATT' },
                          { initials: 'DA', label: 'Davide • ATT' },
                        ].map((p) => (
                          <div key={p.label} className="flex flex-col items-center">
                            <div className="w-8 h-8 rounded-full bg-emerald-400 text-slate-950 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                              {p.initials}
                            </div>
                            <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                              {p.label}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* 3. Centrocampo (2 Centrocampisti) */}
                      <div className="flex justify-center gap-14">
                        {[
                          {
                            initials: (playerName || 'DO').slice(0, 2).toUpperCase(),
                            label: `${playerName || 'Dom'} • CEN`,
                          },
                          { initials: 'SI', label: 'Simone • CEN' },
                        ].map((p) => (
                          <div key={p.label} className="flex flex-col items-center">
                            <div className="w-8 h-8 rounded-full bg-emerald-400 text-slate-950 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                              {p.initials}
                            </div>
                            <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                              {p.label}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* 2. Difesa (3 Difensori: Terzino Sx, Centrale, Terzino Dx) */}
                      <div className="flex justify-between px-3">
                        {[
                          { initials: 'LU', label: 'Luca • TS' },
                          { initials: 'MA', label: 'Marco • DC' },
                          { initials: 'GI', label: 'Giuseppe • TD' },
                        ].map((p) => (
                          <div key={p.label} className="flex flex-col items-center">
                            <div className="w-8 h-8 rounded-full bg-emerald-400 text-slate-950 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                              {p.initials}
                            </div>
                            <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                              {p.label}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* 1. Portiere */}
                      <div className="flex justify-center">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-white text-slate-950 border-2 border-amber-300 font-extrabold text-[10px] flex items-center justify-center shadow-lg">
                            AN
                          </div>
                          <span className="text-[9px] font-semibold text-white bg-black/60 px-1.5 rounded mt-0.5">
                            Andrea • POR
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
  );
}
