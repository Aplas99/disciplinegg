import {
  Bell,
  BookOpen,
  LayoutDashboard,
  Radio,
  Shield,
  Swords,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ChampionsView } from './components/ChampionsView';
import { DashboardView } from './components/DashboardView';
import { LiveHudView } from './components/LiveHudView';
import { MatchupsView } from './components/MatchupsView';
import { NotificationsView } from './components/NotificationsView';
import { PostGameReviewModal } from './components/PostGameReviewModal';
import { ToastStack } from './components/ToastStack';
import { useDisciplineStore } from './hooks/useDisciplineStore';
import type { AppView } from './types/discipline';
import { formatGameTime, getDueMatchups } from './utils/disciplineEngine';
import { installFormAriaSync } from './utils/formAriaSync';

export default function App() {
  const store = useDisciplineStore();
  const [view, setView] = useState<AppView>('dashboard');
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [prefillMatchup, setPrefillMatchup] = useState<{
    myChampionId: string;
    enemyChampionName: string;
  } | null>(null);

  useEffect(() => {
    return installFormAriaSync(document);
  }, []);

  const dueMatchupsCount = getDueMatchups(store.state.matchups).length;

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
      id: 'live',
      label: 'Live Game HUD',
      icon: <Radio size={17} aria-hidden="true" />,
      badge: store.liveSession.isRunning ? formatGameTime(store.liveSession.elapsedSec) : undefined,
      badgeLive: store.liveSession.isRunning,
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
            <div className="brand-sub">Mid Lane Fundamentals</div>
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
              <span style={{ color: 'var(--text-muted)' }}>Live Clock</span>
              <strong className="tabular">
                {store.liveSession.isRunning
                  ? formatGameTime(store.liveSession.elapsedSec)
                  : 'Standby'}
              </strong>
            </div>
            <div className="mini-status-row">
              <span style={{ color: 'var(--text-muted)' }}>Audio Cues</span>
              <strong style={{ color: store.state.settings.soundEnabled ? 'var(--teal)' : 'var(--text-muted)' }}>
                {store.state.settings.soundEnabled ? 'Armed' : 'Muted'}
              </strong>
            </div>
            <div className="mini-status-row">
              <span style={{ color: 'var(--text-muted)' }}>OS Alerts</span>
              <strong style={{ color: store.browserPerm === 'granted' && store.state.settings.browserEnabled ? 'var(--teal)' : 'var(--gold)' }}>
                {store.browserPerm === 'granted' && store.state.settings.browserEnabled ? 'Enabled' : 'Click to Arm'}
              </strong>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-area">
        {view === 'dashboard' ? (
          <DashboardView
            champions={store.state.champions}
            matchups={store.state.matchups}
            reviews={store.state.reviews}
            browserPerm={store.browserPerm}
            browserEnabled={store.state.settings.browserEnabled}
            onEnableNotifications={() => void store.enableBrowserNotifications()}
            onNavigate={setView}
            onLaunchMatchup={launchInHud}
            onReviewMatchup={store.markMatchupReviewed}
            onOpenPostGameModal={() => setReviewModalOpen(true)}
          />
        ) : null}

        {view === 'live' ? (
          <LiveHudView
            champions={store.state.champions}
            matchups={store.state.matchups}
            liveCues={store.state.liveCues}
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
            onUpsertChampion={store.upsertChampion}
            onDeleteChampion={store.deleteChampion}
            onLaunchChampion={(championId) => {
              const firstMatchup = store.state.matchups.find((m) => m.myChampionId === championId);
              launchInHud(championId, firstMatchup?.enemyChampionName ?? 'Zed', firstMatchup?.id);
            }}
          />
        ) : null}

        {view === 'matchups' ? (
          <MatchupsView
            champions={store.state.champions}
            matchups={store.state.matchups}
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
