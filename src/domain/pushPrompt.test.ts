import { describe, expect, it } from 'vitest';
import {
  getPushPromptKind,
  PUSH_PROMPT_SNOOZE_MS,
  pushPromptSnoozeKey,
} from './pushPrompt';

const nowMs = Date.UTC(2026, 11, 16, 16, 20);

describe('avviso Attiva notifiche in Home', () => {
  it('in app installata propone attivazione se permesso/subscription mancano', () => {
    expect(
      getPushPromptKind({ status: 'default', standalone: true, snoozedUntilMs: null, nowMs }),
    ).toBe('enable');
    expect(
      getPushPromptKind({
        status: 'granted-unsubscribed',
        standalone: true,
        snoozedUntilMs: null,
        nowMs,
      }),
    ).toBe('enable');
  });

  it('non mostra avviso se già attive o non supportate', () => {
    expect(
      getPushPromptKind({ status: 'subscribed', standalone: true, snoozedUntilMs: null, nowMs }),
    ).toBeNull();
    expect(
      getPushPromptKind({ status: 'unsupported', standalone: true, snoozedUntilMs: null, nowMs }),
    ).toBeNull();
  });

  it('fuori standalone non chiede permesso, ma su iOS suggerisce Aggiungi alla Home', () => {
    expect(
      getPushPromptKind({ status: 'default', standalone: false, snoozedUntilMs: null, nowMs }),
    ).toBeNull();
    expect(
      getPushPromptKind({
        status: 'needs-install',
        standalone: false,
        snoozedUntilMs: null,
        nowMs,
      }),
    ).toBe('install');
  });

  it('se negate in app installata mostra istruzioni Impostazioni', () => {
    expect(
      getPushPromptKind({ status: 'denied', standalone: true, snoozedUntilMs: null, nowMs }),
    ).toBe('denied');
  });

  it('Più tardi rimanda di 7 giorni e poi torna disponibile', () => {
    const snoozedUntilMs = nowMs + PUSH_PROMPT_SNOOZE_MS;
    expect(PUSH_PROMPT_SNOOZE_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(
      getPushPromptKind({ status: 'default', standalone: true, snoozedUntilMs, nowMs }),
    ).toBeNull();
    expect(
      getPushPromptKind({
        status: 'default',
        standalone: true,
        snoozedUntilMs,
        nowMs: snoozedUntilMs,
      }),
    ).toBe('enable');
    expect(pushPromptSnoozeKey('uid-1')).toContain('uid-1');
  });
});
