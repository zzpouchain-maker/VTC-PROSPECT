import {
  ContactChannel,
  DriverProfile,
  MessageServiceId,
  MessageStageId,
  MessageToneId,
  Prospect,
  SectorId,
} from '../types/prospect';
import { normalizeWebsiteUrl } from '../utils/imageUpload';

export interface GeneratorParams {
  sector: SectorId;
  service: MessageServiceId;
  tone: MessageToneId;
  channel: ContactChannel;
  stage: MessageStageId;
  targetCompany: string;
  contactName: string;
  city: string;
  driver: DriverProfile;
  includeOptOut: boolean;
  includeWebsiteLink?: boolean;
}

export interface GeneratedMessage {
  subject: string;
  body: string;
}

const SECTOR_CONTEXT: Record<
  SectorId,
  {
    audienceLabel: string;
    needHook: string;
    concreteBenefit: string;
    partnerLabel: string;
  }
> = {
  hotels: {
    audienceLabel: 'vos hôtes et votre équipe réception',
    needHook: 'les transferts aéroport, gare et déplacements privés de votre clientèle',
    concreteBenefit: 'une solution fiable, ponctuelle et représentative de l’image de votre établissement',
    partnerLabel: 'votre établissement',
  },
  entreprises: {
    audienceLabel: 'vos équipes de direction et vos visiteurs',
    needHook: 'les trajets professionnels, gares/aéroports et déplacements de vos invités',
    concreteBenefit: 'un chauffeur dédié avec facturation mensuelle centralisée et ponctualité garantie',
    partnerLabel: 'votre entreprise',
  },
  evenementiel: {
    audienceLabel: 'vos invités, intervenants et équipes de production',
    needHook: 'la logistique transport de vos événements, galas et opérations spéciales',
    concreteBenefit: 'un interlocuteur unique réactif, capable de coordonner plusieurs véhicules en toute sérénité',
    partnerLabel: 'votre agence',
  },
  conciergeries: {
    audienceLabel: 'vos membres et clients exigeants',
    needHook: 'vos demandes de chauffeur privé, transferts VIP et mises à disposition rapides',
    concreteBenefit: 'une discrétion absolue, un véhicule irréprochable et un suivi en temps réel',
    partnerLabel: 'votre conciergerie',
  },
  restaurants: {
    audienceLabel: 'vos convives en fin de service ou lors de repas d’affaires',
    needHook: 'un retour confortable et sécurisé sans attente incertaine pour vos clients',
    concreteBenefit: 'un chauffeur présent rapidement sur appel direct, en parfaite cohérence avec votre accueil',
    partnerLabel: 'votre restaurant',
  },
  agences_voyages: {
    audienceLabel: 'vos voyageurs affaires et loisirs haut de gamme',
    needHook: 'la prise en charge porte-à-porte vers les aéroports, gares et hôtels',
    concreteBenefit: 'des tarifs forfaitaires transparents, un accueil pancarte nominatif et un suivi des retards',
    partnerLabel: 'votre agence de voyages',
  },
  seminaires: {
    audienceLabel: 'vos participants, conférenciers et équipes organisatrices',
    needHook: 'les navettes entre gares, hôtels et lieux de séminaire',
    concreteBenefit: 'une coordination fluide, des horaires tenus à la minute et une facturation claire',
    partnerLabel: 'votre organisation',
  },
  sante: {
    audienceLabel: 'vos praticiens, intervenants extérieurs et participants à vos congrès',
    needHook: 'vos déplacements professionnels adaptés au transport VTC privé (hors transport médical conventionné)',
    concreteBenefit: 'un trajet calme, confortable et ponctuel pour optimiser le temps de vos équipes',
    partnerLabel: 'votre cabinet ou établissement',
  },
};

const SERVICE_PHRASE: Record<
  MessageServiceId,
  { short: string; offerDetail: string }
