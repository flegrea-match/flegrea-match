import { useMemo, useState } from 'react';
import { ArrowLeft, MapPin, Move, Plus, RefreshCw, Trash2, Users, X } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { LocationChips } from '../../components/ui/LocationChips';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import {
  emptyInitialMatchSetup,
  moveInitialGuestToSlot,
  moveInitialPlayerToSlot,
  normalizeInitialMatchSetup,
  placeInitialOccupantAtSlot,
  removeInitialOccupant,
  replaceInitialOccupant,
  setInitialGuestCount,
  type InitialMatchSetup,
  type InitialOccupantChoice,
} from '../../domain/createMatchSetup';
import { isKnownFiveASideLocation } from '../../domain/locations';
import {
  guestIdForIndex,
  remapSlotOverridesForFormationChange,
  type PitchOccupantRef,
  type PitchTeam,
} from '../../domain/matchRoles';
import { getMemberCapacity } from '../../domain/selection';
import type { MatchFormation, MatchMode, MatchRecord } from '../../domain/types';
import { FormationSelect } from './FormationSelect';
import { MatchPitch } from './MatchPitch';

export function CreateMatchScreen() {
  const {
    setScreenMode,
    profile,
    friends,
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

  const creatorId = profile?.uid ?? '';
  const activePlayers = useMemo(
    () => friends.filter((player) => player.isProfileCompleted && !player.suspended && !player.isTestAccount),
    [friends],
  );
  const activePlayerIds = useMemo(() => activePlayers.map((player) => player.id), [activePlayers]);
  const [rawSetup, setRawSetup] = useState<InitialMatchSetup>(() => emptyInitialMatchSetup(creatorId));
  const [pendingOccupant, setPendingOccupant] = useState<PitchOccupantRef | null>(null);
  const [picker, setPicker] = useState<{
    slotId: string;
    slotLabel: string;
    mode: 'place' | 'actions' | 'replace';
    current?: PitchOccupantRef;
  } | null>(null);
  const setupInput = useMemo(
    () => ({ mode: newMatchMode, creatorId, activePlayerIds }),
    [activePlayerIds, creatorId, newMatchMode],
  );
  const setup = useMemo(
    () => normalizeInitialMatchSetup({ ...setupInput, ...rawSetup }),
    [rawSetup, setupInput],
  );
  const capacity = getMemberCapacity(newMatchMode, setup.guestCount);
  const selectedPlayers = useMemo(() => {
    const byId = new Map(activePlayers.map((player) => [player.id, player]));
    return setup.attendanceIn.flatMap((playerId) => {
      const player = byId.get(playerId);
      return player ? [player] : [];
    });
  }, [activePlayers, setup.attendanceIn]);

  const previewMatch: MatchRecord = {
    id: 'new-match-preview',
    groupId: 'brotherhood',
    mode: newMatchMode,
    isoDate: newMatchDate,
    dateLabel: newMatchDate,
    time: newMatchTime,
    location: newMatchLocation,
    createdBy: creatorId,
    createdByName: profile?.name ?? '',
    status: 'scheduled',
    attendance: { in: setup.attendanceIn, maybe: [], out: [] },
    selectedPlayerIds: setup.attendanceIn,
    whiteFormation: setup.whiteFormation,
    blackFormation: setup.blackFormation,
    brotherhoodFormation: setup.brotherhoodFormation,
    roleOverrides: setup.roleOverrides,
    slotOverrides: setup.slotOverrides,
    guestSlotOverrides: setup.guestSlotOverrides,
    guestCount: setup.guestCount,
    score: { teamA: 0, teamB: 0 },
    goalsByUser: {},
    finalMatchVotes: {},
  };

  const validPendingOccupant = pendingOccupant && (
    pendingOccupant.kind === 'player'
      ? setup.attendanceIn.includes(pendingOccupant.playerId)
      : pendingOccupant.guestIndex <= setup.guestCount
  ) ? pendingOccupant : null;

  const pickerCurrent = picker?.current;
  const attendanceAfterPickerRemoval =
    picker?.mode === 'replace' && pickerCurrent?.kind === 'player' && pickerCurrent.playerId !== creatorId
      ? setup.attendanceIn.length - 1
      : setup.attendanceIn.length;
  const capacityAfterPickerRemoval =
    picker?.mode === 'replace' && pickerCurrent?.kind === 'guest'
      ? getMemberCapacity(newMatchMode, Math.max(0, setup.guestCount - 1))
      : capacity;
  const availablePlayers = activePlayers.filter((player) => {
    if (setup.slotOverrides[player.id]) return false;
    if (setup.attendanceIn.includes(player.id)) return true;
    return attendanceAfterPickerRemoval < capacityAfterPickerRemoval;
  });
  const availableGuests = Array.from({ length: setup.guestCount }, (_, index) => index + 1)
    .filter((guestIndex) => !setup.guestSlotOverrides[guestIdForIndex(guestIndex)]);
  const canAddGuestFromPicker =
    newMatchMode === '5v5' &&
    setup.guestCount < 5 &&
    attendanceAfterPickerRemoval <=
      getMemberCapacity(
        newMatchMode,
        setup.guestCount + 1 - (picker?.mode === 'replace' && pickerCurrent?.kind === 'guest' ? 1 : 0),
      );
  const pickerCurrentPlayer =
    pickerCurrent?.kind === 'player'
      ? activePlayers.find((player) => player.id === pickerCurrent.playerId)
      : undefined;

  const chooseFromPicker = (choice: InitialOccupantChoice) => {
    if (!picker) return;
    setRawSetup(
      picker.mode === 'replace' && picker.current
        ? replaceInitialOccupant(setup, setupInput, picker.current, choice, picker.slotId)
        : placeInitialOccupantAtSlot(setup, setupInput, choice, picker.slotId),
    );
    setPicker(null);
    setPendingOccupant(null);
  };

  const changeFormation = (team: PitchTeam, formation: MatchFormation) => {
    setPendingOccupant(null);
    setPicker(null);
    const nextFormations = {
      whiteFormation: setup.whiteFormation,
      blackFormation: setup.blackFormation,
      brotherhoodFormation: setup.brotherhoodFormation,
      ...(team === 'white'
        ? { whiteFormation: formation }
        : team === 'black'
          ? { blackFormation: formation }
          : { brotherhoodFormation: formation }),
    } as Pick<InitialMatchSetup, 'whiteFormation' | 'blackFormation' | 'brotherhoodFormation'>;
    const remapped = remapSlotOverridesForFormationChange({
      mode: newMatchMode,
      team,
      previous: setup,
      next: nextFormations,
      slotOverrides: setup.slotOverrides,
      guestSlotOverrides: setup.guestSlotOverrides,
      roleOverrides: setup.roleOverrides,
    });
    setRawSetup(normalizeInitialMatchSetup({
      ...setupInput,
      ...setup,
      ...nextFormations,
      slotOverrides: remapped.slotOverrides,
      guestSlotOverrides: remapped.guestSlotOverrides,
    }));
  };

  const changeMode = (mode: MatchMode) => {
    if (mode === newMatchMode) return;
    setPendingOccupant(null);
    setPicker(null);
    setNewMatchMode(mode);
    setRawSetup((current) => normalizeInitialMatchSetup({
      mode,
      creatorId,
      activePlayerIds,
      attendanceIn: current.attendanceIn,
      guestCount: 0,
      slotOverrides: {},
      guestSlotOverrides: {},
    }));
  };

  const selectKnownLocation = (location: string) => {
    setNewMatchLocation(location);
    setNewMatchPricePerPerson('6');
    changeMode('5v5');
  };

  return (
    <div className="relative z-10 flex flex-1 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 pb-3 pt-[calc(env(safe-area-inset-top)+12px)]">
        <button
          type="button"
          onClick={() => setScreenMode('app')}
          className="liquid-glass-subtle flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-white transition-transform active:scale-95"
        >
          <ArrowLeft className="h-4 w-4 text-emerald-300" />
          <span>Annulla</span>
        </button>
        <div className="text-center">
          <h2 className="text-sm font-bold text-white">Nuova Partita</h2>
          <span className="text-[11px] font-medium text-emerald-300">
            Organizzata da {profile?.name || 'membro'}
          </span>
        </div>
        <div className="w-16" />
      </header>

      <main className="no-scrollbar flex-1 overflow-y-auto px-4 py-4">
        <form
          onSubmit={(event) => void handleCreateMatchSubmit(event, setup)}
          className="liquid-glass space-y-3.5 rounded-[28px] p-4"
        >
          <div>
            <label className="mb-1.5 ml-1 block text-[12px] font-medium text-slate-300">
              Formato partita
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => changeMode('5v5')}
                className={`rounded-2xl border px-3 py-3 text-left transition-all ${
                  newMatchMode === '5v5'
                    ? 'ios-liquid-lens border-emerald-300/60 text-white'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <span className="block text-xs font-bold">5 vs 5 Interna</span>
                <span className="mt-0.5 block text-[11px] text-slate-300/80">Tra noi + 0-5 esterni</span>
              </button>
              <button
                type="button"
                onClick={() => changeMode('8v8')}
                className={`rounded-2xl border px-3 py-3 text-left transition-all ${
                  newMatchMode === '8v8'
                    ? 'ios-liquid-lens border-cyan-300/60 text-white'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <span className="block text-xs font-bold">8 vs 8 Esterna</span>
                <span className="mt-0.5 block text-[11px] text-slate-300/80">Noi 8 vs avversari</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="mb-1 ml-1 block text-[12px] font-medium text-slate-300">Data</label>
              <input
                type="date"
                required
                value={newMatchDate}
                onChange={(event) => setNewMatchDate(event.target.value)}
                className="liquid-input liquid-date-time rounded-2xl px-3.5 py-3 text-white"
              />
            </div>
            <div className="min-w-0">
              <label className="mb-1 ml-1 block text-[12px] font-medium text-slate-300">Orario</label>
              <input
                type="time"
                required
                value={newMatchTime}
                onChange={(event) => setNewMatchTime(event.target.value)}
                className="liquid-input liquid-date-time rounded-2xl px-3.5 py-3 text-white"
              />
            </div>
          </div>

          <div>
            <div className="grid grid-cols-[minmax(0,1fr)_92px] items-end gap-2.5">
              <div className="min-w-0">
                <label htmlFor="new-match-location" className="mb-1 ml-1 block text-[12px] font-medium text-slate-300">
                  Campo di gioco
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400" />
                  <input
                    id="new-match-location"
                    type="text"
                    required
                    value={newMatchLocation}
                    onChange={(event) => {
                      const location = event.target.value;
                      setNewMatchLocation(location);
                      if (isKnownFiveASideLocation(location)) {
                        setNewMatchPricePerPerson('6');
                        changeMode('5v5');
                      }
                    }}
                    placeholder="Nome campo"
                    className="liquid-input w-full rounded-2xl py-3 pl-9 pr-3 text-xs text-white placeholder-slate-500"
                  />
                </div>
              </div>
              <div className="min-w-0">
                <label htmlFor="new-match-price" className="mb-1 block text-[12px] font-medium text-slate-300">
                  Quota a persona
                </label>
                <div className="relative">
                  <input
                    id="new-match-price"
                    type="number"
                    min={0}
                    max={1000}
                    step="0.5"
                    inputMode="decimal"
                    value={newMatchPricePerPerson}
                    onChange={(event) => setNewMatchPricePerPerson(event.target.value)}
                    placeholder="6"
                    aria-label="Quota a persona in euro, vuota uguale non mostrata"
                    className="liquid-input w-full rounded-2xl py-3 pl-3 pr-7 text-xs text-white placeholder-slate-500"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-300">€</span>
                </div>
              </div>
            </div>
            <LocationChips compact value={newMatchLocation} onSelect={selectKnownLocation} />
          </div>

          <section className="rounded-3xl border border-white/10 bg-white/[0.04] p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                  <Users className="h-4 w-4 text-emerald-300" /> Chi viene e formazione
                </h3>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-300/85">
                  Tocca un + sul campo e scegli chi gioca lì: viene segnato presente.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-400/15 px-2 py-1 text-[11px] font-extrabold text-emerald-200">
                {setup.attendanceIn.length}/{capacity} membri
                {newMatchMode === '5v5' && setup.guestCount > 0 ? ` + ${setup.guestCount} est.` : ''}
              </span>
            </div>

            <div className="mt-3 flex gap-2.5">
              {newMatchMode === '5v5' ? (
                <>
                  <FormationSelect
                    mode={newMatchMode}
                    team="white"
                    value={setup.whiteFormation}
                    onChange={(formation) => changeFormation('white', formation)}
                  />
                  <FormationSelect
                    mode={newMatchMode}
                    team="black"
                    value={setup.blackFormation}
                    onChange={(formation) => changeFormation('black', formation)}
                  />
                </>
              ) : (
                <FormationSelect
                  mode={newMatchMode}
                  team="brotherhood"
                  value={setup.brotherhoodFormation}
                  onChange={(formation) => changeFormation('brotherhood', formation)}
                />
              )}
            </div>

            {newMatchMode === '5v5' && (
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-200">Esterni temporanei</span>
                <div className="grid grid-cols-6 gap-1" aria-label="Numero esterni da 0 a 5">
                  {[0, 1, 2, 3, 4, 5].map((count) => (
                    <button
                      key={count}
                      type="button"
                      aria-pressed={setup.guestCount === count}
                      onClick={() => { setPendingOccupant(null); setPicker(null); setRawSetup(setInitialGuestCount(setup, setupInput, count)); }}
                      className={`h-8 w-8 rounded-full border text-xs font-extrabold transition active:scale-95 ${
                        setup.guestCount === count
                          ? 'border-emerald-300 bg-emerald-400 text-slate-950'
                          : 'border-white/10 bg-white/5 text-slate-300'
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {validPendingOccupant && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-amber-300/35 bg-amber-400/15 px-3 py-2">
                <p className="text-[11px] font-bold text-amber-100">
                  {validPendingOccupant.label} da spostare: tocca uno slot libero.
                </p>
                <button
                  type="button"
                  onClick={() => setPendingOccupant(null)}
                  className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white active:scale-95"
                >
                  Annulla
                </button>
              </div>
            )}

            <div className="mt-3">
              <MatchPitch
                compact
                explicitOnly
                hideFormationHint
                pendingOccupant={validPendingOccupant}
                onPendingSlot={(slotId) => {
                  if (!validPendingOccupant) return;
                  setRawSetup(validPendingOccupant.kind === 'player'
                    ? moveInitialPlayerToSlot(setup, setupInput, validPendingOccupant.playerId, slotId)
                    : moveInitialGuestToSlot(setup, setupInput, validPendingOccupant.guestId, slotId));
                  setPendingOccupant(null);
                }}
                onEmptySlotTap={(slotId, slotLabel) =>
                  setPicker({ slotId, slotLabel, mode: 'place' })
                }
                onOccupantTap={(occupant, slotId, slotLabel) =>
                  setPicker({ slotId, slotLabel, mode: 'actions', current: occupant })
                }
                match={previewMatch}
                players={selectedPlayers}
                currentUserId={creatorId}
                canManageFormation
                editable
                slotSaving={false}
                onMovePlayer={async (playerId, _playerName, slotId) => {
                  setRawSetup(moveInitialPlayerToSlot(setup, setupInput, playerId, slotId));
                  return true;
                }}
                onMoveGuest={async (guestId, _guestIndex, slotId) => {
                  setRawSetup(moveInitialGuestToSlot(setup, setupInput, guestId, slotId));
                  return true;
                }}
              />
            </div>
            <p className="mt-2 text-center text-[11px] text-slate-400">
              Tocca un giocatore sul campo per spostarlo, sostituirlo o rimuoverlo. La formazione resta modificabile da tutti fino a fine partita.
            </p>
          </section>

          <button
            type="submit"
            disabled={matchSaving}
            className="liquid-btn-emerald mt-1 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>{matchSaving ? 'Creazione…' : 'Pubblica Evento Partita'}</span>
          </button>
        </form>
      </main>
      {picker && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur-sm sm:items-center"
          role="presentation"
          onClick={() => setPicker(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              picker.mode === 'actions'
                ? `Azioni per ${picker.current?.label ?? 'giocatore'}`
                : `Scegli chi gioca ${picker.slotLabel}`
            }
            className="liquid-glass max-h-[calc(var(--app-height)-env(safe-area-inset-top)-env(safe-area-inset-bottom)-24px)] w-[min(26rem,calc(100vw-24px))] overflow-y-auto overscroll-contain rounded-[28px] p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-black text-white">
                  {picker.mode === 'actions'
                    ? picker.current?.label
                    : picker.mode === 'replace'
                      ? `Sostituisci ${picker.current?.label ?? ''}`
                      : `Chi gioca ${picker.slotLabel}?`}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {picker.mode === 'actions'
                    ? `Posizione ${picker.slotLabel}`
                    : 'Scegli un giocatore disponibile o un esterno.'}
                </p>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setPicker(null)}
                aria-label="Chiudi selettore giocatori"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-slate-900/80 text-slate-200 active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {picker.mode === 'actions' && picker.current ? (
              <div className="mt-4 space-y-2">
                {pickerCurrentPlayer && (
                  <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.05] p-3">
                    <PlayerAvatar
                      name={pickerCurrentPlayer.name}
                      color={pickerCurrentPlayer.color}
                      avatarUrl={pickerCurrentPlayer.avatarUrl}
                      className="h-12 w-12 text-sm"
                    />
                    <span className="min-w-0 break-words text-sm font-black text-white">
                      {pickerCurrentPlayer.name}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPendingOccupant(picker.current ?? null);
                    setPicker(null);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-300/40 bg-emerald-400/15 py-3 text-sm font-black text-emerald-100 active:scale-[0.98]"
                >
                  <Move className="h-4 w-4" /> Sposta
                </button>
                <button
                  type="button"
                  onClick={() => setPicker({ ...picker, mode: 'replace' })}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] py-3 text-sm font-black text-white active:scale-[0.98]"
                >
                  <RefreshCw className="h-4 w-4" /> Sostituisci
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (picker.current) {
                      setRawSetup(removeInitialOccupant(setup, setupInput, picker.current));
                    }
                    setPicker(null);
                    setPendingOccupant(null);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-300/40 bg-rose-500/15 py-3 text-sm font-black text-rose-100 active:scale-[0.98]"
                >
                  <Trash2 className="h-4 w-4" /> Rimuovi
                </button>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {availablePlayers.map((player) => (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => chooseFromPicker({ kind: 'player', playerId: player.id })}
                    className="flex min-w-0 items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.05] p-2.5 text-left transition active:scale-[0.98]"
                  >
                    <PlayerAvatar
                      name={player.name}
                      color={player.color}
                      avatarUrl={player.avatarUrl}
                      className="h-10 w-10 shrink-0 text-xs"
                    />
                    <span className="min-w-0 break-words text-[13px] font-black leading-tight text-white">
                      {player.name}{player.id === creatorId ? ' · tu' : ''}
                    </span>
                  </button>
                ))}
                {availableGuests.map((guestIndex) => (
                  <button
                    key={guestIdForIndex(guestIndex)}
                    type="button"
                    onClick={() => chooseFromPicker({ kind: 'guest', guestId: guestIdForIndex(guestIndex) })}
                    className="flex min-w-0 items-center gap-2.5 rounded-2xl border border-amber-300/30 bg-amber-400/10 p-2.5 text-left transition active:scale-[0.98]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-dashed border-amber-200/70 bg-amber-300/20 text-[10px] font-black text-amber-100">
                      EST
                    </span>
                    <span className="min-w-0 break-words text-[13px] font-black leading-tight text-white">
                      Esterno {guestIndex}
                    </span>
                  </button>
                ))}
                {canAddGuestFromPicker && (
                  <button
                    type="button"
                    onClick={() => chooseFromPicker({ kind: 'newGuest' })}
                    className="flex min-w-0 items-center gap-2.5 rounded-2xl border border-amber-300/30 bg-amber-400/10 p-2.5 text-left transition active:scale-[0.98]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-dashed border-amber-200/70 bg-amber-300/20 text-amber-100">
                      <Plus className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 break-words text-[13px] font-black leading-tight text-white">
                      Aggiungi esterno
                    </span>
                  </button>
                )}
                {availablePlayers.length === 0 && availableGuests.length === 0 && !canAddGuestFromPicker && (
                  <p className="col-span-2 py-4 text-center text-xs font-semibold text-slate-300">
                    Nessun giocatore disponibile per questa posizione.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
