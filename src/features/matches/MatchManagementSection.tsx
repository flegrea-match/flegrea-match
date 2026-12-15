import { useState, type FormEvent } from 'react';
import {
  Check,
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
import { getSelectedPlayerIds } from '../../domain/selection';
import type { MatchRecord } from '../../domain/types';

interface MatchManagementSectionProps {
  match: MatchRecord;
  isEnded: boolean;
}

/**
 * Gestione essenziale per creatore/admin: modifica giorno/orario/campo
 * ed esterni; risultato e pagelle stanno nel tabellino unico, le
 * correzioni avanzate solo in Admin; eliminazione admin.
 */
export function MatchManagementSection({ match, isEnded }: MatchManagementSectionProps) {
  const {
    authUser,
    friends,
    isAdmin,
    matchSaving,
    handleAdminSetAttendance,
    handleGuestCountChange,
    handleUpdateMatch,
    handleDeleteMatch,
  } = useBrotherhood();
  const [insertPlayerId, setInsertPlayerId] = useState('');
  const [removePlayerId, setRemovePlayerId] = useState('');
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

  const selectedIds = getSelectedPlayerIds(match);
  const insertCandidates = friends.filter((player) => !selectedIds.includes(player.id));
  const removeCandidates = friends.filter((player) => selectedIds.includes(player.id));
  const candidateLabel = (playerId: string) => {
    if (match.attendance.in.includes(playerId)) return 'lista d’attesa';
    if (match.attendance.maybe.includes(playerId)) return 'in forse';
    if (match.attendance.out.includes(playerId)) return 'assente';
    return 'non ha risposto';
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


      {isAdmin && match.status === 'scheduled' && !isEnded && (insertCandidates.length > 0 || removeCandidates.length > 0) && (
        <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
          <p className="flex items-center gap-1.5 text-xs font-bold text-white">
            <Users className="h-3.5 w-3.5 text-emerald-300" /> Inserisci un membro
          </p>
          <p className="text-[11px] leading-relaxed text-slate-400">
            Come admin puoi inserirlo manualmente tra i convocati anche senza la sua
            conferma: entra subito in formazione. Se i posti sono pieni, l’ultimo
            convocato scende in lista d’attesa. Puoi anche rimuoverlo: torna a non
            aver risposto e il primo in lista d’attesa sale tra i convocati.
          </p>
          {insertCandidates.length > 0 && (
          <div className="flex gap-2">
            <select
              aria-label="Membro da inserire manualmente"
              value={insertPlayerId}
              onChange={(event) => setInsertPlayerId(event.target.value)}
              className="liquid-input min-w-0 flex-1 px-3 py-2.5 text-xs text-white"
            >
              <option value="">Scegli un membro…</option>
              {insertCandidates.map((player) => (
                <option key={player.id} value={player.id}>
                  {player.name} ({candidateLabel(player.id)})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!insertPlayerId || matchSaving}
              onClick={() => {
                if (!insertPlayerId) return;
                void handleAdminSetAttendance(match.id, insertPlayerId, 'in').then((saved) => {
                  if (saved) setInsertPlayerId('');
                });
              }}
              className="liquid-btn-emerald shrink-0 rounded-2xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              Inserisci
            </button>
          </div>
          )}
          {removeCandidates.length > 0 && (
          <div className="flex gap-2">
            <select
              aria-label="Membro da rimuovere dai convocati"
              value={removePlayerId}
              onChange={(event) => setRemovePlayerId(event.target.value)}
              className="liquid-input min-w-0 flex-1 px-3 py-2.5 text-xs text-white"
            >
              <option value="">Scegli un convocato da rimuovere…</option>
              {removeCandidates.map((player) => (
                <option key={player.id} value={player.id}>
                  {player.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!removePlayerId || matchSaving}
              onClick={() => {
                if (!removePlayerId) return;
                void handleAdminSetAttendance(match.id, removePlayerId, 'none').then((saved) => {
                  if (saved) setRemovePlayerId('');
                });
              }}
              className="shrink-0 rounded-2xl border border-rose-400/40 bg-rose-500/20 px-4 py-2.5 text-xs font-bold text-rose-100 disabled:opacity-50"
            >
              Rimuovi
            </button>
          </div>
          )}
        </div>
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
