import { Check } from 'lucide-react';
import { AVATAR_PRESETS, type AvatarPreset } from '../../data/avatarPresets';

interface AvatarPickerProps {
  selectedPresetId: string | null;
  onSelect: (preset: AvatarPreset) => void;
}

/** Griglia degli avatar preinstallati, riusata da onboarding e profilo. */
export function AvatarPicker({ selectedPresetId, onSelect }: AvatarPickerProps) {
  return (
    <div className="w-full">
      <p className="text-[11px] font-medium text-slate-300 mb-2 text-center">
        Oppure scegli un campione
      </p>
      <div className="grid grid-cols-5 gap-2">
        {AVATAR_PRESETS.map((preset) => {
          const selected = selectedPresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelect(preset)}
              aria-pressed={selected}
              className="group flex flex-col items-center gap-1 cursor-pointer"
            >
              <span
                className={`relative block w-full aspect-square rounded-full overflow-hidden border-2 transition-all ${
                  selected
                    ? 'border-emerald-300 scale-105 shadow-[0_0_18px_rgba(52,211,153,0.45)]'
                    : 'border-white/20 opacity-80 group-hover:opacity-100 group-hover:border-white/50'
                }`}
              >
                <img
                  src={preset.src}
                  alt={`Avatar ${preset.label}`}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
                {selected && (
                  <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-emerald-400 flex items-center justify-center shadow">
                    <Check className="w-3 h-3 text-slate-950" strokeWidth={3.5} />
                  </span>
                )}
              </span>
              <span
                className={`text-[9px] leading-tight font-semibold text-center ${
                  selected ? 'text-emerald-300' : 'text-slate-400'
                }`}
              >
                {preset.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
