import { CalendarPlus, ExternalLink } from 'lucide-react';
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

  let googleUrl = '';
  try {
    googleUrl = buildGoogleCalendarUrl({ match, confirmedNames });
  } catch {
    googleUrl = '';
  }

  return (
    <div className={`grid grid-cols-2 gap-2 ${compact ? '' : 'mt-3'}`}>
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
