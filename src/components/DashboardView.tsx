import { useState } from 'react';
import {
  ArrowRight,
  Award,
  Building2,
  CalendarClock,
  Check,
  Download,
  MapPin,
  MessageSquareText,
  Plus,
  TrendingUp,
} from 'lucide-react';
import {
  AppRoute,
  CHANNEL_LABELS,
  Prospect,
  SECTOR_MAP,
  SECTORS,
  SectorId,
  STATUS_META,
} from '../types/prospect';
import { FEATURED_SECTOR_CARDS, HERO_BANNER_IMAGE } from '../data/visuals';
import { ChannelIcon, SectorIconBadge } from './SectorIcon';
import {
  daysDifferenceFromToday,
  exportProspectsCSV,
  formatCurrencyEUR,
  formatDateShortFR,
  formatRelativeDue,
} from '../utils/storage';

interface DashboardViewProps {
  prospects: Prospect[];
  onNavigate: (route: AppRoute) => void;
  onExploreNearbySector: (sector: SectorId) => void;
  onOpenProspect: (id: string) => void;
  onOpenGeneratorForProspect: (id: string) => void;
  onCompleteFollowUp: (prospectId: string, followUpId: string) => void;
  onPostponeFollowUp: (prospectId: string, followUpId: string, days: number) => void;
}

