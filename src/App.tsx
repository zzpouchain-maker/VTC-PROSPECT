import { useEffect, useMemo, useState } from 'react';
import { Menu, Plus } from 'lucide-react';
import {
  AppDataBackup,
  AppRoute,
  CHANNEL_LABELS,
  ContactChannel,
  CustomTemplate,
  DriverProfile,
  InteractionOutcome,
  Prospect,
  ProspectStatus,
  SectorId,
  STATUS_META,
} from './types/prospect';
import { buildSeedProspects } from './data/seedData';
import {
  addDaysISO,
  createId,
  daysDifferenceFromToday,
  loadCustomTemplates,
  loadDriverProfile,
  loadProspects,
  saveCustomTemplates,
  saveDriverProfile,
  saveProspects,
} from './utils/storage';
import { findDuplicateProspects } from './utils/prospectIntel';
import { Sidebar } from './components/Sidebar';
import { BrandMark } from './components/BrandMark';
import { DashboardView } from './components/DashboardView';
import { ProspectsListView } from './components/ProspectsListView';
import { ProspectFormView } from './components/ProspectFormView';
import { ProspectDetailView } from './components/ProspectDetailView';
import { MessageGeneratorView } from './components/MessageGeneratorView';
import { FollowupsView } from './components/FollowupsView';
import { DataSettingsView } from './components/DataSettingsView';
import { NearbyFinderView } from './components/NearbyFinderView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const ROUTE_TITLES: Record<AppRoute, string> = {
  dashboard: 'Accueil',
  prospects: 'Prospects',
  nearby: 'Autour de moi',
  'add-prospect': 'Prospects / Nouveau',
  'edit-prospect': 'Prospects / Modifier',
  'prospect-detail': 'Prospects / Fiche',
  generator: 'Messages',
  followups: 'Rappels & relances',
  stats: 'Mes résultats',
  data: 'Mon profil',
};

