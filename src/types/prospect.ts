export type SectorId =
  | 'hotels'
  | 'entreprises'
  | 'evenementiel'
  | 'conciergeries'
  | 'restaurants'
  | 'agences_voyages'
  | 'seminaires'
  | 'sante';

export type ProspectStatus =
  | 'a_contacter'
  | 'contacte'
  | 'relance'
  | 'client'
  | 'perdu'
  | 'archive';

export type ContactChannel =
  | 'email'
  | 'telephone'
  | 'whatsapp'
  | 'linkedin'
  | 'visite';

export type PriorityLevel = 'haute' | 'moyenne' | 'standard';

export type InteractionOutcome =
  | 'positif'
  | 'en_attente'
  | 'sans_reponse'
  | 'a_rappeler'
  | 'refuse';

export type MessageServiceId =
  | 'transferts_aeroport_gare'
  | 'mise_a_disposition'
  | 'partenariat_regulier'
  | 'transport_vip_direction'
  | 'evenements_seminaires'
  | 'retour_restaurant_soiree'
  | 'transport_medical_adapte';

export type MessageToneId =
  | 'formel'
  | 'chaleureux'
  | 'direct'
  | 'prestige';

export type MessageStageId =
  | 'premier_contact'
  | 'relance'
  | 'suite_echange'
  | 'proposition_partenariat';

export interface HistoryEntry {
  id: string;
  date: string; // ISO string
  type: 'action' | 'note' | 'statut' | 'relance_terminee';
  direction?: 'sortant' | 'entrant';
  channel?: ContactChannel;
  outcome?: InteractionOutcome;
  subject?: string;
  fullBody?: string;
  summary: string;
  details?: string;
  replyToId?: string;
  autoActions?: string[];
}

export interface FollowUpItem {
  id: string;
  date: string; // YYYY-MM-DD
  note: string;
  channel: ContactChannel;
  done: boolean;
  completedAt?: string;
}

export interface Prospect {
  id: string;
  companyName: string;
  sector: SectorId;
  city: string;
  address: string;
  contactName: string;
  contactRole: string;
  phone: string;
  email: string;
  website: string;
  preferredChannel: ContactChannel;
  status: ProspectStatus;
  lostReason?: string;
  priority: PriorityLevel;
  estimatedMonthlyRevenue: number; // euros
  legalSource: string; // e.g., Site officiel, Annuaire professionnel, Recommandation
  verifiedDate: string; // YYYY-MM-DD
  gdprOptOut: boolean; // true if prospect asked not to be contacted again
  gdprNote: string;
  notes: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  history: HistoryEntry[];
  followUps: FollowUpItem[];
}

export interface DriverProfile {
  fullName: string;
  companyName: string;
  phone: string;
  email: string;
  cityZone: string;
  vehicleLabel: string;
  keyAdvantage: string;
  siret: string;
  website?: string;
  websiteCtaLabel?: string;
  logoDataUrl?: string;
  qrCodeDataUrl?: string;
  qrCodeLabel?: string;
  showHeaderBranding?: boolean;
}

export interface CustomTemplate {
  id: string;
  title: string;
  sector: SectorId | 'tous';
  channel: ContactChannel;
  subject: string;
  body: string;
  createdAt: string;
}

export interface AppDataBackup {
  version: number;
  exportedAt: string;
  prospects: Prospect[];
  driverProfile: DriverProfile;
  customTemplates: CustomTemplate[];
}

export type AppRoute =
  | 'dashboard'
  | 'prospects'
  | 'nearby'
  | 'add-prospect'
  | 'edit-prospect'
  | 'prospect-detail'
  | 'generator'
  | 'followups'
  | 'stats'
  | 'data';

export interface SectorMeta {
  id: SectorId;
  label: string;
  shortLabel: string;
  defaultService: MessageServiceId;
  tip: string;
}