> = {
  transferts_aeroport_gare: {
    short: 'transferts aéroport et gare',
    offerDetail: 'suivi des horaires de vols et trains en direct, accueil avec pancarte nominative et tarifs forfaitaires connus à l’avance',
  },
  partenariat_regulier: {
    short: 'partenariat de transport régulier',
    offerDetail: 'compte professionnel prioritaire, tarification adaptée au volume et facturation récapitulative mensuelle',
  },
  mise_a_disposition: {
    short: 'mises à disposition à l’heure ou à la journée',
    offerDetail: 'chauffeur présent à proximité pendant vos rendez-vous pour des déplacements fluides sans délai d’attente',
  },
  transport_vip_direction: {
    short: 'transport de direction et invités VIP',
    offerDetail: 'présentation soignée, confidentialité totale, confort premium et réactivité sur les changements de programme',
  },
  evenements_seminaires: {
    short: 'coordination transport événements et séminaires',
    offerDetail: 'planification des créneaux d’arrivée, gestion de plusieurs trajets consécutifs et interlocuteur unique joignable en direct',
  },
  retour_restaurant_soiree: {
    short: 'retour clientèle en fin de service',
    offerDetail: 'prise en charge rapide sur simple appel ou SMS de votre équipe, pour prolonger la qualité de votre service jusqu’au domicile',
  },
  transport_medical_adapte: {
    short: 'déplacements confort adaptés au VTC',
    offerDetail: 'prestation de transport privé non conventionné pour vos conférences, déplacements de praticiens ou accompagnement confort',
  },
};

function getGreeting(tone: MessageToneId, contactName: string): string {
  const cleanName = contactName.trim();
  if (!cleanName) {
    if (tone === 'direct') return 'Bonjour,';
    if (tone === 'prestige') return 'Madame, Monsieur,';
    return 'Bonjour Madame, Monsieur,';
  }
  if (tone === 'chaleureux' || tone === 'direct') return `Bonjour ${cleanName},`;
  if (tone === 'prestige') return `${cleanName}, bonjour,`;
  return `Bonjour ${cleanName},`;
}

function getSignOff(tone: MessageToneId, driver: DriverProfile, websiteLine?: string): string {
  const brand = driver.companyName || driver.fullName || 'Votre chauffeur privé VTC';
  const signature = [
    driver.fullName,
    driver.companyName && driver.companyName !== driver.fullName ? driver.companyName : '',
    driver.phone ? `Tél. : ${driver.phone}` : '',
    driver.email ? driver.email : '',
    driver.cityZone ? `Zone : ${driver.cityZone}` : '',
    websiteLine || '',
  ]
    .filter(Boolean)
    .join('\n');

  if (tone === 'prestige') return `Dans l’attente du plaisir d’échanger,\nVeuillez agréer mes salutations distinguées.\n\n${signature}`;
  if (tone === 'formel') return `Bien cordialement,\n\n${signature}`;
  if (tone === 'direct') return `Merci d’avance pour votre retour.\n\n${brand}${driver.phone ? ` — ${driver.phone}` : ''}${websiteLine ? `\n${websiteLine}` : ''}`;
  return `À très bientôt,\n\n${signature}`;
}

