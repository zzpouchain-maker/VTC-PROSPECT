import { FormEvent, Fragment, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Mail,
  MailOpen,
  MessageSquareReply,
  MessageSquareText,
  Pencil,
  Phone,
  Reply,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  UserX,
} from 'lucide-react';
import {
  CHANNEL_LABELS,
  ContactChannel,
  HistoryEntry,
  InteractionOutcome,
  LOST_REASONS,
  OUTCOME_META,
  PRIORITY_LABELS,
  Prospect,
  ProspectStatus,
  SECTOR_MAP,
  STATUS_META,
} from '../types/prospect';
import {
  addDaysISO,
  buildMailtoHref,
  buildTelHref,
  buildWhatsAppHref,
  formatCurrencyEUR,
  formatDateFR,
  formatRelativeDue,
} from '../utils/storage';
import {
  analyzeProspectReply,
  ensureReplySubject,
  formatDateTimeFR,
} from '../utils/automation';
import { SECTOR_IMAGES } from '../data/visuals';
import { ChannelIcon, SectorIconBadge } from './SectorIcon';

interface LogExtra {
  direction?: 'sortant' | 'entrant';
  subject?: string;
  fullBody?: string;
  replyToId?: string;
  closePendingFollowUps?: boolean;
  setOptOut?: boolean;
  autoActions?: string[];
}

interface ProspectDetailViewProps {
  prospect: Prospect;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onOpenGenerator: () => void;
  onReplyViaGenerator: (replyContext: {
    entryId: string;
    subject?: string;
    excerpt?: string;
    channel?: ContactChannel;
  }) => void;
  onStatusChange: (status: ProspectStatus, lostReason?: string) => void;
  onLogInteraction: (
    channel: ContactChannel,
    outcome: InteractionOutcome,
    summary: string,
    details: string,
    newStatus?: ProspectStatus,
    followUpDate?: string,
    followUpNote?: string,
    extra?: LogExtra,
  ) => void;
  onAddFollowUp: (date: string, channel: ContactChannel, note: string) => void;
  onCompleteFollowUp: (followUpId: string) => void;
  onPostponeFollowUp: (followUpId: string, days: number) => void;
  onDeleteFollowUp: (followUpId: string) => void;
  onToggleOptOut: (optOut: boolean) => void;
}

const WORKFLOW_STEPS: ProspectStatus[] = ['a_contacter', 'contacte', 'relance', 'client'];

