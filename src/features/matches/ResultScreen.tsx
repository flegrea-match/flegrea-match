import { useMemo, useState } from 'react';
import { ArrowLeft, Check, ClipboardList } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { isFixedGoalkeeperInGoal } from '../../domain/goalkeeper';
import { canEnterResult } from '../../domain/matchManagement';
import { getEffectiveMatchRole } from '../../domain/matchRoles';
import {
  deriveTeamAssignments,
  guestIdsForMatch,
  teamLabels,
} from '../../domain/resultGoals';
import { getMemberCapacity, getSelectedPlayerIds } from '../../domain/selection';

/**
 * Risultato finale: lo segna il creatore della partita, oppure
 * Domenico admin. Qui si confermano giocanti, squadre e gol degli
 * esterni temporanei; gol/autogol dei membri li dichiara ognuno per sé
 * (creatore/admin correggono gli autogol, l'admin anche i gol). Le pagelle le apre solo l'admin
 * dal dettaglio quando dichiarazioni interne ed eventuali eccessi sono a posto.
 */
export function ResultScreen() {
  const {
    authUser,
    isAdmin,
    setScreenMode,
    closeResultEntry,
    friends,
    resultMatch,
    matchSaving,
    handleSaveResult,
  } = useBrotherhood();
  const [teamA, setTeamA] = useState(() => String(resultMatch?.score.teamA ?? 0));
  const [teamB, setTeamB] = useState(() => String(resultMatch?.score.teamB ?? 0));
  const [playedIds, setPlayedIds] = useState<string[]>(() =>
    resultMatch
      ? resultMatch.playedPlayerIds?.length
        ? resultMatch.playedPlayerIds
        : getSelectedPlayerIds(resultMatch)
      : [],
  );
  const [adminGoals, setAdminGoals] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(resultMatch?.goalsByUser ?? {}).map(([id, value]) => [
        id,
        String(value),
      ]),
    ),
  );
  const [ownGoals, setOwnGoals] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(resultMatch?.ownGoalsByUser ?? {}).map(([id, value]) => [id, String(value)]),
    ),
  );
  const [goalkeeperSaves, setGoalkeeperSaves] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(resultMatch?.savesByUser ?? {}).map(([id, value]) => [id, String(value)]),
    ),
  );
  const [goalkeeperPenaltySaves, setGoalkeeperPenaltySaves] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(resultMatch?.penaltySavesByUser ?? {}).map(([id, value]) => [
        id,
        String(value),
      ]),
    ),
  );
  const [guestGoals, setGuestGoals] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(resultMatch?.guestGoalsByGuest ?? {}).map(([id, value]) => [
        id,
        String(value),
      ]),
    ),
  );

  const [guestOwnGoals, setGuestOwnGoals] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(resultMatch?.guestOwnGoalsByGuest ?? {}).map(([id, value]) => [id, String(value)]),
    ),
  );
  const labels = useMemo(
    () => teamLabels(resultMatch?.mode ?? '5v5'),
    [resultMatch?.mode],
  );

  if (!resultMatch) {
    return (
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="liquid-glass rounded-[30px] p-6">
          <ClipboardList className="mx-auto mb-3 h-8 w-8 text-emerald-300" />
          <h2 className="text-base font-bold text-white">Nessuna partita da chiudere</h2>
          <p className="mt-1 text-xs text-slate-300">
            Crea prima una partita: qui potrai segnare il risultato.
          </p>
          <button
            type="button"
            onClick={() => setScreenMode('createMatch')}
            className="liquid-btn-emerald mt-4 rounded-2xl px-4 py-2.5 text-xs font-bold text-white"
          >
            Crea partita
          </button>
        </div>
      </div>
    );
  }

  if (!canEnterResult(resultMatch, authUser?.uid, authUser?.email)) {
    return (
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="liquid-glass rounded-[30px] p-6">
          <ClipboardList className="mx-auto mb-3 h-8 w-8 text-amber-300" />
          <h2 className="text-base font-bold text-white">Risultato riservato</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Solo chi ha creato la partita o l’admin Domenico può segnare il
            risultato. Tu, se hai giocato, dichiari i tuoi gol e autogol dal dettaglio
            partita.
          </p>
          <button
            type="button"
            onClick={closeResultEntry}
            className="liquid-btn-emerald mt-4 rounded-2xl px-4 py-2.5 text-xs font-bold text-white"
          >
            Torna alla partita
          </button>
        </div>
      </div>
    );
  }

  const memberCapacity = getMemberCapacity(resultMatch.mode, resultMatch.guestCount);
  const confirmedIds = [...new Set(resultMatch.attendance.in)];
  const selectedIds = getSelectedPlayerIds(resultMatch);
  const playerById = new Map(friends.map((player) => [player.id, player]));
  const confirmedPlayers = confirmedIds
    .map((id) => playerById.get(id))
    .filter((player): player is NonNullable<typeof player> => Boolean(player));
  const playedPlayers = playedIds
    .map((id) => playerById.get(id))
    .filter((player): player is NonNullable<typeof player> => Boolean(player));
  const assignments = deriveTeamAssignments(resultMatch, playedPlayers);
  const guestIds = guestIdsForMatch(resultMatch);
  const fixedGoalkeepersInGoal = playedPlayers.filter((player) =>
    isFixedGoalkeeperInGoal(resultMatch, player, friends),
  );

  const togglePlayed = (playerId: string) => {
    setPlayedIds((current) => {
      if (current.includes(playerId)) return current.filter((id) => id !== playerId);
      if (current.length >= memberCapacity) return current;
      return [...current, playerId];
    });
  };

  const submit = () => {
    void handleSaveResult({
      score: {
        teamA: Math.max(0, Number(teamA) || 0),
        teamB: Math.max(0, Number(teamB) || 0),
      },
      playedPlayerIds: playedIds,
      teamAssignments: assignments,
      ownGoalsByUser: Object.fromEntries(
        playedIds
          .filter((id) => (ownGoals[id] ?? '').trim() !== '')
          .map((id) => [id, Math.max(0, Number(ownGoals[id]) || 0)]),
      ),
      guestOwnGoalsByGuest: Object.fromEntries(
        guestIds
          .filter((guestId) => (guestOwnGoals[guestId] ?? '').trim() !== '')
          .map((guestId) => [guestId, Math.max(0, Number(guestOwnGoals[guestId]) || 0)]),
      ),
      guestGoalsByGuest: Object.fromEntries(
        guestIds
          .filter((guestId) => (guestGoals[guestId] ?? '').trim() !== '')
          .map((guestId) => [guestId, Math.max(0, Number(guestGoals[guestId]) || 0)]),
      ),
      ...(fixedGoalkeepersInGoal.length > 0
        ? {
            savesByUser: Object.fromEntries(
              fixedGoalkeepersInGoal
                .filter((fixedGoalkeeper) => (goalkeeperSaves[fixedGoalkeeper.id] ?? '').trim() !== '')
                .map((fixedGoalkeeper) => [
                  fixedGoalkeeper.id,
                  Math.max(0, Number(goalkeeperSaves[fixedGoalkeeper.id]) || 0),
                ]),
            ),
            penaltySavesByUser: Object.fromEntries(
              fixedGoalkeepersInGoal
                .filter((fixedGoalkeeper) => (goalkeeperPenaltySaves[fixedGoalkeeper.id] ?? '').trim() !== '')
                .map((fixedGoalkeeper) => [
                  fixedGoalkeeper.id,
                  Math.max(0, Number(goalkeeperPenaltySaves[fixedGoalkeeper.id]) || 0),
                ]),
            ),
          }
        : {}),
      ...(isAdmin
        ? {
            goalsByUser: Object.fromEntries(
              playedIds
                .filter((id) => (adminGoals[id] ?? '').trim() !== '')
                .map((id) => [id, Math.max(0, Number(adminGoals[id]) || 0)]),
            ),
          }
        : {}),
    });
  };

  return (
    <div className="relative z-10 flex flex-1 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 pb-3 pt-[calc(env(safe-area-inset-top)+12px)]">
        <button
          type="button"
          onClick={closeResultEntry}
          className="liquid-glass-subtle flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4 text-emerald-300" /> Indietro
        </button>
        <div className="text-center">
          <h2 className="text-sm font-bold text-white">Risultato partita</h2>
          <span className="text-[11px] font-medium text-emerald-300">
            {resultMatch.dateLabel} • {resultMatch.mode}
          </span>
        </div>
        <div className="w-16" />
      </header>

      <main className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-5 py-5 pb-28">
        <section className="liquid-glass rounded-[30px] p-5">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
            Punteggio finale
          </h3>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <label className="text-center">
              <span className="mb-2 block text-xs font-semibold text-white">{labels.teamA}</span>
              <input
                type="number"
                min="0"
                max="99"
                inputMode="numeric"
                value={teamA}
                onChange={(event) => setTeamA(event.target.value)}
                className="liquid-input w-full rounded-2xl py-3 text-center text-xl font-extrabold text-white"
              />
            </label>
            <span className="font-bold text-slate-400">—</span>
            <label className="text-center">
              <span className="mb-2 block text-xs font-semibold text-white">{labels.teamB}</span>
              <input
                type="number"
                min="0"
                max="99"
                inputMode="numeric"
                value={teamB}
                onChange={(event) => setTeamB(event.target.value)}
                className="liquid-input w-full rounded-2xl py-3 text-center text-xl font-extrabold text-white"
              />
            </label>
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-slate-400">
            Dopo il salvataggio ogni giocante ha 12 ore per confermare gol, autogol ed eventuali parate, anche 0. Scadute le 12 ore, chi non conferma vale 0 automatico e non blocca le pagelle; un eccesso di gol dichiarati resta da correggere.
          </p>
        </section>

        <section className="liquid-glass rounded-[30px] p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Chi ha giocato
          </h3>
          <p className="mb-3 mt-1 text-[12px] leading-relaxed text-slate-400">
            Conferma chi ha giocato (max {memberCapacity}).
            {isAdmin ? ' Puoi correggere gol e autogol di tutti.' : ' Puoi correggere gli autogol; i gol li dichiara ognuno.'}
          </p>
          {confirmedPlayers.length === 0 ? (
            <p className="text-xs text-slate-300">Nessun membro ha confermato la presenza.</p>
          ) : (
            <div className="space-y-2">
              {confirmedPlayers.map((player) => {
                const present = playedIds.includes(player.id);
                const wasSelected = selectedIds.includes(player.id);
                const waitlistPosition = confirmedIds.indexOf(player.id) - selectedIds.length + 1;
                const selectionLabel = wasSelected
                  ? 'Convocato'
                  : `Lista d’attesa #${waitlistPosition}`;
                return (
                  <div
                    key={player.id}
                    className={`flex flex-col gap-2.5 overflow-hidden rounded-2xl border p-3 transition-colors ${present ? 'border-emerald-300/30 bg-emerald-400/10' : 'border-white/10 bg-white/[0.04] opacity-70'}`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => togglePlayed(player.id)}
                      aria-pressed={present}
                      aria-label={`${present ? 'Rimuovi' : 'Segna'} ${player.name} tra i giocanti`}
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${present ? 'border-emerald-300 bg-emerald-400 text-slate-950' : 'border-white/25 text-transparent'}`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
                    </button>
                    <PlayerAvatar
                      name={player.name}
                      color={player.color}
                      avatarUrl={player.avatarUrl || undefined}
                      className="h-9 w-9 text-xs"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-white">{player.name}</p>
                      <p className="truncate text-[11px] text-slate-400">
                        {selectionLabel} • {getEffectiveMatchRole(resultMatch, player)}
                        {present && resultMatch.mode === '5v5'
                          ? ` • ${labels[assignments[player.id] ?? 'teamA']}`
                          : ''}
                        {present && player.id in resultMatch.goalsByUser
                          ? ` • ${resultMatch.goalsByUser[player.id]} gol dichiarati`
                          : present
                            ? ' • gol da dichiarare'
                            : ''}
                      </p>
                    </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                    {isAdmin && (
                      <label className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-black/20 px-2.5 py-1.5 text-[11px] font-bold text-slate-300">
                        Gol
                        <input
                          type="number"
                          min="0"
                          max="99"
                          inputMode="numeric"
                          disabled={!present}
                          value={adminGoals[player.id] ?? ''}
                          placeholder="—"
                          onChange={(event) =>
                            setAdminGoals((current) => ({
                              ...current,
                              [player.id]: event.target.value,
                            }))
                          }
                          className="liquid-input w-16 shrink-0 rounded-xl px-2 py-2 text-center text-sm font-bold text-white disabled:opacity-40"
                        />
                      </label>
                    )}
                    <label className={`flex min-w-0 items-center justify-between gap-2 rounded-xl bg-black/20 px-2.5 py-1.5 text-[11px] font-bold text-slate-300 ${isAdmin ? '' : 'col-span-2'}`}>
                      Autogol
                      <input
                        type="number"
                        min="0"
                        max="99"
                        inputMode="numeric"
                        disabled={!present}
                        value={ownGoals[player.id] ?? '0'}
                        onChange={(event) =>
                          setOwnGoals((current) => ({
                            ...current,
                            [player.id]: event.target.value,
                          }))
                        }
                        className="liquid-input w-16 shrink-0 rounded-xl px-2 py-2 text-center text-sm font-bold text-white disabled:opacity-40"
                      />
                    </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {fixedGoalkeepersInGoal.map((fixedGoalkeeper) => (
            <div key={fixedGoalkeeper.id} className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-cyan-300/25 bg-cyan-400/[0.07] p-3">
              <p className="col-span-2 text-[11px] font-bold leading-relaxed text-cyan-100">
                Portiere fisso {fixedGoalkeeper.name}: creatore/admin possono correggere
                parate clamorose e rigori parati. Lui li dichiara dal dettaglio partita.
              </p>
              <label className="text-[11px] font-bold text-slate-300">Parate clamorose
                <input aria-label={`Parate clamorose ${fixedGoalkeeper.name}`} type="number" min="0" max="99" inputMode="numeric" value={goalkeeperSaves[fixedGoalkeeper.id] ?? '0'} onChange={(event) => setGoalkeeperSaves((current) => ({ ...current, [fixedGoalkeeper.id]: event.target.value }))} className="liquid-input mt-1 w-full rounded-xl py-2 text-center text-sm font-bold text-white" />
              </label>
              <label className="text-[11px] font-bold text-slate-300">Rigori parati
                <input aria-label={`Rigori parati ${fixedGoalkeeper.name}`} type="number" min="0" max="99" inputMode="numeric" value={goalkeeperPenaltySaves[fixedGoalkeeper.id] ?? '0'} onChange={(event) => setGoalkeeperPenaltySaves((current) => ({ ...current, [fixedGoalkeeper.id]: event.target.value }))} className="liquid-input mt-1 w-full rounded-xl py-2 text-center text-sm font-bold text-white" />
              </label>
            </div>
          ))}

          {guestIds.length > 0 && (
            <div className="mt-4 space-y-2">
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Gol e autogol esterni temporanei
              </h4>
              <p className="text-[12px] text-slate-400">
Assegna gol e autogol degli esterni se li conosci: quelli non assegnati restano attribuiti agli esterni e non bloccano le pagelle.
              </p>
              {guestIds.map((guestId) => (
                <div
                  key={guestId}
                  className="flex flex-col gap-2.5 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-xs font-bold text-white"
                >
                  <span className="min-w-0 truncate">
                    Esterno {guestId.replace('guest-', '')}
                    <span className="ml-1.5 text-[10px] font-extrabold uppercase text-slate-400">
                      {labels[assignments[guestId] ?? 'teamA']}
                    </span>
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                  <label className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-black/20 px-2.5 py-1.5 text-[11px] font-bold text-slate-300">
                    Gol
                    <input
                      type="number"
                      min="0"
                      max="99"
                      inputMode="numeric"
                      value={guestGoals[guestId] ?? ''}
                      placeholder="—"
                      onChange={(event) =>
                        setGuestGoals((current) => ({
                          ...current,
                          [guestId]: event.target.value,
                        }))
                      }
                      className="liquid-input w-16 shrink-0 rounded-xl px-2 py-2 text-center text-sm font-bold text-white"
                    />
                  </label>
                  <label className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-black/20 px-2.5 py-1.5 text-[11px] font-bold text-slate-300">
                    Autogol
                    <input
                      type="number"
                      min="0"
                      max="99"
                      inputMode="numeric"
                      value={guestOwnGoals[guestId] ?? '0'}
                      onChange={(event) =>
                        setGuestOwnGoals((current) => ({
                          ...current,
                          [guestId]: event.target.value,
                        }))
                      }
                      className="liquid-input w-16 shrink-0 rounded-xl px-2 py-2 text-center text-sm font-bold text-white"
                    />
                  </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#070C16] via-[#070C16]/95 to-transparent p-5">
        <button
          type="button"
          disabled={matchSaving || playedIds.length === 0}
          onClick={submit}
          className="liquid-btn-emerald flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white disabled:opacity-50"
        >
          <Check className="h-4 w-4" />
          {matchSaving ? 'Salvataggio…' : 'Salva risultato'}
        </button>
      </div>
    </div>
  );
}
