import { EIGHT_FORMATIONS, FIVE_FORMATIONS, type PitchTeam } from '../../domain/matchRoles';
import type { MatchFormation, MatchMode } from '../../domain/types';

interface FormationSelectProps {
  mode: MatchMode;
  team: PitchTeam;
  value: MatchFormation;
  disabled?: boolean;
  onChange: (formation: MatchFormation) => void;
}

const TEAM_LABELS: Record<PitchTeam, string> = {
  white: 'Modulo Bianchi',
  black: 'Modulo Neri',
  brotherhood: 'Modulo Brotherhood',
};

/** Selettore compatto dei soli moduli consentiti per il formato reale. */
export function FormationSelect({
  mode,
  team,
  value,
  disabled = false,
  onChange,
}: FormationSelectProps) {
  const formations = mode === '5v5' ? FIVE_FORMATIONS : EIGHT_FORMATIONS;
  const id = `formation-${team}`;
  return (
    <label htmlFor={id} className="min-w-0 flex-1">
      <span className="mb-1 block text-[11px] font-bold text-slate-300">
        {TEAM_LABELS[team]}
      </span>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as MatchFormation)}
        className="liquid-input w-full rounded-2xl px-3 py-2.5 text-sm font-extrabold text-white disabled:opacity-60"
      >
        {formations.map((formation) => (
          <option key={formation} value={formation}>
            {formation}
          </option>
        ))}
      </select>
    </label>
  );
}
