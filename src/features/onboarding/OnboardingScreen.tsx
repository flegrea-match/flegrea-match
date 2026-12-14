import {
  User,
  ArrowRight,
  Sparkles,
  Camera,
  Hash,
  ArrowLeft,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { AvatarPicker } from '../../components/ui/AvatarPicker';
import { AVATAR_GRADIENTS } from '../../domain/constants';

export function OnboardingScreen() {
  const {
    authUser,
    playerName,
    setPlayerName,
    jerseyNumber,
    setJerseyNumber,
    favoriteRoles,
    avatarPreview,
    avatarPresetId,
    avatarGradient,
    avatarClaims,
    avatarClaimOwnerNames,
    avatarClaimWarning,
    handleToggleFavoriteRole,
    handleAvatarUpload,
    handleSelectAvatarPreset,
    handleSelectAvatarGradient,
    handleCompleteOnboarding,
    isEditingProfile,
    profileSaving,
    cancelProfileEditor,
  } = useBrotherhood();

  return (
      <div className="relative z-10 flex-1 overflow-y-auto no-scrollbar px-6 pt-[calc(env(safe-area-inset-top)+20px)] pb-[calc(env(safe-area-inset-bottom)+24px)] flex flex-col justify-between">
        <div className="text-center">
          {isEditingProfile && (
            <button type="button" onClick={cancelProfileEditor} className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <ArrowLeft className="w-3.5 h-3.5" /> Torna al profilo
            </button>
          )}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/30 text-[11px] font-semibold text-emerald-300 mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isEditingProfile ? 'Modifica Profilo' : 'Primo Accesso • Benvenuto'}</span>
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            {isEditingProfile ? 'Aggiorna la tua Scheda' : 'Crea la tua Scheda'}
          </h2>
          <p className="text-xs text-slate-300/80 mt-1">
            Personalizza nome, numero di maglia, foto e ruoli preferiti.
          </p>
        </div>

        <form
          onSubmit={handleCompleteOnboarding}
          className="liquid-glass rounded-[34px] p-5 my-4 space-y-4"
        >
          {/* Upload Immagine Profilo + Colore Avatar */}
          <div className="flex flex-col items-center">
            <label className="relative cursor-pointer group">
              <div
                className={`w-24 h-24 rounded-full bg-gradient-to-br ${avatarGradient} border-2 border-white/40 shadow-xl flex items-center justify-center overflow-hidden`}
              >
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Anteprima profilo"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-extrabold text-white">
                    {(playerName || 'B')[0].toUpperCase()}
                  </span>
                )}
              </div>
              <span className="absolute bottom-0 right-0 w-8 h-8 rounded-full liquid-btn-emerald flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                <Camera className="w-4 h-4 text-white" />
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </label>

            {/* Selettore rapido sfumatura se non carica foto */}
            <div className="flex items-center gap-2 mt-3">
              {AVATAR_GRADIENTS.map((grad) => (
                <button
                  key={grad}
                  type="button"
                  onClick={() => handleSelectAvatarGradient(grad)}
                  className={`w-5 h-5 rounded-full bg-gradient-to-br ${grad} border ${
                    !avatarPreview && avatarGradient === grad
                      ? 'border-white scale-125'
                      : 'border-white/20 opacity-70'
                  } transition-all`}
                />
              ))}
            </div>

            <div className="w-full mt-4">
              <AvatarPicker
                selectedPresetId={avatarPresetId}
                onSelect={handleSelectAvatarPreset}
                claims={avatarClaims}
                currentUserId={authUser?.uid}
                ownerNames={avatarClaimOwnerNames}
              />
              {avatarClaimWarning && (
                <p className="mt-2 rounded-2xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-center text-[11px] leading-relaxed text-amber-100">
                  {avatarClaimWarning}
                </p>
              )}
            </div>
          </div>

          {/* Nome e Numero di Maglia */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="block text-[11px] font-medium text-slate-300 mb-1 ml-1">
                Come ti chiami
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Nome o Nick"
                  className="liquid-input w-full pl-9 pr-3 py-3 rounded-2xl text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1 ml-1">
                Numero
              </label>
              <div className="relative">
                <Hash className="w-3.5 h-3.5 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min="1"
                  max="99"
                  required
                  value={jerseyNumber}
                  onChange={(e) => setJerseyNumber(e.target.value)}
                  placeholder="Numero"
                  className="liquid-input w-full pl-8 pr-2 py-3 rounded-2xl text-sm font-bold text-white"
                />
              </div>
            </div>
          </div>

          {/* Ruoli Favoriti (Multi-selezione non fissa) */}
          <div>
            <div className="flex items-center justify-between mb-1.5 ml-1 mr-1">
              <label className="text-[11px] font-medium text-slate-300">
                Ruoli favoriti
              </label>
              <span className="text-[10px] text-slate-400">
                Anche più di uno, non vincolanti
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {([
                { id: 'POR', label: 'POR' },
                { id: 'DIF', label: 'DIF' },
                { id: 'EST', label: 'EST' },
                { id: 'CEN', label: 'CEN' },
                { id: 'ATT', label: 'ATT' },
              ] as const).map((r) => {
                const active = favoriteRoles.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleToggleFavoriteRole(r.id)}
                    className={`py-2.5 rounded-xl text-xs font-bold transition-all ${
                      active
                        ? 'ios-liquid-lens text-white scale-[1.03]'
                        : 'bg-white/5 border border-white/10 text-slate-400 hover:bg-white/10'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={profileSaving}
            className="liquid-btn-emerald disabled:opacity-60 w-full py-3.5 rounded-2xl font-semibold text-sm text-white flex items-center justify-center gap-2 mt-2 active:scale-[0.98] transition-all cursor-pointer"
          >
            <span>{profileSaving ? 'Salvataggio…' : isEditingProfile ? 'Salva modifiche' : 'Entra in Brotherhood'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <p className="text-center text-[11px] text-slate-400">
          Potrai modificare ruoli, foto e numero in qualsiasi momento dal tuo Profilo.
        </p>
      </div>
  );
}
