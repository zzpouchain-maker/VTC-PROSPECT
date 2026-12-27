import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Building2,
  Download,
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  CHANNEL_LABELS,
  PRIORITY_LABELS,
  Prospect,
  ProspectStatus,
  SECTOR_MAP,
  SECTORS,
  SectorId,
  STATUS_META,
} from '../types/prospect';
import {
  exportProspectsCSV,
  formatCurrencyEUR,
  formatRelativeDue,
  getNextOpenFollowUp,
} from '../utils/storage';
import { ChannelIcon, SectorIconBadge, StatusIcon } from './SectorIcon';

interface ProspectsListViewProps {
  prospects: Prospect[];
  onAddProspect: () => void;
  onOpenProspect: (id: string) => void;
  onEditProspect: (id: string) => void;
  onOpenGeneratorForProspect: (id: string) => void;
}

type SortKey = 'updated' | 'company' | 'revenue' | 'followup' | 'priority';

const STATUS_TABS: { id: ProspectStatus | 'tous'; label: string }[] = [
  { id: 'tous', label: 'Tous' },
  { id: 'a_contacter', label: 'À contacter' },
  { id: 'contacte', label: 'Contacté' },
  { id: 'relance', label: 'Relance' },
  { id: 'client', label: 'Clients' },
  { id: 'perdu', label: 'Perdus' },
  { id: 'archive', label: 'Archivés' },
];

