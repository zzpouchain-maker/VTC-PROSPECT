import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Mail,
  MessageSquareText,
  PencilLine,
  Printer,
  Send,
  Settings2,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  CHANNEL_LABELS,
  ContactChannel,
  CustomTemplate,
  DriverProfile,
  MESSAGE_SERVICES,
  MESSAGE_STAGES,
  MESSAGE_TONES,
  MessageServiceId,
  MessageStageId,
  MessageToneId,
  Prospect,
  ProspectStatus,
  SECTOR_MAP,
  SECTORS,
  SectorId,
} from '../types/prospect';
import { applyCustomTemplate, generateProspectMessage } from '../data/templates';
import {
  addDaysISO,
  buildMailtoHref,
  buildWhatsAppHref,
  createId,
} from '../utils/storage';

import { copyRichLetterhead, isSafeImageDataUrl, normalizeWebsiteUrl } from '../utils/imageUpload';
import { ensureReplySubject } from '../utils/automation';
import { LetterheadPreview } from './LetterheadPreview';

interface MessageGeneratorViewProps {
  prospects: Prospect[];
  initialProspectId?: string | null;
  replyContext?: {
    entryId: string;
    subject?: string;
    excerpt?: string;
    channel?: ContactChannel;
  } | null;
  driverProfile: DriverProfile;
  customTemplates: CustomTemplate[];
  onSaveCustomTemplate: (template: CustomTemplate) => void;
  onDeleteCustomTemplate: (id: string) => void;
  onUpdateDriverProfile: (profile: DriverProfile) => void;
  onOpenProfile?: () => void;
  onLogSentMessage: (
    prospectId: string,
    channel: ContactChannel,
    subject: string,
    body: string,
    newStatus: ProspectStatus | undefined,
    followUpDate: string | undefined,
    replyToId?: string,
  ) => void;
}

