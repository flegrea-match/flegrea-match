import { useMemo, useState } from 'react';
import { AlertTriangle, Check, ClipboardList, Goal, ShieldCheck, Star } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { canEnterResult } from '../../domain/matchManagement';
import { getDerivedMatchState } from '../../domain/matchState';
import {
  checkResultGoals,
  deriveTeamAssignments,
  guestIdsForMatch,
  teamLabels,
} from '../../domain/resultGoals';
import { isFixedGoalkeeperInGoal } from '../../domain/goalkeeper';
import { getPlayedPlayerIds } from '../../domain/selection';
import type { MatchRecord } from '../../domain/types';

/**
 * Risultato e gol dopo la partita.
 *
 * Creatore/admin segnano il risultato; ogni giocante dichiara solo i
 * propri gol e autogol; creatore/admin correggono gli autogol,
 * l'admin corregge tutti i gol e apre le pagelle quando le
 * dichiarazioni interne sono complete e non ci sono eccessi; con
 * esterni temporanei i gol mancanti restano attribuiti a loro.
 */
export function ResultGoalsSection({
  match,
  variant = 'normal',
}: {
  match: MatchRecord;
  variant?: 'normal' | 'advanced';
}) {
  const {
    authUser,
    friends,
    now,
    isAdmin,
    matchSaving,
    openResultEntry,
    handleSubmitOwnGoals,
    handleAdminCorrectGoals,
    handleCorrectOwnGoals,
    handleOpenVoting,
  } = useBrotherhood();
  const [ownGoals, setOwnGoals] = useState(() =>
    authUser && authUser.uid in match.goalsByUser
      ? String(match.goalsByUser[authUser.uid])
      : '',
  );
  const [ownAutogol, setOwnAutogol] = useState(() =>
    authUser ? String(match.ownGoalsByUser?.[authUser.uid] ?? 0) : '0',
  );
  const [adminGoals, setAdminGoals] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(match.goalsByUser).map(([id, value]) => [id, String(value)]),
    ),
  );
  const [correctionOwnGoals, setCorrectionOwnGoals] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(match.ownGoalsByUser ?? {}).map(([id, value]) => [id, String(value)]),
    ),
  );
  const [adminGuestGoals, setAdminGuestGoals] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(match.guestGoalsByGuest ?? {}).map(([id, value]) => [
        id,
        String(value),
      ]),
    ),
  );
  const [correctionGuestOwnGoals, setCorrectionGuestOwnGoals] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(match.guestOwnGoalsByGuest ?? {}).map(([id, value]) => [id, String(value)]),
    ),
  );
  const [ownSaves, setOwnSaves] = useState(() =>
    authUser ? String(match.savesByUser?.[authUser.uid] ?? 0) : '0',
  );
  const [ownPenaltySaves, setOwnPenaltySaves] = useState(() =>
    authUser ? String(match.penaltySavesByUser?.[authUser.uid] ?? 0) : '0',
  );
  const [adminSaves, setAdminSaves] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(match.savesByUser ?? {}).map(([id, value]) => [id, String(value)]),
    ),
  );
  const [adminPenaltySaves, setAdminPenaltySaves] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(match.penaltySavesByUser ?? {}).map(([id, value]) => [id, String(value)]),
    ),
  );
  const [showAdminCorrection, setShowAdminCorrection] = useState(false);
  const [duration, setDuration] = useState(6);
  const [overrideReason, setOverrideReason] = useState('');
  const [confirmOverride, setConfirmOverride] = useState(false);
  const [explicitConfirm, setExplicitConfirm] = useState(false);

  const derived = getDerivedMatchState(match, now);
  const playerById = useMemo(
    () => new Map(friends.map((player) => [player.id, player])),
    [friends],
  );
  const playedIds = getPlayedPlayerIds(match);
  const playedPlayers = playedIds
    .map((id) => playerById.get(id))
    .filter((player): player is NonNullable<typeof player> => Boolean(player));
  const assignments = deriveTeamAssignments(match, playedPlayers);
  const check = checkResultGoals(
    match,
    assignments,
    (id) => playerById.get(id)?.name ?? 'Un giocante',
    now,
  );
  const labels = teamLabels(match.mode);
  const canResult = canEnterResult(match, authUser?.uid, authUser?.email);
  const iPlayed = Boolean(authUser && playedIds.includes(authUser.uid));
  const myTeam = authUser ? assignments[authUser.uid] : undefined;
  const guestIds = guestIdsForMatch(match);
  const currentPlayer = authUser ? playerById.get(authUser.uid) : undefined;
  const iAmFixedGoalkeeperInGoal = Boolean(
    currentPlayer && isFixedGoalkeeperInGoal(match, currentPlayer, friends),
  );
  const fixedGoalkeepersInGoal = playedPlayers.filter((player) =>
    isFixedGoalkeeperInGoal(match, player, friends),
  );

  if (match.status !== 'scheduled' || !derived.isEnded) return null;

  return (
    <section
      className="liquid-glass space-y-3 rounded-[28px] border-amber-300/25 p-4"
      aria-label="Risultato e gol"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
            <Goal className="h-4 w-4 text-amber-300" /> Risultato e gol
          </h3>
          <p className="mt-0.5 text-[12px] leading-relaxed text-slate-400">
            {check.resultEntered
              ? `${labels.teamA} ${match.score.teamA} — ${match.score.teamB} ${labels.teamB}. Ogni giocante segna i propri gol e autogol (autogol per gli avversari, −0,50 FV).`
              : 'Il creatore o l’admin segnano il risultato, poi ogni giocante dichiara i propri gol e autogol.'}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${
            check.readyToOpenVoting
              ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-200'
              : 'border-amber-300/40 bg-amber-400/15 text-amber-200'
          }`}
        >
          {check.readyToOpenVoting
            ? check.teams.some((team) => team.guestAttributedGoals > 0)
              ? check.autoZeroPlayerIds.length > 0
                ? 'Pronta · zero automatico'
                : 'Gol ok · esterni'
              : 'Gol quadrano'
            : 'Da completare'}
        </span>
      </div>

      {check.resultEntered && (
        <div className="grid grid-cols-2 gap-2">
          {check.teams.map((team) => (
            <div
              key={team.side}
              className={`rounded-2xl border p-3 text-center ${
                team.balanced
                  ? 'border-emerald-300/30 bg-emerald-400/10'
                  : 'border-rose-400/35 bg-rose-500/10'
              }`}
            >
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                {team.label}
              </p>
              <p className="mt-1 text-lg font-extrabold text-white">
                {team.declared}/{team.expected} gol
              </p>
              <p className="text-[11px] font-semibold text-slate-300">
                {team.difference === 0
                  ? 'Somma esatta'
                  : team.guestAttributedGoals > 0
                    ? `${team.guestAttributedGoals} ${team.guestAttributedGoals === 1 ? 'gol attribuito' : 'gol attribuiti'} agli esterni`
                    : team.autoZeroAttributedGoals > 0
                      ? `${team.autoZeroAttributedGoals} non attribuiti dopo scadenza dichiarazioni`
                      : team.difference > 0
                        ? `Mancano ${team.difference}`
                      : `Eccesso ${Math.abs(team.difference)}`}
              </p>
              {(() => {
                const opponentOwnGoals = playedIds
                  .filter((id) => (assignments[id] ?? 'teamA') !== team.side)
                  .reduce((acc, id) => acc + (match.ownGoalsByUser?.[id] ?? 0), 0);
                return opponentOwnGoals > 0 ? (
                  <p className="text-[11px] font-semibold text-rose-200">
                    incl. {opponentOwnGoals} autogol avversari
                  </p>
                ) : null;
              })()}
            </div>
          ))}
          {match.mode === '8v8' && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-center">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                Esterni
              </p>
              <p className="mt-1 text-lg font-extrabold text-white">{match.score.teamB} gol</p>
              <p className="text-[11px] font-semibold text-slate-400">Non censiti{playedIds.reduce((acc, id) => acc + (match.ownGoalsByUser?.[id] ?? 0), 0) > 0 ? ` · incl. ${playedIds.reduce((acc, id) => acc + (match.ownGoalsByUser?.[id] ?? 0), 0)} autogol Brotherhood` : ''}</p>
            </div>
          )}
        </div>
      )}

      {match.goalsOverrideReason && (
        <p className="rounded-2xl border border-amber-300/35 bg-amber-400/10 px-3 py-2 text-[12px] font-semibold leading-relaxed text-amber-100">
          Sblocco somme admin: {match.goalsOverrideReason}
        </p>
      )}

      {check.resultEntered && check.missingPlayerIds.length > 0 && (
        <p className="rounded-2xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-[12px] leading-relaxed text-amber-100">
          Mancano i gol di:{' '}
          {check.missingPlayerIds
            .map((id) => playerById.get(id)?.name ?? 'Giocante')
            .join(', ')}
          .
        </p>
      )}

      {check.resultEntered && (
        <div className="rounded-2xl border border-white/10 bg-black/25 px-3 py-2 text-[12px] leading-relaxed text-slate-300">
          <p className="font-bold text-white">
            Dichiarazioni: {check.declaredPlayerIds.length}/{playedIds.length} confermate
            {check.autoZeroPlayerIds.length > 0
              ? ` · ${check.autoZeroPlayerIds.length} a 0 automatico`
              : ''}
          </p>
          <p>
            {check.declarationsExpired
              ? 'Scadenza 12 ore raggiunta: chi non ha dichiarato vale 0 e non blocca le pagelle.'
              : check.declarationDeadlineAtMs
                ? `Conferma entro ${new Date(check.declarationDeadlineAtMs).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}: dopo, dichiarazioni mancanti = 0 automatico.`
                : 'Partita legacy senza orario risultato: salva di nuovo il risultato per avviare la scadenza 12 ore.'}
          </p>
          {playedPlayers.length > 0 && (
            <p className="mt-1">
              {playedPlayers
                .map((player) =>
                  check.declaredPlayerIds.includes(player.id)
                    ? `✓ ${player.name}`
                    : check.autoZeroPlayerIds.includes(player.id)
                      ? `0 automatico ${player.name}`
                      : `… ${player.name}`,
                )
                .join(' · ')}
            </p>
          )}
        </div>
      )}

      {canResult && variant === 'normal' && (
        <button
          type="button"
          onClick={() => openResultEntry(match.id)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-300/35 bg-amber-400/15 py-3 text-xs font-extrabold text-amber-100 active:scale-[0.98]"
        >
          <ClipboardList className="h-4 w-4" />
          {check.resultEntered
            ? 'Modifica risultato e giocanti'
            : 'Segna risultato e giocanti'}
          {isAdmin && match.createdBy !== authUser?.uid ? ' (admin)' : ''}
        </button>
      )}

      {check.resultEntered && iPlayed && (
        <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
          <label className="text-xs font-bold text-white" htmlFor={`own-goals-${match.id}`}>
            I tuoi gol e autogol{myTeam ? ` (${labels[myTeam]})` : ''}
          </label>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Conferma esplicitamente gol, autogol ed eventuali parate/rigori, anche se valgono 0. Dopo 12 ore dal risultato, senza conferma valgono 0 automatico.
          </p>
          {iAmFixedGoalkeeperInGoal && (
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl border border-cyan-300/25 bg-cyan-400/[0.07] p-3">
              <p className="col-span-2 text-[11px] font-bold leading-relaxed text-cyan-100">
                Portiere fisso: segna solo il numero di parate clamorose (+0,25 ciascuna nel fantavoto) e i rigori parati come statistica separata senza bonus. Tutti
                vedranno le tue statistiche; solo tu le dichiari, l’admin può correggerle.
              </p>
              <label className="text-[11px] font-bold text-slate-300">
                Parate clamorose
                <input type="number" min={0} max={99} inputMode="numeric" value={ownSaves} onChange={(event) => setOwnSaves(event.target.value)} className="liquid-input mt-1 w-full rounded-xl px-2 py-2 text-center text-base font-extrabold text-white" />
              </label>
              <label className="text-[11px] font-bold text-slate-300">
                Rigori parati
                <input type="number" min={0} max={99} inputMode="numeric" value={ownPenaltySaves} onChange={(event) => setOwnPenaltySaves(event.target.value)} className="liquid-input mt-1 w-full rounded-xl px-2 py-2 text-center text-base font-extrabold text-white" />
              </label>
            </div>
          )}
          <label className="mt-3 flex items-start gap-2 rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.07] px-3 py-2.5 text-[12px] font-semibold text-emerald-100">
            <input
              type="checkbox"
              checked={explicitConfirm}
              onChange={(event) => setExplicitConfirm(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-400"
            />
            Confermo che gol, autogol{iAmFixedGoalkeeperInGoal ? ', parate clamorose e rigori parati' : ''} inseriti sono i miei, anche se sono 0.
          </label>
          <div className="mt-2 grid grid-cols-[1fr_1fr_auto] gap-2">
            <label className="text-[11px] font-bold text-slate-300">
              Gol
              <input
                id={`own-goals-${match.id}`}
                type="number"
                min={0}
                max={myTeam ? match.score[myTeam] : 99}
                inputMode="numeric"
                value={ownGoals}
                onChange={(event) => setOwnGoals(event.target.value)}
                placeholder="0"
                className="liquid-input mt-1 w-full rounded-2xl px-3 py-2.5 text-center text-base font-extrabold text-white"
              />
            </label>
            <label className="text-[11px] font-bold text-slate-300">
              Autogol
              <input
                id={`own-autogol-${match.id}`}
                type="number"
                min={0}
                max={myTeam ? match.score[myTeam === 'teamA' ? 'teamB' : 'teamA'] : 99}
                inputMode="numeric"
                value={ownAutogol}
                onChange={(event) => setOwnAutogol(event.target.value)}
                placeholder="0"
                className="liquid-input mt-1 w-full rounded-2xl px-3 py-2.5 text-center text-base font-extrabold text-white"
              />
            </label>
            <button
              type="button"
              disabled={matchSaving || ownGoals.trim() === '' || !explicitConfirm}
              onClick={() =>
                authUser &&
                void handleSubmitOwnGoals(
                  match.id,
                  Number(ownGoals),
                  Number(ownAutogol || 0),
                  iAmFixedGoalkeeperInGoal
                    ? {
                        saves: Number(ownSaves || 0),
                        penaltySaves: Number(ownPenaltySaves || 0),
                      }
                    : undefined,
                )
              }
              className="liquid-btn-emerald mt-5 flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"
            >
              <Check className="h-4 w-4" /> {check.declaredPlayerIds.includes(authUser?.uid ?? '') ? 'Aggiorna dichiarazione' : 'Conferma dichiarazione'}
            </button>
          </div>
        </div>
      )}

      {check.resultEntered && !iPlayed && !isAdmin && (
        <p className="text-[12px] text-slate-400">
          Non risulti tra chi ha giocato: gol e autogol li dichiarano solo i giocanti.
        </p>
      )}

      {canResult && check.resultEntered && (variant === 'advanced' || isAdmin) && (
        <div className="space-y-2 rounded-2xl border border-amber-300/25 bg-amber-400/[0.07] p-3">
          {variant === 'advanced' && (
          <>
          <button
            type="button"
            onClick={() => setShowAdminCorrection((value) => !value)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-300/35 bg-amber-400/15 py-2.5 text-xs font-extrabold text-amber-100"
          >
            <ShieldCheck className="h-4 w-4" />
            {showAdminCorrection ? 'Chiudi correzione tabellino' : isAdmin ? 'Correggi gol e autogol di tutti (admin)' : 'Correggi autogol di tutti (creatore)'}
          </button>
          {showAdminCorrection && (
            <div className="space-y-1.5">
              {playedPlayers.map((player) => (
                <div
                  key={player.id}
                  className="flex flex-col gap-2 overflow-hidden rounded-xl bg-white/[0.04] p-2.5 text-xs font-bold text-white"
                >
                  <span className="min-w-0 truncate">
                    {player.name}
                    <span className="ml-1.5 text-[10px] font-extrabold uppercase text-slate-400">
                      {labels[assignments[player.id] ?? 'teamA']}
                    </span>
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                  {isAdmin && (
                    <label className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-black/20 px-2 py-1 text-[11px] font-bold text-slate-300">
                      Gol
                      <input
                        aria-label={`Gol ${player.name}`}
                        type="number"
                        min={0}
                        max={99}
                        inputMode="numeric"
                        value={adminGoals[player.id] ?? ''}
                        placeholder="—"
                        onChange={(event) =>
                          setAdminGoals((current) => ({
                            ...current,
                            [player.id]: event.target.value,
                          }))
                        }
                        className="liquid-input w-16 shrink-0 rounded-xl px-2 py-1.5 text-center text-sm font-extrabold text-white"
                      />
                    </label>
                  )}
                  <label className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                    Autogol
                    <input
                      aria-label={`Autogol ${player.name}`}
                      type="number"
                      min={0}
                      max={99}
                      inputMode="numeric"
                      value={correctionOwnGoals[player.id] ?? '0'}
                      onChange={(event) =>
                        setCorrectionOwnGoals((current) => ({
                          ...current,
                          [player.id]: event.target.value,
                        }))
                      }
                      className="liquid-input w-16 shrink-0 rounded-xl px-2 py-1.5 text-center text-sm font-extrabold text-white"
                    />
                  </label>
                  </div>
                </div>
              ))}
              {isAdmin && fixedGoalkeepersInGoal.map((fixedGoalkeeper) => (
                <div key={fixedGoalkeeper.id} className="grid grid-cols-2 gap-2 rounded-xl border border-cyan-300/25 bg-cyan-400/[0.07] p-2.5">
                  <p className="col-span-2 text-[11px] font-bold text-cyan-100">
                    Portiere fisso {fixedGoalkeeper.name}: correzione admin parate clamorose/rigori
                  </p>
                  <label className="text-[11px] font-bold text-slate-300">Parate clamorose
                    <input aria-label={`Parate clamorose ${fixedGoalkeeper.name}`} type="number" min={0} max={99} inputMode="numeric" value={adminSaves[fixedGoalkeeper.id] ?? '0'} onChange={(event) => setAdminSaves((current) => ({ ...current, [fixedGoalkeeper.id]: event.target.value }))} className="liquid-input mt-1 w-full rounded-xl px-2 py-1.5 text-center text-sm font-extrabold text-white" />
                  </label>
                  <label className="text-[11px] font-bold text-slate-300">Rigori parati
                    <input aria-label={`Rigori parati ${fixedGoalkeeper.name}`} type="number" min={0} max={99} inputMode="numeric" value={adminPenaltySaves[fixedGoalkeeper.id] ?? '0'} onChange={(event) => setAdminPenaltySaves((current) => ({ ...current, [fixedGoalkeeper.id]: event.target.value }))} className="liquid-input mt-1 w-full rounded-xl px-2 py-1.5 text-center text-sm font-extrabold text-white" />
                  </label>
                </div>
              ))}
              {guestIds.map((guestId) => (
                <div
                  key={guestId}
                  className="flex flex-col gap-2 overflow-hidden rounded-xl bg-white/[0.04] p-2.5 text-xs font-bold text-white"
                >
                  <span className="min-w-0 truncate">
                    Esterno {guestId.replace('guest-', '')}
                    <span className="ml-1.5 text-[10px] font-extrabold uppercase text-slate-400">
                      {labels[assignments[guestId] ?? 'teamA']}
                    </span>
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                  {isAdmin && (
                    <label className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-black/20 px-2 py-1 text-[11px] font-bold text-slate-300">
                      Gol
                      <input
                        aria-label={`Gol esterno ${guestId.replace('guest-', '')}`}
                        type="number"
                        min={0}
                        max={99}
                        inputMode="numeric"
                        value={adminGuestGoals[guestId] ?? ''}
                        placeholder="—"
                        onChange={(event) =>
                          setAdminGuestGoals((current) => ({
                            ...current,
                            [guestId]: event.target.value,
                          }))
                        }
                        className="liquid-input w-16 shrink-0 rounded-xl px-2 py-1.5 text-center text-sm font-extrabold text-white"
                      />
                    </label>
                  )}
                  <label className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                    Autogol
                    <input
                      aria-label={`Autogol esterno ${guestId.replace('guest-', '')}`}
                      type="number"
                      min={0}
                      max={99}
                      inputMode="numeric"
                      value={correctionGuestOwnGoals[guestId] ?? '0'}
                      onChange={(event) =>
                        setCorrectionGuestOwnGoals((current) => ({
                          ...current,
                          [guestId]: event.target.value,
                        }))
                      }
                      className="liquid-input w-16 shrink-0 rounded-xl px-2 py-1.5 text-center text-sm font-extrabold text-white"
                    />
                  </label>
                  </div>
                </div>
              ))}
              <button
                type="button"
                disabled={matchSaving}
                onClick={() =>
                  isAdmin
                    ? void handleAdminCorrectGoals(
                        match.id,
                        Object.fromEntries(
                          playedIds.map((id) => [id, Number(adminGoals[id] ?? 0)]),
                        ),
                        Object.fromEntries(
                          guestIds.map((id) => [id, Number(adminGuestGoals[id] ?? 0)]),
                        ),
                        Object.fromEntries(
                          playedIds.map((id) => [id, Number(correctionOwnGoals[id] ?? 0)]),
                        ),
                        Object.fromEntries(
                          guestIds.map((id) => [id, Number(correctionGuestOwnGoals[id] ?? 0)]),
                        ),
                        fixedGoalkeepersInGoal.length > 0
                          ? {
                              savesByUser: Object.fromEntries(
                                fixedGoalkeepersInGoal.map((fixedGoalkeeper) => [
                                  fixedGoalkeeper.id,
                                  Number(adminSaves[fixedGoalkeeper.id] ?? 0),
                                ]),
                              ),
                              penaltySavesByUser: Object.fromEntries(
                                fixedGoalkeepersInGoal.map((fixedGoalkeeper) => [
                                  fixedGoalkeeper.id,
                                  Number(adminPenaltySaves[fixedGoalkeeper.id] ?? 0),
                                ]),
                              ),
                            }
                          : undefined,
                      )
                    : void handleCorrectOwnGoals(
                        match.id,
                        Object.fromEntries(
                          playedIds.map((id) => [id, Number(correctionOwnGoals[id] ?? 0)]),
                        ),
                        Object.fromEntries(
                          guestIds.map((id) => [id, Number(correctionGuestOwnGoals[id] ?? 0)]),
                        ),
                      )
                }
                className="liquid-btn-emerald w-full rounded-2xl py-2.5 text-xs font-extrabold text-white disabled:opacity-50"
              >
                {isAdmin ? 'Salva correzione gol e autogol admin' : 'Salva correzione autogol'}
              </button>
            </div>
          )}

          </>
          )}
          {isAdmin && (
          <div className="pt-1">
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-amber-100">
                <Star className="h-4 w-4" /> Apertura pagelle solo admin
              </p>
              <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-200">
                {duration}h
              </span>
            </div>
            <input
              type="range"
              min={3}
              max={12}
              step={1}
              value={duration}
              onChange={(event) => setDuration(Number(event.target.value))}
              className="vote-slider mt-2 w-full"
              aria-label={`Scadenza pagelle ${duration} ore`}
            />
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {[3, 6, 9, 12].map((hours) => (
                <button
                  key={hours}
                  type="button"
                  onClick={() => setDuration(hours)}
                  className={`rounded-xl border py-1.5 text-[11px] font-extrabold ${
                    duration === hours
                      ? 'border-amber-300/60 bg-amber-400/25 text-amber-100'
                      : 'border-white/10 text-slate-300'
                  }`}
                >
                  {hours}h
                </button>
              ))}
            </div>
            {!check.readyToOpenVoting && (
              <p className="mt-2 flex gap-1.5 text-[12px] leading-relaxed text-amber-100/90">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{check.blockers.join(' ')}</span>
              </p>
            )}
            <button
              type="button"
              disabled={matchSaving || !check.readyToOpenVoting}
              onClick={() => void handleOpenVoting(match.id, duration)}
              className="liquid-btn-emerald mt-2 w-full rounded-2xl py-3 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              {check.readyToOpenVoting
                ? `Apri pagelle per ${duration} ore`
                : 'Pagelle bloccate: controlla gol e dichiarazioni'}
            </button>
            {!check.readyToOpenVoting && check.resultEntered && (
              <div className="mt-2 space-y-2 rounded-2xl border border-rose-400/30 bg-rose-500/[0.08] p-3">
                <p className="text-[11px] font-bold leading-relaxed text-rose-100">
                  Sblocco somme solo se il tabellino non è ricostruibile: il
                  motivo resta visibile a tutti nella partita.
                </p>
                <input
                  value={overrideReason}
                  onChange={(event) => setOverrideReason(event.target.value)}
                  maxLength={240}
                  placeholder="Motivo sblocco, es. tabellino non ricostruibile"
                  className="liquid-input w-full rounded-2xl px-3 py-2.5 text-xs font-semibold text-white placeholder:text-slate-500"
                />
                {!confirmOverride ? (
                  <button
                    type="button"
                    disabled={matchSaving || overrideReason.trim().length < 3}
                    onClick={() => setConfirmOverride(true)}
                    className="w-full rounded-2xl border border-rose-400/40 bg-rose-500/15 py-2.5 text-xs font-extrabold text-rose-100 disabled:opacity-45"
                  >
                    Sblocca somme e apri pagelle…
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmOverride(false)}
                      className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white"
                    >
                      Annulla
                    </button>
                    <button
                      type="button"
                      disabled={matchSaving}
                      onClick={() =>
                        void handleOpenVoting(match.id, duration, overrideReason).then(
                          (ok) => {
                            if (ok) setConfirmOverride(false);
                          },
                        )
                      }
                      className="rounded-2xl bg-rose-500 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"
                    >
                      Conferma sblocco
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          )}
        </div>
      )}
    </section>
  );
}
