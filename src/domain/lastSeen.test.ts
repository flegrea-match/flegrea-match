import { describe, expect, it } from 'vitest';
import firestoreRules from '../../firestore.rules?raw';
import {
  LAST_SEEN_THROTTLE_MS,
  formatLastSeenDateTime,
  formatLastSeenRelative,
  shouldRecordLastSeen,
  sortProfilesByLastSeen,
} from './lastSeen';
import type { UserProfile } from './types';

function profile(uid: string, name: string, lastSeenAtMs?: number): UserProfile {
  return {
    uid,
    name,
    email: `${uid}@example.com`,
    groupId: 'brotherhood',
    jerseyNumber: 1,
    favoriteRoles: ['CEN'],
    avatarUrl: '',
    avatarGradient: 'gradient',
    isProfileCompleted: true,
    lastSeenAtMs,
  };
}

describe('ultimo accesso admin', () => {
  it('registra legacy e timestamp oltre il throttle, non accessi ravvicinati', () => {
    const now = Date.UTC(2026, 11, 19, 9, 30);
    expect(shouldRecordLastSeen({ nowMs: now })).toBe(true);
    expect(shouldRecordLastSeen({ nowMs: now, lastSeenAtMs: now - LAST_SEEN_THROTTLE_MS })).toBe(true);
    expect(shouldRecordLastSeen({ nowMs: now, lastSeenAtMs: now - LAST_SEEN_THROTTLE_MS + 1 })).toBe(false);
    expect(shouldRecordLastSeen({ nowMs: now, lastSeenAtMs: now + 60_000 })).toBe(false);
    expect(shouldRecordLastSeen({ nowMs: now, lastAttemptAtMs: now - 1_000 })).toBe(false);
  });

  it('ordina dal più recente e mette i legacy Mai registrato in fondo', () => {
    const sorted = sortProfilesByLastSeen([
      profile('legacy-b', 'Bruno'),
      profile('old', 'Carlo', 1_000),
      profile('recent', 'Anna', 3_000),
      profile('legacy-a', 'Alberto'),
    ]);
    expect(sorted.map((item) => item.uid)).toEqual(['recent', 'old', 'legacy-a', 'legacy-b']);
  });

  it('formatta data e ora Europe/Rome e tempo relativo', () => {
    // 09:24 UTC = 10:24 a Roma in inverno.
    const timestamp = Date.UTC(2026, 11, 19, 9, 24);
    expect(formatLastSeenDateTime(timestamp)).toContain('19 dic 2026');
    expect(formatLastSeenDateTime(timestamp)).toContain('10:24');
    expect(formatLastSeenDateTime(undefined)).toBe('Mai registrato');
    expect(formatLastSeenRelative(timestamp, timestamp + 30_000)).toBe('Ora');
    expect(formatLastSeenRelative(timestamp, timestamp + 12 * 60_000)).toBe('12 minuti fa');
    expect(formatLastSeenRelative(timestamp, timestamp + 3 * 60 * 60_000)).toBe('3 ore fa');
    expect(formatLastSeenRelative(timestamp, timestamp + 24 * 60 * 60_000)).toBe('Ieri');
    expect(formatLastSeenRelative(undefined, timestamp)).toBe('Mai registrato');
  });

  it('regole: lastSeenAt solo proprio e timestamp server', () => {
    const usersRules = firestoreRules.slice(
      firestoreRules.indexOf('match /users/{uid}'),
      firestoreRules.indexOf('match /avatarClaims/{presetId}'),
    );
    expect(usersRules).toContain("request.resource.data.get('lastSeenAt', null) == request.time");
    expect(usersRules).toContain("onlyChanged(['lastSeenAt'])");
    expect(usersRules).toContain("!changed().hasAny(['lastSeenAt'])");
    expect(usersRules).toContain('|| (isSelf(uid)');
  });
});