export default function App() {
  const [prospects, setProspects] = useState<Prospect[]>(() => loadProspects());
  const [driverProfile, setDriverProfile] = useState<DriverProfile>(() => loadDriverProfile());
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>(() =>
    loadCustomTemplates(),
  );

  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    const action = new URLSearchParams(window.location.search).get('action');
    if (action === 'add') return 'add-prospect';
    if (action === 'nearby') return 'nearby';
    if (action === 'messages') return 'generator';
    return 'dashboard';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('action')) {
      params.delete('action');
      const next = params.toString();
      const nextUrl = `${window.location.pathname}${next ? `?${next}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);
  const [selectedProspectId, setSelectedProspectId] = useState<string | null>(null);
  const [generatorProspectId, setGeneratorProspectId] = useState<string | null>(null);
  const [generatorReplyContext, setGeneratorReplyContext] = useState<{
    entryId: string;
    subject?: string;
    excerpt?: string;
    channel?: ContactChannel;
  } | null>(null);
  const [nearbyInitialSector, setNearbyInitialSector] = useState<SectorId>('hotels');
  const [profileInitialTab, setProfileInitialTab] = useState<'stats' | 'profile' | 'backup'>('stats');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    saveProspects(prospects);
  }, [prospects]);

  useEffect(() => {
    saveDriverProfile(driverProfile);
  }, [driverProfile]);

  useEffect(() => {
    saveCustomTemplates(customTemplates);
  }, [customTemplates]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 2600);
  };

  const navigate = (nextRoute: AppRoute) => {
    setRoute(nextRoute);
    if (nextRoute === 'data' || nextRoute === 'stats') {
      setProfileInitialTab('stats');
    }
    if (nextRoute !== 'generator') {
      setGeneratorProspectId(null);
      setGeneratorReplyContext(null);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const selectedProspect = useMemo(
    () => prospects.find((p) => p.id === selectedProspectId) || null,
    [prospects, selectedProspectId],
  );

  const { overdueCount, todayCount, totalActiveProspects } = useMemo(() => {
    const active = prospects.filter((p) => p.status !== 'archive' && p.status !== 'perdu');
    let overdue = 0;
    let today = 0;
    active.forEach((p) => {
      p.followUps.forEach((f) => {
        if (f.done) return;
        const diff = daysDifferenceFromToday(f.date);
        if (diff < 0) overdue += 1;
        else if (diff === 0) today += 1;
      });
    });
    return { overdueCount: overdue, todayCount: today, totalActiveProspects: active.length };
  }, [prospects]);

  // Handlers
  const handleOpenProspect = (id: string) => {
    setSelectedProspectId(id);
    setRoute('prospect-detail');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleEditProspect = (id: string) => {
    setSelectedProspectId(id);
    setRoute('edit-prospect');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleOpenGeneratorForProspect = (id: string) => {
    setGeneratorProspectId(id);
    setGeneratorReplyContext(null);
    setRoute('generator');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleOpenGeneratorForReply = (
    id: string,
    replyContext: { entryId: string; subject?: string; excerpt?: string; channel?: ContactChannel },
  ) => {
    setGeneratorProspectId(id);
    setGeneratorReplyContext(replyContext);
    setRoute('generator');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleExploreNearbySector = (sector: SectorId) => {
    setNearbyInitialSector(sector);
    setRoute('nearby');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleAddProspectFromPlace = (created: Prospect, openGenerator?: boolean) => {
    setProspects((prev) => [created, ...prev]);
    setSelectedProspectId(created.id);
    showToast(`« ${created.companyName} » ajouté aux prospects`);
    if (openGenerator) {
      setGeneratorProspectId(created.id);
      setRoute('generator');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  const handleSaveProspect = (saved: Prospect, openGeneratorAfter?: boolean) => {
    setProspects((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      if (exists) {
        return prev.map((p) => (p.id === saved.id ? saved : p));
      }
      return [saved, ...prev];
    });
    setSelectedProspectId(saved.id);
    showToast(`Fiche « ${saved.companyName} » enregistrée`);
    if (openGeneratorAfter) {
      setGeneratorProspectId(saved.id);
      setRoute('generator');
    } else {
      setRoute('prospect-detail');
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleDeleteProspect = (id: string) => {
    const target = prospects.find((p) => p.id === id);
    setProspects((prev) => prev.filter((p) => p.id !== id));
    setSelectedProspectId(null);
    setRoute('prospects');
    if (target) showToast(`« ${target.companyName} » supprimé`);
  };

  const handleStatusChange = (id: string, status: ProspectStatus, lostReason?: string) => {
    const nowISO = new Date().toISOString();
    let closedCount = 0;
    setProspects((prev) =>
      prev.map((p) => {
        if (p.id !== id || (p.status === status && (status !== 'perdu' || p.lostReason === lostReason))) {
          return p;
        }
        const shouldCloseOpen = status === 'archive' || status === 'perdu';
        const nextFollowUps = shouldCloseOpen
          ? p.followUps.map((f) => {
              if (!f.done) {
                closedCount += 1;
                return { ...f, done: true, completedAt: nowISO };
              }
              return f;
            })
          : p.followUps;
        const cleanReason = status === 'perdu' ? (lostReason || '').trim() || undefined : undefined;
        return {
          ...p,
          status,
          lostReason: cleanReason,
          updatedAt: nowISO,
          followUps: nextFollowUps,
          history: [
            {
              id: createId('h'),
              date: nowISO,
              type: 'statut',
              summary: `Statut changé : ${STATUS_META[p.status].label} → ${STATUS_META[status].label}${cleanReason ? ` (Motif : ${cleanReason})` : ''}`,
              autoActions:
                closedCount > 0
                  ? [`${closedCount} relance${closedCount > 1 ? 's' : ''} clôturée${closedCount > 1 ? 's' : ''}`]
                  : undefined,
            },
            ...p.history,
          ],
        };
      }),
    );
    showToast(
      closedCount > 0
        ? `Statut : ${STATUS_META[status].label} (${closedCount} relance${closedCount > 1 ? 's' : ''} close${closedCount > 1 ? 's' : ''})`
        : `Statut mis à jour : ${STATUS_META[status].label}`,
    );
  };

  const handleToggleOptOut = (id: string, optOut: boolean) => {
    const nowISO = new Date().toISOString();
    let closedCount = 0;
    setProspects((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const nextFollowUps = optOut
          ? p.followUps.map((f) => {
              if (!f.done) {
                closedCount += 1;
                return { ...f, done: true, completedAt: nowISO };
              }
              return f;
            })
          : p.followUps;
        return {
          ...p,
          gdprOptOut: optOut,
          status: optOut && p.status !== 'archive' ? 'archive' : p.status,
          updatedAt: nowISO,
          followUps: nextFollowUps,
          history: [
            {
              id: createId('h'),
              date: nowISO,
              type: 'note',
              summary: optOut
                ? 'Opposition au démarchage activée (droit d’opposition RGPD)'
                : 'Opposition au démarchage levée',
              autoActions: optOut
                ? [
                    'Prospect archivé',
                    ...(closedCount > 0 ? [`${closedCount} relance${closedCount > 1 ? 's' : ''} annulée${closedCount > 1 ? 's' : ''}`] : []),
                  ]
                : undefined,
            },
            ...p.history,
          ],
        };
      }),
    );
    showToast(optOut ? 'Opposition RGPD enregistrée & relances stoppées' : 'Opposition RGPD levée');
  };

  const handleLogInteraction = (
    id: string,
    channel: ContactChannel,
    outcome: InteractionOutcome,
    summary: string,
    details: string,
    newStatus?: ProspectStatus,
    followUpDate?: string,
    followUpNote?: string,
    extra?: {
      direction?: 'sortant' | 'entrant';
      subject?: string;
      fullBody?: string;
      replyToId?: string;
      closePendingFollowUps?: boolean;
      setOptOut?: boolean;
      autoActions?: string[];
    },
  ) => {
    const nowISO = new Date().toISOString();
    setProspects((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const autoApplied: string[] = [...(extra?.autoActions || [])];
        let nextFollowUps = [...p.followUps];
        if (extra?.closePendingFollowUps) {
          let closed = 0;
          nextFollowUps = nextFollowUps.map((f) => {
            if (!f.done) {
              closed += 1;
              return { ...f, done: true, completedAt: nowISO };
            }
            return f;
          });
          if (closed > 0) {
            autoApplied.push(`${closed} ancienne${closed > 1 ? 's' : ''} relance${closed > 1 ? 's' : ''} clôturée${closed > 1 ? 's' : ''}`);
          }
        }
        if (followUpDate && !extra?.setOptOut) {
          nextFollowUps.push({
            id: createId('f'),
            date: followUpDate,
            channel,
            note: followUpNote || `Relance suite à : ${summary}`,
            done: false,
          });
          autoApplied.push(`Relance auto le ${followUpDate.split('-').reverse().join('/')}`);
        }
        const appliedStatus = extra?.setOptOut
          ? 'archive'
          : newStatus || p.status;
        if (newStatus && newStatus !== p.status) {
          autoApplied.push(`Statut → ${STATUS_META[newStatus].label}`);
        }
        if (extra?.setOptOut) {
          autoApplied.push('Opposition RGPD activée');
        }

        return {
          ...p,
          status: appliedStatus,
          gdprOptOut: extra?.setOptOut ? true : p.gdprOptOut,
          updatedAt: nowISO,
          history: [
            {
              id: createId('h'),
              date: nowISO,
              type: 'action',
              direction: extra?.direction,
              channel,
              outcome,
              subject: extra?.subject || undefined,
              fullBody: extra?.fullBody || undefined,
              summary,
              details: details || undefined,
              replyToId: extra?.replyToId || undefined,
              autoActions: autoApplied.length > 0 ? autoApplied : undefined,
            },
            ...p.history,
          ],
          followUps: nextFollowUps,
        };
      }),
    );
    showToast(
      extra?.direction === 'entrant'
        ? 'Réponse enregistrée dans le fil de discussion'
        : 'Message complet enregistré dans l’historique',
    );
  };

  const handleLogSentMessage = (
    prospectId: string,
    channel: ContactChannel,
    subject: string,
    body: string,
    newStatus: ProspectStatus | undefined,
    followUpDate: string | undefined,
    replyToId?: string,
  ) => {
    const cleanSubject = (subject || '').trim();
    const summaryLabel = replyToId
      ? `Réponse ${CHANNEL_LABELS[channel]} envoyée${cleanSubject ? ` : ${cleanSubject}` : ''}`
      : `Message ${CHANNEL_LABELS[channel]} envoyé${cleanSubject ? ` : ${cleanSubject}` : ''}`;

    handleLogInteraction(
      prospectId,
      channel,
      'en_attente',
      summaryLabel,
      '',
      newStatus,
      followUpDate,
      `Relance suite au message ${CHANNEL_LABELS[channel]}`,
      {
        direction: 'sortant',
        subject: cleanSubject || undefined,
        fullBody: body,
        replyToId,
        closePendingFollowUps: Boolean(followUpDate),
      },
    );
  };

  const handleAddFollowUp = (
    prospectId: string,
    date: string,
    channel: ContactChannel,
    note: string,
  ) => {
    const nowISO = new Date().toISOString();
    setProspects((prev) =>
      prev.map((p) => {
        if (p.id !== prospectId) return p;
        return {
          ...p,
          updatedAt: nowISO,
          followUps: [
            ...p.followUps,
            {
              id: createId('f'),
              date,
              channel,
              note,
              done: false,
            },
          ],
        };
      }),
    );
    showToast('Relance programmée');
  };

  const handleCompleteFollowUp = (prospectId: string, followUpId: string) => {
    const nowISO = new Date().toISOString();
    setProspects((prev) =>
      prev.map((p) => {
        if (p.id !== prospectId) return p;
        const target = p.followUps.find((f) => f.id === followUpId);
        return {
          ...p,
          updatedAt: nowISO,
          followUps: p.followUps.map((f) =>
            f.id === followUpId ? { ...f, done: true, completedAt: nowISO } : f,
          ),
          history: target
            ? [
                {
                  id: createId('h'),
                  date: nowISO,
                  type: 'relance_terminee',
                  channel: target.channel,
                  summary: `Relance effectuée : ${target.note}`,
                },
                ...p.history,
              ]
            : p.history,
        };
      }),
    );
    showToast('Relance marquée comme effectuée');
  };

  const handlePostponeFollowUp = (prospectId: string, followUpId: string, days: number) => {
    const nowISO = new Date().toISOString();
    setProspects((prev) =>
      prev.map((p) => {
        if (p.id !== prospectId) return p;
        return {
          ...p,
          updatedAt: nowISO,
          followUps: p.followUps.map((f) =>
            f.id === followUpId ? { ...f, date: addDaysISO(f.date, days) } : f,
          ),
        };
      }),
    );
    showToast(`Relance reportée de +${days} jours`);
  };

  const handleDeleteFollowUp = (prospectId: string, followUpId: string) => {
    setProspects((prev) =>
      prev.map((p) => {
        if (p.id !== prospectId) return p;
        return {
          ...p,
          followUps: p.followUps.filter((f) => f.id !== followUpId),
        };
      }),
    );
  };

  const handleImportProspects = (incoming: Prospect[], mode: 'merge' | 'replace') => {
    if (mode === 'replace') {
      setProspects(incoming);
      showToast(`${incoming.length} prospect${incoming.length > 1 ? 's' : ''} importé${incoming.length > 1 ? 's' : ''}`);
      return;
    }
    const existingPool = [...prospects];
    const uniqueIncoming: Prospect[] = [];
    let skippedCount = 0;
    for (const item of incoming) {
      const dups = findDuplicateProspects(item, existingPool);
      if (dups.some((d) => d.strength === 'exact')) {
        skippedCount += 1;
      } else {
        uniqueIncoming.push(item);
        existingPool.push(item);
      }
    }
    if (uniqueIncoming.length > 0) {
      setProspects((prev) => [...uniqueIncoming, ...prev]);
    }
    showToast(
      skippedCount > 0
        ? `${uniqueIncoming.length} importé${uniqueIncoming.length > 1 ? 's' : ''} · ${skippedCount} doublon${skippedCount > 1 ? 's' : ''} ignoré${skippedCount > 1 ? 's' : ''}`
        : `${uniqueIncoming.length} prospect${uniqueIncoming.length > 1 ? 's' : ''} importé${uniqueIncoming.length > 1 ? 's' : ''}`,
    );
  };

  const handleRestoreBackup = (backup: AppDataBackup) => {
    setProspects(backup.prospects);
    if (backup.driverProfile) setDriverProfile(backup.driverProfile);
    if (Array.isArray(backup.customTemplates)) setCustomTemplates(backup.customTemplates);
    showToast('Sauvegarde restaurée');
  };

  const handleSaveCustomTemplate = (tpl: CustomTemplate) => {
    setCustomTemplates((prev) => [tpl, ...prev]);
    showToast(`Modèle « ${tpl.title} » enregistré`);
  };

  const handleDeleteCustomTemplate = (id: string) => {
    setCustomTemplates((prev) => prev.filter((t) => t.id !== id));
    showToast('Modèle supprimé');
  };

  return (
    <div className="min-h-screen bg-[#030A18] text-slate-100">
      <Sidebar
        route={route}
        onNavigate={navigate}
        overdueCount={overdueCount}
        todayCount={todayCount}
        totalProspects={totalActiveProspects}
        driverProfile={driverProfile}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Top bar (compact height <= 56px on mobile) */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-[#040E21]/90 backdrop-blur-md border-b border-sky-900/40 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu"
              className="lg:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-sky-900/35 hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="lg:hidden">
              <BrandMark size="sm" />
            </div>

            <div className="hidden lg:block text-sm font-medium text-slate-300 truncate whitespace-nowrap">
              {ROUTE_TITLES[route]}
              {route === 'prospect-detail' && selectedProspect ? (
                <span className="text-white font-semibold"> — {selectedProspect.companyName}</span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2 lg:gap-3 shrink-0">
            <PWAInstallButton
              variant="header"
              onInstalled={() => showToast('VTC-PROSPECT est installé sur cet appareil')}
            />
            {route !== 'add-prospect' && route !== 'edit-prospect' && (
              <button
                type="button"
                onClick={() => navigate('add-prospect')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2245] border border-cyan-500/35 px-3 py-1.5 lg:px-3.5 lg:py-2 text-xs font-semibold text-cyan-200 hover:bg-[#102E5C] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#00D4FF]" />
                <span className="hidden sm:inline">Ajouter un prospect</span>
                <span className="sm:hidden">Ajouter</span>
              </button>
            )}
          </div>
        </header>

        {/* Main viewport */}
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 lg:px-8 pt-5 pb-24 lg:py-7">
          {route === 'dashboard' && (
            <DashboardView
              prospects={prospects}
              onNavigate={navigate}
              onExploreNearbySector={handleExploreNearbySector}
              onOpenProspect={handleOpenProspect}
              onOpenGeneratorForProspect={handleOpenGeneratorForProspect}
              onCompleteFollowUp={handleCompleteFollowUp}
              onPostponeFollowUp={handlePostponeFollowUp}
            />
          )}

          {route === 'nearby' && (
            <NearbyFinderView
              prospects={prospects}
              initialSector={nearbyInitialSector}
              onAddProspectFromPlace={handleAddProspectFromPlace}
            />
          )}

          {route === 'prospects' && (
            <ProspectsListView
              prospects={prospects}
              onAddProspect={() => navigate('add-prospect')}
              onOpenProspect={handleOpenProspect}
              onEditProspect={handleEditProspect}
              onOpenGeneratorForProspect={handleOpenGeneratorForProspect}
            />
          )}

          {route === 'add-prospect' && (
            <ProspectFormView
              existingProspects={prospects}
              onOpenExistingProspect={handleOpenProspect}
              onSave={handleSaveProspect}
              onCancel={() => navigate('prospects')}
            />
          )}

          {route === 'edit-prospect' && selectedProspect && (
            <ProspectFormView
              initialProspect={selectedProspect}
              existingProspects={prospects}
              onOpenExistingProspect={handleOpenProspect}
              onSave={handleSaveProspect}
              onCancel={() => setRoute('prospect-detail')}
            />
          )}

          {route === 'prospect-detail' && selectedProspect && (
            <ProspectDetailView
              prospect={selectedProspect}
              onBack={() => navigate('prospects')}
              onEdit={() => handleEditProspect(selectedProspect.id)}
              onDelete={() => handleDeleteProspect(selectedProspect.id)}
              onOpenGenerator={() => handleOpenGeneratorForProspect(selectedProspect.id)}
              onReplyViaGenerator={(replyContext) =>
                handleOpenGeneratorForReply(selectedProspect.id, replyContext)
              }
              onStatusChange={(st, lostReason) => handleStatusChange(selectedProspect.id, st, lostReason)}
              onLogInteraction={(ch, out, sum, det, ns, fd, fn, extra) =>
                handleLogInteraction(selectedProspect.id, ch, out, sum, det, ns, fd, fn, extra)
              }
              onAddFollowUp={(date, ch, note) =>
                handleAddFollowUp(selectedProspect.id, date, ch, note)
              }
              onCompleteFollowUp={(fid) => handleCompleteFollowUp(selectedProspect.id, fid)}
              onPostponeFollowUp={(fid, days) =>
                handlePostponeFollowUp(selectedProspect.id, fid, days)
              }
              onDeleteFollowUp={(fid) => handleDeleteFollowUp(selectedProspect.id, fid)}
              onToggleOptOut={(opt) => handleToggleOptOut(selectedProspect.id, opt)}
            />
          )}

          {(route === 'prospect-detail' || route === 'edit-prospect') && !selectedProspect && (
            <ProspectsListView
              prospects={prospects}
              onAddProspect={() => navigate('add-prospect')}
              onOpenProspect={handleOpenProspect}
              onEditProspect={handleEditProspect}
              onOpenGeneratorForProspect={handleOpenGeneratorForProspect}
            />
          )}

          {route === 'generator' && (
            <MessageGeneratorView
              prospects={prospects}
              initialProspectId={generatorProspectId}
              replyContext={generatorReplyContext}
              driverProfile={driverProfile}
              customTemplates={customTemplates}
              onSaveCustomTemplate={handleSaveCustomTemplate}
              onDeleteCustomTemplate={handleDeleteCustomTemplate}
              onUpdateDriverProfile={(profile) => {
                setDriverProfile(profile);
                showToast('Signature chauffeur mise à jour');
              }}
              onOpenProfile={() => {
                setProfileInitialTab('profile');
                setRoute('data');
                window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
              }}
              onLogSentMessage={handleLogSentMessage}
            />
          )}

          {route === 'followups' && (
            <FollowupsView
              prospects={prospects}
              onOpenProspect={handleOpenProspect}
              onOpenGeneratorForProspect={handleOpenGeneratorForProspect}
              onAddFollowUp={handleAddFollowUp}
              onCompleteFollowUp={handleCompleteFollowUp}
              onPostponeFollowUp={handlePostponeFollowUp}
              onDeleteFollowUp={handleDeleteFollowUp}
            />
          )}

          {(route === 'stats' || route === 'data') && (
            <DataSettingsView
              prospects={prospects}
              driverProfile={driverProfile}
              customTemplates={customTemplates}
              initialTab={profileInitialTab}
              onUpdateDriverProfile={(profile) => {
                setDriverProfile(profile);
                showToast('Profil chauffeur sauvegardé');
              }}
              onImportProspects={handleImportProspects}
              onRestoreBackup={handleRestoreBackup}
              onLoadDemoData={() => setProspects(buildSeedProspects())}
              onClearAllData={() => setProspects([])}
            />
          )}
        </main>
      </div>

      <OfflineIndicator />

      {/* Subtle transient confirmation toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 rounded-lg bg-[#0C2447] border border-cyan-400/45 px-4 py-2.5 text-xs font-semibold text-white shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
