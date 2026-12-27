import {
  Building2,
  Home,
  MapPin,
  MessageSquareText,
  Plus,
  UserCircle2,
  X,
} from 'lucide-react';
import { AppRoute, DriverProfile } from '../types/prospect';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';
import { isSafeImageDataUrl } from '../utils/imageUpload';

interface SidebarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  overdueCount: number;
  todayCount: number;
  totalProspects: number;
  driverProfile: DriverProfile;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  id: AppRoute;
  label: string;
  icon: typeof Home;
  meta?: string;
  urgent?: boolean;
}

export function Sidebar({
  route,
  onNavigate,
  overdueCount,
  todayCount,
  totalProspects,
  driverProfile,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const activeNavRoute: AppRoute =
    route === 'prospect-detail' || route === 'add-prospect' || route === 'edit-prospect'
      ? 'prospects'
      : route === 'followups'
        ? 'dashboard'
        : route === 'stats'
          ? 'data'
          : route;

  const urgentTotal = overdueCount + todayCount;
  const hasDriverLogo = isSafeImageDataUrl(driverProfile.logoDataUrl);

  const navItems: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Accueil',
      icon: Home,
      meta: urgentTotal > 0 ? String(urgentTotal) : undefined,
      urgent: overdueCount > 0,
    },
    {
      id: 'prospects',
      label: 'Prospects',
      icon: Building2,
      meta: totalProspects > 0 ? String(totalProspects) : undefined,
    },
    { id: 'nearby', label: 'Autour de moi', icon: MapPin },
    { id: 'generator', label: 'Messages', icon: MessageSquareText },
    { id: 'data', label: 'Profil', icon: UserCircle2 },
  ];

  const handleSelect = (target: AppRoute) => {
    onNavigate(target);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#040E21] border-r border-sky-900/40">
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="text-left focus-visible:rounded-lg"
        >
          <BrandMark size="md" showTagline />
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fermer le menu"
          className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-sky-900/30 hover:text-white transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Subtle cyan/lime divider mirroring the logo line */}
      <div className="mx-5 h-px bg-gradient-to-r from-[#00D4FF]/60 via-emerald-400/50 to-transparent" />

      <div className="px-4 pt-5 pb-3">
        <button
          type="button"
          onClick={() => handleSelect('add-prospect')}
          className="w-full flex items-center justify-center gap-2 rounded-lg growth-gradient-bg px-4 py-2.5 text-sm font-bold text-[#03101F] hover:brightness-105 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Nouveau prospect
        </button>
      </div>

      <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto" aria-label="Navigation principale">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeNavRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#0C2447] text-white ring-1 ring-cyan-400/30'
                  : 'text-slate-300 hover:bg-[#081A36] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 ${
                    isActive ? 'text-[#00D4FF]' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.meta && (
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    item.urgent
                      ? 'text-rose-400 font-semibold'
                      : isActive
                        ? 'text-cyan-300'
                        : 'text-slate-500'
                  }`}
                >
                  {item.meta}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-3 pb-3 empty:hidden">
        <PWAInstallButton variant="sidebar" onInstalled={onCloseMobile} />
      </div>

      {/* Driver profile summary */}
      <div className="mt-auto border-t border-sky-900/40 px-4 py-4">
        <button
          type="button"
          onClick={() => handleSelect('data')}
          className="w-full text-left group cursor-pointer flex items-center gap-3 rounded-lg p-1 -m-1 hover:bg-[#081A36] transition-colors"
        >
          {hasDriverLogo ? (
            <img
              src={driverProfile.logoDataUrl}
              alt="Logo société"
              className="h-9 w-9 shrink-0 rounded-md bg-white object-contain p-0.5 border border-sky-800/50"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#0B2245] text-[#00D4FF]">
              <UserCircle2 className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-100 truncate group-hover:text-[#00D4FF] transition-colors">
              {driverProfile.fullName || 'Mon profil chauffeur'}
            </div>
            <div className="text-xs text-slate-400 truncate mt-0.5">
              {driverProfile.companyName || 'Logo, QR code & signature'}
            </div>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#020814]/80 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] z-10 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Mobile bottom thumb bar (compact height <= 60px) */}
      <nav
        aria-label="Navigation rapide mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-[60px] bg-[#040E21]/95 backdrop-blur-md border-t border-sky-900/50 grid grid-cols-5"
      >
        {[
          {
            id: 'dashboard' as AppRoute,
            label: overdueCount > 0 ? `Accueil (${overdueCount})` : 'Accueil',
            icon: Home,
            urgent: overdueCount > 0,
          },
          { id: 'prospects' as AppRoute, label: 'Prospects', icon: Building2 },
          { id: 'nearby' as AppRoute, label: 'Autour', icon: MapPin },
          { id: 'generator' as AppRoute, label: 'Messages', icon: MessageSquareText },
          { id: 'data' as AppRoute, label: 'Profil', icon: UserCircle2 },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeNavRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                isActive ? 'text-[#00D4FF]' : item.urgent ? 'text-rose-400' : 'text-slate-400'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
