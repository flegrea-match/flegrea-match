import { useMemo, useState } from 'react';
import { ArrowLeft, Check, ClipboardList } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';

export function ResultScreen() {
  const { setScreenMode, friends, resultMatch, matchSaving, handleSaveResult } = useBrotherhood();
  const [teamA, setTeamA] = useState(() => String(resultMatch?.score.teamA ?? 0));
  const [teamB, setTeamB] = useState(() => String(resultMatch?.score.teamB ?? 0));
  const [presentIds, setPresentIds] = useState<string[]>(() => resultMatch?.attendance.in ?? []);
  const [goals, setGoals] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      friends.map((player) => [player.id, String(resultMatch?.goalsByUser[player.id] ?? 0)]),
    ),
  );

  const labels = useMemo(
    () =>
      resultMatch?.mode === '8v8'
        ? { teamA: 'Brotherhood', teamB: 'Esterni' }
        : { teamA: 'Bianchi', teamB: 'Neri' },
    [resultMatch?.mode],
  );

  if (!resultMatch) {
    return (
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="liquid-glass rounded-[30px] p-6">
          <ClipboardList className="w-8 h-8 text-emerald-300 mx-auto mb-3" />
          <h2 className="text-base font-bold text-white">Nessuna partita da chiudere</h2>
          <p className="text-xs text-slate-300 mt-1">
            Crea prima una partita: qui potrai inserire risultato e marcatori.
          </p>
          <button
            type="button"
            onClick={() => setScreenMode('createMatch')}
            className="liquid-btn-emerald mt-4 px-4 py-2.5 rounded-2xl text-xs font-bold text-white"
          >
            Crea partita
          </button>
        </div>
      </div>
    );
  }

  const togglePresent = (playerId: string) => {
    setPresentIds((current) =>
      current.includes(playerId)
        ? current.filter((id) => id !== playerId)
        : [...current, playerId],
    );
  };

  const submit = () => {
    const goalsByUser = Object.fromEntries(
      presentIds.map((playerId) => [playerId, Math.max(0, Number(goals[playerId]) || 0)]),
    );
    void handleSaveResult({
      score: {
        teamA: Math.max(0, Number(teamA) || 0),
        teamB: Math.max(0, Number(teamB) || 0),
      },
      goalsByUser,
      presentPlayerIds: presentIds,
    });
  };

  return (
    <div className="relative z-10 flex-1 flex flex-col overflow-hidden">
      <header className="px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 flex items-center justify-between shrink-0 border-b border-white/10">
        <button
          type="button"
          onClick={() => setScreenMode('app')}
          className="liquid-glass-subtle px-3 py-2 rounded-full text-xs font-semibold text-white flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4 text-emerald-300" /> Indietro
        </button>
        <div className="text-center">
          <h2 className="text-sm font-bold text-white">Risultato partita</h2>
          <span className="text-[10px] text-emerald-300 font-medium">
            {resultMatch.dateLabel} • {resultMatch.mode}
          </span>
        </div>
        <div className="w-16" />
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar px-5 py-5 pb-28 space-y-4">
        <section className="liquid-glass rounded-[30px] p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
            Punteggio finale
          </h3>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <label className="text-center">
              <span className="text-xs font-semibold text-white block mb-2">{labels.teamA}</span>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={teamA}
                onChange={(event) => setTeamA(event.target.value)}
                className="liquid-input w-full py-3 rounded-2xl text-center text-xl font-extrabold text-white"
              />
            </label>
            <span className="text-slate-400 font-bold">—</span>
            <label className="text-center">
              <span className="text-xs font-semibold text-white block mb-2">{labels.teamB}</span>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={teamB}
                onChange={(event) => setTeamB(event.target.value)}
                className="liquid-input w-full py-3 rounded-2xl text-center text-xl font-extrabold text-white"
              />
            </label>
          </div>
        </section>

        <section className="liquid-glass rounded-[30px] p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Presenti e marcatori
          </h3>
          <p className="text-[11px] text-slate-400 mt-1 mb-3">
            Seleziona chi ha giocato e inserisci i gol. Solo i presenti potranno votare ed essere votati.
          </p>
          {friends.length === 0 ? (
            <p className="text-xs text-slate-300">Nessun profilo completato nel gruppo.</p>
          ) : (
            <div className="space-y-2">
              {friends.map((player) => {
                const present = presentIds.includes(player.id);
                return (
                  <div
                    key={player.id}
                    className={`flex items-center gap-3 p-2.5 rounded-2xl border transition-colors ${present ? 'bg-emerald-400/10 border-emerald-300/30' : 'bg-white/[0.04] border-white/10 opacity-70'}`}
                  >
                    <button
                      type="button"
                      onClick={() => togglePresent(player.id)}
                      aria-pressed={present}
                      className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${present ? 'bg-emerald-400 border-emerald-300 text-slate-950' : 'border-white/25 text-transparent'}`}
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={3.5} />
                    </button>
                    <PlayerAvatar
                      name={player.name}
                      color={player.color}
                      avatarUrl={player.avatarUrl || undefined}
                      className="w-9 h-9 text-xs"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-white truncate">{player.name}</p>
                      <p className="text-[10px] text-slate-400">{player.favoriteRoles.join(' • ')}</p>
                    </div>
                    <label className="flex items-center gap-1.5 text-[10px] text-slate-400">
                      Gol
                      <input
                        type="number"
                        min="0"
                        inputMode="numeric"
                        disabled={!present}
                        value={goals[player.id] ?? '0'}
                        onChange={(event) =>
                          setGoals((current) => ({ ...current, [player.id]: event.target.value }))
                        }
                        className="liquid-input w-14 py-2 rounded-xl text-center text-sm font-bold text-white disabled:opacity-40"
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <div className="absolute bottom-0 inset-x-0 p-5 bg-gradient-to-t from-[#070C16] via-[#070C16]/95 to-transparent">
        <button
          type="button"
          disabled={matchSaving || presentIds.length === 0}
          onClick={submit}
          className="liquid-btn-emerald w-full py-3.5 rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Check className="w-4 h-4" />
          {matchSaving ? 'Salvataggio…' : 'Salva risultato e apri pagelle'}
        </button>
      </div>
    </div>
  );
}
