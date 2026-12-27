import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[72px] lg:bottom-5 left-4 z-40 max-w-[calc(100vw-2rem)] flex items-center gap-2.5 rounded-xl bg-[#1A1020]/95 backdrop-blur-md border border-amber-400/40 px-3.5 py-2.5 shadow-xl"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
      <div className="text-xs leading-snug text-amber-100">
        <span className="font-semibold text-white">Mode hors-ligne</span>
        <span className="text-amber-200/85"> — vos fiches et messages restent accessibles. La carte et l’annuaire nécessitent du réseau.</span>
      </div>
    </div>
  );
}
