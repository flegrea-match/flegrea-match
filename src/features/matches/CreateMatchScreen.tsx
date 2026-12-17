import { useMemo, useState } from 'react';
import { ArrowLeft, Check, MapPin, Plus, Users } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { LocationChips } from '../../components/ui/LocationChips';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import {
  emptyInitialMatchSetup,
  moveInitialGuestToSlot,
  moveInitialPlayerToSlot,
  normalizeInitialMatchSetup,
  setInitialGuestCount,
  toggleInitialAttendance,
  type InitialMatchSetup,
} from '../../domain/createMatchSetup';
import { isKnownFiveASideLocation } from '../../domain/locations';
import { guestIdForIndex, type PitchOccupantRef } from '../../domain/matchRoles';
import { getMemberCapacity } from '../../domain/selection';
import type { MatchMode, MatchRecord } from '../../domain/types';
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
    () => friends.filter((player) => player.isProfileCompleted && !player.suspended),
    [friends],
  );
  const activePlayerIds = useMemo(() => activePlayers.map((player) => player.id), [activePlayers]);
  const [rawSetup, setRawSetup] = useState<InitialMatchSetup>(() => emptyInitialMatchSetup(creatorId));
  const [pendingOccupant, setPendingOccupant] = useState<PitchOccupantRef | null>(null);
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
    roleOverrides: setup.roleOverrides,
    slotOverrides: setup.slotOverrides,
    guestSlotOverrides: setup.guestSlotOverrides,
    guestCount: setup.guestCount,
    score: { teamA: 0, teamB: 0 },
    goalsByUser: {},
    finalMatchVotes: {},
  };

  const unpositionedPlayers = selectedPlayers.filter((player) => !setup.slotOverrides[player.id]);
  const unpositionedGuests = Array.from({ length: setup.guestCount }, (_, index) => index + 1)
    .filter((guestIndex) => !setup.guestSlotOverrides[guestIdForIndex(guestIndex)]);
  const validPendingOccupant = pendingOccupant && (
    pendingOccupant.kind === 'player'
      ? setup.attendanceIn.includes(pendingOccupant.playerId)
      : pendingOccupant.guestIndex <= setup.guestCount
  ) ? pendingOccupant : null;

  const changeMode = (mode: MatchMode) => {
    if (mode === newMatchMode) return;
    setPendingOccupant(null);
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
                  Scegli i presenti, poi tocca un giocatore o un esterno e uno slot libero.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-400/15 px-2 py-1 text-[11px] font-extrabold text-emerald-200">
                {setup.attendanceIn.length}/{capacity} membri
                {newMatchMode === '5v5' && setup.guestCount > 0 ? ` + ${setup.guestCount} est.` : ''}
              </span>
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
                      onClick={() => { setPendingOccupant(null); setRawSetup(setInitialGuestCount(setup, setupInput, count)); }}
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

            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {activePlayers.map((player) => {
                const order = setup.attendanceIn.indexOf(player.id);
                const selected = order >= 0;
                const full = !selected && setup.attendanceIn.length >= capacity;
                const isCreator = player.id === creatorId;
                return (
                  <button
                    key={player.id}
                    type="button"
                    disabled={full}
                    aria-pressed={selected}
                    onClick={() => { setPendingOccupant(null); setRawSetup(toggleInitialAttendance(setup, setupInput, player.id)); }}
                    className={`flex min-w-0 items-center gap-2 rounded-2xl border px-2 py-1.5 text-left transition active:scale-[0.98] disabled:opacity-35 ${
                      selected
                        ? 'border-emerald-300/60 bg-emerald-400/15 text-white'
                        : 'border-white/10 bg-white/[0.04] text-slate-300'
                    }`}
                  >
                    <PlayerAvatar
                      name={player.name}
                      color={player.color}
                      avatarUrl={player.avatarUrl}
                      className="h-8 w-8 text-[10px]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-bold leading-tight">
                        {player.name}{isCreator ? ' · tu' : ''}
                      </span>
                      <span className="block text-[10px] leading-tight text-slate-400">
                        {player.favoriteRoles.join(' · ') || player.role}
                      </span>
                    </span>
                    {selected && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400 px-1 text-[10px] font-extrabold text-slate-950">
                        {order + 1}
                      </span>
                    )}
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" />}
                  </button>
                );
              })}
            </div>
            {setup.attendanceIn.length >= capacity && (
              <p className="mt-2 text-center text-[11px] font-semibold text-emerald-200">
                Posti membri pieni: per aggiungere qualcuno, togli prima un presente
                {newMatchMode === '5v5' ? ' o riduci gli esterni.' : '.'}
              </p>
            )}

            {(unpositionedPlayers.length > 0 || unpositionedGuests.length > 0) && (
              <div className="mt-3 rounded-2xl border border-amber-300/25 bg-amber-400/10 p-2">
                <p className="text-[11px] font-extrabold text-amber-100">
                  Da posizionare: tocca un nome, poi uno slot libero sul campo
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {unpositionedPlayers.map((player) => {
                    const selected = validPendingOccupant?.kind === 'player' && validPendingOccupant.playerId === player.id;
                    return (
                      <button
                        key={player.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setPendingOccupant(selected ? null : { kind: 'player', playerId: player.id, label: player.name })}
                        className={`flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-2 text-[11px] font-bold transition active:scale-95 ${selected ? 'border-amber-200 bg-amber-300 text-slate-950' : 'border-white/15 bg-white/5 text-white'}`}
                      >
                        <PlayerAvatar name={player.name} color={player.color} avatarUrl={player.avatarUrl} className="h-6 w-6 text-[9px]" />
                        {player.name}
                      </button>
                    );
                  })}
                  {unpositionedGuests.map((guestIndex) => {
                    const guestId = guestIdForIndex(guestIndex);
                    const selected = validPendingOccupant?.kind === 'guest' && validPendingOccupant.guestId === guestId;
                    return (
                      <button
                        key={guestId}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setPendingOccupant(selected ? null : { kind: 'guest', guestId, guestIndex, label: `Esterno ${guestIndex}` })}
                        className={`rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition active:scale-95 ${selected ? 'border-amber-200 bg-amber-300 text-slate-950' : 'border-amber-300/30 bg-white/5 text-amber-100'}`}
                      >
                        Esterno {guestIndex}
                      </button>
                    );
                  })}
                </div>
                {validPendingOccupant && (
                  <p className="mt-1.5 text-[11px] font-semibold text-amber-100">
                    {validPendingOccupant.label} selezionato: ora tocca uno slot libero.
                  </p>
                )}
              </div>
            )}

            <div className="mt-3">
              <MatchPitch
                compact
                explicitOnly
                pendingOccupant={validPendingOccupant}
                onPendingSlot={(slotId) => {
                  if (!validPendingOccupant) return;
                  setRawSetup(validPendingOccupant.kind === 'player'
                    ? moveInitialPlayerToSlot(setup, setupInput, validPendingOccupant.playerId, slotId)
                    : moveInitialGuestToSlot(setup, setupInput, validPendingOccupant.guestId, slotId));
                  setPendingOccupant(null);
                }}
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
              Chi resta “da posizionare” viene messo automaticamente negli slot rimasti dopo la pubblicazione; tutti potranno ancora spostarsi fino a fine partita.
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
    </div>
  );
}
