import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  HardDriveDownload,
  ImagePlus,
  QrCode,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppDataBackup,
  CustomTemplate,
  DriverProfile,
  Prospect,
} from '../types/prospect';
import {
  exportBackupJSON,
  exportProspectsCSV,
  parseImportedCSV,
} from '../utils/storage';
import { isSafeImageDataUrl, processBrandingImage } from '../utils/imageUpload';
import { LetterheadPreview } from './LetterheadPreview';
import { StatsView } from './StatsView';

type ProfileTab = 'profile' | 'stats' | 'backup';

interface DataSettingsViewProps {
  prospects: Prospect[];
  driverProfile: DriverProfile;
  customTemplates: CustomTemplate[];
  initialTab?: ProfileTab;
  onUpdateDriverProfile: (profile: DriverProfile) => void;
  onImportProspects: (incoming: Prospect[], mode: 'merge' | 'replace') => void;
  onRestoreBackup: (backup: AppDataBackup) => void;
  onLoadDemoData: () => void;
  onClearAllData: () => void;
}

export function DataSettingsView({
  prospects,
  driverProfile,
  customTemplates,
  initialTab = 'stats',
  onUpdateDriverProfile,
  onImportProspects,
  onRestoreBackup,
  onLoadDemoData,
  onClearAllData,
}: DataSettingsViewProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);
  const [profileDraft, setProfileDraft] = useState<DriverProfile>(driverProfile);
  const [profileSaved, setProfileSaved] = useState(false);
  const [brandingBusy, setBrandingBusy] = useState<'logo' | 'qr' | null>(null);
  const [brandingFeedback, setBrandingFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [csvMode, setCsvMode] = useState<'merge' | 'replace'>('merge');

  const csvInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const qrInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setProfileDraft(driverProfile);
  }, [driverProfile]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    onUpdateDriverProfile(profileDraft);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2200);
  };

  const handleBrandingFile = async (kind: 'logo' | 'qr', e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBrandingBusy(kind);
    setBrandingFeedback(null);
    try {
      const dataUrl = await processBrandingImage(
        file,
        kind === 'logo'
          ? { maxWidth: 460, maxHeight: 220 }
          : { maxWidth: 320, maxHeight: 320, preserveCrispEdges: true },
      );

      const updated: DriverProfile = {
        ...profileDraft,
        ...(kind === 'logo' ? { logoDataUrl: dataUrl } : { qrCodeDataUrl: dataUrl }),
        showHeaderBranding:
          profileDraft.showHeaderBranding === undefined ? true : profileDraft.showHeaderBranding,
      };
      setProfileDraft(updated);
      onUpdateDriverProfile(updated);
      setBrandingFeedback({
        tone: 'ok',
        text:
          kind === 'logo'
            ? 'Votre logo a été enregistré et sera affiché en en-tête de vos courriers.'
            : 'Votre QR code a été enregistré et sera affiché en en-tête de vos courriers.',
      });
    } catch (err) {
      setBrandingFeedback({
        tone: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de traiter cette image.',
      });
    } finally {
      setBrandingBusy(null);
    }
  };

  const handleRemoveBranding = (kind: 'logo' | 'qr') => {
    const updated: DriverProfile = {
      ...profileDraft,
      ...(kind === 'logo' ? { logoDataUrl: '' } : { qrCodeDataUrl: '' }),
    };
    setProfileDraft(updated);
    onUpdateDriverProfile(updated);
    setBrandingFeedback({
      tone: 'ok',
      text: kind === 'logo' ? 'Logo retiré du profil.' : 'QR code retiré du profil.',
    });
  };

  const handleCsvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedCSV(text);
      if (imported.length === 0) {
        setFeedback({
          tone: 'err',
          text: 'Aucun prospect valide détecté dans ce fichier CSV. Vérifiez la ligne d’en-tête (ex : Entreprise;Secteur;Ville;Telephone;Email).',
        });
      } else {
        onImportProspects(imported, csvMode);
        setFeedback({
          tone: 'ok',
          text: `${imported.length} prospect${imported.length > 1 ? 's' : ''} importé${imported.length > 1 ? 's' : ''} avec succès depuis « ${file.name} ».`,
        });
      }
    } catch {
      setFeedback({ tone: 'err', text: 'Impossible de lire ce fichier CSV.' });
    }
    e.target.value = '';
  };

  const handleJsonUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AppDataBackup;
      if (!parsed || !Array.isArray(parsed.prospects)) {
        setFeedback({
          tone: 'err',
          text: 'Le fichier JSON ne correspond pas à une sauvegarde VTC-PROSPECT valide.',
        });
      } else {
        onRestoreBackup(parsed);
        if (parsed.driverProfile) setProfileDraft(parsed.driverProfile);
        setFeedback({
          tone: 'ok',
          text: `Sauvegarde restaurée (${parsed.prospects.length} prospects).`,
        });
      }
    } catch {
      setFeedback({ tone: 'err', text: 'Fichier de sauvegarde JSON illisible.' });
    }
    e.target.value = '';
  };

  const hasLogo = isSafeImageDataUrl(profileDraft.logoDataUrl);
  const hasQr = isSafeImageDataUrl(profileDraft.qrCodeDataUrl);
  const headerEnabled = profileDraft.showHeaderBranding !== false;

  const inputClass =
    'w-full rounded-lg bg-[#040E21] border border-sky-900/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF]';
  const labelClass = 'block text-xs font-semibold text-slate-300 mb-1.5';

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Mon profil
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Gérez votre identité de courrier, vos résultats et la sauvegarde locale de vos contacts.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-sky-900/55 bg-[#040E21] p-1 self-start sm:self-auto">
          {[
            { id: 'stats' as const, label: 'Mes résultats' },
            { id: 'profile' as const, label: 'Mon profil' },
            { id: 'backup' as const, label: 'Sauvegarde' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#0E2B54] text-cyan-200 ring-1 ring-cyan-400/35'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'stats' && <StatsView prospects={prospects} />}

      {/* Driver profile & Letterhead branding form */}
      {activeTab === 'profile' && (
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 lg:p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-sky-900/40">
          <div>
            <h2 className="text-base font-semibold text-white">
              Identité visuelle des courriers (Logo & QR code)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Vos visuels sont optimisés automatiquement pour une sauvegarde locale rapide (PNG, JPG ou WebP).
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={headerEnabled}
              onChange={(e) => {
                const updated = { ...profileDraft, showHeaderBranding: e.target.checked };
                setProfileDraft(updated);
                onUpdateDriverProfile(updated);
              }}
              className="h-4 w-4 rounded accent-[#00D4FF]"
            />
            Afficher sur tous les courriers
          </label>
        </div>

        {brandingFeedback && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs ${
              brandingFeedback.tone === 'ok'
                ? 'border-emerald-500/40 bg-emerald-950/30 text-lime-200'
                : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
            }`}
          >
            {brandingFeedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Logo uploader */}
          <div className="rounded-xl border border-sky-900/50 bg-[#040E21] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ImagePlus className="h-4 w-4 text-[#00D4FF]" />
                Logo de l’entreprise
              </div>
              {hasLogo && (
                <button
                  type="button"
                  onClick={() => handleRemoveBranding('logo')}
                  className="inline-flex items-center gap-1 text-xs text-rose-300 hover:text-rose-200 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Retirer
                </button>
              )}
            </div>

            <div className="flex items-center gap-4">
              <div className="h-20 w-28 shrink-0 rounded-lg border border-slate-700/70 bg-white flex items-center justify-center p-2 overflow-hidden">
                {hasLogo ? (
                  <img
                    src={profileDraft.logoDataUrl}
                    alt="Aperçu du logo"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] font-medium text-slate-400 text-center leading-tight">
                    Aucun logo
                  </span>
                )}
              </div>

              <div className="min-w-0 space-y-2">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Affiché en haut à gauche de tous vos courriers et emails enrichis.
                </p>
                <button
                  type="button"
                  disabled={brandingBusy === 'logo'}
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-[#0B2245] px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-[#102E5C] disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {brandingBusy === 'logo'
                    ? 'Traitement…'
                    : hasLogo
                      ? 'Changer le logo'
                      : 'Importer un logo'}
                </button>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleBrandingFile('logo', e)}
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* QR Code uploader */}
          <div className="rounded-xl border border-sky-900/50 bg-[#040E21] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <QrCode className="h-4 w-4 text-emerald-400" />
                QR code (réservation / contact)
              </div>
              {hasQr && (
                <button
                  type="button"
                  onClick={() => handleRemoveBranding('qr')}
                  className="inline-flex items-center gap-1 text-xs text-rose-300 hover:text-rose-200 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Retirer
                </button>
              )}
            </div>

            <div className="flex items-center gap-4">
              <div className="h-20 w-20 shrink-0 rounded-lg border border-slate-700/70 bg-white flex items-center justify-center p-1.5 overflow-hidden">
                {hasQr ? (
                  <img
                    src={profileDraft.qrCodeDataUrl}
                    alt="Aperçu du QR code"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <QrCode className="h-8 w-8 text-slate-300" />
                )}
              </div>

              <div className="min-w-0 space-y-2 flex-1">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Affiché en haut à droite (site, vCard, lien de réservation ou WhatsApp).
                </p>
                <button
                  type="button"
                  disabled={brandingBusy === 'qr'}
                  onClick={() => qrInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/35 px-3 py-1.5 text-xs font-semibold text-lime-200 hover:bg-emerald-900/45 disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {brandingBusy === 'qr'
                    ? 'Traitement…'
                    : hasQr
                      ? 'Changer le QR code'
                      : 'Importer un QR code'}
                </button>
                <input
                  ref={qrInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleBrandingFile('qr', e)}
                  className="hidden"
                />
              </div>
            </div>

            <div>
              <label htmlFor="drvQrLabel" className="block text-[11px] font-medium text-slate-400 mb-1">
                Légende sous le QR code (optionnel)
              </label>
              <input
                id="drvQrLabel"
                type="text"
                maxLength={60}
                value={profileDraft.qrCodeLabel || ''}
                onChange={(e) => setProfileDraft({ ...profileDraft, qrCodeLabel: e.target.value })}
                placeholder="Ex : Scannez pour réserver"
                className="w-full rounded-lg bg-[#061329] border border-sky-900/60 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-[#00D4FF]"
              />
            </div>
          </div>
        </div>

        {/* Live mini letterhead preview */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-300">
            Aperçu de l’en-tête sur vos courriers
          </div>
          {headerEnabled ? (
            <LetterheadPreview driver={profileDraft} compact showPlaceholders />
          ) : (
            <div className="rounded-lg border border-dashed border-sky-900/60 bg-[#040E21] px-4 py-3 text-xs text-slate-400">
              L’en-tête avec logo et QR code est actuellement masqué. Cochez « Afficher sur tous les courriers » pour l’activer automatiquement.
            </div>
          )}
        </div>

        {/* Coordinates / Signature */}
        <div className="pt-4 border-t border-sky-900/40">
          <h2 className="text-base font-semibold text-white">
            Coordonnées & signature commerciale
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Ces informations complètent l’en-tête des courriers et sont injectées dans le générateur de messages.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="drvName" className={labelClass}>Nom et prénom</label>
            <input
              id="drvName"
              type="text"
              value={profileDraft.fullName}
              onChange={(e) => setProfileDraft({ ...profileDraft, fullName: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="drvCompany" className={labelClass}>Nom de société / enseigne VTC</label>
            <input
              id="drvCompany"
              type="text"
              value={profileDraft.companyName}
              onChange={(e) => setProfileDraft({ ...profileDraft, companyName: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="drvPhone" className={labelClass}>Téléphone professionnel</label>
            <input
              id="drvPhone"
              type="tel"
              value={profileDraft.phone}
              onChange={(e) => setProfileDraft({ ...profileDraft, phone: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="drvEmail" className={labelClass}>Email professionnel</label>
            <input
              id="drvEmail"
              type="email"
              value={profileDraft.email}
              onChange={(e) => setProfileDraft({ ...profileDraft, email: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="drvZone" className={labelClass}>Ville / Zone d’intervention</label>
            <input
              id="drvZone"
              type="text"
              value={profileDraft.cityZone}
              onChange={(e) => setProfileDraft({ ...profileDraft, cityZone: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="drvWebsite" className={labelClass}>Site web VTC (optionnel)</label>
            <input
              id="drvWebsite"
              type="text"
              value={profileDraft.website || ''}
              onChange={(e) => setProfileDraft({ ...profileDraft, website: e.target.value })}
              placeholder="Ex : www.mon-vtc.fr"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="drvWebsiteCta" className={labelClass}>Phrase du lien dans les emails</label>
            <input
              id="drvWebsiteCta"
              type="text"
              maxLength={60}
              value={profileDraft.websiteCtaLabel || ''}
              onChange={(e) => setProfileDraft({ ...profileDraft, websiteCtaLabel: e.target.value })}
              placeholder="Ex : Visiter mon site"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="drvSiret" className={labelClass}>SIRET (optionnel)</label>
            <input
              id="drvSiret"
              type="text"
              value={profileDraft.siret}
              onChange={(e) => setProfileDraft({ ...profileDraft, siret: e.target.value })}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="drvVehicle" className={labelClass}>Véhicule(s) proposé(s)</label>
            <input
              id="drvVehicle"
              type="text"
              value={profileDraft.vehicleLabel}
              onChange={(e) => setProfileDraft({ ...profileDraft, vehicleLabel: e.target.value })}
              className={inputClass}
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="drvAdv" className={labelClass}>Avantage commercial clé</label>
            <input
              id="drvAdv"
              type="text"
              value={profileDraft.keyAdvantage}
              onChange={(e) => setProfileDraft({ ...profileDraft, keyAdvantage: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          {profileSaved && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-lime-300">
              <Check className="h-3.5 w-3.5" />
              Profil enregistré
            </span>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg growth-gradient-bg px-5 py-2 text-xs font-bold text-[#03101F] hover:brightness-105 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5 stroke-[2.3]" />
            Enregistrer le profil
          </button>
        </div>
      </form>
      )}

      {activeTab === 'backup' && (
      <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.tone === 'ok'
              ? 'border-emerald-500/40 bg-emerald-950/30 text-lime-200'
              : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Exports & Backups */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 text-white font-semibold">
              <FileSpreadsheet className="h-5 w-5 text-emerald-400" />
              Export / Import CSV
            </div>
            <p className="mt-2 text-xs text-slate-400 leading-relaxed">
              Format compatible Excel France (UTF-8, séparateur point-virgule). Pratique pour partager ou archiver votre liste de {prospects.length} prospect{prospects.length > 1 ? 's' : ''}.
            </p>

            <div className="mt-3 flex items-center gap-4 text-xs text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="csvMode"
                  checked={csvMode === 'merge'}
                  onChange={() => setCsvMode('merge')}
                  className="accent-[#00D4FF]"
                />
                Ajouter aux existants
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="csvMode"
                  checked={csvMode === 'replace'}
                  onChange={() => setCsvMode('replace')}
                  className="accent-[#00D4FF]"
                />
                Remplacer la liste
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => exportProspectsCSV(prospects)}
              className="inline-flex items-center gap-2 rounded-lg growth-gradient-bg px-4 py-2 text-xs font-bold text-[#03101F] hover:brightness-105 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 stroke-[2.3]" />
              Exporter CSV
            </button>
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-sky-800/70 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-[#0E274A] cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 text-[#00D4FF]" />
              Importer CSV
            </button>
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
          </div>
        </div>

        <div className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 text-white font-semibold">
              <HardDriveDownload className="h-5 w-5 text-[#00D4FF]" />
              Sauvegarde complète (JSON)
            </div>
            <p className="mt-2 text-xs text-slate-400 leading-relaxed">
              Inclut l’intégralité de vos prospects, l’historique, vos relances, votre profil chauffeur (logo & QR code inclus) et vos {customTemplates.length} modèle{customTemplates.length > 1 ? 's' : ''} personnalisé{customTemplates.length > 1 ? 's' : ''}.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => exportBackupJSON(prospects, driverProfile, customTemplates)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B2245] border border-cyan-500/40 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-[#102E5C] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Télécharger sauvegarde
            </button>
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-sky-800/70 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-[#0E274A] cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 text-slate-400" />
              Restaurer
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleJsonUpload}
              className="hidden"
            />
          </div>
        </div>
      </section>

      {/* RGPD & Model note */}
      <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 space-y-3">
        <div className="flex items-center gap-2.5 text-white font-semibold">
          <ShieldCheck className="h-5 w-5 text-[#00D4FF]" />
          Prospection B2B responsable & RGPD
        </div>
        <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed list-disc pl-5">
          <li>
            Collectez uniquement des coordonnées professionnelles pertinentes et obtenues légalement (site officiel, annuaire professionnel, carte de visite, recommandation).
          </li>
          <li>
            En prospection B2B par email, informez clairement votre identité et proposez un moyen simple de refuser de nouvelles sollicitations.
          </li>
          <li>
            Si un contact demande à ne plus être démarché, activez immédiatement la case <strong>Opposition au démarchage</strong> dans sa fiche ou supprimez ses coordonnées.
          </li>
          <li>
            Pour les professionnels de santé, limitez votre offre aux déplacements professionnels adaptés au transport VTC privé (hors transport médical conventionné).
          </li>
          <li>
            Pensez à effectuer une sauvegarde JSON régulière avant de vider l’historique de votre navigateur.
          </li>
        </ul>
        <div className="pt-2 border-t border-sky-900/35 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            Application autonome VTC-PROSPECT — fonctionnement local sans IA payante ni abonnement obligatoire (modèle achat unique 19,90 €).
          </span>
          <span className="flex items-center gap-3 shrink-0">
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
            >
              Politique de confidentialité
            </a>
            <a
              href="/privacy#suppression"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-300 hover:text-white underline underline-offset-2"
            >
              Suppression des données
            </a>
          </span>
        </div>
      </section>

      {/* Demo / Reset data */}
      <section className="rounded-xl border border-sky-900/40 bg-[#040E21] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-sm font-semibold text-slate-200">
            Gestion des données d’exemple
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Rechargez les 8 prospects de démonstration ou videz votre base locale pour démarrer à zéro.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              onLoadDemoData();
              setFeedback({
                tone: 'ok',
                text: 'Les 8 prospects d’exemple ont été rechargés.',
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-800/70 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#0B1F40] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Charger exemples
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-950/35 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Tout effacer
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAllData();
                  setConfirmReset(false);
                  setFeedback({
                    tone: 'ok',
                    text: 'La liste des prospects a été vidée.',
                  });
                }}
                className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
              >
                Confirmer
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-sky-800 px-3 py-2 text-xs text-slate-300 cursor-pointer"
              >
                Annuler
              </button>
            </div>
          )}
        </div>
      </section>
      </div>
      )}
    </div>
  );
}
