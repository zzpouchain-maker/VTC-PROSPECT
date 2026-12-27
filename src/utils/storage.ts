import {
  AppDataBackup,
  CHANNEL_LABELS,
  ContactChannel,
  CustomTemplate,
  DriverProfile,
  PriorityLevel,
  Prospect,
  ProspectStatus,
  SECTOR_MAP,
  SECTORS,
  SectorId,
  STATUS_META,
} from '../types/prospect';
import { buildSeedProspects, DEFAULT_DRIVER_PROFILE } from '../data/seedData';

const STORAGE_KEYS = {
  prospects: 'vtc_prospect_items_v1',
  driver: 'vtc_prospect_driver_v1',
  templates: 'vtc_prospect_templates_v1',
  seeded: 'vtc_prospect_seeded_v1',
};

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function loadProspects(): Prospect[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.prospects);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
    const alreadySeeded = localStorage.getItem(STORAGE_KEYS.seeded);
    if (!alreadySeeded) {
      const seeds = buildSeedProspects();
      localStorage.setItem(STORAGE_KEYS.prospects, JSON.stringify(seeds));
      localStorage.setItem(STORAGE_KEYS.seeded, '1');
      return seeds;
    }
    return [];
  } catch {
    return buildSeedProspects();
  }
}

export function saveProspects(prospects: Prospect[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.prospects, JSON.stringify(prospects));
    localStorage.setItem(STORAGE_KEYS.seeded, '1');
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadDriverProfile(): DriverProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.driver);
    if (raw) {
      return { ...DEFAULT_DRIVER_PROFILE, ...JSON.parse(raw) };
    }
  } catch {
    // Fallback to default
  }
  return DEFAULT_DRIVER_PROFILE;
}

export function saveDriverProfile(profile: DriverProfile): void {
  try {
    localStorage.setItem(STORAGE_KEYS.driver, JSON.stringify(profile));
  } catch {
    // Ignore
  }
}

export function loadCustomTemplates(): CustomTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.templates);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore
  }
  return [];
}

export function saveCustomTemplates(templates: CustomTemplate[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.templates, JSON.stringify(templates));
  } catch {
    // Ignore
  }
}

