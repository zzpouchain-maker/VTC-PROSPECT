import { InteractionOutcome, ProspectStatus } from '../types/prospect';
import { addDaysISO, toLocalDateISO } from './storage';

export interface ReplyAnalysis {
  outcome: InteractionOutcome;
  suggestedStatus?: ProspectStatus;
  suggestOptOut: boolean;
  closePendingFollowUps: boolean;
  suggestedFollowUpDate: string;
  suggestedFollowUpNote: string;
  summaryLabel: string;
  confidence: 'haute' | 'moyenne' | 'faible';
  highlights: string[];
}

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function parseFrenchReturnDate(normalized: string): string | null {
  const now = new Date();
  const explicitMatch = normalized.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if (explicitMatch) {
    const day = Number(explicitMatch[1]);
    const month = Number(explicitMatch[2]);
    let year = explicitMatch[3] ? Number(explicitMatch[3]) : now.getFullYear();
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const candidate = new Date(year, month - 1, day, 12, 0, 0);
      if (candidate.getTime() < now.getTime() - 86_400_000 && !explicitMatch[3]) {
        candidate.setFullYear(year + 1);
      }
      if (!Number.isNaN(candidate.getTime())) {
        return toLocalDateISO(candidate);
      }
    }
  }

  const inDaysMatch = normalized.match(/dans\s+(\d{1,2})\s*jours?/);
  if (inDaysMatch) {
    const days = Math.min(Math.max(Number(inDaysMatch[1]), 1), 60);
    return addDaysISO(undefined, days);
  }

  if (normalized.includes('demain')) return addDaysISO(undefined, 1);
  if (normalized.includes('semaine prochaine')) return addDaysISO(undefined, 7);
  if (normalized.includes('quinzaine') || normalized.includes('2 semaines') || normalized.includes('deux semaines')) {
    return addDaysISO(undefined, 14);
  }
  if (normalized.includes('mois prochain')) return addDaysISO(undefined, 30);

  return null;
}

