import { FormEvent, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  ExternalLink,
  Loader2,
  MessageSquareText,
  Plus,
  Search,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import { Prospect, SECTOR_MAP, SECTORS, SectorId } from '../types/prospect';
import { createId, getTodayISO } from '../utils/storage';
import { findDuplicateProspects } from '../utils/prospectIntel';
import { SectorIconBadge } from './SectorIcon';

interface SireneCompany {
  siren: string;
  siret: string;
  name: string;
  sector: SectorId;
  nafCode: string;
  address: string;
  postalCode: string;
  city: string;
  createdDate: string;
  ageMonths: number | null;
  isNew: boolean;
  employeeLabel: string;
  managerName: string;
  managerRole: string;
  annuaireUrl: string;
}

interface SireneDirectoryPanelProps {
  prospects: Prospect[];
  initialSector: SectorId;
  onAddProspect: (prospect: Prospect, openGenerator?: boolean) => void;
}

const SIZE_OPTIONS = [
  { id: 'all', label: 'Toutes tailles' },
  { id: 'tpe', label: 'TPE (1–19 salariés)' },
  { id: 'pme', label: 'PME (20–249 salariés)' },
  { id: 'eti', label: 'ETI / Grand groupe (250+)' },
];

const AGE_RADAR_OPTIONS = [
  { id: 'all', label: 'Toutes' },
  { id: '6m', label: '< 6 mois' },
  { id: '1y', label: '< 1 an' },
  { id: '2y', label: '< 2 ans' },
];

function formatCreationAge(createdDate: string, ageMonths: number | null): string {
  if (!createdDate) return '';
  const parts = createdDate.split('-');
  const display = parts.length === 3 ? `${parts[1]}/${parts[0]}` : createdDate;
  if (ageMonths === null) return `Créée en ${display}`;
  if (ageMonths === 0) return `Créée ce mois-ci (${display})`;
  if (ageMonths < 12) return `Créée il y a ${ageMonths} mois (${display})`;
  const years = Math.floor(ageMonths / 12);
  return `Créée en ${display} (${years} an${years > 1 ? 's' : ''})`;
}

export function SireneDirectoryPanel({
  prospects,
  initialSector,
  onAddProspect,
}: SireneDirectoryPanelProps) {
  const [sector, setSector] = useState<SectorId>(initialSector);
  const [postalCode, setPostalCode] = useState('69');
  const [query, setQuery] = useState('');
  const [size, setSize] = useState('all');
  const [ageFilter, setAgeFilter] = useState('all');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [companies, setCompanies] = useState<SireneCompany[]>([]);
  const [totalResults, setTotalResults] = useState(0);
  const [hasSearched, setHasSearched] = useState(false);
  const [addedSirens, setAddedSirens] = useState<Record<string, boolean>>({});

  const duplicateMap = useMemo(() => {
    const out: Record<string, { strength: 'exact' | 'possible'; reason: string }> = {};
    companies.forEach((c) => {
      const matches = findDuplicateProspects({ companyName: c.name }, prospects);
      if (matches.length > 0) {
        out[c.siren] = {
          strength: matches[0].strength,
          reason: matches[0].reasons.join(', '),
        };
      }
    });
    return out;
  }, [companies, prospects]);

  const runSearch = async (overrideAge?: string) => {
    const activeAge = overrideAge ?? ageFilter;
    setLoading(true);
    setError('');
    setHasSearched(true);
    try {
      const resp = await fetch('/api/sirene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sector,
          postalCode: postalCode.trim(),
          query: query.trim(),
          size,
          ageFilter: activeAge,
          page: 1,
        }),
      });
      const data = (await resp.json()) as {
        companies?: SireneCompany[];
        totalResults?: number;
        error?: string;
      };
      if (!resp.ok || data.error) {
        setError(data.error || 'Recherche impossible pour le moment.');
        setCompanies([]);
        setTotalResults(0);
      } else {
        setCompanies(Array.isArray(data.companies) ? data.companies : []);
        setTotalResults(typeof data.totalResults === 'number' ? data.totalResults : 0);
      }
    } catch {
      setError('Connexion au serveur Sirene interrompue. Réessayez.');
      setCompanies([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch();
  };

  const handleAddCompany = (company: SireneCompany, openGenerator = false) => {
    const nowISO = new Date().toISOString();
    const newProspect: Prospect = {
      id: createId('p'),
      companyName: company.name,
      sector: company.sector,
      city: company.city,
      address: company.address,
      contactName: company.managerName,
      contactRole: company.managerRole || '',
      phone: '',
      email: '',
      website: '',
      preferredChannel: 'email',
      status: 'a_contacter',
      priority: company.isNew ? 'haute' : 'moyenne',
      estimatedMonthlyRevenue: 700,
      legalSource: 'Annuaire officiel des entreprises (Sirene / data.gouv.fr)',
      verifiedDate: getTodayISO(),
      gdprOptOut: false,
      gdprNote: `Entreprise active identifiée via l’annuaire public de l’État (SIREN : ${company.siren}).`,
      notes: [
        `SIREN : ${company.siren}${company.nafCode ? ` · Code NAF : ${company.nafCode}` : ''}`,
        company.createdDate ? formatCreationAge(company.createdDate, company.ageMonths) : '',
        company.employeeLabel ? `Effectif : ${company.employeeLabel}` : '',
        company.isNew ? 'Entreprise récente : potentiellement sans chauffeur VTC attitré.' : '',
      ]
        .filter(Boolean)
        .join('\n'),
      createdAt: nowISO,
      updatedAt: nowISO,
      history: [
        {
          id: createId('h'),
          date: nowISO,
          type: 'note',
          summary: `Ajouté depuis l’Annuaire officiel Sirene (${SECTOR_MAP[company.sector].shortLabel})`,
        },
      ],
      followUps: [],
    };
    setAddedSirens((prev) => ({ ...prev, [company.siren]: true }));
    onAddProspect(newProspect, openGenerator);
  };

  const inputClass =
    'w-full rounded-lg bg-[#040E21] border border-sky-900/60 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF]';

  return (
    <div className="space-y-5">
      {/* Search & New-business Radar Filters */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-sky-900/45 bg-[#061329] p-4 lg:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-3">
            <label htmlFor="sireneSector" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Secteur d’activité
            </label>
            <select
              id="sireneSector"
              value={sector}
              onChange={(e) => setSector(e.target.value as SectorId)}
              className={inputClass}
            >
              {SECTORS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="sirenePostal" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Dépt. / Code postal
            </label>
            <input
              id="sirenePostal"
              type="text"
              maxLength={5}
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="Ex : 69 ou 75008"
              className={`${inputClass} font-mono`}
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="sireneQuery" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Ville ou mot-clé (optionnel)
            </label>
            <input
              id="sireneQuery"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex : Lyon, Palace, Event..."
              className={inputClass}
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="sireneSize" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Taille
            </label>
            <select
              id="sireneSize"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              className={inputClass}
            >
              {SIZE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg growth-gradient-bg px-4 py-2.5 text-sm font-bold text-[#03101F] hover:brightness-105 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Rechercher
            </button>
          </div>
        </div>

        {/* Radar Nouvelles ouvertures bar */}
        <div className="pt-3 border-t border-sky-900/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-lime-300">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              Radar Nouvelles ouvertures :
            </span>
            <div className="inline-flex rounded-lg border border-sky-900/55 bg-[#040E21] p-0.5">
              {AGE_RADAR_OPTIONS.map((opt) => {
                const active = ageFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAgeFilter(opt.id);
                      if (hasSearched) runSearch(opt.id);
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? opt.id === 'all'
                          ? 'bg-[#0E2B54] text-cyan-200'
                          : 'bg-emerald-500/20 text-lime-300 ring-1 ring-emerald-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[11.5px] text-slate-400">
            Source officielle : <span className="text-slate-200">recherche-entreprises.api.gouv.fr</span> (100 % gratuit)
          </p>
        </div>
      </form>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-rose-500/45 bg-rose-950/30 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Results list */}
      <section className="rounded-xl border border-sky-900/45 bg-[#061329] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-sky-900/35 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Building2 className="h-4 w-4 text-[#00D4FF]" />
            {loading
              ? 'Recherche dans la base Sirene…'
              : hasSearched
                ? `${companies.length} entreprise${companies.length > 1 ? 's' : ''} affichée${companies.length > 1 ? 's' : ''}${
                    totalResults > companies.length ? ` (sur ${totalResults.toLocaleString('fr-FR')} actives)` : ''
                  }`
                : 'Prêt à explorer l’annuaire officiel'}
          </div>
          {ageFilter !== 'all' && hasSearched && !loading && (
            <span className="text-xs text-lime-300 font-medium">
              Triées de la plus récente à la plus ancienne
            </span>
          )}
        </div>

        {!hasSearched ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm text-slate-300 font-medium">
              Trouvez des sièges sociaux, hôtels, conciergeries ou agences directement dans la base officielle de l’État.
            </p>
            <p className="text-xs text-slate-400 max-w-xl mx-auto">
              Activez le filtre <strong className="text-lime-300">« &lt; 6 mois »</strong> ou <strong className="text-lime-300">« &lt; 1 an »</strong> pour repérer en priorité les nouvelles entreprises qui n’ont pas encore de chauffeur VTC attitré.
            </p>
          </div>
        ) : loading ? (
          <div className="p-10 flex items-center justify-center gap-2.5 text-sm text-slate-300">
            <Loader2 className="h-5 w-5 animate-spin text-[#00D4FF]" />
            Consultation de la base Sirene…
          </div>
        ) : companies.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm text-slate-300">
              Aucune entreprise active trouvée avec ces critères.
            </p>
            <p className="text-xs text-slate-400">
              Essayez d’élargir le filtre d’ancienneté (ex. « &lt; 2 ans » ou « Toutes ») ou d’indiquer un numéro de département (ex. 69, 75, 06).
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-sky-900/35">
            {companies.map((c) => {
              const dup = duplicateMap[c.siren];
              const isSaved = Boolean(addedSirens[c.siren]) || dup?.strength === 'exact';
              const isPossibleDup = !isSaved && dup?.strength === 'possible';
              const webSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(
                `"${c.name}" ${c.city} contact email telephone`,
              )}`;

              return (
                <li key={c.siren} className="p-4 lg:p-5 hover:bg-[#091B38]/60 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <SectorIconBadge sector={c.sector} size="md" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white break-words">
                            {c.name}
                          </span>
                          {c.isNew && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10.5px] font-bold text-lime-300">
                              <Sparkles className="h-3 w-3" />
                              NOUVEAU
                            </span>
                          )}
                          {isPossibleDup && dup && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-200">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              Doublon possible ({dup.reason})
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-slate-400">
                          {c.address || [c.postalCode, c.city].filter(Boolean).join(' ') || 'Adresse non communiquée'}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                          {c.managerName && (
                            <span className="inline-flex items-center gap-1.5 text-cyan-200 font-medium">
                              <User className="h-3.5 w-3.5 text-[#00D4FF] shrink-0" />
                              {c.managerName}
                              {c.managerRole ? (
                                <span className="text-slate-400 font-normal">({c.managerRole})</span>
                              ) : null}
                            </span>
                          )}
                          {c.employeeLabel && (
                            <span className="inline-flex items-center gap-1 text-slate-300">
                              <Users className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                              {c.employeeLabel}
                            </span>
                          )}
                          {c.createdDate && (
                            <span
                              className={`inline-flex items-center gap-1 ${
                                c.isNew ? 'text-lime-300 font-medium' : 'text-slate-400'
                              }`}
                            >
                              <Calendar className="h-3.5 w-3.5 shrink-0" />
                              {formatCreationAge(c.createdDate, c.ageMonths)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={() => handleAddCompany(c, false)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isSaved
                            ? 'bg-emerald-500/15 border border-emerald-500/35 text-lime-300 cursor-default'
                            : 'growth-gradient-bg text-[#03101F] hover:brightness-105 cursor-pointer'
                        }`}
                      >
                        {isSaved ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Enregistré
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                            Ajouter prospect
                          </>
                        )}
                      </button>

                      {!isSaved && (
                        <button
                          type="button"
                          onClick={() => handleAddCompany(c, true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-800/70 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-[#0E274A] cursor-pointer whitespace-nowrap"
                        >
                          <MessageSquareText className="h-3.5 w-3.5" />
                          Ajouter + Message
                        </button>
                      )}

                      <a
                        href={webSearchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Chercher le site web, téléphone ou email sur Google"
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-900/70 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-[#0E274A] hover:text-white whitespace-nowrap"
                      >
                        <Search className="h-3.5 w-3.5" />
                        Contacts
                      </a>

                      <a
                        href={c.annuaireUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Voir la fiche officielle sur data.gouv.fr"
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-900/70 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-[#0E274A] hover:text-white whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Fiche
                      </a>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
