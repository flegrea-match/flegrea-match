import { useState } from 'react';
import { CalendarPlus, ChevronDown, ExternalLink } from 'lucide-react';
import { buildGoogleCalendarUrl, buildMatchIcs } from '../../domain/calendar';
import type { MatchRecord } from '../../domain/types';

/**
 * Pulsanti calendario: .ics per Apple Calendar/Android e link Google.
 * L'evento dura 1 ora, fuso Europe/Rome, senza dati sensibili.
 */
export function AddToCalendarButtons({
  match,
  confirmedNames = [],
  compact = false,
}: {
  match: MatchRecord;
  confirmedNames?: readonly string[];
  compact?: boolean;
}) {
  const downloadIcs = () => {
    const ics = buildMatchIcs({ match, confirmedNames });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `flegreamatch-${match.isoDate}-${match.time.replace(':', '')}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const [menuOpen, setMenuOpen] = useState(false);
  let googleUrl = '';
  try {
    googleUrl = buildGoogleCalendarUrl({ match, confirmedNames });
  } catch {
    googleUrl = '';
  }

  if (compact) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-label="Aggiungi partita al calendario"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[12px] font-bold text-slate-100 transition active:scale-95"
        >
          <CalendarPlus className="h-3.5 w-3.5 text-cyan-300" /> Calendario
          <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition ${menuOpen ? 'rotate-180' : ''}`} />
        </button>
        {menuOpen && (
          <div className="absolute right-0 bottom-full z-20 mb-2 w-44 overflow-hidden rounded-2xl border border-white/15 bg-[#101A2E]/95 shadow-2xl backdrop-blur-xl">
            <button
              type="button"
              onClick={() => { downloadIcs(); setMenuOpen(false); }}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-white transition active:bg-white/10"
            >
              <CalendarPlus className="h-4 w-4 text-cyan-300" /> Apple / .ics
            </button>
            {googleUrl && (
              <a
                href={googleUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 border-t border-white/10 px-3 py-2.5 text-xs font-semibold text-white transition active:bg-white/10"
              >
                <ExternalLink className="h-4 w-4 text-emerald-300" /> Google Calendar
              </a>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={downloadIcs}
        className="flex items-center justify-center gap-1.5 rounded-2xl border border-cyan-300/30 bg-cyan-400/10 px-3 py-2.5 text-xs font-bold text-cyan-100 transition active:scale-[0.98]"
      >
        <CalendarPlus className="h-4 w-4 shrink-0" /> Calendario .ics
      </button>
      {googleUrl ? (
        <a
          href={googleUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-xs font-bold text-slate-100 transition active:scale-[0.98]"
        >
          <ExternalLink className="h-4 w-4 shrink-0" /> Google Calendar
        </a>
      ) : (
        <span className="flex items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs font-semibold text-slate-500">
          Google Calendar
        </span>
      )}
    </div>
  );
}
