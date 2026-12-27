import { Prospect, SectorId } from '../types/prospect';

export interface ParsedSignature {
  companyName: string;
  contactName: string;
  contactRole: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  city: string;
  suggestedSector: SectorId | null;
  detectedLabels: string[];
}

export interface DuplicateMatch {
  prospect: Prospect;
  reasons: string[];
  strength: 'exact' | 'possible';
}

const GENERIC_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.fr',
  'yahoo.com',
  'outlook.fr',
  'outlook.com',
  'hotmail.fr',
  'hotmail.com',
  'live.fr',
  'live.com',
  'orange.fr',
  'wanadoo.fr',
  'free.fr',
  'sfr.fr',
  'laposte.net',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'bbox.fr',
  'numericable.fr',
  'aol.com',
]);

const IGNORED_WEB_DOMAINS = new Set([
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'openstreetmap.org',
  'google.com',
  'google.fr',
  'pagesjaunes.fr',
  'tripadvisor.fr',
  'tripadvisor.com',
  'booking.com',
  'youtu.be',
  'youtube.com',
  'wa.me',
]);

const GREETING_NOISE_RE =
  /^(bonjour|bonsoir|merci|cordialement|bien\s+cordialement|bien\s+à\s+vous|sincères\s+salutations|salutations|belle\s+journée|bonne\s+journée|bonne\s+soirée|à\s+bientôt|à\s+très\s+bientôt|cdlt|best\s+regards|regards|kind\s+regards|sent\s+from|envoyé\s+depuis|confidentialité|ce\s+message|avertissement|disclaimer|pensez\s+à\s+l'environnement|merci\s+d'imprimer)/i;

