import { BrickWall, Hand, ShieldCheck } from 'lucide-react';
import type { GoalkeeperStats } from '../../domain/types';

/** Badge Muro dei portieri fissi designati: clean sheet o voto da 7.5 in su. */
export function MuroBadge({ count }: { count?: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/50 bg-cyan-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-cyan-100">
      <BrickWall className="h-3 w-3" /> Muro{typeof count === 'number' ? ` ×${count}` : ''}
    </span>
  );
}

/**
 * Sezione statistiche di un portiere fisso designato. Tutti i membri
 * possono vederla in profilo, popup e classifiche; i non designati non
 * la hanno. Parate clamorose/rigori li dichiara il portiere, admin/creatore correggono.
 */
export function GoalkeeperStatsCard({
  stats,
  playerName,
}: {
  stats: GoalkeeperStats | null | undefined;
  playerName?: string;
}) {
  if (!stats) return null;
  const items = [
    { label: 'Clean sheet', value: String(stats.cleanSheets) },
    {
      label: 'Gol subiti',
      value: `${stats.goalsConceded} · ${stats.goalsConcededPerMatch.toFixed(2)}/gara`,
    },
    { label: 'Parate clamorose', value: String(stats.saves) },
    { label: 'Rigori parati', value: String(stats.penaltySaves) },
  ];
  return (
    <div className="rounded-3xl border border-cyan-300/25 bg-cyan-400/[0.07] p-3.5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-cyan-100">
          <ShieldCheck className="h-4 w-4 text-cyan-300" />
          Portiere fisso{playerName ? ` · ${playerName}` : ''}
        </span>
        <MuroBadge count={stats.muroCount} />
      </div>
      <p className="mt-1 text-[11px] text-slate-400">
        {stats.appearancesAsGoalkeeper}{' '}
        {stats.appearancesAsGoalkeeper === 1 ? 'partita' : 'partite'} da POR completate.
        Badge Muro per clean sheet o voto da 7.5 in su.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {items.map((item) => (
          <div key={item.label} className="rounded-2xl bg-black/25 px-3 py-2">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
              {item.label === 'Parate clamorose' && <Hand className="h-3.5 w-3.5 text-cyan-300" />}
              {item.label}
            </span>
            <span className="mt-0.5 block text-base font-extrabold text-white">
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
