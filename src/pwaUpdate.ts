// Aggiornamento automatico PWA: Safari/iOS può tenere in vita una
// vecchia versione dalla cache del service worker. Qui forziamo il
// controllo aggiornamenti a ogni apertura/ritorno in primo piano e
// ricarichiamo una sola volta quando la nuova versione prende il
// controllo, così Domenico non deve cancellare la cache a mano.

let reloading = false;

function reloadOnceForUpdate(): void {
  if (reloading) return;
  const key = 'flegrea-match-sw-reload-at';
  const last = Number(sessionStorage.getItem(key) ?? '0');
  const now = Date.now();
  if (now - last < 10_000) return;
  sessionStorage.setItem(key, String(now));
  reloading = true;
  window.location.reload();
}

export function setupPwaAutoUpdate(): void {
  if (!('serviceWorker' in navigator)) return;

  navigator.serviceWorker.addEventListener('controllerchange', reloadOnceForUpdate);

  void navigator.serviceWorker
    .register('/sw.js', { scope: '/', updateViaCache: 'none' })
    .then((registration) => {
      const checkForUpdate = () => {
        void registration.update().catch(() => undefined);
      };

      const activateWaiting = () => {
        registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
      };

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            activateWaiting();
          }
        });
      });

      activateWaiting();
      checkForUpdate();

      window.addEventListener('focus', checkForUpdate);
      window.addEventListener('online', checkForUpdate);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkForUpdate();
      });
      window.setInterval(checkForUpdate, 60_000);
    })
    .catch(() => undefined);
}
