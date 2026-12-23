import { BellRing, Share, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useBrotherhood } from '../../app/useBrotherhood';
import {
  getPushPromptKind,
  PUSH_PROMPT_SNOOZE_MS,
  pushPromptSnoozeKey,
} from '../../domain/pushPrompt';

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone;
  return window.matchMedia('(display-mode: standalone)').matches || iosStandalone === true;
}

function readSnoozedUntil(uid: string): number | null {
  try {
    const raw = window.localStorage.getItem(pushPromptSnoozeKey(uid));
    const value = raw ? Number(raw) : NaN;
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Banner compatto in Home per attivare le notifiche.
 * Non chiede mai il permesso da solo: la richiesta parte solo dal tap
 * su "Attiva notifiche". "Più tardi"/chiusura rimandano di 7 giorni.
 */
export function PushPromptBanner() {
  const { authUser, isTestAccountUser, pushStatus, pushLoading, handleEnablePush } = useBrotherhood();
  const uid = authUser?.uid ?? null;
  const [standalone, setStandalone] = useState(isStandalone);
  const [nowMs] = useState(() => Date.now());
  const [snoozedUntilMs, setSnoozedUntilMs] = useState<number | null>(() =>
    uid ? readSnoozedUntil(uid) : null,
  );
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const update = () => setStandalone(isStandalone());
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  if (!uid || isTestAccountUser || dismissed) return null;

  const kind = getPushPromptKind({
    status: pushStatus,
    standalone,
    snoozedUntilMs,
    nowMs,
  });
  if (!kind) return null;

  const snooze = () => {
    const until = Date.now() + PUSH_PROMPT_SNOOZE_MS;
    try {
      window.localStorage.setItem(pushPromptSnoozeKey(uid), String(until));
    } catch {
      // Se lo storage non è disponibile, chiudiamo solo per questa apertura.
    }
    setSnoozedUntilMs(until);
    setDismissed(true);
  };

  const copy =
    kind === 'enable'
      ? {
          title: 'Attiva le notifiche',
          body: 'Partite, sondaggi, passaggi e pagelle: un tocco e sei a posto.',
        }
      : kind === 'denied'
        ? {
            title: 'Notifiche bloccate',
            body: 'Riattivale da Impostazioni → Notifiche → FlegreaMatch, poi riapri l’app.',
          }
        : {
            title: 'Aggiungi alla Home per le notifiche',
            body: 'Su iPhone: Condividi → Aggiungi alla schermata Home, poi apri FlegreaMatch dall’icona.',
          };

  return (
    <section
      aria-label="Avviso notifiche"
      className="liquid-glass relative overflow-hidden rounded-[24px] border border-emerald-300/25 p-3.5"
    >
      <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-emerald-400/20 blur-2xl" />
      <div className="relative flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-emerald-300/35 bg-emerald-400/15 text-emerald-200">
          {kind === 'install' ? <Share className="h-5 w-5" /> : <BellRing className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-extrabold leading-tight text-white">{copy.title}</h3>
          <p className="mt-0.5 text-xs leading-snug text-slate-300">{copy.body}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {kind === 'enable' && (
              <button
                type="button"
                disabled={pushLoading}
                onClick={() => void handleEnablePush()}
                className="liquid-btn-emerald rounded-full px-3.5 py-2 text-xs font-extrabold text-white active:scale-[0.98] disabled:opacity-60"
              >
                {pushLoading ? 'Attivazione…' : 'Attiva notifiche'}
              </button>
            )}
            <button
              type="button"
              onClick={snooze}
              className="rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 active:scale-[0.98]"
            >
              Più tardi
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={snooze}
          aria-label="Chiudi avviso notifiche"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300 active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
