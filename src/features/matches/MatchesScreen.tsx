import { CalendarPlus, ClipboardList, LoaderCircle, Pencil, Plus, Swords } from 'lucide-react';
import { useState } from 'react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { MatchRoleSelector } from '../../components/ui/MatchRoleSelector';
import { PitchRoleSheet } from '../../components/ui/PitchRoleSheet';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import {
  assignFormationPlayers,
  canEditOwnPitchRole,
  getEffectiveMatchRole,
  sortPlayersByMatchRole,
} from '../../domain/matchRoles';
import {
  getMemberCapacity,
  getSelectedPlayerIds,
  getSelectionStatus,
  getWaitlistPlayerIds,
} from '../../domain/selection';
import type { Player } from '../../domain/types';

type Slot =
  | { kind: 'player'; player: Player; roleLabel: string; effectiveRole: string }
  | { kind: 'guest'; label: string; roleLabel: string }
  | { kind: 'empty'; roleLabel: string };

interface PitchSlotProps {
  slot: Slot;
  tone: 'white' | 'dark' | 'emerald';
  editable?: boolean;
  saving?: boolean;
  onEditRole?: () => void;
}

function PitchSlot({ slot, tone, editable = false, saving = false, onEditRole }: PitchSlotProps) {
  const toneClass =
    tone === 'white'
      ? 'bg-white text-slate-950'
      : tone === 'dark'
        ? 'bg-slate-950 border border-emerald-400 text-emerald-300'
        : 'bg-emerald-400 text-slate-950';

  if (slot.kind === 'player') {
    const content = (
      <>
        <span className="relative block">
          {slot.player.avatarUrl ? (
            <PlayerAvatar
              name={slot.player.name}
              color={slot.player.color}
              avatarUrl={slot.player.avatarUrl}
              className={`w-9 h-9 border-2 text-[10px] shadow-lg ${editable ? 'border-emerald-300 ring-2 ring-emerald-300/70 ring-offset-2 ring-offset-emerald-950/40' : 'border-white/70'}`}
            />
          ) : (
            <span className={`w-9 h-9 rounded-full font-extrabold text-[10px] flex items-center justify-center shadow-lg ${toneClass} ${editable ? 'ring-2 ring-emerald-300 ring-offset-2 ring-offset-emerald-950/40' : ''}`}>
              {slot.player.name.slice(0, 2).toUpperCase()}
            </span>
          )}
          {editable && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-white/80 bg-emerald-400 text-slate-950 shadow-md" aria-hidden="true">
              {saving ? (
                <LoaderCircle className="h-2.5 w-2.5 animate-spin" />
              ) : (
                <Pencil className="h-2.5 w-2.5" />
              )}
            </span>
          )}
        </span>
        <span className={`max-w-[92px] truncate text-[9px] font-semibold text-white px-1.5 rounded mt-0.5 ${editable ? 'bg-emerald-950/85 ring-1 ring-emerald-300/60' : 'bg-black/60'}`}>
          {slot.player.name} • {slot.effectiveRole}
          {editable ? ' ✎' : ''}
        </span>
      </>
    );

    if (editable) {
      return (
        <button
          type="button"
          disabled={saving}
          onClick={onEditRole}
          aria-haspopup="dialog"
          aria-label={`Modifica il tuo ruolo, attuale ${slot.effectiveRole}`}
          title="Tocca per modificare il tuo ruolo"
          className="flex min-w-0 flex-col items-center rounded-2xl px-1 py-0.5 transition active:scale-95 disabled:cursor-wait disabled:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200"
        >
          {content}
        </button>
      );
    }

    return <div className="flex flex-col items-center min-w-0">{content}</div>;
  }

  return (
    <div className="flex flex-col items-center min-w-0">
      <div className="w-9 h-9 rounded-full bg-white/15 border border-dashed border-white/60 text-white font-extrabold text-[9px] flex items-center justify-center shadow-lg">
        {slot.kind === 'guest' ? 'EST' : '—'}
      </div>
      <span className="max-w-[86px] truncate text-[9px] font-semibold text-amber-100 bg-black/60 px-1.5 rounded mt-0.5">
        {slot.kind === 'guest' ? slot.label : 'Slot libero'} • {slot.roleLabel}
      </span>
    </div>
  );
}

