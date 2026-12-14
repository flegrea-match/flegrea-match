/**
 * Altezza reale dell'app su iOS standalone.
 *
 * `100dvh` da solo non basta su alcune PWA iPhone: il viewport CSS può
 * restare più corto dello schermo e lasciare una banda nera sotto la
 * shell. Misuriamo quindi innerHeight/visualViewport e, solo in
 * standalone e solo per scarti plausibili da safe-area, anche lo
 * schermo logico del dispositivo. Il risultato finisce in
 * `--app-height`, usata da html/body/#root/AppShell.
 */

export interface AppHeightMetrics {
  innerWidth: number;
  innerHeight: number;
  clientHeight: number;
  visualViewportHeight?: number;
  visualViewportOffsetTop?: number;
  screenWidth?: number;
  screenHeight?: number;
  standalone: boolean;
}

function positive(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

export function computeAppHeight(metrics: AppHeightMetrics): number {
  const visualHeight =
    positive(metrics.visualViewportHeight) + positive(metrics.visualViewportOffsetTop);
  const viewportHeight = Math.max(
    positive(metrics.innerHeight),
    positive(metrics.clientHeight),
    visualHeight,
  );

  if (!metrics.standalone) return Math.round(viewportHeight);

  const screenWidth = positive(metrics.screenWidth);
  const screenHeight = positive(metrics.screenHeight);
  if (!screenWidth || !screenHeight) return Math.round(viewportHeight);

  // In landscape alcuni iOS continuano a riportare screen in portrait:
  // il lato lungo è l'altezza solo quando la finestra è verticale.
  const landscape = metrics.innerWidth > metrics.innerHeight;
  const screenCandidate = landscape
    ? Math.min(screenWidth, screenHeight)
    : Math.max(screenWidth, screenHeight);

  // La banda nera da correggere è dell'ordine della safe-area/home
  // indicator. Scarti enormi indicano split-screen/finestra parziale:
  // in quel caso non forziamo l'altezza dell'intero schermo.
  if (screenCandidate > viewportHeight && screenCandidate - viewportHeight <= 160) {
    return Math.round(screenCandidate);
  }

  return Math.round(viewportHeight);
}

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  );
}

export function setupAppHeight(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  let frame = 0;
  const update = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const height = computeAppHeight({
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        clientHeight: document.documentElement.clientHeight,
        visualViewportHeight: window.visualViewport?.height,
        visualViewportOffsetTop: window.visualViewport?.offsetTop,
        screenWidth: window.screen?.width,
        screenHeight: window.screen?.height,
        standalone: isStandalone(),
      });
      if (height > 0) {
        document.documentElement.style.setProperty('--app-height', `${height}px`);
      }
    });
  };

  update();
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', update);
  window.addEventListener('focus', update);
  document.addEventListener('visibilitychange', update);
  window.visualViewport?.addEventListener('resize', update);
  window.visualViewport?.addEventListener('scroll', update);
  // iOS può assestare safe-area/viewport qualche istante dopo l'avvio
  // standalone: due ricontrolli brevi evitano la banda residua.
  window.setTimeout(update, 50);
  window.setTimeout(update, 300);
}
