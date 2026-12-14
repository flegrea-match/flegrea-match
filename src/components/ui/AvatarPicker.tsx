import { Check, Lock } from 'lucide-react';
import {
  AVATAR_PRESETS,
  getAvatarClaimStatus,
  type AvatarClaim,
  type AvatarPreset,
} from '../../domain/avatars';

interface AvatarPickerProps {
  selectedPresetId: string | null;
  onSelect: (preset: AvatarPreset) => void;
  /** Occupazioni realtime da Firestore; un campione = un solo utente. */
  claims?: readonly AvatarClaim[];
  currentUserId?: string | null;
  /** Nome visualizzato del proprietario per presetId, se conosciuto. */
  ownerNames?: Readonly<Record<string, string>>;
}

/** Griglia degli avatar preinstallati, riusata da onboarding e profilo. */
export function AvatarPicker({
  selectedPresetId,
  onSelect,
  claims = [],
  currentUserId = null,
  ownerNames = {},
}: AvatarPickerProps) {
  return (
    <div className="w-full">
      <p className="text-[11px] font-medium text-slate-300 mb-2 text-center">
        Oppure scegli un campione
      </p>
      <p className="text-[10px] text-slate-400 mb-2 text-center">
        20 campioni per ruolo. Ogni campione può appartenere a un solo membro.
      </p>
      <div className="grid grid-cols-5 gap-2">
        {AVATAR_PRESETS.map((preset) => {
          const selected = selectedPresetId === preset.id;
          const status = getAvatarClaimStatus(claims, preset.id, currentUserId);
          const occupiedByOther = status.kind === 'occupied';
          const ownerName = ownerNames[preset.id];
          const statusLabel =
            status.kind === 'mine'
              ? 'Tuo'
              : occupiedByOther
                ? ownerName
                  ? `Occupato · ${ownerName}`
                  : 'Occupato'
                : null;

          return (
            <button
              key={preset.id}
              type="button"
              disabled={occupiedByOther}
              onClick={() => onSelect(preset)}
              aria-pressed={selected}
              aria-label={
                occupiedByOther
                  ? `Avatar ${preset.label} occupato${ownerName ? ` da ${ownerName}` : ''}`
                  : `Scegli avatar ${preset.label}, ruolo ${preset.role}`
              }
              title={
                occupiedByOther
                  ? `${preset.label} è già di ${ownerName ?? 'un altro membro'}`
                  : preset.label
              }
              className={`group flex flex-col items-center gap-1 ${
                occupiedByOther ? 'cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <span
                className={`relative block w-full aspect-square rounded-full overflow-hidden border-2 transition-all ${
                  selected && !occupiedByOther
                    ? 'border-emerald-300 scale-105 shadow-[0_0_18px_rgba(52,211,153,0.45)]'
                    : occupiedByOther
                      ? 'border-white/10 opacity-45 grayscale'
                      : 'border-white/20 opacity-80 group-hover:opacity-100 group-hover:border-white/50'
                }`}
              >
                <img
                  src={preset.src}
                  alt={`Avatar ${preset.label}`}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
                {selected && !occupiedByOther && (
                  <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-emerald-400 flex items-center justify-center shadow">
                    <Check className="w-3 h-3 text-slate-950" strokeWidth={3.5} />
                  </span>
                )}
                {occupiedByOther && (
                  <span className="absolute inset-0 flex items-center justify-center bg-slate-950/35">
                    <span className="w-5 h-5 rounded-full bg-slate-950/75 border border-white/25 flex items-center justify-center">
                      <Lock className="w-3 h-3 text-white" strokeWidth={2.5} />
                    </span>
                  </span>
                )}
              </span>
              <span
                className={`text-[9px] leading-tight font-semibold text-center ${
                  selected && !occupiedByOther
                    ? 'text-emerald-300'
                    : occupiedByOther
                      ? 'text-slate-500'
                      : 'text-slate-400'
                }`}
              >
                {preset.label} · {preset.role}
              </span>
              {statusLabel && (
                <span
                  className={`-mt-0.5 max-w-full truncate text-[8px] leading-tight font-medium text-center ${
                    status.kind === 'mine' ? 'text-emerald-300/90' : 'text-amber-200/80'
                  }`}
                >
                  {statusLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
