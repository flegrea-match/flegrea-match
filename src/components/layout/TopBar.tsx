import {
  LogOut,
  Bell,
  Share2,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { APP_VERSION_LABEL } from '../../domain/constants';

export function TopBar() {
  const {
    profile,
    isAdmin,
    friends,
    votingMatch,
    hasVotedLastMatch,
    openMatchDetail,
    triggerToast,
    handleCopyInvite,
    handleSignOut,
  } = useBrotherhood();

  return (
        <header className="px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="liquid-glass relative h-11 w-11 shrink-0 rounded-2xl p-0.5">
              <img
                src="/icon-192.png"
                alt="Logo Flegrea Match"
                className="h-full w-full rounded-[14px] object-cover"
              />
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#070C16] bg-emerald-400" />
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <h2 className="text-base font-bold tracking-tight text-white leading-none">
                  Brotherhood
                </h2>
                <span className="text-[9px] font-semibold uppercase tracking-wide text-emerald-300/70">
                  {APP_VERSION_LABEL}
                </span>
                {isAdmin && (
                  <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-1.5 py-px text-[8px] font-extrabold uppercase tracking-wider text-amber-200">
                    Admin
                  </span>
                )}
              </div>
              <button
                onClick={handleCopyInvite}
                className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-300/80 hover:text-emerald-300 transition-colors"
              >
                <span className="text-emerald-300/90 font-medium">
                  {friends.length} {friends.length === 1 ? 'membro' : 'membri'}
                </span>
                <span>• #{profile?.jerseyNumber ?? '—'}</span>
                <Share2 className="w-3 h-3 ml-0.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => void handleSignOut()}
              className="liquid-glass-subtle px-3 py-2 rounded-full text-[11px] font-medium text-slate-200 hover:text-white flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              <LogOut className="w-3.5 h-3.5 text-emerald-300" />
              <span>Esci</span>
            </button>
            <button
              onClick={() => votingMatch && !hasVotedLastMatch ? openMatchDetail(votingMatch.id) : triggerToast('Nessuna pagella in attesa.')}
              className="liquid-glass-subtle w-9 h-9 rounded-full flex items-center justify-center relative active:scale-95 transition-transform"
            >
              <Bell className="w-4 h-4 text-slate-200" />
              {votingMatch && !hasVotedLastMatch && (
                <>
                  <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                  <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-amber-400" />
                </>
              )}
            </button>
          </div>
        </header>
  );
}
