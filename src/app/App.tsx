import { AppShell } from '../components/layout/AppShell';
import { BottomDock } from '../components/layout/BottomDock';
import { TopBar } from '../components/layout/TopBar';
import { LoginScreen } from '../features/auth/LoginScreen';
import { HomeScreen } from '../features/home/HomeScreen';
import { LeaderboardScreen } from '../features/leaderboard/LeaderboardScreen';
import { CreateMatchScreen } from '../features/matches/CreateMatchScreen';
import { MatchDetailScreen } from '../features/matches/MatchDetailScreen';
import { MatchesScreen } from '../features/matches/MatchesScreen';
import { ResultScreen } from '../features/matches/ResultScreen';
import { OnboardingScreen } from '../features/onboarding/OnboardingScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { BrotherhoodProvider } from './BrotherhoodContext';
import { useBrotherhood } from './useBrotherhood';

/**
 * Composizione dell'app: sceglie quale schermata mostrare.
 * Nessuna logica di business o grafica di dettaglio qui dentro:
 * ogni schermata vive nella sua feature, lo stato nel provider.
 */
function AppScreens() {
  const { screenMode, activeTab, authReady, authUser, profileReady, resultMatch } = useBrotherhood();
  const loading = !authReady || (Boolean(authUser) && !profileReady);

  return (
    <AppShell>
      {loading && (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-4 px-8 text-center">
          <span className="inline-block w-10 h-10 border-2 border-white/20 border-t-emerald-300 rounded-full animate-spin" />
          <p className="text-sm text-slate-300">Caricamento dello spogliatoio…</p>
        </div>
      )}
      {!loading && screenMode === 'auth' && <LoginScreen />}
      {!loading && screenMode === 'onboarding' && <OnboardingScreen />}
      {!loading && screenMode === 'matchDetail' && <MatchDetailScreen />}
      {!loading && screenMode === 'createMatch' && <CreateMatchScreen />}
      {!loading && screenMode === 'result' && <ResultScreen key={resultMatch?.id ?? 'none'} />}
      {!loading && screenMode === 'app' && (
        <div className="relative z-10 flex-1 flex flex-col overflow-hidden">
          <TopBar />
          <main className="flex-1 overflow-y-auto no-scrollbar px-4 pt-1 pb-[calc(env(safe-area-inset-bottom)+104px)] space-y-4">
            {activeTab === 'home' && <HomeScreen />}
            {activeTab === 'matches' && <MatchesScreen />}
            {activeTab === 'stats' && <LeaderboardScreen />}
            {activeTab === 'profile' && <ProfileScreen />}
          </main>
          <BottomDock />
        </div>
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <BrotherhoodProvider>
      <AppScreens />
    </BrotherhoodProvider>
  );
}
