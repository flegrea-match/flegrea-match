import { Check, LoaderCircle, Pencil, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ROLES } from '../../domain/constants';
import { getEffectiveMatchRole } from '../../domain/matchRoles';
import type { MatchRecord, Player, Role } from '../../domain/types';
import { PlayerAvatar } from './PlayerAvatar';

interface PitchRoleSheetProps {
  match: MatchRecord;
  player: Player;
  saving: boolean;
  onClose: () => void;
  onChange: (matchId: string, role: Role) => Promise<boolean>;
}

/**
 * Bottom sheet aperto toccando il proprio gettone sulla lavagna.
 * La scelta usa lo stesso salvataggio roleOverrides del selettore
 * separato, quindi posizione e badge sul campo si aggiornano realtime.
 */
export function PitchRoleSheet({
  match,
  player,
  saving,
  onClose,
  onChange,
}: PitchRoleSheetProps) {
  const effectiveRole = getEffectiveMatchRole(match, player);
  const [pendingRole, setPendingRole] = useState<Role | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, saving]);

  const chooseRole = async (role: Role) => {
    if (saving) return;
    if (role === effectiveRole) {
      onClose();
      return;
    }
    setPendingRole(role);
    const saved = await onChange(match.id, role);
    setPendingRole(null);
    if (saved) onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center" role="presentation">
      <button
        type="button"
        aria-label="Chiudi scelta ruolo"
        disabled={saving}
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px] disabled:cursor-wait"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="pitch-role-sheet-title"
        className="liquid-glass relative z-10 mx-3 mb-[calc(env(safe-area-inset-bottom)+14px)] w-full max-w-[404px] rounded-[28px] p-4 shadow-2xl"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/30" aria-hidden="true" />
        <div className="flex items-center gap-3">
          <PlayerAvatar
            name={player.name}
            color={player.color}
            avatarUrl={player.avatarUrl}
            className="h-11 w-11 border-2 border-emerald-300/70 text-xs shadow-lg"
          />
          <div className="min-w-0 flex-1">
            <h3 id="pitch-role-sheet-title" className="text-sm font-extrabold text-white">
              Il tuo ruolo in campo
            </h3>
            <p className="truncate text-[11px] text-slate-300">
              {player.name} • attuale {effectiveRole}
              {match.roleOverrides?.[player.id] ? '' : ' dal profilo'}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Chiudi"
            disabled={saving}
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition active:scale-95 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className="mt-4 grid grid-cols-5 gap-1.5"
          role="group"
          aria-label="Scegli il tuo ruolo in questa partita"
        >
          {ROLES.map((role) => {
            const active = role === effectiveRole;
            const pending = pendingRole === role;
            return (
              <button
                key={role}
                type="button"
                disabled={saving}
                aria-pressed={active}
                aria-label={`Gioca come ${role}${active ? ', ruolo attuale' : ''}`}
                onClick={() => void chooseRole(role)}
                className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-2 text-[11px] font-extrabold transition-all active:scale-95 disabled:opacity-60 ${
                  active
                    ? 'liquid-btn-emerald scale-[1.03] text-white'
                    : 'border border-white/10 bg-white/[0.06] text-slate-200'
                }`}
              >
                {pending ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : active ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Pencil className="h-3 w-3 opacity-45" aria-hidden="true" />
                )}
                {role}
              </button>
            );
          })}
        </div>

        <p className="mt-3 text-center text-[10px] leading-snug text-slate-400" aria-live="polite">
          {saving
            ? 'Salvataggio ruolo…'
            : 'Tocca un ruolo: il tuo gettone si sposta subito sulla lavagna.'}
        </p>
      </section>
    </div>
  );
}
