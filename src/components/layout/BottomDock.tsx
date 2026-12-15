import { Calendar, Home, Trophy, User } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import type { AppTab } from '../../domain/types';

const NAV_TABS: { id: AppTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'matches', label: 'Partite', icon: Calendar },
  { id: 'stats', label: 'Classifiche', icon: Trophy },
  { id: 'profile', label: 'Profilo', icon: User },
];

export function BottomDock() {
  const { activeTab, setActiveTab } = useBrotherhood();
  const activeTabIndex = NAV_TABS.findIndex((tab) => tab.id === activeTab);

  return (
        <nav
          aria-label="Navigazione principale"
          className="absolute bottom-[max(2px,calc(env(safe-area-inset-bottom)-3px))] inset-x-4 z-30"
        >
          <div className="ios-liquid-dock relative rounded-[28px] p-1 grid grid-cols-4 items-center">
            <div
              className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(25%-2px)] rounded-[24px] ios-liquid-lens transition-transform duration-300"
              style={{
                transform: `translateX(${activeTabIndex * 100}%)`,
                transitionTimingFunction: 'cubic-bezier(0.34, 1.45, 0.64, 1)',
              }}
            />

            {NAV_TABS.map((tab) => {
              const IconComponent = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative z-10 py-1.5 flex flex-col items-center justify-center gap-0.5 rounded-[24px] transition-all duration-200 cursor-pointer ${
                    isActive
                      ? 'text-white scale-[1.03]'
                      : 'text-slate-300/75 hover:text-white'
                  }`}
                >
                  <IconComponent
                    className={`w-5 h-5 transition-transform duration-200 ${
                      isActive
                        ? 'text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                        : ''
                    }`}
                  />
                  <span
                    className={`text-[11px] tracking-tight ${
                      isActive ? 'font-bold text-white' : 'font-medium'
                    }`}
                  >
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
  );
}
