import {
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { FootballEmblem } from '../../components/ui/FootballEmblem';

export function LoginScreen() {
  const {
    setScreenMode,
    email,
    setEmail,
    password,
    setPassword,
    simulateFirstLogin,
    setSimulateFirstLogin,
    showPassword,
    setShowPassword,
    authLoading,
    triggerToast,
    handleAuthSubmit,
  } = useBrotherhood();

  return (
      <div className="relative z-10 flex-1 overflow-y-auto no-scrollbar px-6 pt-14 pb-10 flex flex-col justify-between">
        <div className="flex flex-col items-center text-center mt-4">
          <div className="liquid-glass w-20 h-20 rounded-[28px] flex items-center justify-center mb-4 relative">
            <div className="absolute inset-0 rounded-[28px] bg-gradient-to-tr from-emerald-400/20 to-transparent" />
            <FootballEmblem className="w-10 h-10 text-emerald-300 drop-shadow-[0_0_12px_rgba(52,211,153,0.6)]" />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-medium text-emerald-300 mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Accesso Riservato ai Membri</span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-white">
            Brotherhood<span className="text-emerald-400">.</span>
          </h1>
          <p className="text-sm text-slate-300/80 mt-1.5 max-w-[280px]">
            Inserisci email e password assegnate dall&apos;amministratore per entrare nello spogliatoio.
          </p>
        </div>

        <div className="liquid-glass rounded-[34px] p-6 my-6">
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1.5 ml-1">
                Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@brotherhood.it"
                  className="liquid-input w-full pl-10 pr-4 py-3.5 rounded-2xl text-sm text-white placeholder-slate-500"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5 ml-1 mr-1">
                <label className="text-[11px] font-medium text-slate-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() =>
                    triggerToast('Link di reset password inviato via email!')
                  }
                  className="text-[11px] text-emerald-300 hover:text-emerald-200"
                >
                  Dimenticata?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="liquid-input w-full pl-10 pr-11 py-3.5 rounded-2xl text-sm text-white placeholder-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Toggle Anteprima Primo Accesso (Onboarding) */}
            <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-white block">
                  Simula primo accesso
                </span>
                <span className="text-[10px] text-slate-400">
                  Mostra la configurazione profilo iniziale
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSimulateFirstLogin(!simulateFirstLogin)}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
                  simulateFirstLogin ? 'bg-emerald-500' : 'bg-white/15'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    simulateFirstLogin ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="liquid-btn-emerald w-full py-3.5 rounded-2xl font-semibold text-sm text-white flex items-center justify-center gap-2 mt-2 active:scale-[0.98] transition-all cursor-pointer"
            >
              {authLoading ? (
                <span className="inline-block w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>Accedi a Brotherhood</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <div className="text-center space-y-2">
          <p className="text-[11px] text-slate-400">
            Account gestiti dall&apos;amministratore • Firebase Auth
          </p>
          <button
            type="button"
            onClick={() => setScreenMode('app')}
            className="text-xs text-emerald-300/90 hover:text-emerald-200 underline underline-offset-4"
          >
            Salta direttamente alla Home →
          </button>
        </div>
      </div>
  );
}
