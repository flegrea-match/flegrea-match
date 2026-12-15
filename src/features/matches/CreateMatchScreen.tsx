import {
  MapPin,
  ArrowLeft,
  Plus,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { LocationChips } from '../../components/ui/LocationChips';
import { isKnownFiveASideLocation } from '../../domain/locations';

export function CreateMatchScreen() {
  const {
    setScreenMode,
    profile,
    newMatchMode,
    setNewMatchMode,
    newMatchDate,
    setNewMatchDate,
    newMatchTime,
    setNewMatchTime,
    newMatchLocation,
    setNewMatchLocation,
    newMatchPricePerPerson,
    setNewMatchPricePerPerson,
    handleCreateMatchSubmit,
    matchSaving,
  } = useBrotherhood();

  return (
      <div className="relative z-10 flex-1 flex flex-col overflow-hidden">
        <header className="px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 flex items-center justify-between shrink-0 border-b border-white/10">
          <button
            type="button"
            onClick={() => setScreenMode('app')}
            className="liquid-glass-subtle px-3 py-2 rounded-full text-xs font-semibold text-white flex items-center gap-1.5 active:scale-95 transition-transform"
          >
            <ArrowLeft className="w-4 h-4 text-emerald-300" />
            <span>Annulla</span>
          </button>

          <div className="text-center">
            <h2 className="text-sm font-bold text-white">Nuova Partita</h2>
            <span className="text-[11px] text-emerald-300 font-medium">
              Organizzata da {profile?.name || 'membro'}
            </span>
          </div>

          <div className="w-16" />
        </header>

        <main className="flex-1 overflow-y-auto no-scrollbar px-5 py-5">
          <form onSubmit={handleCreateMatchSubmit} className="liquid-glass rounded-[32px] p-5 space-y-4">
            {/* Formato Partita */}
            <div>
              <label className="block text-[12px] font-medium text-slate-300 mb-1.5 ml-1">
                Formato partita
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setNewMatchMode('5v5')}
                  className={`py-3 px-3 rounded-2xl text-left transition-all border ${
                    newMatchMode === '5v5'
                      ? 'ios-liquid-lens text-white border-emerald-300/60'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span className="text-xs font-bold block">5 vs 5 Interna</span>
                  <span className="text-[11px] text-slate-300/80 block mt-0.5">
                    Tra noi + 0-5 esterni
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setNewMatchMode('8v8')}
                  className={`py-3 px-3 rounded-2xl text-left transition-all border ${
                    newMatchMode === '8v8'
                      ? 'ios-liquid-lens text-white border-cyan-300/60'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span className="text-xs font-bold block">8 vs 8 Esterna</span>
                  <span className="text-[11px] text-slate-300/80 block mt-0.5">
                    Noi 8 vs avversari
                  </span>
                </button>
              </div>
            </div>

            {/* Data e Ora */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="min-w-0">
                <label className="block text-[12px] font-medium text-slate-300 mb-1 ml-1">
                  Data
                </label>
                <input
                  type="date"
                  required
                  value={newMatchDate}
                  onChange={(e) => setNewMatchDate(e.target.value)}
                  className="liquid-input liquid-date-time px-3.5 py-3 rounded-2xl text-white"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-[12px] font-medium text-slate-300 mb-1 ml-1">
                  Orario
                </label>
                <input
                  type="time"
                  required
                  value={newMatchTime}
                  onChange={(e) => setNewMatchTime(e.target.value)}
                  className="liquid-input liquid-date-time px-3.5 py-3 rounded-2xl text-white"
                />
              </div>
            </div>

            {/* Campo / Struttura */}
            <div>
              <label className="block text-[12px] font-medium text-slate-300 mb-1 ml-1">
                Campo di gioco
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={newMatchLocation}
                  onChange={(e) => { const location = e.target.value; setNewMatchLocation(location); if (isKnownFiveASideLocation(location)) { setNewMatchMode('5v5'); setNewMatchPricePerPerson('6'); } }}
                  placeholder="Es. Nome del campo"
                  className="liquid-input w-full pl-10 pr-4 py-3 rounded-2xl text-xs text-white placeholder-slate-500"
                />
              </div>
              <LocationChips value={newMatchLocation} onSelect={(location) => { setNewMatchLocation(location); setNewMatchMode('5v5'); setNewMatchPricePerPerson('6'); }} />
              <label className="mt-3 block text-[12px] font-medium text-slate-300">
                Quota a persona (€, modificabile; vuota = non mostrata)
                <input type="number" min={0} max={1000} step="0.5" inputMode="decimal" value={newMatchPricePerPerson} onChange={(e) => setNewMatchPricePerPerson(e.target.value)} placeholder="Es. 6" className="liquid-input mt-1 w-full rounded-2xl px-4 py-3 text-xs text-white placeholder-slate-500" />
              </label>
            </div>

            <button
              type="submit"
              disabled={matchSaving}
              className="liquid-btn-emerald w-full py-3.5 rounded-2xl font-bold text-sm text-white flex items-center justify-center gap-2 mt-2 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{matchSaving ? 'Creazione…' : 'Pubblica Evento Partita'}</span>
            </button>
          </form>
        </main>
      </div>
  );
}
