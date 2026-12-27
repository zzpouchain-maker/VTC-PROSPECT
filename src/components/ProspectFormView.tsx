import { FormEvent, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  ExternalLink,
  MessageSquareText,
  Save,
  Sparkles,
} from 'lucide-react';
import {
  CHANNEL_LABELS,
  ContactChannel,
  LEGAL_SOURCES,
  LOST_REASONS,
  PRIORITY_LABELS,
  PriorityLevel,
  Prospect,
  ProspectStatus,
  SECTORS,
  SectorId,
  SECTOR_MAP,
  STATUS_META,
} from '../types/prospect';
import { addDaysISO, createId, getTodayISO } from '../utils/storage';
import { findDuplicateProspects, parseEmailSignature } from '../utils/prospectIntel';

interface ProspectFormViewProps {
  initialProspect?: Prospect | null;
  existingProspects?: Prospect[];
  onOpenExistingProspect?: (id: string) => void;
  onSave: (prospect: Prospect, openGeneratorAfter?: boolean) => void;
  onCancel: () => void;
}

export function ProspectFormView({
  initialProspect,
  existingProspects = [],
  onOpenExistingProspect,
  onSave,
  onCancel,
}: ProspectFormViewProps) {
  const isEditing = Boolean(initialProspect);

  const [companyName, setCompanyName] = useState(initialProspect?.companyName || '');
  const [sector, setSector] = useState<SectorId>(initialProspect?.sector || 'hotels');
  const [city, setCity] = useState(initialProspect?.city || '');
  const [address, setAddress] = useState(initialProspect?.address || '');
  const [contactName, setContactName] = useState(initialProspect?.contactName || '');
  const [contactRole, setContactRole] = useState(initialProspect?.contactRole || '');
  const [phone, setPhone] = useState(initialProspect?.phone || '');
  const [email, setEmail] = useState(initialProspect?.email || '');
  const [website, setWebsite] = useState(initialProspect?.website || '');
  const [preferredChannel, setPreferredChannel] = useState<ContactChannel>(
    initialProspect?.preferredChannel || 'email',
  );
  const [status, setStatus] = useState<ProspectStatus>(
    initialProspect?.status || 'a_contacter',
  );
  const [lostReason, setLostReason] = useState(initialProspect?.lostReason || '');
  const [priority, setPriority] = useState<PriorityLevel>(
    initialProspect?.priority || 'moyenne',
  );
  const [estimatedMonthlyRevenue, setEstimatedMonthlyRevenue] = useState(
    initialProspect?.estimatedMonthlyRevenue ? String(initialProspect.estimatedMonthlyRevenue) : '',
  );
  const [legalSource, setLegalSource] = useState(
    initialProspect?.legalSource || LEGAL_SOURCES[0],
  );
  const [verifiedDate, setVerifiedDate] = useState(
    initialProspect?.verifiedDate || getTodayISO(),
  );
  const [gdprOptOut, setGdprOptOut] = useState(initialProspect?.gdprOptOut || false);
  const [gdprNote, setGdprNote] = useState(
    initialProspect?.gdprNote || 'Coordonnées professionnelles publiques (intérêt légitime B2B).',
  );
  const [notes, setNotes] = useState(initialProspect?.notes || '');

  // Optional initial follow-up when creating a new prospect
  const [initialFollowUpDate, setInitialFollowUpDate] = useState(addDaysISO(undefined, 2));
  const [initialFollowUpNote, setInitialFollowUpNote] = useState('');
  const [showMoreDetails, setShowMoreDetails] = useState(isEditing);
  const [showSignaturePaste, setShowSignaturePaste] = useState(false);
  const [signatureText, setSignatureText] = useState('');
  const [signatureResult, setSignatureResult] = useState<string | null>(null);
  const [allowDuplicateSave, setAllowDuplicateSave] = useState(false);
  const [error, setError] = useState('');

  const duplicateMatches = useMemo(
    () =>
      findDuplicateProspects(
        { companyName, phone, email, website },
        existingProspects,
        initialProspect?.id,
      ),
    [companyName, phone, email, website, existingProspects, initialProspect?.id],
  );

  const hasExactDuplicate = !isEditing && duplicateMatches.some((m) => m.strength === 'exact');

  const applyParsedSignature = (raw: string) => {
    const parsed = parseEmailSignature(raw);
    if (parsed.detectedLabels.length === 0) {
      setSignatureResult('Aucune coordonnée détectée. Collez un bloc contenant un email, téléphone, nom ou société.');
      return;
    }
    if (parsed.companyName) setCompanyName(parsed.companyName);
    if (parsed.contactName) setContactName(parsed.contactName);
    if (parsed.contactRole) setContactRole(parsed.contactRole);
    if (parsed.phone) setPhone(parsed.phone);
    if (parsed.email) setEmail(parsed.email);
    if (parsed.website) setWebsite(parsed.website);
    if (parsed.city) setCity(parsed.city);
    if (parsed.address) setAddress(parsed.address);
    if (parsed.suggestedSector) setSector(parsed.suggestedSector);
    if (parsed.email) setPreferredChannel('email');
    else if (parsed.phone) setPreferredChannel('telephone');
    if (parsed.contactName || parsed.contactRole || parsed.city || parsed.address || parsed.website) {
      setShowMoreDetails(true);
    }
    setAllowDuplicateSave(false);
    setSignatureResult(
      `Détectés et pré-remplis : ${parsed.detectedLabels.join(', ')}${
        parsed.suggestedSector ? ` (${SECTOR_MAP[parsed.suggestedSector].shortLabel})` : ''
      }.`,
    );
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setSignatureText(text);
        applyParsedSignature(text);
      } else {
        setSignatureResult('Le presse-papiers est vide.');
      }
    } catch {
      setSignatureResult('Collez directement le texte (Ctrl+V / Cmd+V) dans la zone ci-dessous.');
    }
  };

  const buildProspect = (): Prospect | null => {
    if (!companyName.trim()) {
      setError('Veuillez renseigner le nom de l’entreprise ou de l’établissement.');
      return null;
    }
    setError('');
    const nowISO = new Date().toISOString();
    const revNum = Math.max(0, Number(String(estimatedMonthlyRevenue).replace(',', '.')) || 0);

    const followUps = initialProspect ? [...initialProspect.followUps] : [];
    if (!isEditing && initialFollowUpNote.trim() && initialFollowUpDate) {
      followUps.push({
        id: createId('f'),
        date: initialFollowUpDate,
        note: initialFollowUpNote.trim(),
        channel: preferredChannel,
        done: false,
      });
    }

    const history = initialProspect
      ? [...initialProspect.history]
      : [
          {
            id: createId('h'),
            date: nowISO,
            type: 'note' as const,
            summary: `Fiche prospect créée (${SECTOR_MAP[sector].shortLabel})`,
          },
        ];

    if (isEditing && initialProspect && initialProspect.status !== status) {
      const reasonSuffix = status === 'perdu' && lostReason.trim() ? ` (Motif : ${lostReason.trim()})` : '';
      history.unshift({
        id: createId('h'),
        date: nowISO,
        type: 'statut',
        summary: `Statut modifié : ${STATUS_META[initialProspect.status].label} → ${STATUS_META[status].label}${reasonSuffix}`,
      });
    }

    return {
      id: initialProspect?.id || createId('p'),
      companyName: companyName.trim(),
      sector,
      city: city.trim(),
      address: address.trim(),
      contactName: contactName.trim(),
      contactRole: contactRole.trim(),
      phone: phone.trim(),
      email: email.trim(),
      website: website.trim(),
      preferredChannel,
      status,
      lostReason: status === 'perdu' ? lostReason.trim() || undefined : undefined,
      priority,
      estimatedMonthlyRevenue: revNum,
      legalSource: legalSource.trim(),
      verifiedDate,
      gdprOptOut,
      gdprNote: gdprNote.trim(),
      notes: notes.trim(),
      createdAt: initialProspect?.createdAt || nowISO,
      updatedAt: nowISO,
      history,
      followUps,
    };
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (hasExactDuplicate && !allowDuplicateSave) {
      setError('Un prospect avec des coordonnées identiques existe déjà. Ouvrez la fiche existante ou cliquez sur « Créer quand même ».');
      return;
    }
    const built = buildProspect();
    if (built) onSave(built, false);
  };

  const handleSaveAndMessage = () => {
    if (hasExactDuplicate && !allowDuplicateSave) {
      setError('Un prospect avec des coordonnées identiques existe déjà. Ouvrez la fiche existante ou cliquez sur « Créer quand même ».');
      return;
    }
    const built = buildProspect();
    if (built) onSave(built, true);
  };

  const inputClass =
    'w-full rounded-lg bg-[#040E21] border border-sky-900/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF]';
  const labelClass = 'block text-xs font-semibold text-slate-300 mb-1.5';

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Retour"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-900/60 text-slate-300 hover:bg-[#0B1F40] hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-white truncate">
              {isEditing ? `Modifier — ${initialProspect?.companyName}` : 'Ajouter un prospect'}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Enregistrez l’entreprise, sa source de collecte et son prochain rappel.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Smart email signature paste */}
      <section className="rounded-xl border border-cyan-500/30 bg-[#061329] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4 text-[#00D4FF] shrink-0" />
            Collage intelligent de signature email
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowSignaturePaste(true);
                handlePasteFromClipboard();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2245] border border-cyan-500/40 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-[#102E5C] cursor-pointer whitespace-nowrap"
            >
              <ClipboardPaste className="h-3.5 w-3.5 text-[#00D4FF]" />
              Coller & remplir
            </button>
            <button
              type="button"
              onClick={() => setShowSignaturePaste((v) => !v)}
              className="text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              {showSignaturePaste ? 'Masquer' : 'Ouvrir'}
            </button>
          </div>
        </div>

        {showSignaturePaste && (
          <div className="space-y-2.5 pt-1">
            <textarea
              rows={4}
              value={signatureText}
              onChange={(e) => {
                setSignatureText(e.target.value);
                setSignatureResult(null);
              }}
              onPaste={(e) => {
                const pasted = e.clipboardData?.getData('text');
                if (pasted && pasted.trim()) {
                  setTimeout(() => applyParsedSignature(pasted), 0);
                }
              }}
              placeholder={'Collez ici la signature email d’un prospect (ex : nom, poste, hôtel/entreprise, téléphone, email, adresse, site web)…'}
              className="w-full rounded-lg bg-[#040E21] border border-sky-900/60 p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#00D4FF] leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-cyan-200">
                {signatureResult || 'Analyse 100 % locale : aucune donnée envoyée à l’extérieur.'}
              </div>
              <button
                type="button"
                disabled={!signatureText.trim()}
                onClick={() => applyParsedSignature(signatureText)}
                className="inline-flex items-center gap-1.5 rounded-lg growth-gradient-bg px-3.5 py-1.5 text-xs font-bold text-[#03101F] hover:brightness-105 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Analyser la signature
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Live duplicate warning */}
      {duplicateMatches.length > 0 && (
        <div
          role="alert"
          className={`rounded-xl border p-4 space-y-2.5 ${
            hasExactDuplicate
              ? 'border-rose-500/45 bg-rose-950/30'
              : 'border-amber-500/40 bg-amber-950/20'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className={`flex items-center gap-2 text-sm font-semibold ${
                hasExactDuplicate ? 'text-rose-200' : 'text-amber-200'
              }`}
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {hasExactDuplicate
                ? `Doublon détecté (${duplicateMatches.length})`
                : `Prospect proche déjà enregistré (${duplicateMatches.length})`}
            </div>
            {hasExactDuplicate && (
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowDuplicateSave}
                  onChange={(e) => {
                    setAllowDuplicateSave(e.target.checked);
                    if (e.target.checked) setError('');
                  }}
                  className="h-3.5 w-3.5 rounded accent-amber-400"
                />
                Créer quand même
              </label>
            )}
          </div>

          <ul className="space-y-1.5">
            {duplicateMatches.slice(0, 3).map(({ prospect: match, reasons }) => (
              <li
                key={match.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#040E21]/75 border border-sky-900/45 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">
                    {match.companyName}
                    <span className="ml-2 font-normal text-slate-400">
                      {STATUS_META[match.status].label}
                    </span>
                  </div>
                  <div className="text-[11px] text-amber-300 mt-0.5">
                    {reasons.join(' · ')}
                    {match.city ? ` · ${match.city}` : ''}
                    {match.email ? ` · ${match.email}` : ''}
                  </div>
                </div>
                {onOpenExistingProspect && (
                  <button
                    type="button"
                    onClick={() => onOpenExistingProspect(match.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-[#0B2245] px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-[#102E5C] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Ouvrir cette fiche
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Section 1: Quick Add Essentials */}
      <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 lg:p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-white">
            {isEditing ? 'Établissement & contact principal' : 'Ajout rapide (10 secondes)'}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">{SECTOR_MAP[sector].tip}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="companyName" className={labelClass}>
              Nom de l’entreprise ou établissement *
            </label>
            <input
              id="companyName"
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Ex : Hôtel des Lumières, Groupe Mercure..."
              className={inputClass}
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="sector" className={labelClass}>
              Secteur d’activité *
            </label>
            <select
              id="sector"
              value={sector}
              onChange={(e) => setSector(e.target.value as SectorId)}
              className={inputClass}
            >
              {SECTORS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="phone" className={labelClass}>
              Téléphone
            </label>
            <input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="04 72 00 00 00 ou 06 ..."
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="email" className={labelClass}>
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contact@etablissement.fr"
              className={inputClass}
            />
          </div>
        </div>

        {!isEditing && (
          <button
            type="button"
            onClick={() => setShowMoreDetails((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00D4FF] hover:text-cyan-200 cursor-pointer pt-1"
          >
            {showMoreDetails ? (
              <>
                <ChevronUp className="h-4 w-4" />
                Masquer les détails
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4" />
                Plus de détails (adresse, contact, rappel, notes…)
              </>
            )}
          </button>
        )}
      </section>

      {showMoreDetails && (
      <>
      {/* Section 2: Contact & Commercial */}
      <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 lg:p-6 space-y-5">
        <h2 className="text-base font-semibold text-white">Lieu, interlocuteur & suivi</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="city" className={labelClass}>
              Ville / Quartier
            </label>
            <input
              id="city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ex : Lyon 2e, Paris 8e..."
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="address" className={labelClass}>
              Adresse complète
            </label>
            <input
              id="address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Numéro, rue, code postal, ville"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="contactName" className={labelClass}>
              Nom du contact
            </label>
            <input
              id="contactName"
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Ex : Claire Moreau"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="contactRole" className={labelClass}>
              Fonction / Poste
            </label>
            <input
              id="contactRole"
              type="text"
              value={contactRole}
              onChange={(e) => setContactRole(e.target.value)}
              placeholder="Ex : Chef concierge, Assistante de direction..."
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="website" className={labelClass}>
              Site web / LinkedIn
            </label>
            <input
              id="website"
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://..."
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="preferredChannel" className={labelClass}>
              Canal de communication privilégié
            </label>
            <select
              id="preferredChannel"
              value={preferredChannel}
              onChange={(e) => setPreferredChannel(e.target.value as ContactChannel)}
              className={inputClass}
            >
              {(Object.keys(CHANNEL_LABELS) as ContactChannel[]).map((ch) => (
                <option key={ch} value={ch}>
                  {CHANNEL_LABELS[ch]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="status" className={labelClass}>
              Statut commercial
            </label>
            <select
              id="status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProspectStatus)}
              className={inputClass}
            >
              {(Object.keys(STATUS_META) as ProspectStatus[]).map((st) => (
                <option key={st} value={st}>
                  {STATUS_META[st].label}
                </option>
              ))}
            </select>
          </div>

          {status === 'perdu' && (
            <div className="md:col-span-2">
              <label htmlFor="lostReason" className={labelClass}>
                Motif de la perte (optionnel)
              </label>
              <input
                id="lostReason"
                type="text"
                list="lost-reasons-list"
                value={lostReason}
                onChange={(e) => setLostReason(e.target.value)}
                placeholder="Ex : Tarif / budget, Déjà un prestataire attitré..."
                className={inputClass}
              />
              <datalist id="lost-reasons-list">
                {LOST_REASONS.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </div>
          )}

          <div>
            <label htmlFor="priority" className={labelClass}>
              Priorité
            </label>
            <select
              id="priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              className={inputClass}
            >
              {(Object.keys(PRIORITY_LABELS) as PriorityLevel[]).map((pr) => (
                <option key={pr} value={pr}>
                  {PRIORITY_LABELS[pr]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="revenue" className={labelClass}>
              Potentiel mensuel estimé (€ HT)
            </label>
            <input
              id="revenue"
              type="number"
              min="0"
              step="10"
              value={estimatedMonthlyRevenue}
              onChange={(e) => setEstimatedMonthlyRevenue(e.target.value)}
              placeholder="Ex : 800"
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
        </div>
      </section>

      {/* Section 3: Optional first follow-up (creation only) */}
      {!isEditing && (
        <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 lg:p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">
            03. Programmer une première relance (optionnel)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="initFollowUpDate" className={labelClass}>
                Date de rappel
              </label>
              <input
                id="initFollowUpDate"
                type="date"
                value={initialFollowUpDate}
                onChange={(e) => setInitialFollowUpDate(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="initFollowUpNote" className={labelClass}>
                Action prévue
              </label>
              <input
                id="initFollowUpNote"
                type="text"
                value={initialFollowUpNote}
                onChange={(e) => setInitialFollowUpNote(e.target.value)}
                placeholder="Ex : Envoyer proposition partenariat ou passer déposer des cartes"
                className={inputClass}
              />
            </div>
          </div>
        </section>
      )}

      {/* Section 4: Notes & RGPD traceability */}
      <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 lg:p-6 space-y-5">
        <h2 className="text-base font-semibold text-white">
          {isEditing ? '03.' : '04.'} Notes, source légale & conformité RGPD
        </h2>

        <div>
          <label htmlFor="notes" className={labelClass}>
            Notes commerciales
          </label>
          <textarea
            id="notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Besoins repérés, horaires favorables, contexte de la rencontre, tarifs évoqués..."
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="legalSource" className={labelClass}>
              Source légale des coordonnées
            </label>
            <input
              id="legalSource"
              list="legal-sources-list"
              value={legalSource}
              onChange={(e) => setLegalSource(e.target.value)}
              className={inputClass}
            />
            <datalist id="legal-sources-list">
              {LEGAL_SOURCES.map((src) => (
                <option key={src} value={src} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="verifiedDate" className={labelClass}>
              Date de vérification
            </label>
            <input
              id="verifiedDate"
              type="date"
              value={verifiedDate}
              onChange={(e) => setVerifiedDate(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <div>
            <label htmlFor="gdprNote" className={labelClass}>
              Note de conformité / base légale
            </label>
            <input
              id="gdprNote"
              type="text"
              value={gdprNote}
              onChange={(e) => setGdprNote(e.target.value)}
              className={inputClass}
            />
          </div>

          <label className="flex items-start gap-3 rounded-lg border border-sky-900/50 bg-[#040E21] p-3.5 cursor-pointer md:mt-6">
            <input
              type="checkbox"
              checked={gdprOptOut}
              onChange={(e) => setGdprOptOut(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-rose-500"
            />
            <span className="text-xs text-slate-300 leading-relaxed">
              <strong className="text-white block">Ne plus contacter</strong>
              Cochez si le contact a demandé à ne plus être sollicité (droit d’opposition RGPD).
            </span>
          </label>
        </div>
      </section>
      </>
      )}

      {/* Action bar */}
      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-sky-800/70 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#0B1F40] transition-colors cursor-pointer"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={handleSaveAndMessage}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B2245] border border-cyan-500/40 px-4 py-2.5 text-sm font-semibold text-cyan-200 hover:bg-[#102E5C] transition-colors cursor-pointer"
        >
          <MessageSquareText className="h-4 w-4 text-[#00D4FF]" />
          Enregistrer et créer un message
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-lg growth-gradient-bg px-5 py-2.5 text-sm font-bold text-[#03101F] hover:brightness-105 transition-all cursor-pointer"
        >
          <Save className="h-4 w-4 stroke-[2.2]" />
          {isEditing ? 'Mettre à jour' : 'Enregistrer le prospect'}
        </button>
      </div>
    </form>
  );
}