export function analyzeProspectReply(rawText: string): ReplyAnalysis {
  const text = normalizeText(rawText);

  const optOutTerms = [
    'desinscri',
    'plus me contacter',
    'ne plus nous contacter',
    'ne pas relancer',
    'supprimer mes coordonnees',
    'supprimer nos coordonnees',
    'rgpd',
    'opposition',
    'retirez-moi',
    'retirer de votre liste',
    'stop prospection',
  ];
  const refusedTerms = [
    'pas interesse',
    'non interesse',
    'aucun besoin',
    'pas de besoin',
    'deja un prestataire',
    'deja notre prestataire',
    'deja un chauffeur',
    'ne faisons pas appel',
    'non merci',
    'sans suite',
    'ne donnons pas suite',
  ];
  const signedTerms = [
    'on valide',
    'nous validons',
    'c\'est bon pour nous',
    'partant pour collaborer',
    'accord de partenariat',
    'envoyer le contrat',
    'ouvrir un compte',
    'premiere reservation',
    'pouvez-vous assurer',
  ];
  const positiveTerms = [
    'interesse',
    'avec plaisir',
    'vos tarifs',
    'grille tarifaire',
    'tarif',
    'devis',
    'plaquette',
    'rendez-vous',
    'rdv',
    'rencontrer',
    'echanger',
    'en savoir plus',
    'partenariat',
    'disponibilite',
    'facturation',
    'envoyer votre',
    'reviens vers vous',
    'contactez-moi',
    'n\'hesitez pas a m\'appeler',
  ];
  const callbackTerms = [
    'conges',
    'en vacances',
    'absent',
    'absence',
    'deplacement',
    'rappeler',
    'rappelez',
    'plus tard',
    'indisponible',
    'hors du bureau',
    'message automatique',
    'reponse automatique',
    'semaine prochaine',
    'mois prochain',
  ];

  const matchedOptOut = optOutTerms.some((t) => text.includes(t));
  const matchedRefusal = refusedTerms.some((t) => text.includes(t));
  const matchedSigned = signedTerms.some((t) => text.includes(t));
  const matchedPositive = positiveTerms.some((t) => text.includes(t));
  const matchedCallback = callbackTerms.some((t) => text.includes(t));
  const parsedDate = parseFrenchReturnDate(text);

  if (matchedOptOut) {
    return {
      outcome: 'refuse',
      suggestedStatus: 'archive',
      suggestOptOut: true,
      closePendingFollowUps: true,
      suggestedFollowUpDate: '',
      suggestedFollowUpNote: '',
      summaryLabel: 'Demande d’opposition / désinscription détectée',
      confidence: 'haute',
      highlights: ['Opposition RGPD activée', 'Prospect archivé', 'Relances closes'],
    };
  }

  if (matchedRefusal && !matchedPositive) {
    return {
      outcome: 'refuse',
      suggestedStatus: 'perdu',
      suggestOptOut: false,
      closePendingFollowUps: true,
      suggestedFollowUpDate: '',
      suggestedFollowUpNote: '',
      summaryLabel: 'Refus poli détecté',
      confidence: 'haute',
      highlights: ['Résultat : Refus', 'Statut : Client perdu', 'Relances closes'],
    };
  }

  if (matchedSigned) {
    return {
      outcome: 'positif',
      suggestedStatus: 'client',
      suggestOptOut: false,
      closePendingFollowUps: true,
      suggestedFollowUpDate: addDaysISO(undefined, 7),
      suggestedFollowUpNote: 'Point de suivi démarrage client (1re semaine)',
      summaryLabel: 'Accord / validation commerciale détecté',
      confidence: 'haute',
      highlights: ['Passage en Client signé', 'Suivi J+7 proposé'],
    };
  }

  if (matchedPositive) {
    const followDate = parsedDate || addDaysISO(undefined, 2);
    return {
      outcome: 'positif',
      suggestedStatus: 'relance',
      suggestOptOut: false,
      closePendingFollowUps: true,
      suggestedFollowUpDate: followDate,
      suggestedFollowUpNote: 'Donner suite à la réponse intéressée (tarifs / créneau)',
      summaryLabel: 'Intérêt / demande de suivi détecté',
      confidence: 'haute',
      highlights: [
        'Résultat : Positif',
        'Statut : En relance',
        parsedDate ? 'Date détectée automatiquement' : 'Rappel auto J+2',
      ],
    };
  }

  if (matchedCallback || parsedDate) {
    const followDate = parsedDate || addDaysISO(undefined, 7);
    return {
      outcome: 'a_rappeler',
      suggestedStatus: 'relance',
      suggestOptOut: false,
      closePendingFollowUps: true,
      suggestedFollowUpDate: followDate,
      suggestedFollowUpNote: 'Reprendre contact suite au message de report / absence',
      summaryLabel: 'Absence ou demande de rappel détectée',
      confidence: 'moyenne',
      highlights: [
        'Résultat : À rappeler',
        parsedDate ? 'Date de retour détectée' : 'Rappel auto J+7',
      ],
    };
  }

  return {
    outcome: 'en_attente',
    suggestedStatus: undefined,
    suggestOptOut: false,
    closePendingFollowUps: false,
    suggestedFollowUpDate: addDaysISO(undefined, 5),
    suggestedFollowUpNote: 'Relance courtoise suite au dernier échange',
    summaryLabel: 'Réponse neutre — suivi standard proposé',
    confidence: 'faible',
    highlights: ['Rappel auto J+5'],
  };
}

export function formatDateTimeFR(dateStr?: string): string {
  if (!dateStr) return '—';
  const clean = dateStr.length === 10 ? `${dateStr}T12:00:00` : dateStr;
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return dateStr;
  const datePart = d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  if (dateStr.length === 10) return datePart;
  const timePart = d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} à ${timePart}`;
}

export function ensureReplySubject(original?: string): string {
  const clean = (original || '').trim();
  if (!clean) return 'Suite à notre échange';
  return /^re\s*:/i.test(clean) ? clean : `Re : ${clean}`;
}