export function ProspectsListView({
  prospects,
  onAddProspect,
  onOpenProspect,
  onEditProspect,
  onOpenGeneratorForProspect,
}: ProspectsListViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProspectStatus | 'tous'>('tous');
  const [sectorFilter, setSectorFilter] = useState<SectorId | 'tous'>('tous');
  const [cityFilter, setCityFilter] = useState<string>('toutes');
  const [sortBy, setSortBy] = useState<SortKey>('followup');

  const cities = useMemo(() => {
    const unique = Array.from(
      new Set(prospects.map((p) => p.city.trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b, 'fr'));
    return unique;
  }, [prospects]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      tous: prospects.filter((p) => p.status !== 'archive' && p.status !== 'perdu').length,
    };
    prospects.forEach((p) => {
      map[p.status] = (map[p.status] || 0) + 1;
    });
    return map;
  }, [prospects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = prospects.filter((p) => {
      if (statusFilter === 'tous') {
        if (p.status === 'archive' || p.status === 'perdu') return false;
      } else if (p.status !== statusFilter) {
        return false;
      }
      if (sectorFilter !== 'tous' && p.sector !== sectorFilter) return false;
      if (cityFilter !== 'toutes' && p.city.trim() !== cityFilter) return false;
      if (q) {
        const hay = [
          p.companyName,
          p.contactName,
          p.contactRole,
          p.city,
          p.email,
          p.phone,
          p.notes,
          SECTOR_MAP[p.sector].label,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const priorityRank = { haute: 0, moyenne: 1, standard: 2 };

    return list.sort((a, b) => {
      if (sortBy === 'company') return a.companyName.localeCompare(b.companyName, 'fr');
      if (sortBy === 'revenue') return (b.estimatedMonthlyRevenue || 0) - (a.estimatedMonthlyRevenue || 0);
      if (sortBy === 'priority') return priorityRank[a.priority] - priorityRank[b.priority];
      if (sortBy === 'followup') {
        const fa = getNextOpenFollowUp(a)?.date || '9999-12-31';
        const fb = getNextOpenFollowUp(b)?.date || '9999-12-31';
        return fa.localeCompare(fb);
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [prospects, search, statusFilter, sectorFilter, cityFilter, sortBy]);

  const filteredRevenue = filtered.reduce((sum, p) => sum + (p.estimatedMonthlyRevenue || 0), 0);

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('tous');
    setSectorFilter('tous');
    setCityFilter('toutes');
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== 'tous' ||
    sectorFilter !== 'tous' ||
    cityFilter !== 'toutes';

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Fichier prospects
          </h1>
          <p className="mt-1 text-sm text-slate-400 tabular-nums">
            {filtered.length} affiché{filtered.length > 1 ? 's' : ''} · Potentiel cumulé{' '}
            <span className="font-mono text-slate-200">{formatCurrencyEUR(filteredRevenue)}/mois</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => exportProspectsCSV(filtered)}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-sky-800/70 px-3.5 py-2 text-sm font-medium text-slate-200 hover:bg-[#0B1F40] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4 text-slate-400" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onAddProspect}
            className="inline-flex items-center gap-2 rounded-lg growth-gradient-bg px-4 py-2 text-sm font-bold text-[#03101F] hover:brightness-105 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Nouveau
          </button>
        </div>
      </div>

      {/* Interactive segmented status tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#040E21] border border-sky-900/45 w-fit max-w-full overflow-x-auto">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.id;
          const count = counts[tab.id] || 0;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                active
                  ? 'bg-[#0E274A] text-white ring-1 ring-cyan-400/35'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`font-mono tabular-nums ${active ? 'text-[#00D4FF]' : 'text-slate-500'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & filter controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="relative md:col-span-5">
          <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher entreprise, contact, ville, note..."
            aria-label="Rechercher un prospect"
            className="w-full rounded-lg bg-[#061329] border border-sky-900/55 pl-10 pr-9 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Effacer la recherche"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <select
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value as SectorId | 'tous')}
          aria-label="Filtrer par secteur"
          className="md:col-span-3 rounded-lg bg-[#061329] border border-sky-900/55 px-3 py-2.5 text-sm text-slate-100 focus:border-[#00D4FF]"
        >
          <option value="tous">Tous les secteurs</option>
          {SECTORS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.shortLabel}
            </option>
          ))}
        </select>

        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          aria-label="Filtrer par ville"
          className="md:col-span-2 rounded-lg bg-[#061329] border border-sky-900/55 px-3 py-2.5 text-sm text-slate-100 focus:border-[#00D4FF]"
        >
          <option value="toutes">Toutes les villes</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <div className="relative md:col-span-2">
          <ArrowUpDown className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="Trier les prospects"
            className="w-full rounded-lg bg-[#061329] border border-sky-900/55 pl-8 pr-3 py-2.5 text-sm text-slate-100 focus:border-[#00D4FF]"
          >
            <option value="followup">Par relance</option>
            <option value="updated">Récents</option>
            <option value="revenue">Potentiel (€)</option>
            <option value="priority">Priorité</option>
            <option value="company">Nom A–Z</option>
          </select>
        </div>
      </div>

      {/* Table (Desktop) + Stacked rows (Mobile) */}
      <div className="rounded-xl border border-sky-900/45 bg-[#061329] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Building2 className="h-9 w-9 text-slate-600 mx-auto" />
            <p className="mt-3 text-base font-semibold text-white">
              Aucun prospect trouvé
            </p>
            <p className="mt-1 text-sm text-slate-400">
              {hasActiveFilters
                ? 'Ajustez vos filtres ou votre recherche pour afficher des résultats.'
                : 'Enregistrez votre première entreprise cible pour démarrer votre suivi commercial.'}
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-lg border border-sky-800/70 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-[#0B1F40] transition-colors cursor-pointer"
                >
                  Réinitialiser les filtres
                </button>
              )}
              <button
                type="button"
                onClick={onAddProspect}
                className="inline-flex items-center gap-2 rounded-lg growth-gradient-bg px-4 py-2 text-xs font-bold text-[#03101F] hover:brightness-105 transition-all cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                Ajouter un prospect
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-sky-900/45 text-[11px] font-semibold tracking-wider text-slate-400 bg-[#040E21]">
                    <th className="py-3 pl-5 pr-3">Entreprise & contact</th>
                    <th className="py-3 px-3">Statut</th>
                    <th className="py-3 px-3">Canal</th>
                    <th className="py-3 px-3">Prochaine relance</th>
                    <th className="py-3 px-3 text-right">Potentiel / mois</th>
                    <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-900/35 text-sm">
                  {filtered.map((p) => {
                    const nextF = getNextOpenFollowUp(p);
                    const due = nextF ? formatRelativeDue(nextF.date) : null;
                    const statusMeta = STATUS_META[p.status];
                    return (
                      <tr
                        key={p.id}
                        className="hover:bg-[#091B38] transition-colors group"
                      >
                        <td className="py-3 pl-5 pr-3 max-w-[340px]">
                          <div className="flex items-center gap-3 min-w-0">
                            <SectorIconBadge sector={p.sector} size="sm" />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => onOpenProspect(p.id)}
                                className="text-left font-semibold text-white hover:text-[#00D4FF] transition-colors truncate block max-w-full cursor-pointer"
                              >
                                {p.companyName}
                              </button>
                              <div className="text-xs text-slate-400 truncate mt-0.5">
                                {SECTOR_MAP[p.sector].shortLabel}
                                {p.city ? ` · ${p.city}` : ''}
                                {p.contactName ? ` · ${p.contactName}` : ''}
                                {p.gdprOptOut && (
                                  <span className="text-rose-400 font-medium"> · Opposition RGPD</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 font-medium text-xs ${statusMeta.textColor}`}>
                            <StatusIcon status={p.status} className="h-3.5 w-3.5" />
                            {statusMeta.label}
                          </span>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Priorité {PRIORITY_LABELS[p.priority].toLowerCase()}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-xs text-slate-300 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <ChannelIcon channel={p.preferredChannel} className="h-3.5 w-3.5 text-slate-400" />
                            {CHANNEL_LABELS[p.preferredChannel]}
                          </span>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          {due ? (
                            <span
                              className={`font-mono text-xs tabular-nums ${
                                due.tone === 'overdue'
                                  ? 'text-rose-400 font-semibold'
                                  : due.tone === 'today'
                                    ? 'text-amber-300 font-semibold'
                                    : due.tone === 'soon'
                                      ? 'text-cyan-300'
                                      : 'text-slate-300'
                              }`}
                            >
                              {due.text}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">Non programmée</span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right font-mono text-xs text-slate-200 tabular-nums whitespace-nowrap">
                          {p.estimatedMonthlyRevenue > 0
                            ? formatCurrencyEUR(p.estimatedMonthlyRevenue)
                            : '—'}
                        </td>

                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenGeneratorForProspect(p.id)}
                              title="Préparer un message"
                              aria-label={`Préparer un message pour ${p.companyName}`}
                              className="p-2 rounded-md text-slate-300 hover:text-[#00D4FF] hover:bg-[#0E274A] transition-colors cursor-pointer"
                            >
                              <MessageSquareText className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditProspect(p.id)}
                              title="Modifier"
                              aria-label={`Modifier ${p.companyName}`}
                              className="p-2 rounded-md text-slate-300 hover:text-white hover:bg-[#0E274A] transition-colors cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenProspect(p.id)}
                              className="rounded-md border border-sky-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#0E274A] hover:text-white transition-colors cursor-pointer"
                            >
                              Fiche
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <ul className="md:hidden divide-y divide-sky-900/35">
              {filtered.map((p) => {
                const nextF = getNextOpenFollowUp(p);
                const due = nextF ? formatRelativeDue(nextF.date) : null;
                const statusMeta = STATUS_META[p.status];
                return (
                  <li key={p.id} className="p-4 hover:bg-[#091B38] transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenProspect(p.id)}
                        className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                      >
                        <SectorIconBadge sector={p.sector} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {p.companyName}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400 truncate">
                            {SECTOR_MAP[p.sector].shortLabel}
                            {p.city ? ` · ${p.city}` : ''}
                          </div>
                        </div>
                      </button>
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${statusMeta.textColor}`}>
                        <StatusIcon status={p.status} className="h-3 w-3" />
                        {statusMeta.shortLabel}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-xs">
                      <span className="text-slate-400 truncate">
                        {p.contactName || CHANNEL_LABELS[p.preferredChannel]}
                        {due ? (
                          <span
                            className={`ml-2 font-mono tabular-nums ${
                              due.tone === 'overdue'
                                ? 'text-rose-400 font-semibold'
                                : due.tone === 'today'
                                  ? 'text-amber-300'
                                  : 'text-cyan-300'
                            }`}
                          >
                            · {due.text}
                          </span>
                        ) : null}
                      </span>
                      <span className="font-mono text-slate-200 tabular-nums shrink-0 ml-2">
                        {p.estimatedMonthlyRevenue > 0
                          ? formatCurrencyEUR(p.estimatedMonthlyRevenue)
                          : '—'}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenProspect(p.id)}
                        className="flex-1 rounded-md border border-sky-800/70 py-2 text-xs font-semibold text-slate-100 hover:bg-[#0E274A]"
                      >
                        Ouvrir la fiche
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenGeneratorForProspect(p.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0B2245] border border-cyan-500/35 py-2 text-xs font-semibold text-cyan-200 hover:bg-[#102E5C]"
                      >
                        <MessageSquareText className="h-3.5 w-3.5" />
                        Message
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
