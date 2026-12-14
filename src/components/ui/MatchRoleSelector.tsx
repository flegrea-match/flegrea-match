import { ROLES } from '../../domain/constants';
import { getEffectiveMatchRole } from '../../domain/matchRoles';
import type { MatchRecord, Player, Role } from '../../domain/types';

interface MatchRoleSelectorProps {
  match: MatchRecord;
  player: Pick<Player, 'id' | 'favoriteRoles' | 'role'>;
  saving: boolean;
  onChange: (matchId: string, role: Role) => void | Promise<boolean>;
}

/**
 * Selettore del ruolo tattico personale per la singola partita.
 * Non modifica i ruoli favoriti del profilo.
 */
export function MatchRoleSelector({
  match,
  player,
  saving,
  onChange,
}: MatchRoleSelectorProps) {
  const effectiveRole = getEffectiveMatchRole(match, player);
  const hasOverride = Boolean(match.roleOverrides?.[player.id]);

  return (
    <div className="mt-4 rounded-2xl border border-emerald-300/20 bg-emerald-400/[0.06] p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-bold text-emerald-100">
          Il mio ruolo in questa partita
        </p>
        <span className="shrink-0 rounded-full border border-emerald-300/30 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-200">
          {effectiveRole}
          {hasOverride ? '' : ' · profilo'}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-5 gap-1.5" role="group" aria-label="Il mio ruolo in questa partita">
        {ROLES.map((role) => {
          const active = role === effectiveRole;
          return (
            <button
              key={role}
              type="button"
              disabled={saving}
              aria-pressed={active}
              onClick={() => void onChange(match.id, role)}
              className={`rounded-xl px-1 py-2 text-[11px] font-extrabold transition-all disabled:opacity-50 ${
                active
                  ? 'liquid-btn-emerald text-white scale-[1.03]'
                  : 'border border-white/10 bg-white/[0.05] text-slate-300'
              }`}
            >
              {role}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[10px] leading-snug text-slate-400">
        Vale solo per questa partita e aggiorna subito la lavagna. I ruoli
        favoriti del profilo restano invariati.
      </p>
    </div>
  );
}
