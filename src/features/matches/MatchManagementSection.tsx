import { useState, type FormEvent } from 'react';
import {
  CalendarDays,
  Check,
  ClipboardList,
  Pencil,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import {
  canDeleteMatch,
  canEditMatch,
  canManageMatchOperations,
} from '../../domain/matchManagement';
import type { MatchRecord } from '../../domain/types';

interface MatchManagementSectionProps {
  match: MatchRecord;
  isEnded: boolean;
}

/**
 * Gestione partita per creatore/admin: modifica giorno/orario/campo,
 * esterni e formazione; risultato creatore/admin, pagelle solo admin; eliminazione admin.
 */
export function MatchManagementSection({ match, isEnded }: MatchManagementSectionProps) {
  const {
    authUser,
    isAdmin,
    matchSaving,
    openResultEntry,
    handleGuestCountChange,
    handleUpdateMatch,
    handleDeleteMatch,
    handleCloseVoting,
  } = useBrotherhood();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isoDate, setIsoDate] = useState(match.isoDate);
  const [time, setTime] = useState(match.time);
  const [location, setLocation] = useState(match.location);
  const [pricePerPerson, setPricePerPerson] = useState(match.pricePerPerson ? String(match.pricePerPerson) : '');

  const canManage = canManageMatchOperations(match, authUser?.uid, authUser?.email);
  const canEdit = canEditMatch(match, authUser?.uid, authUser?.email);
  const canDelete = isAdmin && canDeleteMatch(authUser?.email);
  if (!canManage && !canEdit && !canDelete) return null;

  const submitEdit = async (event: FormEvent) => {
    event.preventDefault();
    const saved = await handleUpdateMatch(match.id, { isoDate, time, location, pricePerPerson: Number(pricePerPerson.replace(',', '.')) || undefined });
    if (saved) setEditing(false);
  };

  const cancelEdit = () => {
    setIsoDate(match.isoDate);
    setTime(match.time);
    setLocation(match.location);
    setPricePerPerson(match.pricePerPerson ? String(match.pricePerPerson) : '');
    setEditing(false);
  };

  return (
    <section className="liquid-glass-subtle space-y-3 rounded-[24px] p-4" aria-label="Gestione partita">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
          <ShieldCheck className="h-4 w-4 text-amber-300" /> Gestione partita
        </h3>
        <span className="rounded-full border border-amber-300/35 bg-amber-400/15 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
          {isAdmin ? 'Admin' : 'Creatore'}
        </span>
      </div>

      {canEdit && !editing && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-300/30 bg-emerald-400/15 py-3 text-xs font-bold text-emerald-100 active:scale-[0.98]"
        >
          <Pencil className="h-4 w-4" /> Modifica giorno, orario e campo
        </button>
      )}

      {canEdit && editing && (
        <form onSubmit={(event) => void submitEdit(event)} className="space-y-3 rounded-2xl border border-white/10 bg-black/25 p-3">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="min-w-0 text-[12px] font-semibold text-slate-300">
              Giorno
              <input
                type="date"
                required
                value={isoDate}
                onChange={(event) => setIsoDate(event.target.value)}
                className="liquid-input liquid-date-time mt-1 px-3 py-2.5 text-white"
              />
            </label>
            <label className="min-w-0 text-[12px] font-semibold text-slate-300">
              Orario
              <input
                type="time"
                required
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className="liquid-input liquid-date-time mt-1 px-3 py-2.5 text-white"
              />
            </label>
          </div>
          <label className="block text-[12px] font-semibold text-slate-300">
            Campo di gioco
            <input
              type="text"
              required
              maxLength={120}
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="Es. Innaro"
              className="liquid-input mt-1 w-full px-3 py-2.5 text-xs text-white placeholder-slate-500"
            />
          </label>
          <label className="block text-[12px] font-semibold text-slate-300">
            Quota a persona (€, vuota = non mostrata)
            <input type="number" min={0} max={1000} step="0.5" inputMode="decimal" value={pricePerPerson} onChange={(event) => setPricePerPerson(event.target.value)} placeholder="Es. 6" className="liquid-input mt-1 w-full px-3 py-2.5 text-xs text-white placeholder-slate-500" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={cancelEdit}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white active:scale-[0.98]"
            >
              <X className="h-3.5 w-3.5" /> Annulla
            </button>
            <button
              type="submit"
              disabled={matchSaving}
              className="liquid-btn-emerald flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" /> {matchSaving ? 'Salvataggio…' : 'Salva modifiche'}
            </button>
          </div>
        </form>
      )}

      {canManage && match.mode === '5v5' && match.status === 'scheduled' && !isEnded && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Users className="h-3.5 w-3.5 text-emerald-300" /> Esterni temporanei
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
              Tocca un esterno sul campo, poi uno slot libero per spostarlo.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-label="Rimuovi un esterno"
              onClick={() => void handleGuestCountChange(match.id, Math.max(0, match.guestCount - 1))}
              className="h-8 w-8 rounded-xl bg-white/10 text-sm font-bold text-white active:scale-95"
            >
              −
            </button>
            <span className="w-6 text-center text-sm font-extrabold text-emerald-300">
              {match.guestCount}
            </span>
            <button
              type="button"
              aria-label="Aggiungi un esterno"
              onClick={() => void handleGuestCountChange(match.id, Math.min(5, match.guestCount + 1))}
              className="h-8 w-8 rounded-xl border border-emerald-400/40 bg-emerald-500/25 text-sm font-bold text-emerald-200 active:scale-95"
            >
              +
            </button>
          </div>
        </div>
      )}

      {(canManage || isAdmin) && (
        <div className="grid grid-cols-1 gap-2">
          {match.status === 'scheduled' && (
            <button
              type="button"
              onClick={() => openResultEntry(match.id)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-300/30 bg-amber-400/15 py-3 text-xs font-bold text-amber-100 active:scale-[0.98]"
            >
              <ClipboardList className="h-4 w-4" />
              {match.resultEntered ? 'Modifica risultato e giocanti' : 'Segna risultato e giocanti'}
            </button>
          )}
          {match.status === 'voting' && (
            <button
              type="button"
              disabled={matchSaving}
              onClick={() => void handleCloseVoting(match.id)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 py-3 text-xs font-bold text-white disabled:opacity-50"
            >
              <CalendarDays className="h-4 w-4 text-emerald-300" /> Termina pagelle ora e concludi partita
            </button>
          )}
        </div>
      )}

      {canDelete && !confirmingDelete && (
        <button
          type="button"
          onClick={() => setConfirmingDelete(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/15 py-3 text-xs font-bold text-rose-100 active:scale-[0.98]"
        >
          <Trash2 className="h-4 w-4" /> Elimina partita
        </button>
      )}

      {canDelete && confirmingDelete && (
        <div className="space-y-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 p-3" role="alert">
          <p className="text-xs font-bold text-rose-100">Eliminare definitivamente questa partita?</p>
          <p className="text-[12px] leading-relaxed text-rose-100/80">
            Verranno rimossi anche voti e pagelle collegati. L’azione non si può annullare.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white active:scale-[0.98]"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={matchSaving}
              onClick={() => void handleDeleteMatch(match.id)}
              className="rounded-2xl bg-rose-500 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"
            >
              {matchSaving ? 'Eliminazione…' : 'Sì, elimina'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
