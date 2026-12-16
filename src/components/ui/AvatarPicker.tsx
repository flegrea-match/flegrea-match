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
      <p className="text-[14px] font-semibold text-slate-200 mb-1 text-center">
        Scegli un campione
      </p>
      <p className="text-[11px] leading-snug text-slate-400 mb-3 text-center">
        {AVATAR_PRESETS.length} campioni per ruolo. Ogni campione può appartenere a un solo membro.
      </p>
      <div className="grid grid-cols-4 gap-x-2 gap-y-3">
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
              className={`group flex min-w-0 flex-col items-center gap-1 py-1 ${
                occupiedByOther ? 'cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <span
                className={`relative block h-16 w-16 shrink-0 rounded-full overflow-hidden border-2 transition-all ${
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
                  <span className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-emerald-400 flex items-center justify-center shadow">
                    <Check className="w-3.5 h-3.5 text-slate-950" strokeWidth={3.5} />
                  </span>
                )}
                {occupiedByOther && (
                  <span className="absolute inset-0 flex items-center justify-center bg-slate-950/35">
                    <span className="w-6 h-6 rounded-full bg-slate-950/75 border border-white/25 flex items-center justify-center">
                      <Lock className="w-3.5 h-3.5 text-white" strokeWidth={2.5} />
                    </span>
                  </span>
                )}
              </span>
              <span
                className={`w-full truncate text-[11px] leading-[14px] font-semibold text-center ${
                  selected && !occupiedByOther
                    ? 'text-emerald-300'
                    : occupiedByOther
                      ? 'text-slate-500'
                      : 'text-slate-400'
                }`}
              >
                {preset.label}
              </span>
              <span
                className={`w-full truncate text-[10px] leading-[12px] font-medium text-center ${
                  status.kind === 'mine'
                    ? 'text-emerald-300/90'
                    : occupiedByOther
                      ? 'text-amber-200/80'
                      : 'text-slate-500'
                }`}
              >
                {preset.role}
                {statusLabel ? ` · ${statusLabel}` : ''}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
