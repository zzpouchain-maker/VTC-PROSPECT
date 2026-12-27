import { Download } from 'lucide-react';
import {
  CHANNEL_LABELS,
  ContactChannel,
  OUTCOME_META,
  Prospect,
  SECTORS,
} from '../types/prospect';
import { exportProspectsCSV, formatCurrencyEUR } from '../utils/storage';

interface StatsViewProps {
  prospects: Prospect[];
}

export function StatsView({ prospects }: StatsViewProps) {
  const active = prospects.filter((p) => p.status !== 'archive' && p.status !== 'perdu');
  const lost = prospects.filter((p) => p.status === 'perdu');
  const total = active.length;

  const byStatus = {
    a_contacter: active.filter((p) => p.status === 'a_contacter'),
    contacte: active.filter((p) => p.status === 'contacte'),
    relance: active.filter((p) => p.status === 'relance'),
    client: active.filter((p) => p.status === 'client'),
  };

  const engagedCount =
    byStatus.contacte.length + byStatus.relance.length + byStatus.client.length;
  const conversionGlobal = total > 0 ? Math.round((byStatus.client.length / total) * 100) : 0;
  const decidedCount = byStatus.client.length + lost.length;
  const conversionEngaged =
    decidedCount > 0 ? Math.round((byStatus.client.length / decidedCount) * 100) : 0;

  const revClient = byStatus.client.reduce((s, p) => s + (p.estimatedMonthlyRevenue || 0), 0);
  const revLost = lost.reduce((s, p) => s + (p.estimatedMonthlyRevenue || 0), 0);
  const revPipeline = [...byStatus.contacte, ...byStatus.relance].reduce(
    (s, p) => s + (p.estimatedMonthlyRevenue || 0),
    0,
  );
  const revToExplore = byStatus.a_contacter.reduce((s, p) => s + (p.estimatedMonthlyRevenue || 0), 0);

  const lostReasonRows = Array.from(
    lost.reduce((map, p) => {
      const key = p.lostReason?.trim() || 'Non précisé';
      map.set(key, (map.get(key) || 0) + 1);
      return map;
    }, new Map<string, number>()),
  ).sort((a, b) => b[1] - a[1]);

  // Total recorded actions
  const allActions = prospects.flatMap((p) => p.history.filter((h) => h.type === 'action'));

  // Activity over last 6 weeks (SVG bar chart)
  const weeklyActivity = (() => {
    const now = new Date();
    const weeks: { label: string; actions: number; created: number }[] = [];
    for (let w = 5; w >= 0; w--) {
      const end = new Date(now);
      end.setDate(now.getDate() - w * 7);
      end.setHours(23, 59, 59, 999);
      const start = new Date(end);
      start.setDate(end.getDate() - 6);
      start.setHours(0, 0, 0, 0);

      const actions = allActions.filter((a) => {
        const t = new Date(a.date).getTime();
        return t >= start.getTime() && t <= end.getTime();
      }).length;

      const created = prospects.filter((p) => {
        const t = new Date(p.createdAt).getTime();
        return t >= start.getTime() && t <= end.getTime();
      }).length;

      const label = start.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
      weeks.push({ label, actions, created });
    }
    return weeks;
  })();

  const maxWeekVal = Math.max(2, ...weeklyActivity.map((w) => Math.max(w.actions, w.created)));

  // Sector breakdown table
  const sectorStats = SECTORS.map((s) => {
    const list = active.filter((p) => p.sector === s.id);
    const clients = list.filter((p) => p.status === 'client').length;
    const revenue = list.reduce((sum, p) => sum + (p.estimatedMonthlyRevenue || 0), 0);
    const clientRev = list
      .filter((p) => p.status === 'client')
      .reduce((sum, p) => sum + (p.estimatedMonthlyRevenue || 0), 0);
    return {
      meta: s,
      count: list.length,
      clients,
      conv: list.length > 0 ? Math.round((clients / list.length) * 100) : 0,
      revenue,
      clientRev,
    };
  })
    .filter((row) => row.count > 0)
    .sort((a, b) => b.revenue - a.revenue || b.count - a.count);

  // Channel performance
  const channelStats = (Object.keys(CHANNEL_LABELS) as ContactChannel[]).map((ch) => {
    const count = allActions.filter((a) => a.channel === ch).length;
    const positive = allActions.filter((a) => a.channel === ch && a.outcome === 'positif').length;
    return {
      channel: ch,
      label: CHANNEL_LABELS[ch],
      count,
      positive,
      rate: count > 0 ? Math.round((positive / count) * 100) : 0,
    };
  });
  const maxChannelCount = Math.max(1, ...channelStats.map((c) => c.count));

  // Funnel steps
  const funnel = [
    { label: 'Total prospects actifs', value: total, color: '#64748B' },
    { label: 'Contactés ou engagés', value: engagedCount, color: '#0EA5E9' },
    {
      label: 'En relance / signés',
      value: byStatus.relance.length + byStatus.client.length,
      color: '#00D4FF',
    },
    { label: 'Clients signés', value: byStatus.client.length, color: '#22C55E' },
  ];
  const maxFunnel = Math.max(1, total);

  // Outcome counts
  const outcomeRows = (Object.keys(OUTCOME_META) as (keyof typeof OUTCOME_META)[])
    .map((key) => ({
      key,
      label: OUTCOME_META[key].label,
      color: OUTCOME_META[key].textColor,
      count: allActions.filter((a) => a.outcome === key).length,
    }))
    .filter((r) => r.count > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white">
            Mes résultats
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Voyez d’un coup d’œil ce qui vous rapporte le plus de clients.
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportProspectsCSV(prospects)}
          className="inline-flex items-center gap-2 rounded-lg border border-sky-800/70 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-[#0B1F40] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-slate-400" />
          Exporter les données CSV
        </button>
      </div>

      {/* Revenue summary strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-sky-900/45 bg-[#061329] divide-y lg:divide-y-0 lg:divide-x divide-sky-900/45 overflow-hidden">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-400">CA mensuel signé</div>
          <div className="mt-2 font-mono text-2xl lg:text-3xl font-semibold text-lime-300 tabular-nums">
            {formatCurrencyEUR(revClient)}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            {byStatus.client.length} client{byStatus.client.length > 1 ? 's' : ''} actif{byStatus.client.length > 1 ? 's' : ''}
          </div>
        </div>

        <div className="p-5 border-l border-sky-900/45 lg:border-l-0">
          <div className="text-xs font-medium text-slate-400">En discussion</div>
          <div className="mt-2 font-mono text-2xl lg:text-3xl font-semibold text-[#00D4FF] tabular-nums">
            {formatCurrencyEUR(revPipeline)}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            {byStatus.contacte.length + byStatus.relance.length} contacts en cours
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-400">Potentiel à explorer</div>
          <div className="mt-2 font-mono text-2xl lg:text-3xl font-semibold text-slate-100 tabular-nums">
            {formatCurrencyEUR(revToExplore)}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            {byStatus.a_contacter.length} à contacter
          </div>
        </div>

        <div className="p-5 border-l border-sky-900/45 lg:border-l-0">
          <div className="text-xs font-medium text-slate-400">Clients perdus</div>
          <div className="mt-2 font-mono text-2xl lg:text-3xl font-semibold text-rose-300 tabular-nums">
            {lost.length}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            {revLost > 0 ? `${formatCurrencyEUR(revLost)} / mois · ` : ''}
            {decidedCount > 0 ? `${conversionEngaged}% gagnés` : `${conversionGlobal}% conv.`}
          </div>
        </div>
      </section>

      {/* 2-col visual charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Funnel (5 cols) */}
        <section className="xl:col-span-5 rounded-xl border border-sky-900/45 bg-[#061329] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">Progression des contacts</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              De la première prise de contact jusqu’au client signé
            </p>
          </div>
          <div className="space-y-4 pt-1">
            {funnel.map((step) => {
              const pct = total > 0 ? Math.round((step.value / maxFunnel) * 100) : 0;
              return (
                <div key={step.label}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-200 font-medium">{step.label}</span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {step.value} ({pct}%)
                    </span>
                  </div>
                  <div className="h-6 rounded-md bg-[#040E21] overflow-hidden border border-sky-900/35">
                    <div
                      className="h-full rounded-md transition-all"
                      style={{
                        width: `${step.value > 0 ? Math.max(6, (step.value / maxFunnel) * 100) : 0}%`,
                        backgroundColor: step.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Weekly activity SVG chart (7 cols) */}
        <section className="xl:col-span-7 rounded-xl border border-sky-900/45 bg-[#061329] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Activité sur 6 semaines
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Prises de contact et nouveaux prospects ajoutés
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#00D4FF]" />
                Actions
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                Nouveaux prospects
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 540 210"
              className="w-full h-[210px] min-w-[380px]"
              role="img"
              aria-label="Graphique de l'activité commerciale des 6 dernières semaines"
            >
              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = 20 + (1 - ratio) * 150;
                const val = Math.round(maxWeekVal * ratio);
                return (
                  <g key={ratio}>
                    <line
                      x1="34"
                      x2="528"
                      y1={y}
                      y2={y}
                      stroke="rgba(14, 165, 233, 0.14)"
                      strokeDasharray={ratio === 0 ? undefined : '3 3'}
                    />
                    <text
                      x="26"
                      y={y + 4}
                      textAnchor="end"
                      fill="#64748B"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {weeklyActivity.map((w, idx) => {
                const groupX = 56 + idx * 78;
                const hActions = (w.actions / maxWeekVal) * 150;
                const hCreated = (w.created / maxWeekVal) * 150;
                return (
                  <g key={w.label}>
                    <rect
                      x={groupX}
                      y={170 - hActions}
                      width="20"
                      height={Math.max(2, hActions)}
                      rx="3"
                      fill="#00D4FF"
                    />
                    <rect
                      x={groupX + 25}
                      y={170 - hCreated}
                      width="20"
                      height={Math.max(2, hCreated)}
                      rx="3"
                      fill="#22C55E"
                    />
                    <text
                      x={groupX + 22}
                      y="192"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {w.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>
      </div>

      {/* Bottom 2-col: Sectors table + Channels */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 rounded-xl border border-sky-900/45 bg-[#061329] overflow-hidden">
          <div className="px-5 py-4 border-b border-sky-900/40">
            <h2 className="text-base font-semibold text-white">Performance par secteur</h2>
          </div>
          {sectorStats.length === 0 ? (
            <div className="px-5 py-8 text-sm text-slate-400">Aucune donnée disponible.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#040E21] border-b border-sky-900/40 text-[11px] font-semibold text-slate-400">
                    <th className="py-2.5 pl-5 pr-3">Secteur</th>
                    <th className="py-2.5 px-3 text-right">Prospects</th>
                    <th className="py-2.5 px-3 text-right">Clients</th>
                    <th className="py-2.5 px-3 text-right">Taux</th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Potentiel / mois</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-900/35">
                  {sectorStats.map((row) => (
                    <tr key={row.meta.id} className="hover:bg-[#091B38] transition-colors">
                      <td className="py-3 pl-5 pr-3 font-medium text-slate-100">
                        {row.meta.shortLabel}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-300 tabular-nums">
                        {row.count}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-lime-300 tabular-nums">
                        {row.clients}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-300 tabular-nums">
                        {row.conv}%
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono text-xs text-white tabular-nums">
                        {formatCurrencyEUR(row.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="xl:col-span-5 rounded-xl border border-sky-900/45 bg-[#061329] p-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-white">Canaux de contact utilisés</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Basé sur {allActions.length} action{allActions.length > 1 ? 's' : ''} enregistrée{allActions.length > 1 ? 's' : ''}
            </p>
          </div>
          <div className="space-y-3.5">
            {channelStats.map((c) => (
              <div key={c.channel}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-200">{c.label}</span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    {c.count} action{c.count > 1 ? 's' : ''}
                    {c.positive > 0 ? ` · ${c.positive} positif${c.positive > 1 ? 's' : ''}` : ''}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#0C203D] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#00D4FF]"
                    style={{ width: `${c.count > 0 ? (c.count / maxChannelCount) * 100 : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {outcomeRows.length > 0 && (
            <div className="pt-4 border-t border-sky-900/40">
              <h3 className="text-xs font-semibold text-slate-300 mb-2.5">
                Résultats des échanges
              </h3>
              <ul className="space-y-1.5 text-xs">
                {outcomeRows.map((o) => (
                  <li key={o.key} className="flex items-center justify-between">
                    <span className={o.color}>{o.label}</span>
                    <span className="font-mono text-slate-200 tabular-nums">{o.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {lostReasonRows.length > 0 && (
            <div className="pt-4 border-t border-sky-900/40">
              <h3 className="text-xs font-semibold text-rose-300 mb-2.5">
                Motifs des clients perdus
              </h3>
              <ul className="space-y-1.5 text-xs">
                {lostReasonRows.map(([reason, count]) => (
                  <li key={reason} className="flex items-center justify-between gap-2">
                    <span className="text-slate-300 truncate">{reason}</span>
                    <span className="font-mono text-rose-300 tabular-nums shrink-0">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
