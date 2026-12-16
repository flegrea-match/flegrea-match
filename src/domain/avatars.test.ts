import { describe, expect, it } from 'vitest';
import {
  AVATAR_PRESETS,
  avatarPresetFromUrl,
  getAvatarClaimStatus,
  isAvatarPresetOccupiedByOther,
  planAvatarClaimChange,
  type AvatarClaim,
} from './avatars';

const claims: AvatarClaim[] = [
  { presetId: 'joao-felix', uid: 'domenico', avatarUrl: '/avatars/joao-felix.webp' },
  { presetId: 'messi', uid: 'andrea', avatarUrl: '/avatars/messi.webp' },
];

describe('avatar preset unici', () => {
  it('ha 22 preset con id/src univoci e ruolo suggerito per ruolo', () => {
    expect(AVATAR_PRESETS).toHaveLength(22);
    expect(new Set(AVATAR_PRESETS.map((preset) => preset.id)).size).toBe(22);
    expect(new Set(AVATAR_PRESETS.map((preset) => preset.src)).size).toBe(22);
    for (const role of ['POR', 'DIF', 'EST', 'CEN', 'ATT'] as const) {
      expect(AVATAR_PRESETS.some((preset) => preset.role === role)).toBe(true);
    }
    expect(avatarPresetFromUrl('/avatars/donnarumma.webp')).toMatchObject({
      label: 'Donnarumma',
      role: 'POR',
    });
    expect(avatarPresetFromUrl('/avatars/haaland.webp')?.role).toBe('ATT');
    expect(avatarPresetFromUrl('/avatars/mertens.webp')).toMatchObject({
      id: 'mertens',
      label: 'Mertens',
      role: 'ATT',
    });
    expect(avatarPresetFromUrl('/avatars/hamsik.webp')).toMatchObject({
      id: 'hamsik',
      label: 'Hamšík',
      role: 'CEN',
    });
  });

  it('riconosce solo i preset preinstallati, non foto personali o gradiente', () => {
    expect(avatarPresetFromUrl('/avatars/mbappe.webp')?.label).toBe('Mbappé');
    expect(avatarPresetFromUrl('data:image/jpeg;base64,abc')).toBeNull();
    expect(avatarPresetFromUrl('')).toBeNull();
  });

  it('distingue avatar libero, mio e occupato da un altro', () => {
    expect(getAvatarClaimStatus(claims, 'neymar', 'domenico')).toEqual({
      kind: 'free',
      presetId: 'neymar',
    });
    expect(getAvatarClaimStatus(claims, 'joao-felix', 'domenico').kind).toBe('mine');
    expect(getAvatarClaimStatus(claims, 'messi', 'domenico')).toEqual({
      kind: 'occupied',
      presetId: 'messi',
      ownerUid: 'andrea',
    });
    expect(isAvatarPresetOccupiedByOther(claims, 'messi', 'domenico')).toBe(true);
    expect(isAvatarPresetOccupiedByOther(claims, 'messi', 'andrea')).toBe(false);
  });

  it('cambio da preset A a B libero: reclama B e rilascia A', () => {
    expect(
      planAvatarClaimChange({
        uid: 'domenico',
        nextAvatarUrl: '/avatars/neymar.webp',
        claims,
      }),
    ).toEqual({ claimPresetId: 'neymar', releasePresetIds: ['joao-felix'] });
  });

  it('cambio verso preset occupato: nessun piano, resta il vecchio avatar', () => {
    expect(
      planAvatarClaimChange({
        uid: 'domenico',
        nextAvatarUrl: '/avatars/messi.webp',
        claims,
      }),
    ).toBeNull();
  });

  it('foto personale o iniziale rilascia il preset precedente', () => {
    expect(
      planAvatarClaimChange({
        uid: 'domenico',
        nextAvatarUrl: 'data:image/jpeg;base64,abc',
        claims,
      }),
    ).toEqual({ claimPresetId: null, releasePresetIds: ['joao-felix'] });

    expect(
      planAvatarClaimChange({ uid: 'domenico', nextAvatarUrl: '', claims }),
    ).toEqual({ claimPresetId: null, releasePresetIds: ['joao-felix'] });
  });

  it('mantenere il proprio preset non lo rilascia e pulisce eventuali claim extra', () => {
    const withStaleClaim: AvatarClaim[] = [
      ...claims,
      { presetId: 'mbappe', uid: 'domenico', avatarUrl: '/avatars/mbappe.webp' },
    ];

    expect(
      planAvatarClaimChange({
        uid: 'domenico',
        nextAvatarUrl: '/avatars/joao-felix.webp',
        claims: withStaleClaim,
      }),
    ).toEqual({ claimPresetId: 'joao-felix', releasePresetIds: ['mbappe'] });
  });
});
