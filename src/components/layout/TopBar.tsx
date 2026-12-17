import { useState } from 'react';
import { Share2, Sparkles } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { APP_VERSION_LABEL } from '../../domain/constants';
import { RulesModal } from './RulesModal';
import { ChangelogModal } from './ChangelogModal';

export function TopBar() {
  const {
    profile,
    friends,
    handleCopyInvite,
  } = useBrotherhood();
  const [showRules, setShowRules] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);

  return (
    <>

        <header className="relative z-10 px-3.5 pt-[calc(env(safe-area-inset-top)+32px)] pb-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex min-w-0 items-center gap-2">
            <div className="liquid-glass relative h-10 w-10 shrink-0 rounded-2xl p-0.5">
              <img
                src="/icon-192.png"
                alt="Logo Flegrea Match"
                className="h-full w-full rounded-[14px] object-cover"
              />
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#070C16] bg-emerald-400" />
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <h2 className="whitespace-nowrap text-[16px] font-bold tracking-tight text-white leading-none">
                  FlegreaMatch
                </h2>
                <span className="shrink-0 whitespace-nowrap text-[10px] font-semibold uppercase tracking-wide text-emerald-300/70">
                  {APP_VERSION_LABEL}
                </span>
              </div>
              <button
                onClick={handleCopyInvite}
                className="mt-1 inline-flex items-center gap-1 text-[12px] text-slate-300/80 hover:text-emerald-300 transition-colors"
              >
                <span className="text-emerald-300/90 font-medium">
                  {friends.length} {friends.length === 1 ? 'membro' : 'membri'}
                </span>
                <span>• #{profile?.jerseyNumber ?? '—'}</span>
                <Share2 className="w-3 h-3 ml-0.5" />
              </button>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-label="Novità aggiornamenti"
              onClick={() => setShowChangelog(true)}
              className="liquid-glass-subtle relative px-2.5 py-2 rounded-full text-[12px] font-medium text-slate-200 hover:text-white flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Novità</span>
              <span className="absolute -right-1 -top-1 rounded-full border border-amber-300/60 bg-amber-400 px-1 py-px text-[7px] font-extrabold uppercase leading-none tracking-wide text-[#070C16]">
                New
              </span>
            </button>
            <button
              type="button"
              aria-label="Informazioni pagelle"
              onClick={() => setShowRules(true)}
              className="liquid-glass-subtle flex h-9 w-9 items-center justify-center rounded-full font-serif text-[18px] font-bold italic leading-none text-slate-100 active:scale-95 transition-transform"
            >
              i
            </button>
          </div>
        </header>
      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
      {showChangelog && <ChangelogModal onClose={() => setShowChangelog(false)} />}
    </>
  );
}