const ROLE_KEYWORDS_RE =
  /\b(directeur|directrice|dirigeant|dirigeante|président|présidente|gérant|gérante|fondateur|fondatrice|responsable|chef\s+concierge|concierge|assistant|assistante|office\s+manager|secrétaire|maître\s+d['’]hôtel|réceptionniste|réception|commercial|commerciale|chargé|chargée|coordinateur|coordinatrice|organisateur|organisatrice|manager|head\s+of|ceo|coo|cfo|founder|managing\s+partner|associé|associée|docteur|médecin|praticien|praticienne|dr\.|pr\.|communication|marketing|relations\s+publiques|achats|services\s+généraux|booking)\b/i;

const COMPANY_KEYWORDS_RE =
  /\b(h[oô]tel|palace|auberge|r[eé]sidence|suites|resort|conciergerie|restaurant|brasserie|bistrot|gastronomie|table|agence|events|event|[eé]v[eé]nementiel|voyages|travel|tours|s[eé]minaire|congr[eè]s|groupe|cabinet|clinique|h[oô]pital|centre\s+m[eé]dical|institut|maison|ch[aâ]teau|domaine|spa|sarl|sas|sasu|eurl|sa\b|snc|sci)\b/i;

const STREET_RE =
  /\b(rue|avenue|av\.|boulevard|bd\.?|place|quai|all[eé]e|impasse|cours|route|chemin|passage|square|parvis|esplanade|faubourg)\b/i;

const FRENCH_CITY_POSTAL_RE = /\b(\d{5})\s+([A-ZÀ-Ÿa-zà-ÿ][A-Za-zÀ-ÿ'’\-\s]{1,36})/;

function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeTextForCompare(str: string): string {
  return stripAccents(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizePhoneDigits(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0033') && digits.length >= 13) {
    return `0${digits.slice(4)}`;
  }
  if (digits.startsWith('33') && digits.length === 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

function extractDomain(raw: string): string {
  const trimmed = (raw || '').trim().toLowerCase();
  if (!trimmed) return '';
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const host = new URL(withScheme).hostname.replace(/^www\./, '');
    if (!host || !host.includes('.') || IGNORED_WEB_DOMAINS.has(host)) return '';
    return host;
  } catch {
    return '';
  }
}

function guessSectorFromText(text: string): SectorId | null {
  const norm = normalizeTextForCompare(text);
  if (/\b(conciergerie|concierge|clef d or|clefs d or)\b/.test(norm)) return 'conciergeries';
  if (/\b(hotel|palace|resort|auberge|hostellerie|suites|hebergement|reception)\b/.test(norm)) return 'hotels';
  if (/\b(restaurant|brasserie|bistrot|maitre d hotel|chef cuisinier|gastronomique|table)\b/.test(norm)) return 'restaurants';
  if (/\b(agence de voyages|voyages|tour operator|travel|bilt|billetterie)\b/.test(norm)) return 'agences_voyages';
  if (/\b(seminaire|congres|colloque|convention|centre de congres)\b/.test(norm)) return 'seminaires';
  if (/\b(evenementiel|event|events|gala|production|agence comm|soiree)\b/.test(norm)) return 'evenementiel';
  if (/\b(clinique|hopital|medical|sante|docteur|praticien|cabinet dentaire|medecin|chirurgien)\b/.test(norm)) return 'sante';
  if (/\b(direction|siege|corporate|office manager|services generaux|consulting|avocat|notaire|banque|finance|assurance|groupe|sas|sarl)\b/.test(norm)) return 'entreprises';
  return null;
}

function humanizeDomain(domain: string): string {
  const main = domain.split('.')[0] || '';
  if (!main) return '';
  return main
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function parseEmailSignature(rawText: string): ParsedSignature {
  const empty: ParsedSignature = {
    companyName: '',
    contactName: '',
    contactRole: '',
    phone: '',
    email: '',
    website: '',
    address: '',
    city: '',
    suggestedSector: null,
    detectedLabels: [],
  };

  const cleaned = (rawText || '').trim();
  if (!cleaned) return empty;

  const lines = cleaned
    .split(/\r?\n/)
    .map((line) => line.replace(/^[>\s|*•\-–—]+/, '').replace(/[\s|*•]+$/, '').trim())
    .filter((line) => line.length > 0 && line.length < 180);

  // 1. Email
  const emailMatch = cleaned.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const email = emailMatch ? emailMatch[0].toLowerCase() : '';
  const emailDomain = email ? email.split('@')[1] || '' : '';

  // 2. Phone(s): prefer mobile (06/07/+33 6/+33 7) or direct phone over fax
  const phoneCandidates: { value: string; score: number }[] = [];
  for (const line of lines) {
    if (/\bfax\b|\bt[eé]l[eé]copie\b/i.test(line)) continue;
    const matches = line.match(/(?:\+33|0033|0)[\s.\-()]*[1-9](?:[\s.\-()]*\d){8}/g);
    if (!matches) continue;
    for (const raw of matches) {
      const normalized = normalizePhoneDigits(raw);
      if (normalized.length !== 10) continue;
      let score = 1;
      if (/^0[67]/.test(normalized)) score += 3;
      if (/mobile|portable|gsm|port\.|direct|ligne directe|whatsapp/i.test(line)) score += 2;
      if (/t[eé]l/i.test(line)) score += 1;
      // Pretty format XX XX XX XX XX
      const pretty = normalized.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
      phoneCandidates.push({ value: pretty, score });
    }
  }
  phoneCandidates.sort((a, b) => b.score - a.score);
  const phone = phoneCandidates[0]?.value || '';

  // 3. Website
  let website = '';
  const urlMatches = cleaned.match(/(?:https?:\/\/|www\.)[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/[^\s<>)"']*)?/gi) || [];
  for (const u of urlMatches) {
    const cleanUrl = u.replace(/[.,;)]+$/, '');
    const dom = extractDomain(cleanUrl);
    if (dom) {
      website = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
      break;
    }
  }
  if (!website && emailDomain && !GENERIC_EMAIL_DOMAINS.has(emailDomain) && !IGNORED_WEB_DOMAINS.has(emailDomain)) {
    website = `https://www.${emailDomain.replace(/^www\./, '')}`;
  }

  // 4. Address & City
  let city = '';
  let address = '';
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.includes('@') || /https?:\/\/|www\./i.test(line)) continue;
    const postalMatch = line.match(FRENCH_CITY_POSTAL_RE);
    if (postalMatch) {
      const rawCityPart = postalMatch[2]
        .split(/[|,;•\/]|t[eé]l|mob|fax|france/i)[0]
        .trim();
      city = rawCityPart;
      if (STREET_RE.test(line)) {
        address = line.split(/[|•]/)[0].trim();
      } else if (i > 0 && STREET_RE.test(lines[i - 1])) {
        address = `${lines[i - 1].split(/[|•]/)[0].trim()}, ${postalMatch[1]} ${rawCityPart}`;
      } else {
        address = `${postalMatch[1]} ${rawCityPart}`;
      }
      break;
    }
  }
  if (!address) {
    const streetLine = lines.find((l) => STREET_RE.test(l) && !l.includes('@') && !GREETING_NOISE_RE.test(l));
    if (streetLine) address = streetLine.split(/[|•]/)[0].trim();
  }

  // 5. Role, Contact Name, Company Name
  let contactRole = '';
  let contactName = '';
  let companyName = '';

  const usefulLines = lines.filter((line) => {
    if (GREETING_NOISE_RE.test(line)) return false;
    if (line.includes('@') && line.split(/\s+/).length <= 3) return false;
    if (/^(?:https?:\/\/|www\.)/i.test(line)) return false;
    if (/^(t[eé]l|mob|port|fax|mail|email|e-mail|web|site|adresse|siret|siren|rcs|tva)\b/i.test(line)) return false;
    if (FRENCH_CITY_POSTAL_RE.test(line) || STREET_RE.test(line)) return false;
    const digitsCount = (line.match(/\d/g) || []).length;
    if (digitsCount >= 8) return false;
    return true;
  });

  // Handle "Name | Role | Company" or "Name - Role" inline lines first
  const splitParts: string[] = [];
  for (const line of usefulLines) {
    if (line.includes(' | ')) {
      line.split(' | ').map((p) => p.trim()).filter(Boolean).forEach((p) => splitParts.push(p));
    } else if (/^.{3,40}\s+[–—-]\s+.{3,60}$/.test(line)) {
      const [left, right] = line.split(/\s+[–—-]\s+/).map((p) => p.trim());
      splitParts.push(left, right);
    } else {
      splitParts.push(line);
    }
  }

  const remainingForName: string[] = [];
  for (const part of splitParts) {
    const cleanPart = part.replace(/[|,;]+$/, '').trim();
    if (!cleanPart || cleanPart.length < 2) continue;
    if (GREETING_NOISE_RE.test(cleanPart)) continue;
    if (cleanPart.includes('@') || /https?:\/\/|www\./i.test(cleanPart)) continue;

    if (!contactRole && ROLE_KEYWORDS_RE.test(cleanPart) && cleanPart.length <= 70) {
      contactRole = cleanPart;
      continue;
    }
    if (!companyName && COMPANY_KEYWORDS_RE.test(cleanPart) && cleanPart.length <= 75) {
      companyName = cleanPart;
      continue;
    }
    remainingForName.push(cleanPart);
  }

  // Pick a clean person name (2 to 4 words, letters/hyphens/apostrophes, no weird symbols)
  for (const cand of remainingForName) {
    const words = cand.split(/\s+/);
    if (
      words.length >= 2 &&
      words.length <= 4 &&
      cand.length <= 48 &&
      /^[A-ZÀ-Ÿa-zà-ÿ'’\-.]+(\s+[A-ZÀ-Ÿa-zà-ÿ'’\-.]+){1,3}$/.test(cand) &&
      !COMPANY_KEYWORDS_RE.test(cand)
    ) {
      contactName = cand
        .replace(/^(M\.|Mme|Mlle|Dr|Pr)\s+/i, (m) => `${m.trim()} `)
        .trim();
      break;
    }
  }

  // Fallback company name from remaining lines or corporate email domain
  if (!companyName) {
    const leftover = remainingForName.find((cand) => cand !== contactName && cand.length >= 3 && cand.length <= 65);
    if (leftover) {
      companyName = leftover;
    } else if (emailDomain && !GENERIC_EMAIL_DOMAINS.has(emailDomain)) {
      companyName = humanizeDomain(emailDomain);
    }
  }

  const suggestedSector = guessSectorFromText(
    [companyName, contactRole, website, cleaned.slice(0, 400)].filter(Boolean).join(' '),
  );

  const detectedLabels: string[] = [];
  if (companyName) detectedLabels.push('Société');
  if (contactName) detectedLabels.push('Contact');
  if (contactRole) detectedLabels.push('Poste');
  if (phone) detectedLabels.push('Téléphone');
  if (email) detectedLabels.push('Email');
  if (website) detectedLabels.push('Site web');
  if (city) detectedLabels.push('Ville');
  if (address && address !== city) detectedLabels.push('Adresse');

  return {
    companyName,
    contactName,
    contactRole,
    phone,
    email,
    website,
    address,
    city,
    suggestedSector,
    detectedLabels,
  };
}

export function findDuplicateProspects(
  candidate: {
    companyName?: string;
    phone?: string;
    email?: string;
    website?: string;
  },
  existingProspects: Prospect[],
  excludeId?: string,
): DuplicateMatch[] {
  const candName = normalizeTextForCompare(candidate.companyName || '');
  const candCoreName = candName
    .replace(/\b(hotel|palace|restaurant|brasserie|conciergerie|agence|groupe|sarl|sas|sasu|eurl|sa|le|la|les|de|des|du|d)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const candPhone = normalizePhoneDigits(candidate.phone || '');
  const candEmail = (candidate.email || '').trim().toLowerCase();
  const candDomain = extractDomain(candidate.website || '');

  const matches: DuplicateMatch[] = [];

  for (const p of existingProspects) {
    if (excludeId && p.id === excludeId) continue;

    const reasons: string[] = [];
    let exact = false;

    const pEmail = (p.email || '').trim().toLowerCase();
    if (candEmail && pEmail && candEmail === pEmail) {
      reasons.push('Même email');
      exact = true;
    }

    const pPhone = normalizePhoneDigits(p.phone || '');
    if (candPhone && pPhone && candPhone.length >= 9 && candPhone === pPhone) {
      reasons.push('Même téléphone');
      exact = true;
    }

    const pName = normalizeTextForCompare(p.companyName || '');
    const pCoreName = pName
      .replace(/\b(hotel|palace|restaurant|brasserie|conciergerie|agence|groupe|sarl|sas|sasu|eurl|sa|le|la|les|de|des|du|d)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (candName && pName) {
      if (candName === pName) {
        reasons.push('Même nom');
        exact = true;
      } else if (
        candCoreName.length >= 5 &&
        pCoreName.length >= 5 &&
        (candCoreName === pCoreName ||
          candCoreName.includes(pCoreName) ||
          pCoreName.includes(candCoreName))
      ) {
        reasons.push('Nom très proche');
      }
    }

    const pDomain = extractDomain(p.website || '');
    if (candDomain && pDomain && candDomain === pDomain) {
      reasons.push('Même site web');
    }

    if (reasons.length > 0) {
      matches.push({
        prospect: p,
        reasons,
        strength: exact ? 'exact' : 'possible',
      });
    }
  }

  return matches.sort((a, b) => {
    if (a.strength !== b.strength) return a.strength === 'exact' ? -1 : 1;
    return b.reasons.length - a.reasons.length;
  });
}
