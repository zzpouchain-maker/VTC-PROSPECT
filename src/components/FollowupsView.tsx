import { FormEvent, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CalendarPlus,
  Check,
  MessageSquareText,
  Trash2,
} from 'lucide-react';
import {
  CHANNEL_LABELS,
  ContactChannel,
  Prospect,
  SECTOR_MAP,
} from '../types/prospect';
import {
  addDaysISO,
  daysDifferenceFromToday,
  formatDateFR,
  formatRelativeDue,
} from '../utils/storage';
import { ChannelIcon, SectorIconBadge } from './SectorIcon';

interface FollowupsViewProps {
  prospects: Prospect[];
  onOpenProspect: (id: string) => void;
  onOpenGeneratorForProspect: (id: string) => void;
  onAddFollowUp: (prospectId: string, date: string, channel: ContactChannel, note: string) => void;
  onCompleteFollowUp: (prospectId: string, followUpId: string) => void;
  onPostponeFollowUp: (prospectId: string, followUpId: string, days: number) => void;
  onDeleteFollowUp: (prospectId: string, followUpId: string) => void;
}

interface FlatItem {
  prospect: Prospect;
  followUp: Prospect['followUps'][number];
  diff: number;
}

export function FollowupsView({
  prospects,
  onOpenProspect,
  onOpenGeneratorForProspect,
  onAddFollowUp,
  onCompleteFollowUp,
  onPostponeFollowUp,
  onDeleteFollowUp,
}: FollowupsViewProps) {
  const activeProspects = useMemo(
    () => prospects.filter((p) => p.status !== 'archive' && p.status !== 'perdu'),
    [prospects],
  );

  const [newProspectId, setNewProspectId] = useState(activeProspects[0]?.id || '');
  const [newDate, setNewDate] = useState(addDaysISO(undefined, 3));
  const [newChannel, setNewChannel] = useState<ContactChannel>('telephone');
  const [newNote, setNewNote] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);

  const allPending: FlatItem[] = useMemo(() => {
    return activeProspects
      .flatMap((p) =>
        p.followUps
          .filter((f) => !f.done)
          .map((f) => ({ prospect: p, followUp: f, diff: daysDifferenceFromToday(f.date) })),
      )
      .sort((a, b) => a.followUp.date.localeCompare(b.followUp.date));
  }, [activeProspects]);

  const completedItems: FlatItem[] = useMemo(() => {
    return prospects
      .flatMap((p) =>
        p.followUps
          .filter((f) => f.done)
          .map((f) => ({ prospect: p, followUp: f, diff: daysDifferenceFromToday(f.date) })),
      )
      .sort((a, b) =>
        (b.followUp.completedAt || b.followUp.date).localeCompare(
          a.followUp.completedAt || a.followUp.date,
        ),
      )
      .slice(0, 20);
  }, [prospects]);

  const groups = useMemo(() => {
    return [
      {
        id: 'overdue',
        title: 'En retard',
        accent: 'text-rose-400',
        items: allPending.filter((i) => i.diff < 0),
      },
      {
        id: 'today',
        title: 'Aujourd’hui',
        accent: 'text-amber-300',
        items: allPending.filter((i) => i.diff === 0),
      },
      {
        id: 'week',
        title: 'Cette semaine',
        accent: 'text-[#00D4FF]',
        items: allPending.filter((i) => i.diff >= 1 && i.diff <= 7),
      },
      {
        id: 'later',
        title: 'À venir',
        accent: 'text-slate-300',
        items: allPending.filter((i) => i.diff > 7),
      },
    ];
  }, [allPending]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const targetId = newProspectId || activeProspects[0]?.id;
    if (!targetId || !newDate || !newNote.trim()) return;
    onAddFollowUp(targetId, newDate, newChannel, newNote.trim());
    setNewNote('');
  };

  const inputClass =
    'w-full rounded-lg bg-[#040E21] border border-sky-900/60 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF]';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Suivi des relances
          </h1>
          <p className="mt-1 text-sm text-slate-400 tabular-nums">
            {allPending.length} relance{allPending.length > 1 ? 's' : ''} programmée{allPending.length > 1 ? 's' : ''} ·{' '}
            <span className={groups[0].items.length > 0 ? 'text-rose-400 font-semibold' : ''}>
              {groups[0].items.length} en retard
            </span>{' '}
            · {groups[1].items.length} aujourd’hui
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCompleted((v) => !v)}
          className="rounded-lg border border-sky-800/70 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-[#0B1F40] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showCompleted
            ? 'Afficher les relances à faire'
            : `Voir les terminées (${completedItems.length})`}
        </button>
      </div>

      {/* Quick add follow-up bar */}
      {activeProspects.length > 0 && (
        <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-4 lg:p-5">
          <div className="text-xs font-semibold text-slate-300 mb-3">
            Programmer un nouveau rappel
          </div>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <select
              value={newProspectId || activeProspects[0]?.id || ''}
              onChange={(e) => setNewProspectId(e.target.value)}
              aria-label="Prospect"
              className={`${inputClass} md:col-span-3`}
            >
              {activeProspects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.companyName}
                </option>
              ))}
            </select>

            <input
              type="date"
              required
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              aria-label="Date du rappel"
              className={`${inputClass} md:col-span-2 font-mono text-xs`}
            />

            <select
              value={newChannel}
              onChange={(e) => setNewChannel(e.target.value as ContactChannel)}
              aria-label="Canal"
              className={`${inputClass} md:col-span-2`}
            >
              {(Object.keys(CHANNEL_LABELS) as ContactChannel[]).map((ch) => (
                <option key={ch} value={ch}>
                  {CHANNEL_LABELS[ch]}
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Action à effectuer (ex : Rappeler Mme Moreau)"
              aria-label="Action à effectuer"
              className={`${inputClass} md:col-span-3`}
            />

            <button
              type="submit"
              className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg growth-gradient-bg px-4 py-2 text-xs font-bold text-[#03101F] hover:brightness-105 transition-all whitespace-nowrap cursor-pointer"
            >
              <CalendarPlus className="h-4 w-4" />
              Ajouter
            </button>
          </form>
        </section>
      )}

      {showCompleted ? (
        <section className="rounded-xl border border-sky-900/45 bg-[#061329] overflow-hidden">
          <div className="px-5 py-4 border-b border-sky-900/40">
            <h2 className="text-base font-semibold text-white">Relances terminées récemment</h2>
          </div>
          {completedItems.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-400">
              Aucune relance terminée pour l’instant.
            </div>
          ) : (
            <ul className="divide-y divide-sky-900/35">
              {completedItems.map(({ prospect, followUp }) => (
                <li key={followUp.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenProspect(prospect.id)}
                      className="text-sm font-semibold text-slate-200 hover:text-[#00D4FF] truncate block cursor-pointer"
                    >
                      {prospect.companyName}
                    </button>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">{followUp.note}</p>
                  </div>
                  <span className="font-mono text-xs text-emerald-300 tabular-nums shrink-0">
                    Fait · {formatDateFR(followUp.completedAt || followUp.date)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : allPending.length === 0 ? (
        <div className="rounded-xl border border-sky-900/45 bg-[#061329] px-6 py-14 text-center">
          <CalendarCheck2 className="h-9 w-9 text-emerald-400 mx-auto" />
          <p className="mt-3 text-base font-semibold text-white">
            Toutes vos relances sont à jour
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Ajoutez un rappel ci-dessus pour ne laisser aucune opportunité refroidir.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => {
            if (group.items.length === 0) return null;
            return (
              <section
                key={group.id}
                className="rounded-xl border border-sky-900/45 bg-[#061329] overflow-hidden"
              >
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-sky-900/40 bg-[#040E21]">
                  <h2 className={`text-sm font-bold ${group.accent}`}>{group.title}</h2>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {group.items.length}
                  </span>
                </div>
                <ul className="divide-y divide-sky-900/35">
                  {group.items.map(({ prospect, followUp }) => {
                    const due = formatRelativeDue(followUp.date);
                    return (
                      <li
                        key={followUp.id}
                        className="px-5 py-4 hover:bg-[#091B38] transition-colors flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <SectorIconBadge sector={prospect.sector} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                              <span
                                className={`font-mono font-semibold tabular-nums ${group.accent}`}
                              >
                                {due.text} ({formatDateFR(followUp.date)})
                              </span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-slate-300">
                                <ChannelIcon channel={followUp.channel} className="h-3 w-3" />
                                {CHANNEL_LABELS[followUp.channel]}
                              </span>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <span className="text-slate-400">
                                {SECTOR_MAP[prospect.sector].shortLabel}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenProspect(prospect.id)}
                              className="mt-1 text-left text-[15px] font-semibold text-white hover:text-[#00D4FF] transition-colors cursor-pointer"
                            >
                              {prospect.companyName}
                            </button>
                            <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">
                              {followUp.note}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenGeneratorForProspect(prospect.id)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-sky-800/70 px-2.5 py-1.5 text-xs font-medium text-cyan-200 hover:bg-[#0E274A] cursor-pointer"
                          >
                            <MessageSquareText className="h-3.5 w-3.5" />
                            Message
                          </button>
                          <button
                            type="button"
                            onClick={() => onPostponeFollowUp(prospect.id, followUp.id, 3)}
                            className="rounded-md border border-sky-900/70 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-[#0E274A] cursor-pointer"
                          >
                            +3 j
                          </button>
                          <button
                            type="button"
                            onClick={() => onPostponeFollowUp(prospect.id, followUp.id, 7)}
                            className="rounded-md border border-sky-900/70 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-[#0E274A] cursor-pointer"
                          >
                            +7 j
                          </button>
                          <button
                            type="button"
                            onClick={() => onCompleteFollowUp(prospect.id, followUp.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1.5 text-xs font-semibold text-lime-300 hover:bg-emerald-500/25 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Fait
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteFollowUp(prospect.id, followUp.id)}
                            aria-label="Supprimer cette relance"
                            className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
