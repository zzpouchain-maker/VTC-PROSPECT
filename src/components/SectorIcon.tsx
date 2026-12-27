import {
  Archive,
  Award,
  Briefcase,
  Building2,
  CalendarClock,
  CircleDashed,
  Footprints,
  Hotel,
  KeyRound,
  Linkedin,
  Mail,
  MessageCircle,
  Phone,
  Plane,
  Presentation,
  RefreshCw,
  Send,
  Sparkles,
  Stethoscope,
  UserX,
  UtensilsCrossed,
} from 'lucide-react';
import { ContactChannel, ProspectStatus, SectorId } from '../types/prospect';

export const SECTOR_VISUAL_META: Record<
  SectorId,
  { icon: typeof Hotel; colorClass: string; surfaceClass: string; hex: string }
> = {
  hotels: {
    icon: Hotel,
    colorClass: 'text-[#00D4FF]',
    surfaceClass: 'bg-cyan-500/12 border-cyan-500/25',
    hex: '#00D4FF',
  },
  entreprises: {
    icon: Building2,
    colorClass: 'text-sky-300',
    surfaceClass: 'bg-sky-500/12 border-sky-500/25',
    hex: '#38BDF8',
  },
  evenementiel: {
    icon: Sparkles,
    colorClass: 'text-amber-300',
    surfaceClass: 'bg-amber-500/12 border-amber-500/25',
    hex: '#FBBF24',
  },
  conciergeries: {
    icon: KeyRound,
    colorClass: 'text-lime-300',
    surfaceClass: 'bg-lime-500/12 border-lime-500/25',
    hex: '#A3E635',
  },
  restaurants: {
    icon: UtensilsCrossed,
    colorClass: 'text-orange-300',
    surfaceClass: 'bg-orange-500/12 border-orange-500/25',
    hex: '#FB923C',
  },
  agences_voyages: {
    icon: Plane,
    colorClass: 'text-cyan-200',
    surfaceClass: 'bg-cyan-400/12 border-cyan-400/25',
    hex: '#22D3EE',
  },
  seminaires: {
    icon: Presentation,
    colorClass: 'text-indigo-300',
    surfaceClass: 'bg-indigo-500/12 border-indigo-400/25',
    hex: '#818CF8',
  },
  sante: {
    icon: Stethoscope,
    colorClass: 'text-emerald-300',
    surfaceClass: 'bg-emerald-500/12 border-emerald-500/25',
    hex: '#34D399',
  },
};

export function SectorIconBadge({
  sector,
  size = 'md',
}: {
  sector: SectorId;
  size?: 'sm' | 'md' | 'lg';
}) {
  const meta = SECTOR_VISUAL_META[sector] || {
    icon: Briefcase,
    colorClass: 'text-slate-300',
    surfaceClass: 'bg-slate-500/12 border-slate-500/25',
    hex: '#94A3B8',
  };
  const Icon = meta.icon;
  const dims =
    size === 'sm'
      ? 'h-7 w-7 rounded-md'
      : size === 'lg'
        ? 'h-11 w-11 rounded-xl'
        : 'h-9 w-9 rounded-lg';
  const iconDims =
    size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border ${dims} ${meta.surfaceClass} ${meta.colorClass}`}
      aria-hidden="true"
    >
      <Icon className={iconDims} />
    </span>
  );
}

export function ChannelIcon({
  channel,
  className = 'h-3.5 w-3.5',
}: {
  channel: ContactChannel;
  className?: string;
}) {
  switch (channel) {
    case 'email':
      return <Mail className={className} />;
    case 'telephone':
      return <Phone className={className} />;
    case 'whatsapp':
      return <MessageCircle className={className} />;
    case 'linkedin':
      return <Linkedin className={className} />;
    case 'visite':
      return <Footprints className={className} />;
    default:
      return <CalendarClock className={className} />;
  }
}

export function StatusIcon({
  status,
  className = 'h-3.5 w-3.5',
}: {
  status: ProspectStatus;
  className?: string;
}) {
  switch (status) {
    case 'a_contacter':
      return <CircleDashed className={className} />;
    case 'contacte':
      return <Send className={className} />;
    case 'relance':
      return <RefreshCw className={className} />;
    case 'client':
      return <Award className={className} />;
    case 'perdu':
      return <UserX className={className} />;
    case 'archive':
      return <Archive className={className} />;
  }
}
