import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar';
  onInstalled?: () => void;
}

export function PWAInstallButton({
  variant = 'header',
  onInstalled,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) onInstalled?.();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={handleClick}
          title="Installer VTC-PROSPECT sur votre téléphone ou ordinateur"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#081A36] border border-emerald-400/35 px-2.5 py-1.5 lg:px-3 lg:py-2 text-xs font-semibold text-emerald-300 hover:bg-[#0C274E] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-emerald-400" />
          <span className="hidden md:inline">Installer l’app</span>
          <span className="md:hidden">Installer</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center gap-2.5 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/15 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
        >
          <Smartphone className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="truncate">Installer sur cet appareil</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#020814]/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#061329] border border-sky-800/60 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="ios-install-title"
                  className="text-base font-bold text-white"
                >
                  Installer sur iPhone / iPad
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Accédez à VTC-PROSPECT en plein écran, même sans connexion.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Fermer"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-sky-900/40 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="mt-4 space-y-3 text-sm text-slate-200">
              <li className="flex items-start gap-3 rounded-xl bg-[#0A1D3D]/80 border border-sky-900/50 p-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-[#00D4FF]">
                  <Share className="h-4 w-4" />
                </span>
                <span>
                  Ouvrez le bouton <strong className="text-white">Partager</strong> dans la barre de Safari.
                </span>
              </li>
              <li className="flex items-start gap-3 rounded-xl bg-[#0A1D3D]/80 border border-sky-900/50 p-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                  <PlusSquare className="h-4 w-4" />
                </span>
                <span>
                  Choisissez <strong className="text-white">Sur l’écran d’accueil</strong> puis appuyez sur <strong className="text-white">Ajouter</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-lg bg-[#0C2447] border border-cyan-500/35 py-2.5 text-sm font-semibold text-white hover:bg-[#102E5C] transition-colors cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}
