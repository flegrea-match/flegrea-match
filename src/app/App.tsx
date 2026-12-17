import { AppShell } from '../components/layout/AppShell';
import { BottomDock } from '../components/layout/BottomDock';
import { TopBar } from '../components/layout/TopBar';
import { LoginScreen } from '../features/auth/LoginScreen';
import { HomeScreen } from '../features/home/HomeScreen';
import { LeaderboardScreen } from '../features/leaderboard/LeaderboardScreen';
import { CreateMatchScreen } from '../features/matches/CreateMatchScreen';
import { MatchDetailScreen } from '../features/matches/MatchDetailScreen';
import { MatchesScreen } from '../features/matches/MatchesScreen';
import { MatchSimulator } from '../features/matches/MatchSimulator';
import { ResultScreen } from '../features/matches/ResultScreen';
import { OnboardingScreen } from '../features/onboarding/OnboardingScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { AdminSection } from '../features/admin/AdminSection';
import { BrotherhoodProvider } from './BrotherhoodContext';
import { useBrotherhood } from './useBrotherhood';

/**
 * Composizione dell'app: sceglie quale schermata mostrare.
 * Nessuna logica di business o grafica di dettaglio qui dentro:
 * ogni schermata vive nella sua feature, lo stato nel provider.
 */
function AppScreens() {
  const { screenMode, setScreenMode, activeTab, authReady, authUser, profileReady, resultMatch, profile, handleSignOut } = useBrotherhood();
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
      {!loading && screenMode === 'suspended' && (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
          <div className="liquid-glass rounded-[30px] p-6">
            <h2 className="text-base font-bold text-white">Accesso sospeso</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Ciao {profile?.name || 'membro'}, l’admin ha sospeso temporaneamente il tuo accesso a FlegreaMatch. Contatta Domenico per la riattivazione.
            </p>
            <button type="button" onClick={() => void handleSignOut()} className="liquid-btn-emerald mt-4 px-4 py-2.5 rounded-2xl text-xs font-bold text-white">
              Esci
            </button>
          </div>
        </div>
      )}
      {!loading && screenMode === 'onboarding' && <OnboardingScreen />}
      {!loading && screenMode === 'matchDetail' && <MatchDetailScreen />}
      {!loading && screenMode === 'createMatch' && <CreateMatchScreen />}
      {!loading && screenMode === 'result' && <ResultScreen key={resultMatch?.id ?? 'none'} />}
      {!loading && screenMode === 'admin' && <AdminSection />}
      {!loading && screenMode === 'simulator' && (
        <MatchSimulator onBack={() => setScreenMode('app')} />
      )}
      {!loading && screenMode === 'app' && (
        <div className="relative z-10 flex-1 flex flex-col overflow-hidden">
          <TopBar />
          <main className="flex-1 overflow-y-auto no-scrollbar px-4 pt-1 pb-[calc(env(safe-area-inset-bottom)+93px)] space-y-4">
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
