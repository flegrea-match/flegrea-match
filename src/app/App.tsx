import { AppShell } from '../components/layout/AppShell';
import { BottomDock } from '../components/layout/BottomDock';
import { TopBar } from '../components/layout/TopBar';
import { LoginScreen } from '../features/auth/LoginScreen';
import { HomeScreen } from '../features/home/HomeScreen';
import { LeaderboardScreen } from '../features/leaderboard/LeaderboardScreen';
import { CreateMatchScreen } from '../features/matches/CreateMatchScreen';
import { MatchesScreen } from '../features/matches/MatchesScreen';
import { OnboardingScreen } from '../features/onboarding/OnboardingScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { VotingScreen } from '../features/voting/VotingScreen';
import { BrotherhoodProvider } from './BrotherhoodContext';
import { useBrotherhood } from './useBrotherhood';

/**
 * Composizione dell'app: sceglie quale schermata mostrare.
 * Nessuna logica di business o grafica di dettaglio qui dentro:
 * ogni schermata vive nella sua feature, lo stato nel provider.
 */
function AppScreens() {
  const { screenMode, activeTab } = useBrotherhood();

  return (
    <AppShell>
      {screenMode === 'auth' && <LoginScreen />}
      {screenMode === 'onboarding' && <OnboardingScreen />}
      {screenMode === 'voting' && <VotingScreen />}
      {screenMode === 'createMatch' && <CreateMatchScreen />}
      {screenMode === 'app' && (
        <div className="relative z-10 flex-1 flex flex-col overflow-hidden">
          <TopBar />
          <main className="flex-1 overflow-y-auto no-scrollbar px-5 pt-2 pb-32 space-y-5">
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