// Date helpers (local timezone YYYY-MM-DD)
export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseISO: string | undefined, days: number): string {
  const base = baseISO ? new Date(`${baseISO.slice(0, 10)}T12:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + days);
    return toLocalDateISO(fallback);
  }
  base.setDate(base.getDate() + days);
  return toLocalDateISO(base);
}

export function toLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysDifferenceFromToday(dateStr: string): number {
  const today = new Date(`${getTodayISO()}T12:00:00`);
  const target = new Date(`${dateStr.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(target.getTime())) return 999;
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatDateFR(dateStr?: string): string {
  if (!dateStr) return '—';
  const clean = dateStr.length === 10 ? `${dateStr}T12:00:00` : dateStr;
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateShortFR(dateStr?: string): string {
  if (!dateStr) return '—';
  const clean = dateStr.length === 10 ? `${dateStr}T12:00:00` : dateStr;
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
  });
}

export function formatCurrencyEUR(amount: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatRelativeDue(dateStr: string): { text: string; tone: 'overdue' | 'today' | 'soon' | 'future' } {
  const diff = daysDifferenceFromToday(dateStr);
  if (diff < 0) {
    const days = Math.abs(diff);
    return { text: `En retard (${days} j)`, tone: 'overdue' };
  }
  if (diff === 0) {
    return { text: 'Aujourd’hui', tone: 'today' };
  }
  if (diff === 1) {
    return { text: 'Demain', tone: 'soon' };
  }
  if (diff <= 7) {
    return { text: `Dans ${diff} j`, tone: 'soon' };
  }
  return { text: formatDateShortFR(dateStr), tone: 'future' };
}

export function getNextOpenFollowUp(prospect: Prospect) {
  const pending = prospect.followUps
    .filter((f) => !f.done)
    .sort((a, b) => a.date.localeCompare(b.date));
  return pending[0] || null;
}

// URL helpers
export function buildTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

export function buildWhatsAppHref(phone: string, text?: string): string {
  let digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 10) {
    digits = `33${digits.slice(1)}`;
  }
  const encoded = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${digits}${encoded}`;
}

export function buildMailtoHref(email: string, subject?: string, body?: string): string {
  if (!email) return '';
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  const query = params.toString().replace(/\+/g, '%20');
  return `mailto:${email}${query ? `?${query}` : ''}`;
}

// CSV Export (Excel FR friendly: UTF-8 BOM + semicolon delimiter)
function escapeCSV(val: string | number | boolean | undefined): string {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (str.includes(';') || str.includes('"') || str.includes(',')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportProspectsCSV(prospects: Prospect[], fileName?: string): void {
  const headers = [
    'Entreprise',
    'Secteur',
    'Statut',
    'Priorite',
    'Ville',
    'Adresse',
    'Contact',
    'Fonction',
    'Telephone',
    'Email',
    'Site web',
    'Canal prefere',
    'Potentiel mensuel EUR',
    'Prochaine relance',
    'Source legale',
    'Date verification',
    'Opposition RGPD',
    'Motif perte',
    'Notes',
  ];

  const rows = prospects.map((p) => {
    const nextF = getNextOpenFollowUp(p);
    return [
      escapeCSV(p.companyName),
      escapeCSV(SECTOR_MAP[p.sector]?.label || p.sector),
      escapeCSV(STATUS_META[p.status]?.label || p.status),
      escapeCSV(p.priority),
      escapeCSV(p.city),
      escapeCSV(p.address),
      escapeCSV(p.contactName),
      escapeCSV(p.contactRole),
      escapeCSV(p.phone),
      escapeCSV(p.email),
      escapeCSV(p.website),
      escapeCSV(CHANNEL_LABELS[p.preferredChannel] || p.preferredChannel),
      escapeCSV(p.estimatedMonthlyRevenue),
      escapeCSV(nextF ? `${nextF.date} - ${nextF.note}` : ''),
      escapeCSV(p.legalSource),
      escapeCSV(p.verifiedDate),
      escapeCSV(p.gdprOptOut ? 'Oui' : 'Non'),
      escapeCSV(p.lostReason || ''),
      escapeCSV(p.notes),
    ].join(';');
  });

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, fileName || `vtc-prospect-export-${getTodayISO()}.csv`);
}

export function exportBackupJSON(
  prospects: Prospect[],
  driverProfile: DriverProfile,
  customTemplates: CustomTemplate[],
): void {
  const payload: AppDataBackup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    prospects,
    driverProfile,
    customTemplates,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `vtc-prospect-sauvegarde-${getTodayISO()}.json`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Lightweight CSV import parser supporting ; or , delimiters
function splitCSVLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function matchSector(raw: string): SectorId {
  const low = raw.toLowerCase();
  if (low.includes('hotel') || low.includes('hôtel') || low.includes('touris')) return 'hotels';
  if (low.includes('evenement') || low.includes('événement')) return 'evenementiel';
  if (low.includes('concierg')) return 'conciergeries';
  if (low.includes('restaur')) return 'restaurants';
  if (low.includes('voyag')) return 'agences_voyages';
  if (low.includes('seminair') || low.includes('séminair') || low.includes('congres')) return 'seminaires';
  if (low.includes('sant') || low.includes('medic') || low.includes('clinique')) return 'sante';
  const found = SECTORS.find((s) => s.id === low);
  return found ? found.id : 'entreprises';
}

function matchStatus(raw: string): ProspectStatus {
  const low = raw.toLowerCase();
  if (low.includes('perdu') || low.includes('lost') || low.includes('refus')) return 'perdu';
  if (low.includes('client') || low.includes('sign')) return 'client';
  if (low.includes('relanc')) return 'relance';
  if (low.includes('contacté') || low.includes('contacte')) return 'contacte';
  if (low.includes('archiv')) return 'archive';
  return 'a_contacter';
}

function matchChannel(raw: string): ContactChannel {
  const low = raw.toLowerCase();
  if (low.includes('tel') || low.includes('tél')) return 'telephone';
  if (low.includes('whats') || low.includes('sms')) return 'whatsapp';
  if (low.includes('link')) return 'linkedin';
  if (low.includes('visit') || low.includes('terrain')) return 'visite';
  return 'email';
}

function matchPriority(raw: string): PriorityLevel {
  const low = raw.toLowerCase();
  if (low.includes('haut')) return 'haute';
  if (low.includes('stand') || low.includes('bass')) return 'standard';
  return 'moyenne';
}

export function parseImportedCSV(content: string): Prospect[] {
  const cleaned = content.replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const delimiter = headerLine.split(';').length >= headerLine.split(',').length ? ';' : ',';
  const headers = splitCSVLine(headerLine, delimiter).map((h) => h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));

  const findIndex = (keywords: string[]) =>
    headers.findIndex((h) => keywords.some((kw) => h.includes(kw)));

  const idxCompany = findIndex(['entreprise', 'societe', 'nom', 'etablissement', 'company']);
  const idxSector = findIndex(['secteur', 'categorie', 'type']);
  const idxStatus = findIndex(['statut', 'status', 'etape']);
  const idxPriority = findIndex(['priorit']);
  const idxCity = findIndex(['ville', 'city']);
  const idxAddress = findIndex(['adresse', 'address']);
  const idxContact = findIndex(['contact', 'interlocuteur']);
  const idxRole = findIndex(['fonction', 'poste', 'role']);
  const idxPhone = findIndex(['tel', 'phone', 'mobile']);
  const idxEmail = findIndex(['email', 'mail', 'courriel']);
  const idxWeb = findIndex(['site', 'web', 'url']);
  const idxChannel = findIndex(['canal']);
  const idxRevenue = findIndex(['potentiel', 'revenu', 'ca', 'budget', 'eur']);
  const idxSource = findIndex(['source']);
  const idxVerified = findIndex(['verif']);
  const idxLostReason = findIndex(['motif', 'raison']);
  const idxNotes = findIndex(['note', 'comment']);

  const nowISO = new Date().toISOString();
  const imported: Prospect[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCSVLine(lines[i], delimiter);
    const companyName = (idxCompany >= 0 ? cols[idxCompany] : cols[0])?.trim();
    if (!companyName) continue;

    const revRaw = idxRevenue >= 0 ? cols[idxRevenue] : '';
    const revNum = Number(String(revRaw || '0').replace(/[^\d.,]/g, '').replace(',', '.')) || 0;

    imported.push({
      id: createId('imp'),
      companyName,
      sector: matchSector(idxSector >= 0 ? cols[idxSector] || '' : ''),
      status: matchStatus(idxStatus >= 0 ? cols[idxStatus] || '' : ''),
      lostReason: (idxLostReason >= 0 ? cols[idxLostReason] : '') || undefined,
      priority: matchPriority(idxPriority >= 0 ? cols[idxPriority] || '' : ''),
      city: (idxCity >= 0 ? cols[idxCity] : '') || '',
      address: (idxAddress >= 0 ? cols[idxAddress] : '') || '',
      contactName: (idxContact >= 0 ? cols[idxContact] : '') || '',
      contactRole: (idxRole >= 0 ? cols[idxRole] : '') || '',
      phone: (idxPhone >= 0 ? cols[idxPhone] : '') || '',
      email: (idxEmail >= 0 ? cols[idxEmail] : '') || '',
      website: (idxWeb >= 0 ? cols[idxWeb] : '') || '',
      preferredChannel: matchChannel(idxChannel >= 0 ? cols[idxChannel] || '' : ''),
      estimatedMonthlyRevenue: revNum,
      legalSource: (idxSource >= 0 ? cols[idxSource] : '') || 'Import CSV utilisateur',
      verifiedDate: (idxVerified >= 0 ? cols[idxVerified] : '') || getTodayISO(),
      gdprOptOut: false,
      gdprNote: 'Importé via fichier CSV par le chauffeur.',
      notes: (idxNotes >= 0 ? cols[idxNotes] : '') || '',
      createdAt: nowISO,
      updatedAt: nowISO,
      history: [
        {
          id: createId('h'),
          date: nowISO,
          type: 'note',
          summary: 'Prospect importé depuis un fichier CSV',
        },
      ],
      followUps: [],
    });
  }

  return imported;
}