export const SECTORS: SectorMeta[] = [
  {
    id: 'hotels',
    label: 'Hôtels et établissements touristiques',
    shortLabel: 'Hôtels & tourisme',
    defaultService: 'transferts_aeroport_gare',
    tip: 'Privilégiez le responsable réception, le chef concierge ou la direction hébergement pour les transferts aéroport/gare.',
  },
  {
    id: 'entreprises',
    label: 'Entreprises et sièges sociaux',
    shortLabel: 'Entreprises & sièges',
    defaultService: 'transport_vip_direction',
    tip: 'Ciblez les assistantes de direction, office managers et services généraux sensibles à la facturation mensuelle centralisée.',
  },
  {
    id: 'evenementiel',
    label: 'Agences événementielles',
    shortLabel: 'Événementiel',
    defaultService: 'evenements_seminaires',
    tip: 'Mettez en avant votre ponctualité, votre réseau de chauffeurs partenaires et votre réactivité sur les changements de dernière minute.',
  },
  {
    id: 'conciergeries',
    label: 'Conciergeries privées',
    shortLabel: 'Conciergeries',
    defaultService: 'mise_a_disposition',
    tip: 'Insistez sur la discrétion, la tenue irréprochable, le standing du véhicule et la disponibilité 24/7 sur appel rapide.',
  },
  {
    id: 'restaurants',
    label: 'Restaurants haut de gamme',
    shortLabel: 'Restaurants',
    defaultService: 'retour_restaurant_soiree',
    tip: 'Proposez une solution fiable de retour client en fin de service sans commission cachée et une carte discrète pour le maître d’hôtel.',
  },
  {
    id: 'agences_voyages',
    label: 'Agences de voyages',
    shortLabel: 'Agences de voyages',
    defaultService: 'partenariat_regulier',
    tip: 'Proposez des forfaits nets clairs, un accueil pancarte nominatif et un suivi temps réel des vols et trains.',
  },
  {
    id: 'seminaires',
    label: 'Organisateurs de séminaires',
    shortLabel: 'Séminaires & congrès',
    defaultService: 'evenements_seminaires',
    tip: 'Valorisez la coordination des navettes entre gares, hôtels et lieux de réception avec un interlocuteur unique.',
  },
  {
    id: 'sante',
    label: 'Professionnels de santé',
    shortLabel: 'Santé (besoins VTC)',
    defaultService: 'transport_medical_adapte',
    tip: 'Positionnez-vous exclusivement sur les besoins adaptés au VTC (praticiens, conférences, accompagnement confort non conventionné).',
  },
];

export const SECTOR_MAP: Record<SectorId, SectorMeta> = SECTORS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SectorId, SectorMeta>,
);

export const STATUS_META: Record<
  ProspectStatus,
  { label: string; shortLabel: string; textColor: string; dotColor: string; barColor: string }
> = {
  a_contacter: {
    label: 'À contacter',
    shortLabel: 'À contacter',
    textColor: 'text-slate-300',
    dotColor: 'bg-slate-400',
    barColor: '#64748B',
  },
  contacte: {
    label: 'Contacté',
    shortLabel: 'Contacté',
    textColor: 'text-sky-300',
    dotColor: 'bg-sky-400',
    barColor: '#0EA5E9',
  },
  relance: {
    label: 'En relance',
    shortLabel: 'Relance',
    textColor: 'text-cyan-300',
    dotColor: 'bg-[#00D4FF]',
    barColor: '#00D4FF',
  },
  client: {
    label: 'Client signé',
    shortLabel: 'Client',
    textColor: 'text-lime-300',
    dotColor: 'bg-emerald-400',
    barColor: '#22C55E',
  },
  perdu: {
    label: 'Client perdu',
    shortLabel: 'Perdu',
    textColor: 'text-rose-300',
    dotColor: 'bg-rose-500',
    barColor: '#F43F5E',
  },
  archive: {
    label: 'Archivé',
    shortLabel: 'Archivé',
    textColor: 'text-slate-500',
    dotColor: 'bg-slate-600',
    barColor: '#334155',
  },
};