export function generateProspectMessage(params: GeneratorParams): GeneratedMessage {
  const ctx = SECTOR_CONTEXT[params.sector];
  const srv = SERVICE_PHRASE[params.service];
  const company = params.targetCompany.trim() || ctx.partnerLabel;
  const cityText = params.city.trim() ? ` sur ${params.city.trim()}` : '';
  const vehicle = params.driver.vehicleLabel.trim() || 'véhicule berline haut de gamme';
  const advantage = params.driver.keyAdvantage.trim() || 'ponctualité et facturation mensuelle simplifiée';
  const brand = params.driver.companyName.trim() || params.driver.fullName.trim() || 'mon activité VTC';

  const safeWebsiteUrl =
    params.includeWebsiteLink ? normalizeWebsiteUrl(params.driver.website) : '';
  const ctaLabel = (params.driver.websiteCtaLabel || 'Visiter mon site').trim() || 'Visiter mon site';
  const websiteLine = safeWebsiteUrl ? `${ctaLabel} : ${safeWebsiteUrl}` : '';

  const optOutLine =
    params.includeOptOut && (params.channel === 'email' || params.channel === 'linkedin')
      ? '\n\n(Si ce message ne correspond pas à vos besoins actuels, un simple retour suffit pour ne plus être sollicité.)'
      : '';

  // Subject line for email / structured titles
  let subject = `Partenariat chauffeur VTC — ${company}`;
  if (params.stage === 'premier_contact') {
    if (params.service === 'transferts_aeroport_gare') {
      subject = `Transferts aéroport & gare pour ${company}`;
    } else if (params.service === 'retour_restaurant_soiree') {
      subject = `Solution chauffeur privé retour clients — ${company}`;
    } else if (params.service === 'evenements_seminaires') {
      subject = `Renfort chauffeurs VTC pour vos événements — ${company}`;
    } else {
      subject = `Proposition de collaboration chauffeur VTC — ${company}`;
    }
  } else if (params.stage === 'relance') {
    subject = `Suite à mon précédent message — ${srv.short} (${company})`;
  } else if (params.stage === 'suite_echange') {
    subject = `Merci pour notre échange — ${srv.short}`;
  } else if (params.stage === 'proposition_partenariat') {
    subject = `Proposition de partenariat VTC sur mesure — ${company}`;
  }

  // Channel-specific formats
  if (params.channel === 'telephone') {
    const body = [
      `SCRIPT D’APPEL — ${company.toUpperCase()}`,
      `Objectif : ${params.stage === 'relance' ? 'Relance rapide' : 'Prise de contact & validation de l’interlocuteur'}`,
      '',
      `1. Ouverture`,
      `« ${getGreeting(params.tone, params.contactName)} Je suis ${params.driver.fullName} de ${brand}, chauffeur VTC indépendant${cityText}. Est-ce que je ne vous dérange pas une minute ? »`,
      '',
      `2. Raison de l’appel`,
      params.stage === 'relance'
        ? `« Je vous appelle brièvement suite à mon message concernant ${srv.short} pour ${company}. Avez-vous eu un instant pour en prendre connaissance ? »`
        : `« Je travaille avec des professionnels locaux pour assurer ${ctx.needHook}. Je souhaitais vérifier si vous disposez déjà d’un chauffeur partenaire ou si vous cherchez une solution de renfort fiable. »`,
      '',
      `3. Valeur concrète`,
      `« Concrètement, je propose ${srv.offerDetail}, avec ${vehicle.toLowerCase()}. »`,
      '',
      `4. Proposition simple`,
      `« Le plus simple est que je vous envoie une grille tarifaire synthétique d’une page par email. Quelle adresse vous convient le mieux ? »`,
      '',
      `5. Si la personne est pressée ou absente`,
      `« Aucun souci, je vous remercie. À quel créneau est-il préférable de vous rappeler ou puis-je vous laisser mon numéro direct (${params.driver.phone}) ? »`,
    ].join('\n');
    return { subject: `Script d’appel — ${company}`, body };
  }

  if (params.channel === 'whatsapp') {
    const intro = getGreeting(params.tone, params.contactName);
    let body = '';
    if (params.stage === 'relance') {
      body = `${intro} Je me permets une brève relance suite à mon message concernant ${srv.short} pour ${company}. N’hésitez pas si vous souhaitez recevoir mes tarifs forfaitaires ou tester un premier trajet. Bonne journée ! — ${params.driver.fullName}, ${brand}${websiteLine ? `\n${websiteLine}` : ''}`;
    } else if (params.stage === 'suite_echange') {
      body = `${intro} Merci pour notre échange concernant ${company}. Comme convenu, je reste joignable en direct sur ce numéro pour vos prochains besoins (${srv.short}). Je vous transmets également mes tarifs par email si utile. À bientôt — ${params.driver.fullName}${websiteLine ? `\n${websiteLine}` : ''}`;
    } else if (params.stage === 'proposition_partenariat') {
      body = `${intro} Je suis ${params.driver.fullName} (${brand}, VTC${cityText}). Je propose à ${company} un partenariat souple sur ${srv.short} : ${advantage.toLowerCase()}. Intéressé par une courte fiche tarifaire ?${websiteLine ? `\n${websiteLine}` : ''}`;
    } else {
      body = `${intro} Je suis ${params.driver.fullName}, chauffeur VTC indépendant (${brand})${cityText}. Je propose ${srv.short} pour ${ctx.audienceLabel} (${vehicle.toLowerCase()}). Puis-je vous envoyer ma grille partenaire par email ? Belle journée à vous.${websiteLine ? `\n${websiteLine}` : ''}`;
    }
    return { subject: `Message WhatsApp / SMS — ${company}`, body };
  }

  if (params.channel === 'linkedin') {
    const intro = getGreeting(params.tone, params.contactName);
    let body = '';
    if (params.stage === 'relance') {
      body = `${intro}\n\nJe reviens brièvement vers vous suite à mon message sur ${srv.short} pour ${company}. Je sais que vos journées sont chargées : si le sujet est d’actualité, je vous envoie volontiers une présentation synthétique en 1 page.\n\nExcellente journée,\n${params.driver.fullName} — ${brand}${websiteLine ? `\n${websiteLine}` : ''}${optOutLine}`;
    } else if (params.stage === 'suite_echange') {
      body = `${intro}\n\nMerci pour votre réponse et votre disponibilité. Je serai ravi d’accompagner ${company} sur ${ctx.needHook}, avec ${srv.offerDetail}.\n\nSouhaitez-vous que je vous adresse une grille tarifaire adaptée à vos trajets fréquents ?\n\nBien à vous,\n${params.driver.fullName} (${params.driver.phone})${websiteLine ? `\n${websiteLine}` : ''}`;
    } else {
      body = `${intro}\n\nChauffeur VTC indépendant${cityText} (${brand}), j’accompagne les professionnels pour ${ctx.needHook}.\n\nPour ${company}, je propose ${srv.short} : ${srv.offerDetail}. Mon objectif est simple : offrir à ${ctx.audienceLabel} ${ctx.concreteBenefit}.\n\nSeriez-vous ouvert à un rapide échange ou à recevoir ma fiche partenaire ?\n\nBien cordialement,\n${params.driver.fullName} — ${params.driver.phone}${websiteLine ? `\n${websiteLine}` : ''}${optOutLine}`;
    }
    return { subject: `Message LinkedIn — ${company}`, body };
  }

  if (params.channel === 'visite') {
    const body = [
      `MÉMO DE VISITE TERRAIN — ${company}`,
      `Horaire idéal : éviter les pics d’accueil / coup de feu.`,
      '',
      `Accroche directe (30 secondes)`,
      `« ${getGreeting(params.tone, params.contactName)} Je suis ${params.driver.fullName}, chauffeur VTC indépendant basé${cityText ? cityText : ' localement'} (${brand}). Je passe simplement me présenter et vous laisser ma carte en cas de besoin de renfort pour ${ctx.needHook}. »`,
      '',
      `Points à laisser sur la carte / plaquette`,
      `• Service clé : ${srv.short}`,
      `• Véhicule : ${vehicle}`,
      `• Atout différenciant : ${advantage}`,
      `• Contact direct : ${params.driver.phone} · ${params.driver.email}`,
      ...(websiteLine ? [`• ${websiteLine}`] : []),
      '',
      `Phrase de clôture`,
      `« Je ne vous retiens pas davantage. N’hésitez pas à m’envoyer un simple SMS si vous avez une demande urgente ou à tester un premier transfert. Bonne journée ! »`,
    ].join('\n');
    return { subject: `Mémo de visite — ${company}`, body };
  }

  // Email (rich, tone-calibrated, ready to send)
  const greeting = getGreeting(params.tone, params.contactName);
  let opening = '';
  let valueParagraph = '';
  let closing = '';

  if (params.stage === 'relance') {
    opening =
      params.tone === 'direct'
        ? `Je me permets de revenir vers vous suite à mon précédent email concernant ${srv.short} pour ${company}.`
        : params.tone === 'prestige'
          ? `Je me permets de reprendre contact avec vous avec toute la discrétion qui s’impose, suite à ma récente présentation adressée à ${company}.`
          : `Je me permets une courte relance suite à mon message précédent au sujet d’une collaboration VTC avec ${company}.`;

    valueParagraph = `Sans engagement de volume, mon ambition est simplement d’offrir à ${ctx.audienceLabel} ${ctx.concreteBenefit} (${srv.offerDetail}). Disposer d’un chauffeur indépendant réactif en contact direct peut faire la différence sur les imprévus ou les pics d’activité.`;

    closing =
      params.tone === 'direct'
        ? `Si le sujet vous intéresse, répondez-moi simplement « Oui » et je vous transmets ma grille tarifaire synthétique.`
        : `Je reste à votre disposition pour vous transmettre une grille tarifaire adaptée à vos trajets habituels ou échanger brièvement par téléphone au ${params.driver.phone}.`;
  } else if (params.stage === 'suite_echange') {
    opening = `Je vous remercie vivement pour notre récent échange concernant les besoins de mobilité de ${company}.`;
    valueParagraph = `Pour faire suite à notre conversation, je vous confirme pouvoir assurer ${srv.short} avec les engagements suivants : ${srv.offerDetail}. Vous bénéficiez d’un véhicule ${vehicle.toLowerCase()} et d’un suivi personnalisé (${advantage.toLowerCase()}).`;
    closing = `Je vous laisse me confirmer les premiers trajets types ou vos questions éventuelles afin que je vous établisse une proposition tarifaire définitive.`;
  } else if (params.stage === 'proposition_partenariat') {
    opening =
      params.tone === 'prestige'
        ? `Dans le souci d’offrir un niveau d’excellence homogène à ${ctx.audienceLabel}, j’ai le plaisir de vous soumettre une proposition de partenariat chauffeur privé dédiée à ${company}.`
        : `Je souhaite vous proposer la mise en place d’un partenariat souple et transparent entre ${company} et ${brand}${cityText}.`;

    valueParagraph = [
      `Ce partenariat autour de ${srv.short} repose sur des engagements concrets :`,
      `• Disponibilité prioritaire et interlocuteur direct unique (${params.driver.phone})`,
      `• ${srv.offerDetail.charAt(0).toUpperCase() + srv.offerDetail.slice(1)}`,
      `• Véhicule : ${vehicle}`,
      `• Gestion administrative simplifiée : ${advantage}`,
    ].join('\n');

    closing = `Seriez-vous disponible cette semaine pour un échange de 10 minutes afin d’ajuster les forfaits à vos destinations les plus fréquentes ?`;
  } else {
    // Premier contact
    opening =
      params.tone === 'direct'
        ? `Je suis ${params.driver.fullName}, chauffeur VTC indépendant (${brand})${cityText}. Je contacte ${company} pour vous proposer une solution fiable sur ${ctx.needHook}.`
        : params.tone === 'prestige'
          ? `Chauffeur privé indépendant à la tête de ${brand}${cityText}, je propose un service d’accompagnement sur mesure destiné à répondre aux exigences de ${ctx.audienceLabel}.`
          : params.tone === 'chaleureux'
            ? `Chauffeur VTC indépendant basé${cityText ? cityText : ' dans votre secteur'} (${brand}), j’accompagne des structures locales comme ${company} pour faciliter ${ctx.needHook}.`
            : `Je me permets de vous contacter en qualité de chauffeur VTC indépendant (${brand})${cityText}, afin de présenter mes services de transport privé à ${company}.`;

    valueParagraph =
      params.tone === 'direct'
        ? `Mon offre se concentre sur ${srv.short} : ${srv.offerDetail}. Véhicule : ${vehicle}. Atout clé : ${advantage}.`
        : `Je propose notamment ${srv.short}, incluant ${srv.offerDetail}. Mon engagement est d’apporter à ${ctx.audienceLabel} ${ctx.concreteBenefit}, avec un véhicule ${vehicle.toLowerCase()} et un point fort apprécié de mes partenaires : ${advantage.toLowerCase()}.`;

    closing =
      params.tone === 'direct'
        ? `Puis-je vous envoyer une grille tarifaire d’une page pour vos principaux trajets ?`
        : `Je serais ravi de vous transmettre une grille tarifaire claire ou d’échanger brièvement selon vos disponibilités, même à titre de solution de renfort sans engagement.`;
  }

  const body = [
    greeting,
    '',
    opening,
    '',
    valueParagraph,
    '',
    closing,
    '',
    getSignOff(params.tone, params.driver, websiteLine) + optOutLine,
  ].join('\n');

  return { subject, body };
}

export function applyCustomTemplate(
  subject: string,
  body: string,
  prospect: Partial<Prospect> | null,
  driver: DriverProfile,
): GeneratedMessage {
  const replace = (text: string) =>
    text
      .replace(/\{\{entreprise\}\}/gi, prospect?.companyName || 'votre établissement')
      .replace(/\{\{contact\}\}/gi, prospect?.contactName || 'Madame, Monsieur')
      .replace(/\{\{ville\}\}/gi, prospect?.city || driver.cityZone)
      .replace(/\{\{chauffeur\}\}/gi, driver.fullName)
      .replace(/\{\{societe_vtc\}\}/gi, driver.companyName)
      .replace(/\{\{telephone\}\}/gi, driver.phone)
      .replace(/\{\{email\}\}/gi, driver.email)
      .replace(/\{\{vehicule\}\}/gi, driver.vehicleLabel)
      .replace(/\{\{atout\}\}/gi, driver.keyAdvantage)
      .replace(/\{\{site_web\}\}/gi, normalizeWebsiteUrl(driver.website));

  return {
    subject: replace(subject),
    body: replace(body),
  };
}