export function MessageGeneratorView({
  prospects,
  initialProspectId,
  replyContext,
  driverProfile,
  customTemplates,
  onSaveCustomTemplate,
  onDeleteCustomTemplate,
  onUpdateDriverProfile,
  onOpenProfile,
  onLogSentMessage,
}: MessageGeneratorViewProps) {
  const activeProspects = useMemo(
    () =>
      prospects.filter(
        (p) => (p.status !== 'archive' && p.status !== 'perdu') || p.id === initialProspectId,
      ),
    [prospects, initialProspectId],
  );

  const [selectedProspectId, setSelectedProspectId] = useState<string>(initialProspectId || '');
  const selectedProspect = useMemo(
    () => prospects.find((p) => p.id === selectedProspectId) || null,
    [prospects, selectedProspectId],
  );

  const [sector, setSector] = useState<SectorId>(selectedProspect?.sector || 'hotels');
  const [service, setService] = useState<MessageServiceId>(
    selectedProspect ? SECTOR_MAP[selectedProspect.sector].defaultService : 'transferts_aeroport_gare',
  );
  const [tone, setTone] = useState<MessageToneId>('formel');
  const [channel, setChannel] = useState<ContactChannel>(
    selectedProspect?.preferredChannel || 'email',
  );
  const [stage, setStage] = useState<MessageStageId>(
    selectedProspect?.status === 'contacte' || selectedProspect?.status === 'relance'
      ? 'relance'
      : 'premier_contact',
  );
  const [targetCompany, setTargetCompany] = useState(selectedProspect?.companyName || '');
  const [contactName, setContactName] = useState(selectedProspect?.contactName || '');
  const [city, setCity] = useState(selectedProspect?.city || driverProfile.cityZone);
  const [includeOptOut, setIncludeOptOut] = useState(true);
  const [includeWebsiteLink, setIncludeWebsiteLink] = useState<boolean>(
    Boolean(normalizeWebsiteUrl(driverProfile.website)),
  );

  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [editedSubject, setEditedSubject] = useState('');
  const [editedBody, setEditedBody] = useState('');

  const [copiedPart, setCopiedPart] = useState<'subject' | 'body' | 'all' | 'rich' | 'rich_plain' | null>(null);
  const [loggedSuccess, setLoggedSuccess] = useState(false);
  const [followUpDays, setFollowUpDays] = useState('5');
  const [autoLogOnSend, setAutoLogOnSend] = useState(true);
  const [showDriverEdit, setShowDriverEdit] = useState(false);
  const [showAdvancedOptions, setShowAdvancedOptions] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState('');
  const lastLoggedSignatureRef = useRef<string>('');

  const hasBranding =
    isSafeImageDataUrl(driverProfile.logoDataUrl) ||
    isSafeImageDataUrl(driverProfile.qrCodeDataUrl);
  const [includeLetterhead, setIncludeLetterhead] = useState<boolean>(
    driverProfile.showHeaderBranding !== false,
  );
  const [outputView, setOutputView] = useState<'edit' | 'preview'>(
    hasBranding && driverProfile.showHeaderBranding !== false ? 'preview' : 'edit',
  );

  // Local editable copy of driver profile for quick tweaks
  const [draftDriver, setDraftDriver] = useState<DriverProfile>(driverProfile);

  useEffect(() => {
    setDraftDriver(driverProfile);
    setIncludeLetterhead(driverProfile.showHeaderBranding !== false);
    if (normalizeWebsiteUrl(driverProfile.website)) {
      setIncludeWebsiteLink(true);
    }
  }, [driverProfile]);

  useEffect(() => {
    if (initialProspectId) {
      const p = prospects.find((item) => item.id === initialProspectId);
      if (p) {
        setSelectedProspectId(p.id);
        setSector(p.sector);
        setService(SECTOR_MAP[p.sector].defaultService);
        setChannel(replyContext?.channel || p.preferredChannel);
        setTargetCompany(p.companyName);
        setContactName(p.contactName);
        setCity(p.city || driverProfile.cityZone);
        setStage(
          replyContext
            ? 'suite_echange'
            : p.status === 'contacte' || p.status === 'relance'
              ? 'relance'
              : 'premier_contact',
        );
        setActiveTemplateId(null);
      }
    }
  }, [initialProspectId, replyContext, prospects, driverProfile.cityZone]);

  // Regenerate message whenever options change (unless user picked a custom template)
  useEffect(() => {
    if (activeTemplateId) {
      const tpl = customTemplates.find((t) => t.id === activeTemplateId);
      if (tpl) {
        const applied = applyCustomTemplate(
          tpl.subject,
          tpl.body,
          { companyName: targetCompany, contactName, city },
          driverProfile,
        );
        setEditedSubject(applied.subject);
        setEditedBody(applied.body);
        return;
      }
    }

    const generated = generateProspectMessage({
      sector,
      service,
      tone,
      channel,
      stage,
      targetCompany,
      contactName,
      city,
      driver: driverProfile,
      includeOptOut,
      includeWebsiteLink,
    });
    setEditedSubject(
      replyContext?.subject ? ensureReplySubject(replyContext.subject) : generated.subject,
    );
    setEditedBody(generated.body);
  }, [
    sector,
    service,
    tone,
    channel,
    stage,
    targetCompany,
    contactName,
    city,
    driverProfile,
    includeOptOut,
    includeWebsiteLink,
    activeTemplateId,
    customTemplates,
    replyContext,
  ]);

  const handleSelectProspect = (id: string) => {
    setSelectedProspectId(id);
    setLoggedSuccess(false);
    setActiveTemplateId(null);
    const p = prospects.find((item) => item.id === id);
    if (p) {
      setSector(p.sector);
      setService(SECTOR_MAP[p.sector].defaultService);
      setChannel(p.preferredChannel);
      setTargetCompany(p.companyName);
      setContactName(p.contactName);
      setCity(p.city || driverProfile.cityZone);
      setStage(p.status === 'contacte' || p.status === 'relance' ? 'relance' : 'premier_contact');
    }
  };

  const handleCopy = async (part: 'subject' | 'body' | 'all') => {
    const content =
      part === 'subject'
        ? editedSubject
        : part === 'all'
          ? `Objet : ${editedSubject}\n\n${editedBody}`
          : editedBody;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedPart(part);
      setTimeout(() => setCopiedPart(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleLogToProspect = (isAuto = false) => {
    if (!selectedProspect || selectedProspect.gdprOptOut) return;
    const signature = `${selectedProspect.id}|${channel}|${editedSubject.trim()}|${editedBody.trim()}`;
    if (isAuto && lastLoggedSignatureRef.current === signature) {
      return;
    }
    lastLoggedSignatureRef.current = signature;

    const days = Number(followUpDays);
    const followUpDate = days > 0 ? addDaysISO(undefined, days) : undefined;
    const nextStatus: ProspectStatus | undefined =
      selectedProspect.status === 'a_contacter'
        ? 'contacte'
        : stage === 'relance' && selectedProspect.status === 'contacte'
          ? 'relance'
          : undefined;
    onLogSentMessage(
      selectedProspect.id,
      channel,
      editedSubject,
      editedBody,
      nextStatus,
      followUpDate,
      replyContext?.entryId,
    );
    setLoggedSuccess(true);
    setTimeout(() => setLoggedSuccess(false), 3500);
  };

  const handleCopyWithLetterhead = async () => {
    try {
      const mode = await copyRichLetterhead({
        driver: driverProfile,
        subject: channel === 'email' ? editedSubject : undefined,
        body: editedBody,
        recipientCompany: targetCompany,
        recipientName: contactName,
        recipientCity: city,
        includeBranding: includeLetterhead,
        includeRecipientBlock: channel === 'email' || channel === 'visite',
      });
      setCopiedPart(mode === 'rich' ? 'rich' : 'rich_plain');
      if (autoLogOnSend && selectedProspect && !selectedProspect.gdprOptOut) {
        handleLogToProspect(true);
      }
      setTimeout(() => setCopiedPart(null), 2400);
    } catch {
      // ignore
    }
  };

  const handlePrintCourrier = () => {
    window.print();
  };

  const handleSaveTemplate = () => {
    if (!newTemplateTitle.trim() || !editedBody.trim()) return;
    onSaveCustomTemplate({
      id: createId('tpl'),
      title: newTemplateTitle.trim(),
      sector,
      channel,
      subject: editedSubject,
      body: editedBody,
      createdAt: new Date().toISOString(),
    });
    setNewTemplateTitle('');
    setSavingTemplate(false);
  };

  const wordCount = editedBody.trim() ? editedBody.trim().split(/\s+/).length : 0;

  const inputClass =
    'w-full rounded-lg bg-[#040E21] border border-sky-900/60 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF]';
  const labelClass = 'block text-xs font-semibold text-slate-300 mb-1.5';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Messages
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Choisissez un prospect et une situation : votre message est prêt à envoyer.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowDriverEdit((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg border border-sky-800/70 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-[#0B1F40] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserCheck className="h-3.5 w-3.5 text-[#00D4FF]" />
          {showDriverEdit ? 'Masquer ma signature' : 'Signature rapide'}
        </button>
      </div>

      {/* Thread reply context banner */}
      {replyContext?.excerpt && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 px-4 py-3 text-xs space-y-1">
          <div className="font-semibold text-lime-300">
            Réponse liée au fil de discussion{replyContext.subject ? ` — ${replyContext.subject}` : ''}
          </div>
          <p className="text-slate-300 leading-relaxed line-clamp-2">
            « {replyContext.excerpt} »
          </p>
        </div>
      )}

      {/* Collapsible quick driver signature editor */}
      {showDriverEdit && (
        <section className="rounded-xl border border-cyan-500/30 bg-[#061329] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">Votre signature chauffeur VTC</h2>
            <span className="text-xs text-slate-400">Enregistrée sur cet appareil</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Nom du chauffeur</label>
              <input
                type="text"
                value={draftDriver.fullName}
                onChange={(e) => setDraftDriver({ ...draftDriver, fullName: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Société / Enseigne VTC</label>
              <input
                type="text"
                value={draftDriver.companyName}
                onChange={(e) => setDraftDriver({ ...draftDriver, companyName: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Téléphone</label>
              <input
                type="text"
                value={draftDriver.phone}
                onChange={(e) => setDraftDriver({ ...draftDriver, phone: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Email</label>
              <input
                type="email"
                value={draftDriver.email}
                onChange={(e) => setDraftDriver({ ...draftDriver, email: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Véhicule</label>
              <input
                type="text"
                value={draftDriver.vehicleLabel}
                onChange={(e) => setDraftDriver({ ...draftDriver, vehicleLabel: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Atout clé</label>
              <input
                type="text"
                value={draftDriver.keyAdvantage}
                onChange={(e) => setDraftDriver({ ...draftDriver, keyAdvantage: e.target.value })}
                className={inputClass}
              />
            </div>
            <div className="md:col-span-2">
              <label className={labelClass}>Site web VTC (lien cliquable)</label>
              <input
                type="text"
                value={draftDriver.website || ''}
                onChange={(e) => setDraftDriver({ ...draftDriver, website: e.target.value })}
                placeholder="Ex : www.mon-vtc.fr"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Phrase du lien</label>
              <input
                type="text"
                maxLength={60}
                value={draftDriver.websiteCtaLabel || ''}
                onChange={(e) => setDraftDriver({ ...draftDriver, websiteCtaLabel: e.target.value })}
                placeholder="Ex : Visiter mon site"
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onUpdateDriverProfile(draftDriver);
                setShowDriverEdit(false);
              }}
              className="rounded-lg growth-gradient-bg px-4 py-2 text-xs font-bold text-[#03101F] hover:brightness-105 cursor-pointer"
            >
              Appliquer la signature
            </button>
          </div>
        </section>
      )}

      {/* Main 2-column builder */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Quick mode controls + collapsible advanced options (5 cols) */}
        <section className="xl:col-span-5 rounded-xl border border-sky-900/45 bg-[#061329] p-5 space-y-4">
          <div>
            <label htmlFor="genProspect" className={labelClass}>
              Pour quel prospect ?
            </label>
            <select
              id="genProspect"
              value={selectedProspectId}
              onChange={(e) => handleSelectProspect(e.target.value)}
              className={inputClass}
            >
              <option value="">— Nouveau contact (saisie libre) —</option>
              {activeProspects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.companyName} ({SECTOR_MAP[p.sector].shortLabel})
                </option>
              ))}
            </select>
            {selectedProspect?.gdprOptOut && (
              <p className="mt-1.5 text-xs text-rose-400">
                Attention : ce contact a demandé à ne plus être sollicité.
              </p>
            )}
          </div>

          <div>
            <span className={labelClass}>Situation</span>
            <div className="grid grid-cols-2 gap-1.5">
              {MESSAGE_STAGES.map((st) => {
                const active = stage === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setStage(st.id);
                      setActiveTemplateId(null);
                    }}
                    className={`rounded-md px-2.5 py-2 text-xs font-semibold transition-colors text-left truncate cursor-pointer ${
                      active
                        ? 'bg-[#0E2B54] text-white ring-1 ring-cyan-400/50'
                        : 'bg-[#040E21] text-slate-400 border border-sky-900/45 hover:text-slate-200'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className={labelClass}>Canal d’envoi</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {(Object.keys(CHANNEL_LABELS) as ContactChannel[]).map((ch) => {
                const active = channel === ch;
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => {
                      setChannel(ch);
                      setActiveTemplateId(null);
                    }}
                    className={`rounded-md px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#0E2B54] text-white ring-1 ring-cyan-400/50'
                        : 'bg-[#040E21] text-slate-400 border border-sky-900/45 hover:text-slate-200'
                    }`}
                  >
                    {CHANNEL_LABELS[ch]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggle for advanced customization */}
          <button
            type="button"
            onClick={() => setShowAdvancedOptions((v) => !v)}
            className="w-full flex items-center justify-between rounded-lg border border-sky-900/50 bg-[#040E21] px-3.5 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-[#081A36] transition-colors cursor-pointer"
          >
            <span>
              {showAdvancedOptions ? 'Masquer les options' : 'Plus d’options (ton, service, modèle…)'}
            </span>
            {showAdvancedOptions ? (
              <ChevronUp className="h-4 w-4 text-[#00D4FF]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#00D4FF]" />
            )}
          </button>

          {showAdvancedOptions && (
            <div className="space-y-4 pt-2 border-t border-sky-900/35">
              <div>
                <label htmlFor="genSector" className={labelClass}>
                  Secteur d’activité
                </label>
                <select
                  id="genSector"
                  value={sector}
                  onChange={(e) => {
                    const next = e.target.value as SectorId;
                    setSector(next);
                    setService(SECTOR_MAP[next].defaultService);
                    setActiveTemplateId(null);
                  }}
                  className={inputClass}
                >
                  {SECTORS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.shortLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="genService" className={labelClass}>
                  Service proposé
                </label>
                <select
                  id="genService"
                  value={service}
                  onChange={(e) => {
                    setService(e.target.value as MessageServiceId);
                    setActiveTemplateId(null);
                  }}
                  className={inputClass}
                >
                  {MESSAGE_SERVICES.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      {srv.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className={labelClass}>Ton du message</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {MESSAGE_TONES.map((t) => {
                    const active = tone === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setTone(t.id);
                          setActiveTemplateId(null);
                        }}
                        className={`rounded-md px-2.5 py-2 text-xs font-semibold transition-colors text-left truncate cursor-pointer ${
                          active
                            ? 'bg-[#0E2B54] text-white ring-1 ring-cyan-400/50'
                            : 'bg-[#040E21] text-slate-400 border border-sky-900/45 hover:text-slate-200'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="genCompany" className={labelClass}>
                    Nom de l’entreprise
                  </label>
                  <input
                    id="genCompany"
                    type="text"
                    value={targetCompany}
                    onChange={(e) => setTargetCompany(e.target.value)}
                    placeholder="Ex : Hôtel Bellecour"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="genContact" className={labelClass}>
                    Nom du contact
                  </label>
                  <input
                    id="genContact"
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Ex : Mme Moreau"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="genCity" className={labelClass}>
                  Ville / Secteur géographique
                </label>
                <input
                  id="genCity"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ex : Lyon 2e"
                  className={inputClass}
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-sky-900/35 space-y-2.5">
            <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeLetterhead}
                onChange={(e) => setIncludeLetterhead(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#00D4FF]"
              />
              <span>
                Inclure mon en-tête (logo, coordonnées & QR code) sur ce courrier.
              </span>
            </label>
            {onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#00D4FF] hover:text-cyan-200 cursor-pointer"
              >
                <Settings2 className="h-3.5 w-3.5" />
                {hasBranding ? 'Modifier mon logo ou QR code' : 'Ajouter mon logo & QR code dans Mon profil'}
              </button>
            )}

            {normalizeWebsiteUrl(driverProfile.website) ? (
              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeWebsiteLink}
                  onChange={(e) => setIncludeWebsiteLink(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#00D4FF]"
                />
                <span>
                  Ajouter le lien « {driverProfile.websiteCtaLabel?.trim() || 'Visiter mon site'} » vers{' '}
                  <span className="text-cyan-200">{normalizeWebsiteUrl(driverProfile.website)}</span>.
                </span>
              </label>
            ) : (
              <button
                type="button"
                onClick={() => setShowDriverEdit(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 hover:text-lime-200 cursor-pointer"
              >
                + Ajouter un lien « Visiter mon site » vers mon site VTC
              </button>
            )}

            {(channel === 'email' || channel === 'linkedin') && (
              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeOptOut}
                  onChange={(e) => setIncludeOptOut(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#00D4FF]"
                />
                <span>
                  Inclure une mention discrète de droit d’opposition (recommandé en prospection B2B).
                </span>
              </label>
            )}
          </div>

          {/* Custom saved templates */}
          {customTemplates.length > 0 && (
            <div className="pt-3 border-t border-sky-900/35 space-y-2">
              <div className="text-xs font-semibold text-slate-300">Mes modèles enregistrés</div>
              <ul className="space-y-1.5">
                {customTemplates.map((tpl) => (
                  <li key={tpl.id} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTemplateId(tpl.id);
                        setChannel(tpl.channel);
                      }}
                      className={`flex-1 text-left rounded-md px-2.5 py-1.5 text-xs truncate transition-colors cursor-pointer ${
                        activeTemplateId === tpl.id
                          ? 'bg-[#0E2B54] text-cyan-200 ring-1 ring-cyan-400/40'
                          : 'bg-[#040E21] text-slate-300 hover:bg-[#0B1F40]'
                      }`}
                    >
                      {tpl.title} · {CHANNEL_LABELS[tpl.channel]}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeTemplateId === tpl.id) setActiveTemplateId(null);
                        onDeleteCustomTemplate(tpl.id);
                      }}
                      aria-label={`Supprimer le modèle ${tpl.title}`}
                      className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Right: Live editable output & actions (7 cols) */}
        <section className="xl:col-span-7 rounded-xl border border-sky-900/45 bg-[#061329] p-5 lg:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Courrier prêt à envoyer
              </h2>
              <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                {CHANNEL_LABELS[channel]} · {wordCount} mots · {editedBody.length} caractères
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-sky-900/60 bg-[#040E21] p-0.5">
                <button
                  type="button"
                  onClick={() => setOutputView('preview')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    outputView === 'preview'
                      ? 'bg-[#0E2B54] text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Aperçu courrier
                </button>
                <button
                  type="button"
                  onClick={() => setOutputView('edit')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    outputView === 'edit'
                      ? 'bg-[#0E2B54] text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <PencilLine className="h-3.5 w-3.5" />
                  Modifier texte
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSavingTemplate((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-800/70 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#0E274A] cursor-pointer"
              >
                <BookmarkPlus className="h-3.5 w-3.5 text-slate-400" />
                Sauver modèle
              </button>
              <button
                type="button"
                onClick={() => handleCopy('body')}
                className="inline-flex items-center gap-1.5 rounded-lg growth-gradient-bg px-4 py-2 text-xs font-bold text-[#03101F] hover:brightness-105 transition-all cursor-pointer"
              >
                {copiedPart === 'body' ? (
                  <>
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                    Message copié
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 stroke-[2.3]" />
                    Copier le texte
                  </>
                )}
              </button>
            </div>
          </div>

          {savingTemplate && (
            <div className="flex flex-col sm:flex-row gap-2 rounded-lg border border-sky-900/60 bg-[#040E21] p-3">
              <input
                type="text"
                value={newTemplateTitle}
                onChange={(e) => setNewTemplateTitle(e.target.value)}
                placeholder="Nom du modèle (ex : Hôtels 4* Part-Dieu)"
                className="flex-1 rounded-md bg-[#061329] border border-sky-900/60 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={handleSaveTemplate}
                className="rounded-md bg-[#0E2B54] px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-[#14396E] cursor-pointer whitespace-nowrap"
              >
                Enregistrer
              </button>
            </div>
          )}

          {/* Printable / Visual Letterhead Courrier */}
          <div
            id="printable-courrier"
            className={outputView === 'preview' ? 'block' : 'hidden print:block'}
          >
            {includeLetterhead ? (
              <LetterheadPreview
                driver={driverProfile}
                subject={channel === 'email' ? editedSubject : undefined}
                body={editedBody}
                recipientCompany={targetCompany}
                recipientName={contactName}
                recipientCity={city}
                showRecipient={channel === 'email' || channel === 'visite' || Boolean(targetCompany || contactName)}
                showPlaceholders={!hasBranding}
              />
            ) : (
              <div className="rounded-xl bg-white text-slate-900 border border-slate-200 p-6 sm:p-8 space-y-4">
                {channel === 'email' && editedSubject && (
                  <div className="text-[13px] text-slate-900 bg-slate-50 border-l-3 border-sky-600 px-3 py-2 rounded-r">
                    <span className="font-bold">Objet : </span>
                    {editedSubject}
                  </div>
                )}
                <div className="text-[13.5px] leading-[1.68] text-slate-800 whitespace-pre-wrap break-words">
                  {editedBody}
                </div>
              </div>
            )}
          </div>

          {outputView === 'edit' && (
            <div className="space-y-4 print:hidden">
              {channel === 'email' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="genSubject" className="text-xs font-semibold text-slate-300">
                      Objet de l’email
                    </label>
                    <button
                      type="button"
                      onClick={() => handleCopy('subject')}
                      className="inline-flex items-center gap-1 text-xs text-[#00D4FF] hover:text-cyan-200 cursor-pointer"
                    >
                      {copiedPart === 'subject' ? (
                        <>
                          <Check className="h-3 w-3 text-lime-300" />
                          Copié
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copier l’objet
                        </>
                      )}
                    </button>
                  </div>
                  <input
                    id="genSubject"
                    type="text"
                    value={editedSubject}
                    onChange={(e) => setEditedSubject(e.target.value)}
                    className={inputClass}
                  />
                </div>
              )}

              <div>
                <label htmlFor="genBody" className="sr-only">
                  Corps du message
                </label>
                <textarea
                  id="genBody"
                  rows={15}
                  value={editedBody}
                  onChange={(e) => setEditedBody(e.target.value)}
                  className="w-full rounded-lg bg-[#040E21] border border-sky-900/60 p-4 text-sm text-slate-100 leading-relaxed focus:border-[#00D4FF] resize-y"
                />
              </div>
            </div>
          )}

          {/* Direct send + log to history */}
          <div className="pt-3 border-t border-sky-900/40 space-y-3 print:hidden">
            <div className="flex flex-wrap items-center gap-2.5">
              {includeLetterhead && (
                <button
                  type="button"
                  onClick={handleCopyWithLetterhead}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0B2245] border border-cyan-500/45 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-[#102E5C] transition-colors cursor-pointer"
                >
                  {copiedPart === 'rich' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-lime-300" />
                      Copié avec en-tête (logo & QR)
                    </>
                  ) : copiedPart === 'rich_plain' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-amber-300" />
                      Texte copié (format enrichi non supporté)
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#00D4FF]" />
                      Copier avec en-tête (email)
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handlePrintCourrier}
                className="inline-flex items-center gap-2 rounded-lg border border-sky-800/70 bg-[#040E21] px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-[#0E274A] transition-colors cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5 text-emerald-400" />
                Imprimer / PDF
              </button>
              {selectedProspect?.email && channel === 'email' && (
                <a
                  href={buildMailtoHref(selectedProspect.email, editedSubject, editedBody)}
                  onClick={() => {
                    if (autoLogOnSend && !selectedProspect.gdprOptOut) {
                      handleLogToProspect(true);
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-sky-800/70 bg-[#040E21] px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-[#0E274A] transition-colors"
                >
                  <Mail className="h-3.5 w-3.5 text-[#00D4FF]" />
                  Ouvrir dans ma messagerie
                </a>
              )}
              {selectedProspect?.phone && channel === 'whatsapp' && (
                <a
                  href={buildWhatsAppHref(selectedProspect.phone, editedBody)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (autoLogOnSend && !selectedProspect.gdprOptOut) {
                      handleLogToProspect(true);
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2 text-xs font-semibold text-lime-200 hover:bg-emerald-900/40 transition-colors"
                >
                  <MessageSquareText className="h-3.5 w-3.5 text-emerald-400" />
                  Envoyer sur WhatsApp
                </a>
              )}
              {channel === 'email' && (
                <button
                  type="button"
                  onClick={() => handleCopy('all')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-800/70 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-[#0E274A] cursor-pointer"
                >
                  {copiedPart === 'all' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-lime-300" />
                      Objet + message copiés
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copier objet + texte
                    </>
                  )}
                </button>
              )}
            </div>

            {selectedProspect && (
              <div className="rounded-lg border border-sky-900/50 bg-[#040E21] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="text-xs text-slate-300 space-y-2">
                  <div className="font-semibold text-white">
                    {replyContext?.entryId
                      ? `Enregistrer cette réponse dans le fil de ${selectedProspect.companyName}`
                      : `Enregistrer cet envoi complet dans la fiche de ${selectedProspect.companyName}`}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoLogOnSend}
                        onChange={(e) => setAutoLogOnSend(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[#00D4FF]"
                      />
                      Enregistrer auto à l’envoi / copie
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400">Relance auto :</span>
                      <select
                        value={followUpDays}
                        onChange={(e) => setFollowUpDays(e.target.value)}
                        className="rounded bg-[#061329] border border-sky-900/60 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="0">Aucune</option>
                        <option value="2">Dans 2 jours</option>
                        <option value="3">Dans 3 jours</option>
                        <option value="5">Dans 5 jours</option>
                        <option value="7">Dans 7 jours</option>
                        <option value="14">Dans 14 jours</option>
                      </select>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleLogToProspect(false)}
                  disabled={selectedProspect.gdprOptOut}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B2245] border border-cyan-500/45 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-[#102E5C] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {loggedSuccess ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-lime-300" />
                      Enregistré en entier
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      Marquer comme envoyé
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
