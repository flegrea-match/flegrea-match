import type { PushStatus } from './push.js';

/**
 * Avviso notifiche in Home: mai automatico senza consenso.
 * Il permesso viene chiesto solo dal tap su "Attiva notifiche";
 * "Più tardi" rimanda l'avviso di 7 giorni su questo dispositivo.
 */
export type PushPromptKind = 'enable' | 'denied' | 'install';

export const PUSH_PROMPT_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

export function pushPromptSnoozeKey(uid: string): string {
  return `flegrea-match:push-prompt-snooze-until:${uid}`;
}

export function getPushPromptKind(input: {
  status: PushStatus;
  standalone: boolean;
  snoozedUntilMs: number | null;
  nowMs: number;
}): PushPromptKind | null {
  if (input.snoozedUntilMs !== null && input.snoozedUntilMs > input.nowMs) {
    return null;
  }
  if (input.status === 'needs-install') return 'install';
  if (!input.standalone) return null;
  if (input.status === 'default' || input.status === 'granted-unsubscribed') {
    return 'enable';
  }
  if (input.status === 'denied') return 'denied';
  return null;
}
