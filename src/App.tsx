import {
  Activity,
  Bell,
  BookOpen,
  LayoutDashboard,
  Radio,
  Shield,
  Swords,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ChampionsView } from './components/ChampionsView';
import { CompareAnalysisPanel } from './components/CompareAnalysisPanel';
import { DashboardView } from './components/DashboardView';
import { LiveHudView } from './components/LiveHudView';
import { MatchBuildAnalysisPanel } from './components/MatchBuildAnalysisPanel';
import { MatchupsView } from './components/MatchupsView';
import { NotificationsView } from './components/NotificationsView';
import { PostGameReviewModal } from './components/PostGameReviewModal';
import { ToastStack } from './components/ToastStack';
import { REFERENCE_BUILD_MATCHES } from './data/sampleBuildMatches';
import { useDDragonCatalog } from './hooks/useDDragon';
import { useDisciplineStore } from './hooks/useDisciplineStore';
import { isTauriRuntime } from './services/tauriBridge';
import type { MatchBuildTimelinePayload } from './types/buildAnalysis';
import type { AppView } from './types/discipline';
import { formatGameTime, getDueMatchups } from './utils/disciplineEngine';
import { installFormAriaSync } from './utils/formAriaSync';

export default function App() {
  const { catalog } = useDDragonCatalog();
  const store = useDisciplineStore(catalog);
  const [view, setView] = useState<AppView>('dashboard');
  const [buildMatches, setBuildMatches] = useState<MatchBuildTimelinePayload[]>(
    () => REFERENCE_BUILD_MATCHES
  );
  const [buildsTab, setBuildsTab] = useState<'match' | 'compare'>('match');
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [prefillMatchup, setPrefillMatchup] = useState<{
    myChampionId: string;
    enemyChampionName: string;
  } | null>(null);

  useEffect(() => {
    return installFormAriaSync(document);
  }, []);

  // Automatically jump into Live Game HUD when Riot Live Client 127.0.0.1:2999 detects an active game
  useEffect(() => {
    if (store.liveTelemetry?.inGame && view === 'dashboard') {
      setView('live');
    }
  }, [store.liveTelemetry?.inGame, view]);

  const dueMatchupsCount = getDueMatchups(store.state.matchups).length;
  const desktopMode = isTauriRuntime();

  const launchInHud = (myChampionId: string, enemyChampionName: string, matchupId?: string) => {
    store.setLiveSession((prev) => ({
      ...prev,
      myChampionId,
      enemyChampionName,
      matchupId,
    }));
    setView('live');
  };

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: React.ReactNode;
    badge?: string;
    badgeLive?: boolean;
  }> = [
    {
      id: 'dashboard',
      label: 'Command Center',
      icon: <LayoutDashboard size={17} aria-hidden="true" />,
    },
    {
      id: 'builds',
      label: 'Build & WPA',
      icon: <Activity size={17} aria-hidden="true" />,
      badge: `${buildMatches.length}`,
    },
    {
      id: 'live',
      label: 'Live Game HUD',
      icon: <Radio size={17} aria-hidden="true" />,
      badge: store.liveTelemetry?.inGame
        ? `LIVE ${formatGameTime(store.liveSession.elapsedSec)}`
        : store.liveSession.isRunning
          ? formatGameTime(store.liveSession.elapsedSec)
          : undefined,
      badgeLive: Boolean(store.liveTelemetry?.inGame || store.liveSession.isRunning),
    },
    {
      id: 'champions',
      label: 'Champion Profiles',
      icon: <Shield size={17} aria-hidden="true" />,
      badge: String(store.state.champions.length),
    },
    {
      id: 'matchups',
      label: 'Matchup Notes',
      icon: <Swords size={17} aria-hidden="true" />,
      badge: dueMatchupsCount > 0 ? `${dueMatchupsCount} due` : String(store.state.matchups.length),
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell size={17} aria-hidden="true" />,
      badge: store.unreadCount > 0 ? String(store.unreadCount) : undefined,
      badgeLive: store.unreadCount > 0,
    },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand-lockup">
          <div className="brand-mark">
            <BookOpen size={20} aria-hidden="true" />
          </div>
          <div>
            <div className="brand-name">DisciplineGG</div>
            <div className="brand-sub">
              {store.state.rolePreferences.primary} &amp; {store.state.rolePreferences.secondary}
              {desktopMode ? ' • Desktop' : ''}
            </div>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className="nav-btn"
              aria-current={view === item.id ? 'page' : undefined}
              onClick={() => {
                setView(item.id);
                if (item.id === 'notifications') {
                  store.markAllNotificationsRead();
                }
              }}
            >
              <span className="nav-btn-left">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge ? (
                <span className={`nav-badge tabular ${item.badgeLive ? 'live-pulse' : ''}`}>
                  {item.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="mini-status-card stack-sm">
            <div className="mini-status-row">
              <span style={{ color: 'var(--text-muted)' }}>Live Client</span>
              <strong style={{ color: store.liveTelemetry?.inGame ? 'var(--teal)' : 'var(--text-muted)' }}>
                {store.liveTelemetry?.inGame
                  ? '2999 Synced'
                  : desktopMode
                    ? 'Listening'
                    : 'Manual Web'}
              </strong>
            </div>
            <div className="mini-status-row">
              <span style={{ color: 'var(--text-muted)' }}>Patch Data</span>
              <strong className="tabular" style={{ color: catalog ? 'var(--gold)' : 'var(--text-muted)' }}>
                {catalog ? `v${catalog.version}` : 'Offline'}
              </strong>
            </div>
            <div className="mini-status-row">
              <span style={{ color: 'var(--text-muted)' }}>OS Alerts</span>
              <strong
                style={{
                  color:
                    store.browserPerm === 'granted' && store.state.settings.browserEnabled
                      ? 'var(--teal)'
                      : 'var(--gold)',
                }}
              >
                {store.browserPerm === 'granted' && store.state.settings.browserEnabled
                  ? 'Armed'
                  : 'Click to Arm'}
              </strong>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-area">
        {view === 'dashboard' ? (
          <DashboardView
            matchups={store.state.matchups}
            reviews={store.state.reviews}
            buildMatches={buildMatches}
            onAddSyncedMatch={(match) => {
              setBuildMatches((prev) => [
                match,
                ...prev.filter((m) => m.matchId !== match.matchId),
              ]);
            }}
            catalog={catalog}
            linkedAccount={store.state.linkedRiotAccount}
            rankedProfile={store.state.rankedProfile}
            lpHistory={store.state.lpHistory ?? []}
            riotStatus={store.riotStatus}
            riotBusy={store.riotBusy}
            riotError={store.riotError}
            browserPerm={store.browserPerm}
            browserEnabled={store.state.settings.browserEnabled}
            onEnableNotifications={() => void store.enableBrowserNotifications()}
            onLinkRiotAccount={store.linkRiotAccount}
            onUnlinkRiotAccount={store.unlinkRiotAccount}
            onSyncRankedProfile={store.syncRankedProfile}
            onDetectLiveMatch={async () => {
              const found = await store.detectLiveSpectatorMatch();
              if (found) setView('live');
            }}
            onSyncLatestAudit={async () => {
              const audit = await store.syncLatestMatchAudit();
              if (audit) setReviewModalOpen(true);
            }}
            onNavigate={setView}
            onOpenPostGameModal={() => {
              store.setLastAudit(null);
              setReviewModalOpen(true);
            }}
          />
        ) : null}

        {view === 'builds' ? (
          <div className="stack-md">
            <div className="segmented" role="group" aria-label="Build analysis mode">
              <button
                type="button"
                className={buildsTab === 'match' ? 'active' : ''}
                aria-pressed={buildsTab === 'match'}
                onClick={() => setBuildsTab('match')}
              >
                Match WPA
              </button>
              <button
                type="button"
                className={buildsTab === 'compare' ? 'active' : ''}
                aria-pressed={buildsTab === 'compare'}
                onClick={() => setBuildsTab('compare')}
              >
                Compare players
              </button>
            </div>
            {buildsTab === 'match' ? (
              <MatchBuildAnalysisPanel
                matches={buildMatches}
                onAddSyncedMatch={(match) => {
                  setBuildMatches((prev) => [
                    match,
                    ...prev.filter((m) => m.matchId !== match.matchId),
                  ]);
                }}
                catalog={catalog}
                linkedAccount={store.state.linkedRiotAccount}
              />
            ) : (
              <CompareAnalysisPanel catalog={catalog} linkedAccount={store.state.linkedRiotAccount} />
            )}
          </div>
        ) : null}

        {view === 'live' ? (
          <LiveHudView
            champions={store.state.champions}
            matchups={store.state.matchups}
            liveCues={store.state.liveCues}
            catalog={catalog}
            liveTelemetry={store.liveTelemetry}
            session={store.liveSession}
            onUpdateSession={store.setLiveSession}
            onTriggerLevel6={store.triggerLevel6Reached}
            onTriggerFirstItem={store.triggerFirstItemBought}
            onResetSession={store.resetLiveSession}
            onOpenPostGameModal={() => setReviewModalOpen(true)}
            onQuickCreateMatchup={(myChampionId, enemyChampionName) => {
              setPrefillMatchup({ myChampionId, enemyChampionName });
              setView('matchups');
            }}
          />
        ) : null}

        {view === 'champions' ? (
          <ChampionsView
            champions={store.state.champions}
            rolePreferences={store.state.rolePreferences}
            catalog={catalog}
            onUpsertChampion={store.upsertChampion}
            onDeleteChampion={store.deleteChampion}
            onCreateProfile={store.ensureChampionProfile}
            onLaunchChampion={(championId) => {
              const firstMatchup = store.state.matchups.find((m) => m.myChampionId === championId);
              const champ = store.state.champions.find((c) => c.id === championId);
              launchInHud(
                championId,
                firstMatchup?.enemyChampionName ?? (champ?.role === 'Jungle' ? 'Lee Sin' : 'Zed'),
                firstMatchup?.id
              );
            }}
          />
        ) : null}

        {view === 'matchups' ? (
          <MatchupsView
            champions={store.state.champions}
            matchups={store.state.matchups}
            rolePreferences={store.state.rolePreferences}
            catalog={catalog}
            prefillNewMatchup={prefillMatchup}
            onClearPrefill={() => setPrefillMatchup(null)}
            onUpsertMatchup={store.upsertMatchup}
            onDeleteMatchup={store.deleteMatchup}
            onReviewMatchup={store.markMatchupReviewed}
            onLaunchMatchup={launchInHud}
          />
        ) : null}

        {view === 'notifications' ? (
          <NotificationsView
            state={store.state}
            browserPerm={store.browserPerm}
            onEnableBrowser={() => void store.enableBrowserNotifications()}
            onUpdateSettings={store.updateSettings}
            onTestAlert={(params) => void store.pushNotification(params)}
            onToggleLiveCue={store.toggleLiveCue}
            onUpsertLiveCue={store.upsertLiveCue}
            onDeleteLiveCue={store.deleteLiveCue}
            onToggleReminder={store.toggleReminder}
            onUpsertReminder={store.upsertReminder}
            onDeleteReminder={store.deleteReminder}
            onMarkAllRead={store.markAllNotificationsRead}
            onClearLog={store.clearNotifications}
            onImportState={store.replaceState}
            onResetSeed={store.resetToSeed}
          />
        ) : null}
      </main>

      <PostGameReviewModal
        open={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        champions={store.state.champions}
        matchups={store.state.matchups}
        catalog={catalog}
        audit={store.lastAudit}
        session={store.liveSession}
        onSubmit={(payload) => {
          store.logGameReview(payload);
          store.resetLiveSession();
        }}
      />

      <ToastStack toasts={store.toasts} onDismiss={store.dismissToast} />
    </div>
  );
}