export function ProspectDetailView({
  prospect,
  onBack,
  onEdit,
  onDelete,
  onOpenGenerator,
  onReplyViaGenerator,
  onStatusChange,
  onLogInteraction,
  onAddFollowUp,
  onCompleteFollowUp,
  onPostponeFollowUp,
  onDeleteFollowUp,
  onToggleOptOut,
}: ProspectDetailViewProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lostFormOpen, setLostFormOpen] = useState(false);
  const [lostReasonDraft, setLostReasonDraft] = useState(prospect.lostReason || LOST_REASONS[0]);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'contact' | 'echanges' | 'relances'>('contact');

  // Expanded full-message IDs
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [historyFilter, setHistoryFilter] = useState<'all' | 'messages' | 'notes'>('all');
  const [historyView, setHistoryView] = useState<'simple' | 'threads'>('simple');

  // Reply logger (inline or top-level)
  const [replyOpenFor, setReplyOpenFor] = useState<string | 'top' | null>(null);
  const [replyChannel, setReplyChannel] = useState<ContactChannel>(prospect.preferredChannel);
  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [replyOutcome, setReplyOutcome] = useState<InteractionOutcome>('en_attente');
  const [replyStatus, setReplyStatus] = useState<ProspectStatus | ''>('');
  const [replyFollowUpDate, setReplyFollowUpDate] = useState('');
  const [replyFollowUpNote, setReplyFollowUpNote] = useState('');
  const [replyClosePending, setReplyClosePending] = useState(true);
  const [replyOptOut, setReplyOptOut] = useState(false);

  // Interaction logger state
  const [logChannel, setLogChannel] = useState<ContactChannel>(prospect.preferredChannel);
  const [logOutcome, setLogOutcome] = useState<InteractionOutcome>('en_attente');
  const [logSummary, setLogSummary] = useState('');
  const [logDetails, setLogDetails] = useState('');
  const [logAdvanceStatus, setLogAdvanceStatus] = useState<ProspectStatus | ''>('');
  const [logNextDate, setLogNextDate] = useState('');
  const [logNextNote, setLogNextNote] = useState('');

  // Quick follow-up form
  const [fDate, setFDate] = useState(addDaysISO(undefined, 5));
  const [fChannel, setFChannel] = useState<ContactChannel>(prospect.preferredChannel);
  const [fNote, setFNote] = useState('');

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openReplyBox = (target: string | 'top', parent?: HistoryEntry) => {
    setReplyOpenFor(target);
    setReplyChannel(parent?.channel || prospect.preferredChannel);
    setReplySubject(parent?.subject ? ensureReplySubject(parent.subject) : `Re : Partenariat VTC — ${prospect.companyName}`);
    setReplyBody('');
    setReplyOutcome('en_attente');
    setReplyStatus('');
    setReplyFollowUpDate(addDaysISO(undefined, 5));
    setReplyFollowUpNote('Donner suite au dernier échange');
    setReplyClosePending(true);
    setReplyOptOut(false);
    if (parent) {
      setExpandedIds((prev) => ({ ...prev, [parent.id]: true }));
    }
  };

  const replyAnalysis = useMemo(
    () => (replyBody.trim().length >= 8 ? analyzeProspectReply(replyBody) : null),
    [replyBody],
  );

  const handleReplyBodyChange = (text: string) => {
    setReplyBody(text);
    if (text.trim().length >= 8) {
      const analysis = analyzeProspectReply(text);
      setReplyOutcome(analysis.outcome);
      setReplyStatus(analysis.suggestedStatus || '');
      setReplyFollowUpDate(analysis.suggestedFollowUpDate);
      setReplyFollowUpNote(analysis.suggestedFollowUpNote);
      setReplyClosePending(analysis.closePendingFollowUps);
      setReplyOptOut(analysis.suggestOptOut);
    }
  };

  const submitProspectReply = (openGeneratorAfter: boolean) => {
    const cleanBody = replyBody.trim();
    if (!cleanBody) return;

    const parentEntryId =
      replyOpenFor && replyOpenFor !== 'top' ? replyOpenFor : undefined;
    const cleanSubject = replySubject.trim();
    const shortPreview = cleanBody.replace(/\s+/g, ' ').slice(0, 85);
    const summaryText = `Réponse reçue de ${prospect.contactName || prospect.companyName}${
      cleanSubject ? ` — ${cleanSubject}` : ` : ${shortPreview}${cleanBody.length > 85 ? '…' : ''}`
    }`;

    onLogInteraction(
      replyChannel,
      replyOutcome,
      summaryText,
      '',
      replyStatus || undefined,
      !replyOptOut && replyFollowUpDate ? replyFollowUpDate : undefined,
      replyFollowUpNote.trim() || undefined,
      {
        direction: 'entrant',
        subject: cleanSubject || undefined,
        fullBody: cleanBody,
        replyToId: parentEntryId,
        closePendingFollowUps: replyClosePending,
        setOptOut: replyOptOut,
      },
    );

    const savedSubject = cleanSubject;
    const savedChannel = replyChannel;
    const savedExcerpt = cleanBody.slice(0, 260);
    setReplyOpenFor(null);
    setReplyBody('');

    if (openGeneratorAfter && !replyOptOut) {
      onReplyViaGenerator({
        entryId: parentEntryId || `reply-${Date.now()}`,
        subject: savedSubject,
        excerpt: savedExcerpt,
        channel: savedChannel,
      });
    }
  };

  const handleLogSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!logSummary.trim()) return;
    onLogInteraction(
      logChannel,
      logOutcome,
      logSummary.trim(),
      '',
      logAdvanceStatus || undefined,
      logNextDate || undefined,
      logNextNote.trim() || undefined,
      {
        direction: logChannel === 'email' || logChannel === 'whatsapp' || logChannel === 'linkedin' ? 'sortant' : undefined,
        subject: logChannel === 'email' ? logSummary.trim() : undefined,
        fullBody: logDetails.trim() || undefined,
        closePendingFollowUps: Boolean(logNextDate),
      },
    );
    setLogSummary('');
    setLogDetails('');
    setLogAdvanceStatus('');
    setLogNextDate('');
    setLogNextNote('');
  };

  const handleFollowUpSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!fDate || !fNote.trim()) return;
    onAddFollowUp(fDate, fChannel, fNote.trim());
    setFNote('');
  };

  const openFollowUps = [...prospect.followUps]
    .filter((f) => !f.done)
    .sort((a, b) => a.date.localeCompare(b.date));
  const doneFollowUps = [...prospect.followUps]
    .filter((f) => f.done)
    .sort((a, b) => (b.completedAt || b.date).localeCompare(a.completedAt || a.date));

  // Build mail-by-mail threads: group replies under their root parent entry
  const threads = useMemo(() => {
    const filtered = prospect.history.filter((h) => {
      if (historyFilter === 'messages') {
        return h.type === 'action';
      }
      if (historyFilter === 'notes') {
        return h.type !== 'action';
      }
      return true;
    });

    const byId = new Map<string, HistoryEntry>();
    filtered.forEach((entry) => byId.set(entry.id, entry));

    // Resolve root parent ID safely (protect against cycles)
    const resolveRootId = (entry: HistoryEntry): string => {
      let current = entry;
      const seen = new Set<string>([current.id]);
      while (current.replyToId && byId.has(current.replyToId) && !seen.has(current.replyToId)) {
        seen.add(current.replyToId);
        current = byId.get(current.replyToId)!;
      }
      return current.id;
    };

    const grouped = new Map<string, { root: HistoryEntry; replies: HistoryEntry[]; latestDate: string }>();

    filtered.forEach((entry) => {
      const rootId = resolveRootId(entry);
      const root = byId.get(rootId)!;
      if (!grouped.has(rootId)) {
        grouped.set(rootId, { root, replies: [], latestDate: root.date });
      }
      const bucket = grouped.get(rootId)!;
      if (entry.id !== rootId) {
        bucket.replies.push(entry);
      }
      if (entry.date.localeCompare(bucket.latestDate) > 0) {
        bucket.latestDate = entry.date;
      }
    });

    return Array.from(grouped.values())
      .map((t) => ({
        ...t,
        replies: t.replies.sort((a, b) => a.date.localeCompare(b.date)),
      }))
      .sort((a, b) => b.latestDate.localeCompare(a.latestDate));
  }, [prospect.history, historyFilter]);

  const sortedHistory = useMemo(() => {
    const filtered = prospect.history.filter((h) => {
      if (historyFilter === 'messages') return h.type === 'action';
      if (historyFilter === 'notes') return h.type !== 'action';
      return true;
    });
    return [...filtered].sort((a, b) => b.date.localeCompare(a.date));
  }, [prospect.history, historyFilter]);

  const latestExchange = useMemo(() => {
    const allSorted = [...prospect.history].sort((a, b) => b.date.localeCompare(a.date));
    return allSorted.find((h) => h.type === 'action') || allSorted[0] || null;
  }, [prospect.history]);

  const recentPreviewRows = useMemo(
    () => [...prospect.history].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3),
    [prospect.history],
  );

  const getHistoryRowStatus = (h: HistoryEntry): { label: string; className: string; dot: string } => {
    if (h.direction === 'entrant') {
      return {
        label: 'Reçu (lui)',
        className: 'bg-emerald-500/15 text-lime-300 ring-1 ring-emerald-400/35',
        dot: 'bg-lime-400',
      };
    }
    if (h.direction === 'sortant') {
      return {
        label: 'Envoyé (nous)',
        className: 'bg-cyan-500/15 text-[#00D4FF] ring-1 ring-cyan-400/35',
        dot: 'bg-[#00D4FF]',
      };
    }
    if (h.type === 'statut') {
      return {
        label: 'Statut',
        className: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/35',
        dot: 'bg-amber-400',
      };
    }
    if (h.type === 'relance_terminee') {
      return {
        label: 'Relance faite',
        className: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30',
        dot: 'bg-emerald-400',
      };
    }
    if (h.type === 'note') {
      return {
        label: 'Note',
        className: 'bg-slate-700/40 text-slate-300 ring-1 ring-slate-600/40',
        dot: 'bg-slate-400',
      };
    }
    return {
      label: 'Action',
      className: 'bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-400/30',
      dot: 'bg-[#00D4FF]',
    };
  };

  const websiteHref = prospect.website
    ? prospect.website.startsWith('http')
      ? prospect.website
      : `https://${prospect.website}`
    : '';

  const inputClass =
    'w-full rounded-lg bg-[#040E21] border border-sky-900/60 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF]';

  const renderReplyComposer = (parent?: HistoryEntry) => (
    <div className="mt-3 rounded-xl border border-emerald-500/35 bg-[#040E21] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-lime-300">
          <MessageSquareReply className="h-4 w-4 text-emerald-400" />
          {parent
            ? 'Enregistrer la réponse reçue dans ce fil'
            : 'Enregistrer une réponse reçue du prospect'}
        </div>
        <button
          type="button"
          onClick={() => setReplyOpenFor(null)}
          className="text-xs text-slate-400 hover:text-white cursor-pointer"
        >
          Fermer
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <select
          value={replyChannel}
          onChange={(e) => setReplyChannel(e.target.value as ContactChannel)}
          aria-label="Canal de la réponse"
          className={`${inputClass} text-xs`}
        >
          {(Object.keys(CHANNEL_LABELS) as ContactChannel[]).map((ch) => (
            <option key={ch} value={ch}>
              {CHANNEL_LABELS[ch]}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={replySubject}
          onChange={(e) => setReplySubject(e.target.value)}
          placeholder="Objet du mail (ex : Re : Partenariat VTC)"
          className={`${inputClass} sm:col-span-2 text-xs`}
        />
      </div>

      <textarea
        rows={5}
        value={replyBody}
        onChange={(e) => handleReplyBodyChange(e.target.value)}
        placeholder="Collez ici la réponse complète du prospect — le résultat, le statut et la prochaine relance seront détectés automatiquement…"
        className={`${inputClass} text-xs leading-relaxed`}
      />

      {replyAnalysis && (
        <div className="rounded-lg border border-cyan-500/30 bg-[#081A36] px-3 py-2 text-xs text-cyan-200 flex flex-wrap items-center gap-x-2 gap-y-1">
          <Sparkles className="h-3.5 w-3.5 text-[#00D4FF] shrink-0" />
          <span className="font-semibold">{replyAnalysis.summaryLabel}</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-300">{replyAnalysis.highlights.join(' · ')}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <select
          value={replyOutcome}
          onChange={(e) => setReplyOutcome(e.target.value as InteractionOutcome)}
          aria-label="Résultat détecté"
          className={`${inputClass} text-xs`}
        >
          {(Object.keys(OUTCOME_META) as InteractionOutcome[]).map((out) => (
            <option key={out} value={out}>
              {OUTCOME_META[out].label}
            </option>
          ))}
        </select>
        <select
          value={replyStatus}
          onChange={(e) => setReplyStatus(e.target.value as ProspectStatus | '')}
          aria-label="Statut automatique"
          className={`${inputClass} text-xs`}
        >
          <option value="">Garder le statut ({STATUS_META[prospect.status].shortLabel})</option>
          {[...WORKFLOW_STEPS, 'perdu' as ProspectStatus, 'archive' as ProspectStatus].map((st) => (
            <option key={st} value={st}>
              Passer en : {STATUS_META[st].label}
            </option>
          ))}
        </select>
        <input
          type="date"
          disabled={replyOptOut}
          value={replyFollowUpDate}
          onChange={(e) => setReplyFollowUpDate(e.target.value)}
          aria-label="Date du prochain rappel"
          className={`${inputClass} text-xs font-mono disabled:opacity-40`}
        />
      </div>

      {!replyOptOut && replyFollowUpDate && (
        <input
          type="text"
          value={replyFollowUpNote}
          onChange={(e) => setReplyFollowUpNote(e.target.value)}
          placeholder="Objet de la relance automatique..."
          className={`${inputClass} text-xs`}
        />
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
        {openFollowUps.length > 0 && (
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={replyClosePending}
              onChange={(e) => setReplyClosePending(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[#00D4FF]"
            />
            Clôturer automatiquement les {openFollowUps.length} relance{openFollowUps.length > 1 ? 's' : ''} en attente
          </label>
        )}
        <label className="inline-flex items-center gap-1.5 cursor-pointer text-rose-300">
          <input
            type="checkbox"
            checked={replyOptOut}
            onChange={(e) => setReplyOptOut(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-rose-500"
          />
          Ne plus contacter (arrête les relances)
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          disabled={!replyBody.trim()}
          onClick={() => submitProspectReply(false)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2245] border border-cyan-500/40 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-[#102E5C] disabled:opacity-40 cursor-pointer"
        >
          <Check className="h-3.5 w-3.5" />
          Enregistrer la réponse
        </button>
        {!replyOptOut && (
          <button
            type="button"
            disabled={!replyBody.trim()}
            onClick={() => submitProspectReply(true)}
            className="inline-flex items-center gap-1.5 rounded-lg growth-gradient-bg px-4 py-2 text-xs font-bold text-[#03101F] hover:brightness-105 disabled:opacity-40 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            Enregistrer & préparer ma réponse
          </button>
        )}
      </div>
    </div>
  );

  const renderHistoryCard = (h: HistoryEntry, isReply: boolean, rootId: string) => {
    const fullText = (h.fullBody || h.details || '').trim();
    const hasLongText = fullText.length > 110 || fullText.includes('\n');
    const isExpanded = Boolean(expandedIds[h.id]);
    const isIncoming = h.direction === 'entrant';
    const isOutgoing = h.direction === 'sortant';

    const borderTone = isIncoming
      ? 'border-emerald-500/40 bg-emerald-950/15'
      : isOutgoing
        ? 'border-cyan-500/30 bg-[#040E21]'
        : 'border-sky-900/45 bg-[#040E21]/70';

    return (
      <div
        key={h.id}
        className={`rounded-xl border p-3.5 transition-colors ${borderTone}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {isIncoming ? (
              <span className="inline-flex items-center gap-1 font-semibold text-lime-300">
                <MailOpen className="h-3.5 w-3.5" />
                Réponse reçue
              </span>
            ) : isOutgoing ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#00D4FF]">
                <Send className="h-3 w-3" />
                Envoyé
              </span>
            ) : null}

            {h.channel && (
              <>
                {(isIncoming || isOutgoing) && <span className="text-slate-600" aria-hidden="true">·</span>}
                <span className="inline-flex items-center gap-1 text-slate-300 font-medium">
                  <ChannelIcon channel={h.channel} className="h-3 w-3 text-slate-400" />
                  {CHANNEL_LABELS[h.channel]}
                </span>
              </>
            )}

            {h.outcome && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className={OUTCOME_META[h.outcome].textColor}>
                  {OUTCOME_META[h.outcome].label}
                </span>
              </>
            )}
          </div>

          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {formatDateTimeFR(h.date)}
          </span>
        </div>

        {/* Summary / subject */}
        <button
          type="button"
          onClick={() => (fullText ? toggleExpand(h.id) : undefined)}
          className={`mt-1.5 w-full text-left flex items-start justify-between gap-2 ${
            fullText ? 'cursor-pointer group' : 'cursor-default'
          }`}
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white group-hover:text-cyan-200 transition-colors">
              {h.subject || h.summary}
            </div>
            {h.subject && h.summary && h.summary !== h.subject && (
              <div className="text-[11.5px] text-slate-400 mt-0.5">{h.summary}</div>
            )}
          </div>
          {fullText && (
            <span className="inline-flex items-center gap-1 shrink-0 text-[11px] font-medium text-[#00D4FF] mt-0.5">
              {isExpanded ? (
                <>
                  Réduire
                  <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Voir en entier
                  <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </span>
          )}
        </button>

        {/* Preview or full message body */}
        {fullText && (
          <div className="mt-2">
            {isExpanded ? (
              <div className="rounded-lg bg-[#061329] border border-sky-900/50 p-3.5 text-xs sm:text-[13px] text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                {fullText}
              </div>
            ) : (
              <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                {fullText.replace(/\s+/g, ' ')}
                {hasLongText ? '' : ''}
              </p>
            )}
          </div>
        )}

        {/* Trace of automatic actions */}
        {h.autoActions && h.autoActions.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <Sparkles className="h-3 w-3 text-[#00D4FF] shrink-0" />
            <span>Auto : {h.autoActions.join(' · ')}</span>
          </div>
        )}

        {/* Action bar on messages */}
        {h.type === 'action' && (
          <div className="mt-2.5 pt-2 border-t border-sky-900/30 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px]">
            {fullText && (
              <button
                type="button"
                onClick={() => handleCopy(h.id, h.subject ? `Objet : ${h.subject}\n\n${fullText}` : fullText)}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
              >
                {copiedField === h.id ? (
                  <>
                    <Check className="h-3 w-3 text-lime-300" />
                    Copié
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copier le message
                  </>
                )}
              </button>
            )}

            {!isIncoming && (
              <button
                type="button"
                onClick={() => openReplyBox(rootId, h)}
                className="inline-flex items-center gap-1 font-medium text-emerald-300 hover:text-lime-200 cursor-pointer"
              >
                <MessageSquareReply className="h-3.5 w-3.5" />
                Enregistrer la réponse reçue
              </button>
            )}

            {!prospect.gdprOptOut && (
              <button
                type="button"
                onClick={() =>
                  onReplyViaGenerator({
                    entryId: isReply ? rootId : h.id,
                    subject: h.subject || h.summary,
                    excerpt: fullText.slice(0, 260),
                    channel: h.channel,
                  })
                }
                className="inline-flex items-center gap-1 font-medium text-[#00D4FF] hover:text-cyan-200 cursor-pointer"
              >
                <Reply className="h-3.5 w-3.5" />
                {isIncoming ? 'Préparer ma réponse' : 'Relancer via Générateur'}
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Photographic header banner */}
      <div className="relative rounded-xl border border-sky-900/50 overflow-hidden bg-[#061329]">
        <img
          src={SECTOR_IMAGES[prospect.sector]}
          alt={SECTOR_MAP[prospect.sector].label}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#030A18]/95 via-[#05142B]/85 to-[#05142B]/65"
        />
        <div className="relative z-10 p-5 lg:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Retour à la liste"
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#040E21]/80 border border-sky-800/70 text-slate-200 hover:bg-[#0B1F40] hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <SectorIconBadge sector={prospect.sector} size="lg" />
            <div className="min-w-0">
              <h1 className="text-2xl lg:text-[26px] font-bold tracking-tight text-white">
                {prospect.companyName}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300">
                <span>{SECTOR_MAP[prospect.sector].label}</span>
                {prospect.city && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{prospect.city}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Priorité {PRIORITY_LABELS[prospect.priority].toLowerCase()}</span>
                {prospect.estimatedMonthlyRevenue > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-white tabular-nums">
                      {formatCurrencyEUR(prospect.estimatedMonthlyRevenue)} / mois estimés
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!prospect.gdprOptOut && prospect.status === 'a_contacter' && (
              <button
                type="button"
                onClick={onOpenGenerator}
                className="inline-flex items-center gap-2 rounded-lg growth-gradient-bg px-4 py-2 text-sm font-bold text-[#03101F] hover:brightness-105 transition-all whitespace-nowrap cursor-pointer"
              >
                <Send className="h-4 w-4" />
                Envoyer le 1er message
              </button>
            )}
            {!prospect.gdprOptOut && prospect.status === 'contacte' && (
              <>
                <button
                  type="button"
                  onClick={onOpenGenerator}
                  className="inline-flex items-center gap-2 rounded-lg growth-gradient-bg px-4 py-2 text-sm font-bold text-[#03101F] hover:brightness-105 transition-all whitespace-nowrap cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  Relancer par message
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDetailTab('echanges');
                    openReplyBox('top');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2245]/95 border border-emerald-500/45 px-3.5 py-2 text-sm font-semibold text-lime-200 hover:bg-[#102E5C] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <MessageSquareReply className="h-4 w-4 text-emerald-400" />
                  Coller la réponse
                </button>
              </>
            )}
            {!prospect.gdprOptOut && prospect.status === 'relance' && (
              <>
                <button
                  type="button"
                  onClick={() => onStatusChange('client')}
                  className="inline-flex items-center gap-2 rounded-lg growth-gradient-bg px-4 py-2 text-sm font-bold text-[#03101F] hover:brightness-105 transition-all whitespace-nowrap cursor-pointer"
                >
                  <Trophy className="h-4 w-4" />
                  Passer en client
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDetailTab('echanges');
                    openReplyBox('top');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2245]/95 border border-emerald-500/45 px-3.5 py-2 text-sm font-semibold text-lime-200 hover:bg-[#102E5C] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <MessageSquareReply className="h-4 w-4 text-emerald-400" />
                  Coller la réponse
                </button>
              </>
            )}
            {!prospect.gdprOptOut && prospect.status === 'client' && (
              <button
                type="button"
                onClick={onOpenGenerator}
                className="inline-flex items-center gap-2 rounded-lg growth-gradient-bg px-4 py-2 text-sm font-bold text-[#03101F] hover:brightness-105 transition-all whitespace-nowrap cursor-pointer"
              >
                <MessageSquareText className="h-4 w-4" />
                Envoyer un message
              </button>
            )}
            {!prospect.gdprOptOut && prospect.status === 'perdu' && (
              <button
                type="button"
                onClick={() => onStatusChange('relance')}
                className="inline-flex items-center gap-2 rounded-lg growth-gradient-bg px-4 py-2 text-sm font-bold text-[#03101F] hover:brightness-105 transition-all whitespace-nowrap cursor-pointer"
              >
                <Reply className="h-4 w-4" />
                Réactiver en relance
              </button>
            )}
            {!prospect.gdprOptOut && prospect.status === 'archive' && (
              <button
                type="button"
                onClick={() => onStatusChange('a_contacter')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B2245]/95 border border-cyan-500/45 px-4 py-2 text-sm font-semibold text-cyan-200 hover:bg-[#102E5C] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Reply className="h-4 w-4 text-[#00D4FF]" />
                Réactiver
              </button>
            )}
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#040E21]/80 border border-sky-800/70 px-3.5 py-2 text-sm font-medium text-slate-200 hover:bg-[#0B1F40] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
              Modifier
            </button>
          </div>
        </div>
      </div>

      {/* GDPR opt-out banner if active */}
      {prospect.gdprOptOut && (
        <div className="rounded-xl border border-rose-500/45 bg-rose-950/30 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-rose-200">
                Ne plus contacter (RGPD)
              </div>
              <p className="text-xs text-rose-200/80 mt-0.5">
                Ce contact a demandé à ne plus être sollicité. Toutes les relances ont été stoppées.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleOptOut(false)}
            className="rounded-lg border border-rose-400/40 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Réautoriser le contact
          </button>
        </div>
      )}

      {/* Lost client banner if status === perdu */}
      {prospect.status === 'perdu' && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/25 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <UserX className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-rose-200">
                Client perdu
              </div>
              <p className="text-xs text-rose-200/80 mt-0.5">
                {prospect.lostReason
                  ? `Motif enregistré : ${prospect.lostReason}. Les relances ont été arrêtées.`
                  : 'Aucun motif précisé. Les relances ont été arrêtées.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* At-a-glance summary: Où on en est */}
      <section
        aria-label="Situation actuelle du prospect"
        className="grid grid-cols-1 md:grid-cols-3 gap-3"
      >
        <div className="rounded-xl border border-sky-900/45 bg-[#061329] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Statut actuel
            </div>
            <div className="mt-1 inline-flex items-center gap-2 text-sm font-bold text-white">
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${STATUS_META[prospect.status].dotColor}`}
                aria-hidden="true"
              />
              <span className="truncate">{STATUS_META[prospect.status].label}</span>
            </div>
          </div>
          {prospect.status === 'perdu' && prospect.lostReason && (
            <span className="text-[11px] text-rose-300 truncate max-w-[140px]">
              {prospect.lostReason}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setDetailTab('echanges')}
          className="text-left rounded-xl border border-sky-900/45 bg-[#061329] px-4 py-3 hover:border-cyan-500/40 transition-colors cursor-pointer min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Dernier échange
            </span>
            {latestExchange && (
              <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                {formatDateFR(latestExchange.date)}
              </span>
            )}
          </div>
          {latestExchange ? (
            <div className="mt-1 text-xs font-medium text-slate-100 truncate">
              <span
                className={
                  latestExchange.direction === 'entrant'
                    ? 'text-lime-300 font-semibold'
                    : latestExchange.direction === 'sortant'
                      ? 'text-[#00D4FF] font-semibold'
                      : 'text-slate-300 font-semibold'
                }
              >
                {getHistoryRowStatus(latestExchange).label} :
              </span>{' '}
              {latestExchange.subject || latestExchange.summary}
            </div>
          ) : (
            <div className="mt-1 text-xs text-slate-400">Aucun échange enregistré</div>
          )}
        </button>

        <button
          type="button"
          onClick={() => setDetailTab('relances')}
          className="text-left rounded-xl border border-sky-900/45 bg-[#061329] px-4 py-3 hover:border-cyan-500/40 transition-colors cursor-pointer min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Prochaine relance
            </span>
            {openFollowUps[0] && (
              <span
                className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                  formatRelativeDue(openFollowUps[0].date).tone === 'overdue'
                    ? 'text-rose-400'
                    : formatRelativeDue(openFollowUps[0].date).tone === 'today'
                      ? 'text-amber-300'
                      : 'text-cyan-300'
                }`}
              >
                {formatDateFR(openFollowUps[0].date)}
              </span>
            )}
          </div>
          {openFollowUps[0] ? (
            <div className="mt-1 text-xs font-medium text-slate-100 truncate">
              {openFollowUps[0].note}
            </div>
          ) : (
            <div className="mt-1 text-xs text-slate-400">Aucune relance programmée</div>
          )}
        </button>
      </section>

      {/* 3-tab navigation: Contact / Échanges / Relances */}
      <nav
        aria-label="Sections de la fiche"
        className="flex items-center gap-1.5 border-b border-sky-900/45 overflow-x-auto pb-px"
      >
        {(
          [
            { id: 'contact' as const, label: 'Contact' },
            { id: 'echanges' as const, label: 'Échanges', count: prospect.history.length },
            { id: 'relances' as const, label: 'Relances', count: openFollowUps.length },
          ] as const
        ).map((tab) => {
          const active = detailTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDetailTab(tab.id)}
              className={`relative inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'text-[#00D4FF]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              {'count' in tab && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-mono tabular-nums ${
                    active
                      ? 'bg-cyan-500/20 text-[#00D4FF]'
                      : 'bg-[#081A36] text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              )}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#00D4FF]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {detailTab === 'contact' && (
        <div className="space-y-6">
          {/* Commercial workflow stepper */}
          <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold text-slate-400">
                Étape actuelle (cliquez pour changer)
              </span>
          <div className="flex flex-wrap items-center gap-3">
            {prospect.status !== 'perdu' && prospect.status !== 'archive' && (
              <button
                type="button"
                onClick={() => {
                  setLostReasonDraft(prospect.lostReason || LOST_REASONS[0]);
                  setLostFormOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-rose-300 hover:text-rose-200 cursor-pointer"
              >
                <UserX className="h-3.5 w-3.5" />
                Client perdu
              </button>
            )}
            {prospect.status === 'archive' ? (
              <button
                type="button"
                onClick={() => onStatusChange('a_contacter')}
                className="text-xs font-semibold text-[#00D4FF] hover:text-cyan-200 cursor-pointer"
              >
                Réactiver le prospect
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStatusChange('archive')}
                className="text-xs text-slate-500 hover:text-slate-300 cursor-pointer"
              >
                Archiver
              </button>
            )}
          </div>
        </div>

        {lostFormOpen && (
          <div className="mb-3 rounded-lg border border-rose-500/35 bg-[#040E21] p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
            <select
              value={lostReasonDraft}
              onChange={(e) => setLostReasonDraft(e.target.value)}
              aria-label="Motif du client perdu"
              className={`${inputClass} sm:flex-1 text-xs`}
            >
              {LOST_REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {reason}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onStatusChange('perdu', lostReasonDraft);
                  setLostFormOpen(false);
                }}
                className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
              >
                Confirmer perdu
              </button>
              <button
                type="button"
                onClick={() => setLostFormOpen(false)}
                className="rounded-lg border border-sky-800 px-3 py-2 text-xs text-slate-300 hover:bg-[#0B1F40] cursor-pointer"
              >
                Annuler
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {WORKFLOW_STEPS.map((st, idx) => {
            const isCurrent = prospect.status === st;
            const currentIdx = WORKFLOW_STEPS.indexOf(prospect.status);
            const isPassed = currentIdx > idx;
            const meta = STATUS_META[st];
            return (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setLostFormOpen(false);
                  onStatusChange(st);
                }}
                className={`flex items-center justify-between rounded-lg px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  isCurrent
                    ? st === 'client'
                      ? 'bg-emerald-500/20 text-lime-200 ring-1 ring-emerald-400/60'
                      : 'bg-[#0E2A52] text-white ring-1 ring-cyan-400/60'
                    : isPassed
                      ? 'bg-[#091D3A] text-cyan-300/90 border border-sky-900/60 hover:bg-[#0D264A]'
                      : 'bg-[#040E21] text-slate-400 border border-sky-900/40 hover:text-slate-200 hover:border-sky-800'
                }`}
              >
                <span className="truncate">{idx + 1}. {meta.label}</span>
                {(isPassed || (isCurrent && st === 'client')) && (
                  <Check className="h-3.5 w-3.5 shrink-0 ml-1" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Contact 2-column content */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left column: coordinates (7 cols) */}
        <div className="xl:col-span-7 space-y-6">
          <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">Coordonnées</h2>

            <dl className="divide-y divide-sky-900/35 text-sm">
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-400 shrink-0">Interlocuteur</dt>
                <dd className="text-right text-slate-100 font-medium">
                  {prospect.contactName || '—'}
                  {prospect.contactRole && (
                    <span className="block text-xs text-slate-400 font-normal">
                      {prospect.contactRole}
                    </span>
                  )}
                </dd>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-400 shrink-0">Téléphone</dt>
                <dd className="flex items-center gap-2 text-right font-mono text-xs text-slate-100 tabular-nums">
                  <span>{prospect.phone || '—'}</span>
                  {prospect.phone && (
                    <button
                      type="button"
                      onClick={() => handleCopy('phone', prospect.phone)}
                      aria-label="Copier le téléphone"
                      className="text-slate-400 hover:text-[#00D4FF] cursor-pointer"
                    >
                      {copiedField === 'phone' ? (
                        <Check className="h-3.5 w-3.5 text-lime-300" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </dd>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-400 shrink-0">Email</dt>
                <dd className="flex items-center gap-2 text-right text-xs text-slate-100 min-w-0">
                  <span className="truncate">{prospect.email || '—'}</span>
                  {prospect.email && (
                    <button
                      type="button"
                      onClick={() => handleCopy('email', prospect.email)}
                      aria-label="Copier l'email"
                      className="text-slate-400 hover:text-[#00D4FF] shrink-0 cursor-pointer"
                    >
                      {copiedField === 'email' ? (
                        <Check className="h-3.5 w-3.5 text-lime-300" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </dd>
              </div>

              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-400 shrink-0">Canal préféré</dt>
                <dd className="text-right text-xs text-slate-200">
                  {CHANNEL_LABELS[prospect.preferredChannel]}
                </dd>
              </div>

              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-400 shrink-0">Adresse</dt>
                <dd className="text-right text-xs text-slate-200">
                  {prospect.address || prospect.city || '—'}
                </dd>
              </div>

              {websiteHref && (
                <div className="py-2.5 flex justify-between gap-3">
                  <dt className="text-slate-400 shrink-0">Site / profil</dt>
                  <dd className="text-right">
                    <a
                      href={websiteHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#00D4FF] hover:text-cyan-200"
                    >
                      Ouvrir
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </dd>
                </div>
              )}
            </dl>

            {/* Quick direct contact actions */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              {prospect.phone ? (
                <a
                  href={buildTelHref(prospect.phone)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-800/70 py-2 text-xs font-semibold text-slate-100 hover:bg-[#0E274A] transition-colors"
                >
                  <Phone className="h-3.5 w-3.5 text-[#00D4FF]" />
                  Appeler
                </a>
              ) : (
                <span className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-900/40 py-2 text-xs text-slate-600">
                  <Phone className="h-3.5 w-3.5" />
                  Appeler
                </span>
              )}

              {prospect.email ? (
                <a
                  href={buildMailtoHref(prospect.email, `Partenariat VTC — ${prospect.companyName}`)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-800/70 py-2 text-xs font-semibold text-slate-100 hover:bg-[#0E274A] transition-colors"
                >
                  <Mail className="h-3.5 w-3.5 text-[#00D4FF]" />
                  Email
                </a>
              ) : (
                <span className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-900/40 py-2 text-xs text-slate-600">
                  <Mail className="h-3.5 w-3.5" />
                  Email
                </span>
              )}

              {prospect.phone ? (
                <a
                  href={buildWhatsAppHref(prospect.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-800/70 py-2 text-xs font-semibold text-slate-100 hover:bg-[#0E274A] transition-colors"
                >
                  <MessageSquareText className="h-3.5 w-3.5 text-emerald-400" />
                  WhatsApp
                </a>
              ) : (
                <span className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-900/40 py-2 text-xs text-slate-600">
                  <MessageSquareText className="h-3.5 w-3.5" />
                  WhatsApp
                </span>
              )}
            </div>
          </section>
        </div>

        {/* Right column: notes + RGPD + delete (5 cols) */}
        <div className="xl:col-span-5 space-y-6">
          {/* Notes */}
          <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-base font-semibold text-white">Notes</h2>
              <button
                type="button"
                onClick={onEdit}
                className="text-xs font-semibold text-[#00D4FF] hover:text-cyan-200 cursor-pointer"
              >
                Éditer
              </button>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
              {prospect.notes || 'Aucune note enregistrée pour ce prospect.'}
            </p>
          </section>

          {/* Legal & GDPR */}
          <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white">Source & conformité RGPD</h2>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Source</dt>
                <dd className="text-slate-200 text-right">{prospect.legalSource || 'Non renseignée'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Vérifié le</dt>
                <dd className="font-mono text-slate-200 tabular-nums">
                  {formatDateFR(prospect.verifiedDate)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Contact autorisé</dt>
                <dd className={prospect.gdprOptOut ? 'text-rose-400 font-semibold' : 'text-emerald-300'}>
                  {prospect.gdprOptOut ? 'Non (ne plus contacter)' : 'Oui'}
                </dd>
              </div>
            </dl>
            {prospect.gdprNote && (
              <p className="text-xs text-slate-400 leading-relaxed pt-1 border-t border-sky-900/35">
                {prospect.gdprNote}
              </p>
            )}
            {!prospect.gdprOptOut && (
              <button
                type="button"
                onClick={() => onToggleOptOut(true)}
                className="text-xs text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
              >
                Marquer « Ne plus contacter »
              </button>
            )}
          </section>

          {/* Delete block with inline confirmation */}
          <section className="rounded-xl border border-sky-900/40 bg-[#040E21] p-4">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Supprimer définitivement cette fiche
              </button>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-rose-200">
                  Confirmer la suppression définitive de « {prospect.companyName} » et de son historique ?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onDelete}
                    className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                  >
                    Confirmer la suppression
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-md border border-sky-800 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-[#0B1F40] cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Compact preview of the latest 3 exchanges (Statut / Date / Description) */}
      <section className="rounded-xl border border-sky-900/45 bg-[#061329] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-sky-900/35 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-white">Derniers échanges</h2>
          <button
            type="button"
            onClick={() => setDetailTab('echanges')}
            className="text-xs font-semibold text-[#00D4FF] hover:text-cyan-200 cursor-pointer whitespace-nowrap"
          >
            Voir tout ({prospect.history.length})
          </button>
        </div>
        {recentPreviewRows.length === 0 ? (
          <p className="px-5 py-4 text-xs text-slate-400">
            Aucun échange enregistré pour le moment.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#040E21]/70 text-[11px] uppercase tracking-wide text-slate-400 border-b border-sky-900/35">
                <tr>
                  <th className="px-4 py-2 font-semibold w-36">Statut</th>
                  <th className="px-4 py-2 font-semibold w-28">Date</th>
                  <th className="px-4 py-2 font-semibold">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-900/30">
                {recentPreviewRows.map((h) => {
                  const st = getHistoryRowStatus(h);
                  return (
                    <tr
                      key={h.id}
                      onClick={() => {
                        setDetailTab('echanges');
                        if (h.fullBody || h.details) {
                          setExpandedIds((prev) => ({ ...prev, [h.id]: true }));
                        }
                      }}
                      className="hover:bg-[#0B1F40]/50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.className}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-300 tabular-nums whitespace-nowrap">
                        {formatDateFR(h.date)}
                      </td>
                      <td className="px-4 py-2.5 text-slate-200 max-w-0 truncate">
                        {h.subject || h.summary}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </div>
      )}

      {detailTab === 'relances' && (
        <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">Relances programmées</h2>

            {openFollowUps.length === 0 ? (
              <p className="text-xs text-slate-400">
                Aucun rappel en attente. Programmez votre prochaine relance ci-dessous.
              </p>
            ) : (
              <ul className="divide-y divide-sky-900/35 border-y border-sky-900/35">
                {openFollowUps.map((f) => {
                  const due = formatRelativeDue(f.date);
                  const dueColor =
                    due.tone === 'overdue'
                      ? 'text-rose-400'
                      : due.tone === 'today'
                        ? 'text-amber-300'
                        : 'text-cyan-300';
                  return (
                    <li
                      key={f.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className={`font-mono font-semibold tabular-nums ${dueColor}`}>
                            {due.text} ({formatDateFR(f.date)})
                          </span>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="text-slate-400">{CHANNEL_LABELS[f.channel]}</span>
                        </div>
                        <p className="text-sm text-slate-100 mt-0.5">{f.note}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPostponeFollowUp(f.id, 3)}
                          className="rounded-md border border-sky-800/70 px-2 py-1 text-xs text-slate-300 hover:bg-[#0E274A] cursor-pointer"
                        >
                          +3 j
                        </button>
                        <button
                          type="button"
                          onClick={() => onCompleteFollowUp(f.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1 text-xs font-semibold text-lime-300 hover:bg-emerald-500/25 cursor-pointer"
                        >
                          <Check className="h-3 w-3" />
                          Fait
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFollowUp(f.id)}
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
            )}

            <form onSubmit={handleFollowUpSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
              <input
                type="date"
                required
                value={fDate}
                onChange={(e) => setFDate(e.target.value)}
                aria-label="Date de la relance"
                className={`${inputClass} sm:col-span-3 font-mono text-xs`}
              />
              <select
                value={fChannel}
                onChange={(e) => setFChannel(e.target.value as ContactChannel)}
                aria-label="Canal de la relance"
                className={`${inputClass} sm:col-span-3 text-xs`}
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
                value={fNote}
                onChange={(e) => setFNote(e.target.value)}
                placeholder="Objet de la relance..."
                aria-label="Objet de la relance"
                className={`${inputClass} sm:col-span-4 text-xs`}
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-[#0B2245] border border-cyan-500/35 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-[#102E5C] transition-colors whitespace-nowrap cursor-pointer"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Planifier
              </button>
            </form>

            {doneFollowUps.length > 0 && (
              <div className="pt-2 text-xs text-slate-500">
                {doneFollowUps.length} relance{doneFollowUps.length > 1 ? 's' : ''} terminée{doneFollowUps.length > 1 ? 's' : ''} précédemment.
              </div>
            )}
          </section>
      )}

      {detailTab === 'echanges' && (
        <div className="space-y-6">
          {/* Simplified Exchange History (Statut / Date / Description) + detailed threads toggle */}
          <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Historique des échanges ({prospect.history.length})
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Visualisez en un coup d’œil chaque échange (statut, date, description). Cliquez sur une ligne pour lire le message entier.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openReplyBox('top')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-950/35 px-3.5 py-2 text-xs font-semibold text-lime-200 hover:bg-emerald-900/45 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageSquareReply className="h-3.5 w-3.5 text-emerald-400" />
                Coller une réponse reçue
              </button>
            </div>

            {replyOpenFor === 'top' && renderReplyComposer()}

            {/* Filter tabs + Simple / Detailed view switch */}
            {prospect.history.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-900/35 pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'all' as const, label: 'Tout' },
                    { id: 'messages' as const, label: 'Messages & réponses' },
                    { id: 'notes' as const, label: 'Notes & statuts' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setHistoryFilter(tab.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        historyFilter === tab.id
                          ? 'bg-[#0E2B54] text-cyan-200 ring-1 ring-cyan-400/40'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-[#081A36]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded-lg border border-sky-900/55 bg-[#040E21] p-0.5">
                  <button
                    type="button"
                    onClick={() => setHistoryView('simple')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      historyView === 'simple'
                        ? 'bg-[#0E2B54] text-cyan-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Vue simple
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryView('threads')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      historyView === 'threads'
                        ? 'bg-[#0E2B54] text-cyan-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Fils détaillés
                  </button>
                </div>
              </div>
            )}

            {sortedHistory.length === 0 ? (
              <p className="text-sm text-slate-400">
                Aucun échange enregistré dans cette catégorie.
              </p>
            ) : historyView === 'simple' ? (
              <div className="rounded-xl border border-sky-900/45 bg-[#040E21] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#061329] text-[11px] uppercase tracking-wide text-slate-400 border-b border-sky-900/40">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold w-36">Statut</th>
                        <th className="px-4 py-2.5 font-semibold w-36">Date</th>
                        <th className="px-4 py-2.5 font-semibold">Description</th>
                        <th className="px-3 py-2.5 w-10" aria-label="Détail" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-900/35">
                      {sortedHistory.map((h) => {
                        const st = getHistoryRowStatus(h);
                        const fullText = (h.fullBody || h.details || '').trim();
                        const isExpanded = Boolean(expandedIds[h.id]);
                        const isIncoming = h.direction === 'entrant';
                        const hasDetails = Boolean(fullText) || h.type === 'action';
                        const rowKey = h.id;
                        return (
                          <Fragment key={rowKey}>
                            <tr
                              onClick={() => (hasDetails ? toggleExpand(h.id) : undefined)}
                              className={`transition-colors ${
                                hasDetails ? 'cursor-pointer hover:bg-[#0B1F40]/55' : ''
                              } ${isExpanded ? 'bg-[#081A36]/75' : ''}`}
                            >
                              <td className="px-4 py-3 whitespace-nowrap align-top">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st.className}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
                                  {st.label}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-mono text-[11px] text-slate-300 tabular-nums whitespace-nowrap align-top">
                                {formatDateTimeFR(h.date)}
                              </td>
                              <td className="px-4 py-3 align-top">
                                <div className="text-[13px] font-medium text-white leading-snug">
                                  {h.subject || h.summary}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                                  {h.channel && (
                                    <span className="inline-flex items-center gap-1">
                                      <ChannelIcon channel={h.channel} className="h-3 w-3 text-slate-500" />
                                      {CHANNEL_LABELS[h.channel]}
                                    </span>
                                  )}
                                  {h.outcome && (
                                    <>
                                      {h.channel && <span aria-hidden="true">·</span>}
                                      <span className={OUTCOME_META[h.outcome].textColor}>
                                        {OUTCOME_META[h.outcome].label}
                                      </span>
                                    </>
                                  )}
                                  {h.autoActions && h.autoActions.length > 0 && (
                                    <>
                                      {(h.channel || h.outcome) && <span aria-hidden="true">·</span>}
                                      <span className="text-slate-500">{h.autoActions.join(' · ')}</span>
                                    </>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-3 text-right align-top text-slate-400">
                                {hasDetails &&
                                  (isExpanded ? (
                                    <ChevronUp className="h-4 w-4 text-[#00D4FF] inline" />
                                  ) : (
                                    <ChevronDown className="h-4 w-4 inline" />
                                  ))}
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="bg-[#061329]/90">
                                <td colSpan={4} className="px-4 py-3.5 space-y-3">
                                  {fullText ? (
                                    <div className="rounded-lg bg-[#040E21] border border-sky-900/50 p-3.5 text-xs sm:text-[13px] text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                                      {fullText}
                                    </div>
                                  ) : (
                                    <p className="text-xs text-slate-400 italic">
                                      Aucun texte complet enregistré pour cet échange.
                                    </p>
                                  )}

                                  {h.type === 'action' && (
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                                      {fullText && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleCopy(
                                              h.id,
                                              h.subject ? `Objet : ${h.subject}\n\n${fullText}` : fullText,
                                            );
                                          }}
                                          className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
                                        >
                                          {copiedField === h.id ? (
                                            <>
                                              <Check className="h-3.5 w-3.5 text-lime-300" />
                                              Copié
                                            </>
                                          ) : (
                                            <>
                                              <Copy className="h-3.5 w-3.5" />
                                              Copier
                                            </>
                                          )}
                                        </button>
                                      )}
                                      {!isIncoming && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openReplyBox(h.id, h);
                                          }}
                                          className="inline-flex items-center gap-1 font-medium text-emerald-300 hover:text-lime-200 cursor-pointer"
                                        >
                                          <MessageSquareReply className="h-3.5 w-3.5" />
                                          Enregistrer sa réponse
                                        </button>
                                      )}
                                      {!prospect.gdprOptOut && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onReplyViaGenerator({
                                              entryId: h.replyToId || h.id,
                                              subject: h.subject || h.summary,
                                              excerpt: fullText.slice(0, 260),
                                              channel: h.channel,
                                            });
                                          }}
                                          className="inline-flex items-center gap-1 font-medium text-[#00D4FF] hover:text-cyan-200 cursor-pointer"
                                        >
                                          <Reply className="h-3.5 w-3.5" />
                                          {isIncoming ? 'Préparer ma réponse' : 'Relancer'}
                                        </button>
                                      )}
                                    </div>
                                  )}

                                  {replyOpenFor === h.id && renderReplyComposer(h)}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {threads.map((thread) => (
                  <div key={thread.root.id} className="space-y-2.5">
                    {renderHistoryCard(thread.root, false, thread.root.id)}

                    {thread.replies.length > 0 && (
                      <div className="ml-4 sm:ml-6 pl-3.5 sm:pl-4 border-l-2 border-cyan-500/30 space-y-2.5">
                        {thread.replies.map((reply) =>
                          renderHistoryCard(reply, true, thread.root.id),
                        )}
                      </div>
                    )}

                    {replyOpenFor === thread.root.id && (
                      <div className="ml-4 sm:ml-6 pl-3.5 sm:pl-4 border-l-2 border-emerald-500/40">
                        {renderReplyComposer(thread.root)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Log a new manual interaction / note */}
          <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">
              Enregistrer une autre action ou note
            </h2>
            <form onSubmit={handleLogSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={logChannel}
                  onChange={(e) => setLogChannel(e.target.value as ContactChannel)}
                  aria-label="Canal utilisé"
                  className={inputClass}
                >
                  {(Object.keys(CHANNEL_LABELS) as ContactChannel[]).map((ch) => (
                    <option key={ch} value={ch}>
                      {CHANNEL_LABELS[ch]}
                    </option>
                  ))}
                </select>
                <select
                  value={logOutcome}
                  onChange={(e) => setLogOutcome(e.target.value as InteractionOutcome)}
                  aria-label="Résultat de l'échange"
                  className={inputClass}
                >
                  {(Object.keys(OUTCOME_META) as InteractionOutcome[]).map((out) => (
                    <option key={out} value={out}>
                      {OUTCOME_META[out].label}
                    </option>
                  ))}
                </select>
                <select
                  value={logAdvanceStatus}
                  onChange={(e) => setLogAdvanceStatus(e.target.value as ProspectStatus | '')}
                  aria-label="Changer le statut"
                  className={inputClass}
                >
                  <option value="">Garder le statut actuel</option>
                  {[...WORKFLOW_STEPS, 'perdu' as ProspectStatus].map((st) => (
                    <option key={st} value={st}>
                      Passer en : {STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                required
                value={logSummary}
                onChange={(e) => setLogSummary(e.target.value)}
                placeholder="Résumé ou objet (ex : Appel avec la direction — grille demandée)"
                className={inputClass}
              />

              <textarea
                rows={3}
                value={logDetails}
                onChange={(e) => setLogDetails(e.target.value)}
                placeholder="Contenu complet du message ou détails de l’échange..."
                className={inputClass}
              />

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span>Relance rapide :</span>
                {[2, 5, 7, 14].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setLogNextDate(addDaysISO(undefined, d));
                      if (!logNextNote) setLogNextNote(`Relance suite à : ${logSummary || 'dernier échange'}`);
                    }}
                    className="rounded border border-sky-900/60 bg-[#040E21] px-2 py-0.5 text-slate-300 hover:border-cyan-500/45 hover:text-cyan-200 cursor-pointer"
                  >
                    J+{d}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <input
                  type="date"
                  value={logNextDate}
                  onChange={(e) => setLogNextDate(e.target.value)}
                  aria-label="Programmer une relance suite à cet échange"
                  className={`${inputClass} sm:col-span-4 font-mono text-xs`}
                />
                <input
                  type="text"
                  value={logNextNote}
                  onChange={(e) => setLogNextNote(e.target.value)}
                  placeholder="Rappel suivant (optionnel)"
                  className={`${inputClass} sm:col-span-5 text-xs`}
                />
                <button
                  type="submit"
                  className="sm:col-span-3 rounded-lg growth-gradient-bg px-4 py-2 text-xs font-bold text-[#03101F] hover:brightness-105 transition-all whitespace-nowrap cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