export const LOST_REASONS = [
  'Tarif / budget',
  'Déjà un prestataire attitré',
  'Sans réponse après relances',
  'Arrêt du besoin / saisonnalité',
  'Disponibilité / zone géographique',
  'Autre motif',
];

export const CHANNEL_LABELS: Record<ContactChannel, string> = {
  email: 'Email',
  telephone: 'Téléphone',
  whatsapp: 'WhatsApp / SMS',
  linkedin: 'LinkedIn',
  visite: 'Visite sur place',
};

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  haute: 'Haute',
  moyenne: 'Moyenne',
  standard: 'Standard',
};

export const OUTCOME_META: Record<
  InteractionOutcome,
  { label: string; textColor: string }
> = {
  positif: { label: 'Positif / Intéressé', textColor: 'text-lime-300' },
  en_attente: { label: 'En attente de retour', textColor: 'text-cyan-300' },
  sans_reponse: { label: 'Sans réponse', textColor: 'text-slate-400' },
  a_rappeler: { label: 'À rappeler', textColor: 'text-amber-300' },
  refuse: { label: 'Refus / Opposition', textColor: 'text-rose-400' },
};

export const MESSAGE_SERVICES: { id: MessageServiceId; label: string; shortDesc: string }[] = [
  {
    id: 'transferts_aeroport_gare',
    label: 'Transferts aéroport et gare',
    shortDesc: 'Suivi de vol/train, accueil pancarte nominatif, tarifs forfaitaires clairs.',
  },
  {
    id: 'partenariat_regulier',
    label: 'Partenariat régulier & facturation mensuelle',
    shortDesc: 'Compte professionnel dédié, tarification négociée et facture récapitulative.',
  },
  {
    id: 'mise_a_disposition',
    label: 'Mise à disposition horaire ou journée',
    shortDesc: 'Chauffeur dédié à l’attente pour visites, rendez-vous ou déplacements VIP.',
  },
  {
    id: 'transport_vip_direction',
    label: 'Transport direction & invités VIP',
    shortDesc: 'Discrétion absolue, confort premium et ponctualité irréprochable.',
  },
  {
    id: 'evenements_seminaires',
    label: 'Événements, congrès et séminaires',
    shortDesc: 'Coordination de transferts multi-trajets avec interlocuteur unique.',
  },
  {
    id: 'retour_restaurant_soiree',
    label: 'Retour clientèle restaurant et soirée',
    shortDesc: 'Solution rapide et élégante pour raccompagner vos convives en fin de service.',
  },
  {
    id: 'transport_medical_adapte',
    label: 'Déplacements professionnels santé adaptés VTC',
    shortDesc: 'Transports confort non conventionnés pour praticiens, séminaires ou accompagnement.',
  },
];

export const MESSAGE_TONES: { id: MessageToneId; label: string }[] = [
  { id: 'formel', label: 'Formel & institutionnel' },
  { id: 'chaleureux', label: 'Chaleureux & partenaire' },
  { id: 'direct', label: 'Direct & concis' },
  { id: 'prestige', label: 'Haut de gamme / Conciergerie' },
];

export const MESSAGE_STAGES: { id: MessageStageId; label: string }[] = [
  { id: 'premier_contact', label: 'Premier contact' },
  { id: 'relance', label: 'Relance courtoise' },
  { id: 'suite_echange', label: 'Suite à un échange' },
  { id: 'proposition_partenariat', label: 'Proposition de partenariat' },
];

export const LEGAL_SOURCES = [
  'Site officiel de l’établissement',
  'Annuaire professionnel public',
  'Recommandation directe',
  'Chambre de commerce / Syndicat',
  'Visite terrain / Carte de visite',
  'LinkedIn (profil professionnel public)',
  'Salon / Événement B2B',
];
