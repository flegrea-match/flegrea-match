/**
 * Avatar campione preinstallati e regola di unicità.
 *
 * Un preset può appartenere a un solo utente alla volta. Il possesso
 * reale è registrato su Firestore in `avatarClaims/{presetId}`; qui
 * vive solo la logica pura per interpretare claim e cambi avatar.
 */

export interface AvatarPreset {
  id: string;
  label: string;
  src: string;
}

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  { id: 'messi', label: 'Messi', src: '/avatars/messi.webp' },
  { id: 'cristiano-ronaldo', label: 'CR7', src: '/avatars/cristiano-ronaldo.webp' },
  { id: 'neymar', label: 'Neymar', src: '/avatars/neymar.webp' },
  { id: 'mbappe', label: 'Mbappé', src: '/avatars/mbappe.webp' },
  { id: 'joao-felix', label: 'João Félix', src: '/avatars/joao-felix.webp' },
] as const;

export interface AvatarClaim {
  presetId: string;
  uid: string;
  avatarUrl: string;
}

export type AvatarClaimStatus =
  | { kind: 'free'; presetId: string }
  | { kind: 'mine'; presetId: string; ownerUid: string }
  | { kind: 'occupied'; presetId: string; ownerUid: string };

export interface AvatarClaimChangePlan {
  /** Preset da reclamare per l'utente, se il nuovo avatar è un campione. */
  claimPresetId: string | null;
  /** Claim propri da rilasciare perché non sono più l'avatar corrente. */
  releasePresetIds: string[];
}

export function avatarPresetById(presetId: string | null | undefined): AvatarPreset | null {
  if (!presetId) return null;
  return AVATAR_PRESETS.find((preset) => preset.id === presetId) ?? null;
}

export function avatarPresetFromUrl(avatarUrl: string | null | undefined): AvatarPreset | null {
  if (!avatarUrl) return null;
  return AVATAR_PRESETS.find((preset) => preset.src === avatarUrl) ?? null;
}

export function getAvatarClaimStatus(
  claims: readonly AvatarClaim[],
  presetId: string,
  currentUid: string | null | undefined,
): AvatarClaimStatus {
  const claim = claims.find((item) => item.presetId === presetId);
  if (!claim) return { kind: 'free', presetId };
  if (currentUid && claim.uid === currentUid) {
    return { kind: 'mine', presetId, ownerUid: claim.uid };
  }
  return { kind: 'occupied', presetId, ownerUid: claim.uid };
}

export function isAvatarPresetOccupiedByOther(
  claims: readonly AvatarClaim[],
  presetId: string,
  currentUid: string | null | undefined,
): boolean {
  return getAvatarClaimStatus(claims, presetId, currentUid).kind === 'occupied';
}

/**
 * Piano puro di cambio avatar.
 *
 * - nuovo preset libero/mio: claim del nuovo, rilascio degli altri miei;
 * - nuovo preset occupato da altri: nessun piano valido (`null`), così
 *   il vecchio avatar resta intatto;
 * - foto personale o iniziale/gradiente: nessun claim, rilascio dei miei.
 */
export function planAvatarClaimChange(input: {
  uid: string;
  nextAvatarUrl: string;
  claims: readonly AvatarClaim[];
}): AvatarClaimChangePlan | null {
  const nextPreset = avatarPresetFromUrl(input.nextAvatarUrl);
  if (nextPreset && isAvatarPresetOccupiedByOther(input.claims, nextPreset.id, input.uid)) {
    return null;
  }

  const releasePresetIds = [
    ...new Set(
      input.claims
        .filter((claim) => claim.uid === input.uid && claim.presetId !== nextPreset?.id)
        .map((claim) => claim.presetId),
    ),
  ];

  return {
    claimPresetId: nextPreset?.id ?? null,
    releasePresetIds,
  };
}

export function avatarOccupiedMessage(preset: AvatarPreset, ownerName?: string): string {
  return ownerName
    ? `Avatar ${preset.label} già occupato da ${ownerName}. Scegline un altro.`
    : `Avatar ${preset.label} già occupato da un altro membro. Scegline un altro.`;
}
