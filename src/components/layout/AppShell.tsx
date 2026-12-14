import type { ReactNode } from 'react';
import { useBrotherhood } from '../../app/useBrotherhood';

/**
 * Guscio visivo comune a tutte le schermate: cornice mobile, sfondo
 * ambientale Liquid Glass (sfere smeraldo/ciano/ambra + linee del campo)
 * e toast flottante. Le feature rendono solo il proprio contenuto.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { toastMessage } = useBrotherhood();

  return (
    <div className="h-[var(--app-height)] min-h-[var(--app-height)] w-full bg-[#070C16] bg-[radial-gradient(circle_at_12%_0%,rgba(16,185,129,0.22),transparent_34rem),radial-gradient(circle_at_92%_34%,rgba(6,182,212,0.16),transparent_30rem),radial-gradient(circle_at_45%_112%,rgba(245,158,11,0.13),transparent_28rem),linear-gradient(180deg,#0A1322_0%,#070C16_52%,#050A13_100%)] text-white flex items-center justify-center sm:bg-[#04070D] sm:bg-none sm:p-4 font-sans selection:bg-emerald-400/30">
      <div className="relative h-[var(--app-height)] min-h-[var(--app-height)] w-full max-w-none bg-[#070C16] bg-[radial-gradient(circle_at_12%_0%,rgba(16,185,129,0.22),transparent_34rem),radial-gradient(circle_at_92%_34%,rgba(6,182,212,0.16),transparent_30rem),radial-gradient(circle_at_45%_112%,rgba(245,158,11,0.13),transparent_28rem),linear-gradient(180deg,#0A1322_0%,#070C16_52%,#050A13_100%)] overflow-hidden flex flex-col sm:h-[min(852px,calc(var(--app-height)_-_32px))] sm:min-h-0 sm:max-w-[430px] sm:rounded-[52px] sm:border-[3px] sm:border-white/20 sm:shadow-[0_30px_100px_rgba(0,0,0,0.9)]">
        {/* Sfondo ambientale dinamico */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="animate-orb absolute -top-24 -left-20 w-80 h-80 rounded-full bg-emerald-500/25 blur-[85px]" />
          <div
            className="animate-orb absolute top-1/3 -right-24 w-72 h-72 rounded-full bg-cyan-500/20 blur-[90px]"
            style={{ animationDelay: '-3s' }}
          />
          <div
            className="animate-orb absolute -bottom-20 left-1/4 w-80 h-80 rounded-full bg-amber-500/15 blur-[95px]"
            style={{ animationDelay: '-6s' }}
          />
          <svg className="absolute inset-0 w-full h-full opacity-[0.04]" viewBox="0 0 400 850" fill="none">
            <rect x="24" y="40" width="352" height="770" rx="24" stroke="white" strokeWidth="2" />
            <line x1="24" y1="425" x2="376" y2="425" stroke="white" strokeWidth="2" />
            <circle cx="200" cy="425" r="58" stroke="white" strokeWidth="2" />
            <rect x="105" y="40" width="190" height="85" stroke="white" strokeWidth="2" />
            <rect x="105" y="725" width="190" height="85" stroke="white" strokeWidth="2" />
          </svg>
        </div>

        {/* Toast notifica flottante */}
        {toastMessage && (
          <div className="absolute top-[calc(env(safe-area-inset-top)+12px)] left-4 right-4 z-50 flex justify-center pointer-events-none">
            <div className="liquid-glass px-4 py-2.5 rounded-full flex items-center gap-2.5 text-xs font-medium text-white shadow-2xl">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              <span>{toastMessage}</span>
            </div>
          </div>
        )}

        {children}
      </div>
    </div>
  );
}