export function DashboardView({
  prospects,
  onNavigate,
  onExploreNearbySector,
  onOpenProspect,
  onOpenGeneratorForProspect,
  onCompleteFollowUp,
  onPostponeFollowUp,
}: DashboardViewProps) {
  const [heroError, setHeroError] = useState(false);

  const activeProspects = prospects.filter((p) => p.status !== 'archive' && p.status !== 'perdu');
  const lostProspects = prospects.filter((p) => p.status === 'perdu');
  const toContact = activeProspects.filter((p) => p.status === 'a_contacter');
  const contacted = activeProspects.filter((p) => p.status === 'contacte');
  const inFollowUp = activeProspects.filter((p) => p.status === 'relance');
  const clients = activeProspects.filter((p) => p.status === 'client');

  const conversionRate =
    activeProspects.length > 0
      ? Math.round((clients.length / activeProspects.length) * 100)
      : 0;

  const clientRevenue = clients.reduce((sum, p) => sum + (p.estimatedMonthlyRevenue || 0), 0);
  const pipelineRevenue = [...contacted, ...inFollowUp].reduce(
    (sum, p) => sum + (p.estimatedMonthlyRevenue || 0),
    0,
  );

  const dueFollowUps = activeProspects
    .flatMap((p) =>
      p.followUps
        .filter((f) => !f.done)
        .map((f) => ({ prospect: p, followUp: f, diff: daysDifferenceFromToday(f.date) })),
    )
    .sort((a, b) => a.followUp.date.localeCompare(b.followUp.date));

  const urgentFollowUps = dueFollowUps.filter((item) => item.diff <= 3);
  const overdueCount = dueFollowUps.filter((item) => item.diff < 0).length;

  const recentActivities = prospects
    .flatMap((p) =>
      p.history.map((h) => ({
        prospectId: p.id,
        companyName: p.companyName,
        sector: p.sector,
        entry: h,
      })),
    )
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date))
    .slice(0, 6);

  const sectorRows = SECTORS.map((s) => {
    const list = activeProspects.filter((p) => p.sector === s.id);
    const signed = list.filter((p) => p.status === 'client').length;
    const rev = list.reduce((sum, p) => sum + (p.estimatedMonthlyRevenue || 0), 0);
    return { meta: s, count: list.length, signed, revenue: rev };
  })
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count || b.revenue - a.revenue)
    .slice(0, 5);

  const maxSectorCount = Math.max(1, ...sectorRows.map((r) => r.count));

  const funnelStages = [
    { key: 'a_contacter', label: 'À contacter', count: toContact.length, color: '#64748B' },
    { key: 'contacte', label: 'Contacté', count: contacted.length, color: '#0EA5E9' },
    { key: 'relance', label: 'En relance', count: inFollowUp.length, color: '#00D4FF' },
    { key: 'client', label: 'Clients signés', count: clients.length, color: '#22C55E' },
  ];

  const totalForBar = Math.max(1, activeProspects.length);

  return (
    <div className="space-y-6">
      {/* Visual photographic hero banner with contrast scrim */}
      <section className="relative rounded-xl border border-sky-900/55 overflow-hidden bg-[#061329]">
        {!heroError && (
          <img
            src={HERO_BANNER_IMAGE}
            alt="Chauffeur VTC professionnel devant un hôtel de standing"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#030B1B]/95 via-[#05142C]/85 to-[#05142C]/45"
        />

        <div className="relative z-10 p-6 lg:p-8 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="max-w-2xl">
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-white">
              Transformez vos temps libres en contrats professionnels
            </h1>
            <p className="mt-2.5 text-sm lg:text-[15px] text-slate-200 leading-relaxed">
              {overdueCount > 0 ? (
                <>
                  Vous avez{' '}
                  <span className="font-mono font-semibold text-rose-400 tabular-nums">
                    {overdueCount}
                  </span>{' '}
                  relance{overdueCount > 1 ? 's' : ''} en retard et{' '}
                  <span className="font-mono font-semibold text-[#00D4FF] tabular-nums">
                    {toContact.length}
                  </span>{' '}
                  prospect{toContact.length > 1 ? 's' : ''} à contacter.
                </>
              ) : (
                <>
                  Aucune relance en retard.{' '}
                  <span className="font-mono font-semibold text-[#00D4FF] tabular-nums">
                    {toContact.length}
                  </span>{' '}
                  prospect{toContact.length > 1 ? 's' : ''} prêt{toContact.length > 1 ? 's' : ''} pour un premier contact.
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('nearby')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#082246]/90 border border-cyan-400/50 px-4 py-2.5 text-sm font-semibold text-cyan-100 hover:bg-[#0D3060] transition-colors whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-xs"
            >
              <MapPin className="h-4 w-4 text-[#00D4FF]" />
              Prospecter autour de moi
            </button>
            <button
              type="button"
              onClick={() => onNavigate('generator')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#061833]/85 border border-sky-700/70 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:bg-[#0C254A] transition-colors whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-xs"
            >
              <MessageSquareText className="h-4 w-4 text-sky-300" />
              Message
            </button>
            <button
              type="button"
              onClick={() => onNavigate('add-prospect')}
              className="inline-flex items-center gap-2 rounded-lg growth-gradient-bg px-4 py-2.5 text-sm font-bold text-[#03101F] hover:brightness-105 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Nouveau prospect
            </button>
          </div>
        </div>
      </section>

      {/* KPI strip with subtle functional icons */}
      <section
        aria-label="Indicateurs clés commerciaux"
        className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-sky-900/45 bg-[#061329] divide-y lg:divide-y-0 lg:divide-x divide-sky-900/45 overflow-hidden"
      >
        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Prospects actifs</span>
            <Building2 className="h-4 w-4 text-sky-400/80" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-white tabular-nums">
            {activeProspects.length}
          </div>
          <div className="mt-1.5 text-xs text-slate-400 tabular-nums">
            {toContact.length} à contacter · {inFollowUp.length} en relance
          </div>
        </div>

        <div className="p-5 border-l border-sky-900/45 lg:border-l-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Clients signés</span>
            <Award className="h-4 w-4 text-emerald-400/90" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="font-mono text-3xl font-semibold text-lime-300 tabular-nums">
              {clients.length}
            </span>
            <span className="font-mono text-xs text-emerald-400 tabular-nums">
              {conversionRate}% taux
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-400 tabular-nums">
            {formatCurrencyEUR(clientRevenue)} / mois estimés
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">En discussion</span>
            <TrendingUp className="h-4 w-4 text-[#00D4FF]/90" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-[#00D4FF] tabular-nums">
            {formatCurrencyEUR(pipelineRevenue)}
          </div>
          <div className="mt-1.5 text-xs text-slate-400 tabular-nums">
            {contacted.length + inFollowUp.length} contacts suivis
          </div>
        </div>

        <div className="p-5 border-l border-sky-900/45 lg:border-l-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Relances à traiter</span>
            <CalendarClock
              className={`h-4 w-4 ${overdueCount > 0 ? 'text-rose-400' : 'text-slate-400'}`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span
              className={`font-mono text-3xl font-semibold tabular-nums ${
                overdueCount > 0 ? 'text-rose-400' : 'text-slate-100'
              }`}
            >
              {dueFollowUps.length}
            </span>
            {overdueCount > 0 && (
              <span className="font-mono text-xs text-rose-400 tabular-nums">
                {overdueCount} en retard
              </span>
            )}
          </div>
          <div className="mt-1.5 text-xs text-slate-400">Rappels programmés</div>
        </div>
      </section>

      {/* Featured visual sector cards to explore nearby */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              Secteurs à démarcher autour de vous
            </h2>
            <p className="text-xs text-slate-400">
              Cliquez sur un secteur pour afficher les établissements proches sur la carte
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('nearby')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00D4FF] hover:text-cyan-200 whitespace-nowrap cursor-pointer"
          >
            Ouvrir la carte
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {FEATURED_SECTOR_CARDS.map((card) => (
            <button
              key={card.sector}
              type="button"
              onClick={() => onExploreNearbySector(card.sector)}
              className="group relative h-36 rounded-xl border border-sky-900/50 overflow-hidden bg-[#061329] text-left cursor-pointer hover:border-cyan-400/60 transition-colors"
            >
              <img
                src={card.image}
                alt={card.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#020A18]/95 via-[#030D20]/60 to-transparent"
              />
              <div className="relative z-10 h-full p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <SectorIconBadge sector={card.sector} size="sm" />
                  <ArrowRight className="h-4 w-4 text-slate-200 opacity-75 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white leading-snug">
                    {card.title}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    {card.subtitle}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 rounded-xl border border-sky-900/45 bg-[#061329] overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-sky-900/40">
            <div>
              <h2 className="text-base font-semibold text-white">
                Relances prioritaires
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Actions en retard et échéances des 3 prochains jours
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('followups')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00D4FF] hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tout voir
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {urgentFollowUps.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <CalendarClock className="h-8 w-8 text-slate-600 mx-auto" />
              <p className="mt-3 text-sm font-medium text-slate-200">
                Aucune relance urgente sur les 3 prochains jours
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Profitez de ce créneau libre pour repérer des établissements autour de vous.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('nearby')}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0B2245] border border-cyan-500/35 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-[#102E5C] transition-colors cursor-pointer"
              >
                <MapPin className="h-3.5 w-3.5 text-[#00D4FF]" />
                Rechercher autour de moi
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-sky-900/35">
              {urgentFollowUps.slice(0, 6).map(({ prospect, followUp }) => {
                const due = formatRelativeDue(followUp.date);
                const dueColor =
                  due.tone === 'overdue'
                    ? 'text-rose-400'
                    : due.tone === 'today'
                      ? 'text-amber-300'
                      : 'text-cyan-300';
                return (
                  <li
                    key={followUp.id}
                    className="px-5 py-4 hover:bg-[#091B38] transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <SectorIconBadge sector={prospect.sector} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className={`font-mono font-semibold tabular-nums ${dueColor}`}>
                              {due.text}
                            </span>
                            <span className="text-slate-600" aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              <ChannelIcon channel={followUp.channel} className="h-3 w-3" />
                              {CHANNEL_LABELS[followUp.channel]}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenProspect(prospect.id)}
                            className="mt-1 text-left text-[15px] font-semibold text-white hover:text-[#00D4FF] transition-colors truncate block max-w-full cursor-pointer"
                          >
                            {prospect.companyName}
                          </button>
                          <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">
                            {followUp.note}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenGeneratorForProspect(prospect.id)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-sky-800/70 px-2.5 py-1.5 text-xs font-medium text-cyan-200 hover:bg-[#0E274A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <MessageSquareText className="h-3.5 w-3.5" />
                          Message
                        </button>
                        <button
                          type="button"
                          onClick={() => onPostponeFollowUp(prospect.id, followUp.id, 3)}
                          className="rounded-md border border-sky-900/70 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-[#0E274A] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          +3 j
                        </button>
                        <button
                          type="button"
                          onClick={() => onCompleteFollowUp(prospect.id, followUp.id)}
                          aria-label={`Marquer comme terminée la relance pour ${prospect.companyName}`}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1.5 text-xs font-semibold text-lime-300 hover:bg-emerald-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Fait
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="xl:col-span-5 space-y-6">
          <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-base font-semibold text-white">Avancement des contacts</h2>
              <button
                type="button"
                onClick={() => onNavigate('stats')}
                className="text-xs font-semibold text-[#00D4FF] hover:text-cyan-200 transition-colors cursor-pointer"
              >
                Mes résultats
              </button>
            </div>

            <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#0C203D] gap-0.5">
              {funnelStages.map((stage) => {
                if (stage.count === 0) return null;
                const widthPct = (stage.count / totalForBar) * 100;
                return (
                  <div
                    key={stage.key}
                    style={{ width: `${widthPct}%`, backgroundColor: stage.color }}
                    title={`${stage.label} : ${stage.count}`}
                    className="h-full transition-all"
                  />
                );
              })}
            </div>

            <div className="mt-4 divide-y divide-sky-900/35">
              {funnelStages.map((stage) => {
                const pct = Math.round((stage.count / totalForBar) * 100);
                return (
                  <div key={stage.key} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: stage.color }}
                        aria-hidden="true"
                      />
                      <span className="text-slate-200">{stage.label}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                      <span className="text-slate-400">{pct}%</span>
                      <span className="font-semibold text-white w-6 text-right">{stage.count}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {lostProspects.length > 0 && (
              <div className="mt-3 pt-2.5 border-t border-sky-900/35 flex items-center justify-between text-xs">
                <span className="text-rose-300 font-medium">Clients perdus</span>
                <span className="font-mono text-rose-300 tabular-nums">
                  {lostProspects.length}
                </span>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5">
            <h2 className="text-base font-semibold text-white mb-4">
              Secteurs les plus représentés
            </h2>
            {sectorRows.length === 0 ? (
              <p className="text-xs text-slate-400">
                Ajoutez vos premiers prospects pour visualiser la répartition par secteur.
              </p>
            ) : (
              <div className="space-y-3.5">
                {sectorRows.map((row) => (
                  <div key={row.meta.id} className="flex items-center gap-3">
                    <SectorIconBadge sector={row.meta.id} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-xs gap-2 mb-1.5">
                        <span className="text-slate-200 font-medium truncate">
                          {row.meta.shortLabel}
                        </span>
                        <span className="font-mono text-slate-400 tabular-nums shrink-0">
                          {row.count}
                          {row.signed > 0 ? ` · ${row.signed} client` : ''}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#0C203D] overflow-hidden">
                        <div
                          className="h-full growth-gradient-bar rounded-full"
                          style={{ width: `${(row.count / maxSectorCount) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Recent Activity */}
      <section className="rounded-xl border border-sky-900/45 bg-[#061329] overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-sky-900/40">
          <h2 className="text-base font-semibold text-white">Activité récente</h2>
          <button
            type="button"
            onClick={() => exportProspectsCSV(prospects)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Exporter CSV
          </button>
        </div>

        {recentActivities.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-400">
            Aucune action enregistrée pour le moment.
          </div>
        ) : (
          <ul className="divide-y divide-sky-900/35">
            {recentActivities.map((item) => {
              const target = prospects.find((p) => p.id === item.prospectId);
              return (
                <li
                  key={item.entry.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#091B38] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <SectorIconBadge sector={item.sector} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                        <button
                          type="button"
                          onClick={() => onOpenProspect(item.prospectId)}
                          className="font-semibold text-white hover:text-[#00D4FF] transition-colors cursor-pointer"
                        >
                          {item.companyName}
                        </button>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-slate-300 truncate">{item.entry.summary}</span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400 flex items-center gap-1.5">
                        {item.entry.channel && (
                          <>
                            <ChannelIcon channel={item.entry.channel} className="h-3 w-3" />
                            <span>{CHANNEL_LABELS[item.entry.channel]}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{target ? STATUS_META[target.status].label : SECTOR_MAP[item.sector].shortLabel}</span>
                      </div>
                    </div>
                  </div>
                  <div className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                    {formatDateShortFR(item.entry.date)}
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
