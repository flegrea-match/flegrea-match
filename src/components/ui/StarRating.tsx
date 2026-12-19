import { Star } from 'lucide-react';
import { formatCardStars } from '../../domain/playerCard';

/**
 * Stelle carta (Skill / Piede debole): media a intervalli di 0,5,
 * rappresentata come su FIFA: stelle gialle piene, mezza gialla,
 * vuote lavanda/viola tenue, in una fila compatta.
 * value null = nessuno le ha ancora votate (in attesa, non zero).
 */
export function StarRating({
  value,
  label,
  showValue = true,
  starClassName = 'h-4 w-4',
}: {
  value: number | null;
  label: string;
  showValue?: boolean;
  starClassName?: string;
}) {
  return (
    <span
      className="inline-flex items-center gap-1"
      role="img"
      aria-label={value === null ? `${label}: stelle non ancora votate` : `${label}: ${formatCardStars(value)} stelle su 5`}
      title={value === null ? `${label}: in attesa delle valutazioni dei compagni` : `${label}: ${formatCardStars(value)}/5`}
    >
      <span className="inline-flex items-center gap-[1px]" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((index) => {
          const fill = value === null ? 0 : Math.min(1, Math.max(0, value - index));
          return (
            <span key={index} className={`relative inline-block ${starClassName}`}>
              <Star className={`absolute inset-0 ${starClassName} fill-violet-300/35 text-violet-300/60`} strokeWidth={1.5} />
              {fill > 0 && (
                <span
                  className="absolute inset-0 overflow-hidden"
                  style={{ width: `${fill * 100}%` }}
                >
                  <Star className={`${starClassName} fill-yellow-300 text-yellow-300`} strokeWidth={1.5} />
                </span>
              )}
            </span>
          );
        })}
      </span>
      {showValue && (
        <span className="text-[11px] font-black tabular-nums text-yellow-100">
          {formatCardStars(value)}
        </span>
      )}
    </span>
  );
}