export function MatchesScreen() {
  const {
    setScreenMode,
    authUser,
    friends,
    matches,
    pitchMatch,
    pitchMode,
    setPitchMode,
    openResultEntry,
    currentPlayer,
    handleMatchRoleChange,
    roleSavingMatchId,
  } = useBrotherhood();
  const [roleSheetOpen, setRoleSheetOpen] = useState(false);

  const playerById = new Map(friends.map((player) => [player.id, player]));
  const selectedIds = pitchMatch ? getSelectedPlayerIds(pitchMatch) : [];
  const waitlistIds = pitchMatch ? getWaitlistPlayerIds(pitchMatch) : [];
  const selectedPlayers = selectedIds
    .map((id) => playerById.get(id))
    .filter((player): player is Player => Boolean(player));
  const confirmed = pitchMatch
    ? sortPlayersByMatchRole(pitchMatch, selectedPlayers)
    : selectedPlayers;
  const waitlist = waitlistIds
    .map((id) => playerById.get(id))
    .filter((player): player is Player => Boolean(player));
  const available = confirmed;
  const memberCapacity = pitchMatch
    ? getMemberCapacity(pitchMatch.mode, pitchMatch.guestCount)
    : 0;
  const mySelectionStatus =
    pitchMatch && authUser
      ? getSelectionStatus(pitchMatch, authUser.uid)
      : { kind: 'not-confirmed' as const };
  const guestCount = pitchMatch?.mode === '5v5' ? pitchMatch.guestCount : 0;

  const makeSlots = (players: Player[], roles: string[], guests: number): Slot[] => {
    const assigned = pitchMatch
      ? assignFormationPlayers(pitchMatch, players, roles)
      : [];
    const slots: Slot[] = assigned.map(({ player, slotRole, effectiveRole }) => ({
      kind: 'player',
      player,
      roleLabel: slotRole,
      effectiveRole,
    }));
    let guestIndex = 1;
    while (slots.length < roles.length && guestIndex <= guests) {
      slots.push({ kind: 'guest', label: `Esterno ${guestIndex}`, roleLabel: roles[slots.length] });
      guestIndex += 1;
    }
    while (slots.length < roles.length) {
      slots.push({ kind: 'empty', roleLabel: roles[slots.length] });
    }
    return slots;
  };

  const teamAPlayers = available.filter((_, index) => index % 2 === 0);
  const teamBPlayers = available.filter((_, index) => index % 2 === 1);
  const guestsA = Math.ceil(guestCount / 2);
  const guestsB = Math.floor(guestCount / 2);
  const whiteSlots = makeSlots(teamAPlayers, ['POR', 'DC', 'ES', 'ED', 'ATT'], guestsA);
  const blackSlots = makeSlots(teamBPlayers, ['POR', 'DC', 'ES', 'ED', 'ATT'], guestsB);
  const eightSlots = makeSlots(available, ['POR', 'TS', 'DC', 'TD', 'CEN', 'CEN', 'ATT', 'ATT'], 0);
  const currentUserOnPitch = Boolean(
    pitchMatch &&
      authUser &&
      canEditOwnPitchRole(pitchMatch, selectedIds, authUser.uid, authUser.uid),
  );
  const renderPitchSlot = (slot: Slot, tone: 'white' | 'dark' | 'emerald') => (
    <PitchSlot
      slot={slot}
      tone={tone}
      editable={Boolean(
        pitchMatch &&
          slot.kind === 'player' &&
          canEditOwnPitchRole(pitchMatch, selectedIds, slot.player.id, authUser?.uid),
      )}
      saving={Boolean(pitchMatch && roleSavingMatchId === pitchMatch.id)}
      onEditRole={() => setRoleSheetOpen(true)}
    />
  );

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setScreenMode('createMatch')}
        className="liquid-btn-emerald w-full py-3 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        <span>Crea Nuova Partita</span>
      </button>

      <div className="relative grid grid-cols-2 p-1 rounded-full bg-black/40 border border-white/10">
        <div
          className={`absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-full ios-liquid-lens transition-transform duration-300 ${pitchMode === '8v8' ? 'translate-x-[calc(100%+4px)]' : 'translate-x-0'}`}
        />
        <button
          type="button"
          onClick={() => { setRoleSheetOpen(false); setPitchMode('5v5'); }}
          className={`relative z-10 py-2 text-xs font-semibold rounded-full ${pitchMode === '5v5' ? 'text-white' : 'text-slate-400'}`}
        >
          5v5 Sfida Interna
        </button>
        <button
          type="button"
          onClick={() => { setRoleSheetOpen(false); setPitchMode('8v8'); }}
          className={`relative z-10 py-2 text-xs font-semibold rounded-full ${pitchMode === '8v8' ? 'text-white' : 'text-slate-400'}`}
        >
          8v8 Noi vs Esterni
        </button>
      </div>

      {!pitchMatch ? (
        <section className="liquid-glass rounded-[30px] p-6 text-center">
          <CalendarPlus className="w-9 h-9 text-emerald-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white">Nessuna partita {pitchMode} in programma</h3>
          <p className="text-xs text-slate-300/80 mt-1">
            Quando crei una partita, la lavagna si riempirà con i primi membri che confermano, fino a capienza.
          </p>
          <button
            type="button"
            onClick={() => setScreenMode('createMatch')}
            className="liquid-btn-emerald mt-4 px-4 py-2.5 rounded-2xl text-xs font-bold text-white"
          >
            Crea partita {pitchMode}
          </button>
        </section>
      ) : pitchMode === '5v5' ? (
        <div className="liquid-glass rounded-[30px] p-4 space-y-3">
          <div className="flex items-center justify-between px-1 gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Bianchi vs Neri (1-1-2-1)</h3>
              <p className="text-[11px] text-slate-300">
                {pitchMatch.dateLabel} • {pitchMatch.time} • {pitchMatch.location}
              </p>
            </div>
            <span className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold shrink-0">
              {confirmed.length}/{memberCapacity} convocati
            </span>
          </div>

          <div className="relative h-[470px] w-full rounded-[24px] bg-gradient-to-b from-emerald-900/60 via-emerald-800/45 to-emerald-950/85 border border-emerald-400/35 overflow-hidden px-3 py-3 flex flex-col justify-between">
            <div className="pointer-events-none absolute inset-2.5 rounded-[18px] border border-white/20" />
            <div className="pointer-events-none absolute inset-x-2.5 top-1/2 border-t border-white/25" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/25" />
            <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 w-32 h-12 border-b border-x border-white/20 rounded-b-xl" />
            <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 w-32 h-12 border-t border-x border-white/20 rounded-t-xl" />

            <div className="relative z-10 h-[47%] flex flex-col justify-between pt-0.5">
              <span className="absolute top-0 left-1 text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/90 text-slate-950 shadow">
                Bianchi
              </span>
              <div className="flex justify-center">{renderPitchSlot(whiteSlots[0], 'white')}</div>
              <div className="flex justify-center">{renderPitchSlot(whiteSlots[1], 'white')}</div>
              <div className="flex justify-between px-4">
                {renderPitchSlot(whiteSlots[2], 'white')}
                {renderPitchSlot(whiteSlots[3], 'white')}
              </div>
              <div className="flex justify-center">{renderPitchSlot(whiteSlots[4], 'white')}</div>
            </div>

            <div className="relative z-10 h-[47%] flex flex-col justify-between pb-0.5">
              <span className="absolute bottom-0 right-1 text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-950 border border-emerald-400/60 text-emerald-300 shadow">
                Neri
              </span>
              <div className="flex justify-center">{renderPitchSlot(blackSlots[4], 'dark')}</div>
              <div className="flex justify-between px-4">
                {renderPitchSlot(blackSlots[2], 'dark')}
                {renderPitchSlot(blackSlots[3], 'dark')}
              </div>
              <div className="flex justify-center">{renderPitchSlot(blackSlots[1], 'dark')}</div>
              <div className="flex justify-center">{renderPitchSlot(blackSlots[0], 'dark')}</div>
            </div>
          </div>
          {currentUserOnPitch && (
            <p className="px-1 text-center text-[10px] font-semibold text-emerald-200/90">
              Tocca il tuo gettone sul campo per modificare il ruolo.
            </p>
          )}
        </div>
      ) : (
        <div className="liquid-glass rounded-[30px] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Brotherhood vs Esterni</h3>
              <p className="text-[11px] text-slate-300">
                {pitchMatch.dateLabel} • {pitchMatch.time} • {pitchMatch.location}
              </p>
            </div>
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300 font-semibold shrink-0">
              {confirmed.length}/{memberCapacity} convocati
            </span>
          </div>

          <div className="relative h-[430px] w-full rounded-[24px] bg-gradient-to-b from-cyan-950/65 via-emerald-900/45 to-emerald-950/85 border border-cyan-400/35 overflow-hidden px-3 py-3 flex flex-col justify-between">
            <div className="pointer-events-none absolute inset-2.5 rounded-[18px] border border-white/20" />
            <div className="pointer-events-none absolute inset-x-2.5 top-[34%] border-t border-white/25" />
            <div className="pointer-events-none absolute left-1/2 top-[34%] -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-white/25" />
            <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 w-36 h-12 border-t border-x border-white/20 rounded-t-xl" />

            <div className="relative z-10 h-[31%] flex flex-col items-center justify-center text-center pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/25 border border-rose-400/40 text-[10px] font-bold text-rose-200 shadow">
                <Swords className="w-3 h-3" /> Avversari Esterni (8 giocatori)
              </span>
              <p className="text-[10px] text-slate-300/80 mt-1.5 max-w-[230px]">
                Squadra esterna non censita • Si registra solo il punteggio finale
              </p>
            </div>

            <div className="relative z-10 h-[66%] flex flex-col justify-between pb-1">
              <span className="self-end text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 shadow">
                Brotherhood (3-2-2)
              </span>
              <div className="flex justify-center gap-12">
                {renderPitchSlot(eightSlots[6], 'emerald')}
                {renderPitchSlot(eightSlots[7], 'emerald')}
              </div>
              <div className="flex justify-center gap-14">
                {renderPitchSlot(eightSlots[4], 'emerald')}
                {renderPitchSlot(eightSlots[5], 'emerald')}
              </div>
              <div className="flex justify-between px-3">
                {renderPitchSlot(eightSlots[1], 'emerald')}
                {renderPitchSlot(eightSlots[2], 'emerald')}
                {renderPitchSlot(eightSlots[3], 'emerald')}
              </div>
              <div className="flex justify-center">
                {renderPitchSlot(eightSlots[0], 'white')}
              </div>
            </div>
          </div>
          {currentUserOnPitch && (
            <p className="px-1 text-center text-[10px] font-semibold text-emerald-200/90">
              Tocca il tuo gettone sul campo per modificare il ruolo.
            </p>
          )}
        </div>
      )}

      {pitchMatch && (
        <section className="liquid-glass-subtle rounded-[24px] p-4 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Convocati {confirmed.length}/{memberCapacity}
            </h3>
            <span className={`px-2.5 py-1 rounded-full border text-[11px] font-bold ${mySelectionStatus.kind === 'selected' ? 'bg-emerald-400/15 border-emerald-300/40 text-emerald-200' : mySelectionStatus.kind === 'waitlist' ? 'bg-amber-400/15 border-amber-300/40 text-amber-200' : 'bg-white/10 border-white/15 text-slate-300'}`}>
              {mySelectionStatus.kind === 'selected'
                ? 'Convocato'
                : mySelectionStatus.kind === 'waitlist'
                  ? `Lista d’attesa #${mySelectionStatus.position}`
                  : 'Non confermato'}
            </span>
          </div>
          {confirmed.length ? (
            <div className="flex flex-wrap gap-1.5">
              {confirmed.map((player) => (
                <span
                  key={player.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-slate-200"
                >
                  {player.name}
                  <span className="rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-300">
                    {getEffectiveMatchRole(pitchMatch, player)}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-300">Nessun convocato ancora.</p>
          )}
          <p className="text-[11px] text-slate-400">
            <strong className="text-amber-300">Lista d’attesa:</strong>{' '}
            {waitlist.length
              ? waitlist
                  .map(
                    (player, index) =>
                      `${index + 1}. ${player.name} (${getEffectiveMatchRole(pitchMatch, player)})`,
                  )
                  .join(' · ')
              : 'nessuno'}
          </p>
          {pitchMatch.status === 'scheduled' &&
            authUser &&
            pitchMatch.attendance.in.includes(authUser.uid) &&
            !currentUserOnPitch &&
            currentPlayer && (
              <MatchRoleSelector
                match={pitchMatch}
                player={currentPlayer}
                saving={roleSavingMatchId === pitchMatch.id}
                onChange={handleMatchRoleChange}
              />
            )}
          <p className="text-[10px] text-slate-500">
            Entrano in campo i primi che confermano; se un convocato si ritira, sale il primo in lista d’attesa.
          </p>
        </section>
      )}

      {pitchMatch?.status === 'scheduled' && (
        <button
          type="button"
          onClick={() => openResultEntry(pitchMatch.id)}
          className="w-full py-3 rounded-2xl bg-amber-400/15 border border-amber-300/30 text-amber-100 text-xs font-bold flex items-center justify-center gap-2"
        >
          <ClipboardList className="w-4 h-4" /> Inserisci risultato e marcatori
        </button>
      )}

      {matches.length > 0 && (
        <section className="liquid-glass rounded-[28px] p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
            Partite del gruppo
          </h3>
          <div className="space-y-2">
            {[...matches].reverse().slice(0, 8).map((match) => (
              <div key={match.id} className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.04] border border-white/10">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">
                    {match.mode} • {match.dateLabel} • {match.time}
                  </p>
                  <p className="text-[10px] text-slate-400 truncate">
                    {match.location} • {getSelectedPlayerIds(match).length}/{getMemberCapacity(match.mode, match.guestCount)} convocati{getWaitlistPlayerIds(match).length ? ` • ${getWaitlistPlayerIds(match).length} in attesa` : ''}
                    {match.status !== 'scheduled' ? ` • ${match.score.teamA}-${match.score.teamB}` : ''}
                  </p>
                </div>
                <span className="text-[10px] font-semibold px-2 py-1 rounded-full bg-white/10 text-slate-200 shrink-0">
                  {match.status === 'scheduled' ? 'In programma' : match.status === 'voting' ? 'Pagelle' : 'Completata'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {roleSheetOpen && pitchMatch && currentPlayer && currentUserOnPitch && (
        <PitchRoleSheet
          match={pitchMatch}
          player={currentPlayer}
          saving={roleSavingMatchId === pitchMatch.id}
          onClose={() => setRoleSheetOpen(false)}
          onChange={handleMatchRoleChange}
        />
      )}
    </div>
  );
}
