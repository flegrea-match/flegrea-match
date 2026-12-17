import { DEFAULT_MATCH_LOCATION, SECONDARY_MATCH_LOCATIONS } from '../../domain/constants';

/** Innaro evidente/default; Zeus e Maracanà solo suggerimenti discreti. */
export function LocationChips({
  value,
  onSelect,
  compact = false,
}: {
  value: string;
  onSelect: (location: string) => void;
  compact?: boolean;
}) {
  return (
    <div className={`${compact ? 'mt-1.5 gap-1' : 'mt-2 gap-1.5'} flex flex-wrap items-center`} aria-label="Campi frequenti">
      <button
        type="button"
        aria-pressed={value === DEFAULT_MATCH_LOCATION}
        onClick={() => onSelect(DEFAULT_MATCH_LOCATION)}
        className={`rounded-full border font-extrabold transition active:scale-95 ${compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-xs'} ${
          value === DEFAULT_MATCH_LOCATION
            ? 'border-emerald-300/70 bg-emerald-400/30 text-emerald-50'
            : 'border-emerald-300/35 bg-emerald-400/10 text-emerald-200'
        }`}
      >
        {DEFAULT_MATCH_LOCATION} · solito · 5v5 · 6€/persona
      </button>
      {SECONDARY_MATCH_LOCATIONS.map((location) => (
        <button
          key={location}
          type="button"
          aria-pressed={value === location}
          onClick={() => onSelect(location)}
          className={`rounded-full border font-semibold transition active:scale-95 ${compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]'} ${
            value === location
              ? 'border-white/35 bg-white/15 text-white'
              : 'border-white/10 bg-white/[0.03] text-slate-400'
          }`}
        >
          {location} · 5v5 · 6€/persona
        </button>
      ))}
    </div>
  );
}
