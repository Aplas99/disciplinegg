import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_DISCIPLINE_STATE } from '../data/midPoolSeed';
import { getRoleInsight } from '../data/roleInsights';
import {
  findChampionInCatalog,
  normalizeChampName,
  type DDragonCatalog,
} from '../services/ddragon';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  triggerMultiChannelAlert,
} from '../services/notifications';
import { loadDisciplineState, saveDisciplineState } from '../services/storage';
import {
  fetchLatestMatchAudit,
  fetchLiveSpectator,
  fetchSummonerRankedProfile,
  getLiveClientSnapshot,
  getRiotStatus,
  isTauriRuntime,
  lookupRiotAccount,
  subscribeLiveClientUpdates,
  type LiveClientSnapshot,
  type MatchAuditSummary,
  type RiotStatus,
} from '../services/tauriBridge';
import type {
  ActiveLiveSession,
  ChampionProfile,
  DisciplineState,
  GameReviewEntry,
  LaneRole,
  LiveCueRule,
  MatchupNote,
  NotificationLogItem,
  NotificationSettings,
  ScheduledReminder,
} from '../types/discipline';
import {
  computeDisciplineScore,
  computeNextReview,
  getDueLiveCues,
  getDueScheduledReminders,
  mapRiotPositionToRole,
  updateRolePair,
} from '../utils/disciplineEngine';

export interface ToastItem {
  id: string;
  title: string;
  body: string;
  severity: NotificationLogItem['severity'];
  createdAt: number;
}

function buildStarterChampionProfile(
  name: string,
  title: string,
  tags: string[],
  role: LaneRole = 'Mid'
): ChampionProfile {
  const id = normalizeChampName(name) || `champ-${Date.now()}`;
  const isAssassin = tags.includes('Assassin');
  const isFighter = tags.includes('Fighter');
  const isJungle = role === 'Jungle';
  const roleInsight = getRoleInsight(role);
  return {
    id,
    name,
    title: title || `${role} Pick`,
    role,
    archetype: tags.slice(0, 2).join(' / ') || (isJungle ? 'Jungler' : `${role} Laner`),
    accentColor: isAssassin ? '#f43f5e' : isFighter ? '#0ac8b9' : '#d4aa4d',
    masteryLevel: 2,
    winCondition: `${roleInsight.identity} (Auto-imported ${name} ${role} profile. Customize your win condition and spike timings after your first game.)`,
    levels1to5Plan: roleInsight.phases[0].tips.slice(0, 2).join(' '),
    keyCooldowns: ['Check official Data Dragon Q/W/E/R cooldowns in Live HUD'],
    level6Spike: {
      archetype: isAssassin ? 'Kill Threat' : 'Skirmish Turn',
      powerRating: 4,
      typicalTimingSec: isJungle ? 345 : 325,
      waveCondition: isJungle
        ? 'Clear 2nd-cycle camps on spawn to hit Level 6 (~5:45) before contesting Voidgrubs or Dragon.'
        : `Track the XP race against the enemy ${role === 'ADC' || role === 'Support' ? 'bot lane' : `${role.toLowerCase()} laner`} going into Level 6.`,
      lethalThreshold: 'Check enemy HP & summoner spells before committing ultimate.',
      executionCombo: 'Hold primary CC / mobility until enemy commits or steps into choke.',
      respectRule: isJungle
        ? 'Never force a river skirmish down a level or without Smite & adjacent lane priority.'
        : 'If behind in XP on Wave 5–6, concede push and respect enemy Flash+R range.',
    },
    firstItemWindow: {
      itemName: isAssassin || isJungle ? 'Youmuu\'s Ghostblade' : 'Blackfire Torch',
      goldCost: 2800,
      componentSpike: isAssassin || isJungle ? 'Serrated Dirk (1000g)' : 'Lost Chapter (1200g)',
      targetTimingSec: 630,
      windowDurationSec: 150,
      fightCondition: isJungle
        ? 'Immediately sequence into river vision, an invade, or Voidgrubs/Dragon after completing your 1st core item.'
        : 'After completing your 1st core item, crash your wave and use the spike: a skirmish, an objective setup, or side-lane pressure.',
      objectivePriority: 'Voidgrubs / 2nd Dragon vision & skirmish tempo.',
      resetDisciplineRule: isJungle
        ? 'Never contest a river objective sitting on 1,200g+ unspent gold — finish your quadrant and recall first.'
        : 'Never attend a river fight sitting on 1,200g+ unspent gold — crash cannon wave and recall first.',
    },
    disciplineRules: [
      'Respect enemy primary cooldown before trading.',
      'Recall cleanly on spike gold before contesting objectives.',
      ...roleInsight.hudReminders,
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function useDisciplineStore(catalog: DDragonCatalog | null) {
  const [state, setState] = useState<DisciplineState>(() => loadDisciplineState());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );
  const [riotStatus, setRiotStatus] = useState<RiotStatus>({
    apiKeyConfigured: false,
    keySource: '',
    liveClientConnected: false,
  });
  const [liveTelemetry, setLiveTelemetry] = useState<LiveClientSnapshot | null>(null);
  const [lastAudit, setLastAudit] = useState<MatchAuditSummary | null>(null);
  const [riotBusy, setRiotBusy] = useState(false);
  const [riotError, setRiotError] = useState<string | null>(null);

  const defaultChamp = state.champions[0];
  const defaultMatchup = state.matchups.find((m) => m.myChampionId === defaultChamp?.id);

  const [liveSession, setLiveSession] = useState<ActiveLiveSession>({
    myChampionId: defaultChamp?.id ?? 'ahri',
    enemyChampionName: defaultMatchup?.enemyChampionName ?? 'Zed',
    matchupId: defaultMatchup?.id,
    focusGoals: [
      'Hit Level 6 first on Wave 6 & execute matchup ult rule',
      'Recall cleanly for 1st item — zero unspent-gold river fights',
    ],
    elapsedSec: 0,
    isRunning: false,
    triggeredCueIds: [],
  });

  // Persist state on changes
  useEffect(() => {
    saveDisciplineState(state);
  }, [state]);

  // Apply root color-scheme theme preference
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.themePreference === 'dark') {
      root.dataset.theme = 'dark';
    } else if (state.settings.themePreference === 'light') {
      root.dataset.theme = 'light';
    } else {
      delete root.dataset.theme;
    }
  }, [state.settings.themePreference]);

  // Enable OS notifications automatically in desktop mode
  useEffect(() => {
    if (isTauriRuntime()) {
      setState((prev) =>
        prev.settings.browserEnabled
          ? prev
          : { ...prev, settings: { ...prev.settings, browserEnabled: true } }
      );
    }
  }, []);

  const settingsRef = useRef(state.settings);
  settingsRef.current = state.settings;

  const championsRef = useRef(state.champions);
  championsRef.current = state.champions;

  const matchupsRef = useRef(state.matchups);
  matchupsRef.current = state.matchups;

  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushNotification = useCallback(
    async (params: {
      title: string;
      body: string;
      voiceText?: string;
      severity: NotificationLogItem['severity'];
      source: NotificationLogItem['source'];
      tag?: string;
    }) => {
      const id = `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const logItem: NotificationLogItem = {
        id,
        createdAt: new Date().toISOString(),
        title: params.title,
        body: params.body,
        severity: params.severity,
        read: false,
        source: params.source,
      };

      setState((prev) => ({
        ...prev,
        notificationLog: [logItem, ...prev.notificationLog].slice(0, 60),
      }));

      const modalOpen =
        typeof document !== 'undefined' && Boolean(document.querySelector('dialog:modal'));
      if (!modalOpen) {
        setToasts((prev) => [
          {
            id,
            title: params.title,
            body: params.body,
            severity: params.severity,
            createdAt: Date.now(),
          },
          ...prev.slice(0, 3),
        ]);
      }

      await triggerMultiChannelAlert({
        title: params.title,
        body: params.body,
        voiceText: params.voiceText,
        severity: params.severity,
        settings: settingsRef.current,
        tag: params.tag,
      });
    },
    []
  );

  // Ensure a champion exists in Vault (auto-creates a Data Dragon starter profile if new)
  const ensureChampionProfile = useCallback((champName: string, role: LaneRole = 'Mid'): string => {
    const norm = normalizeChampName(champName);
    const existing = championsRef.current.find(
      (c) => normalizeChampName(c.name) === norm || normalizeChampName(c.id) === norm
    );
    if (existing) return existing.id;

    const dd = findChampionInCatalog(catalogRef.current, champName);
    const created = buildStarterChampionProfile(
      dd?.name ?? champName,
      dd?.title ?? `${role} Pick`,
      dd?.tags ?? [],
      role
    );
    setState((prev) => {
      if (prev.champions.some((c) => c.id === created.id)) return prev;
      return { ...prev, champions: [created, ...prev.champions] };
    });
    return created.id;
  }, []);

  // Poll Tauri Riot status & subscribe to local 127.0.0.1:2999 live client events
  useEffect(() => {
    if (!isTauriRuntime()) return;

    let unlisten: (() => void) | undefined;
    let mounted = true;

    const handleLiveSnapshot = (snap: LiveClientSnapshot) => {
      if (!mounted) return;
      setLiveTelemetry(snap.inGame ? snap : null);
      setRiotStatus((prev) => ({ ...prev, liveClientConnected: snap.inGame }));

      if (!snap.inGame || !snap.activeChampionName) return;

      const activeRole = mapRiotPositionToRole(snap.activePosition);
      const myId = ensureChampionProfile(snap.activeChampionName, activeRole);
      const enemyName = snap.enemyLanerName || (activeRole === 'Jungle' ? 'Enemy Jungle' : `Enemy ${activeRole}`);
      const matched = matchupsRef.current.find(
        (m) =>
          m.myChampionId === myId &&
          normalizeChampName(m.enemyChampionName) === normalizeChampName(enemyName)
      );

      setLiveSession((prev) => ({
        ...prev,
        myChampionId: myId,
        enemyChampionName: enemyName,
        matchupId: matched?.id,
        elapsedSec: Math.floor(snap.gameTimeSec),
        isRunning: true,
        level6ReachedAtSec:
          snap.level6JustReached && prev.level6ReachedAtSec === undefined
            ? Math.floor(snap.gameTimeSec)
            : prev.level6ReachedAtSec,
        firstItemBoughtAtSec:
          snap.firstItemJustBought && prev.firstItemBoughtAtSec === undefined
            ? Math.floor(snap.gameTimeSec)
            : prev.firstItemBoughtAtSec,
      }));

      if (snap.level6JustReached) {
        const champ = championsRef.current.find((c) => c.id === myId);
        void pushNotification({
          title: `AUTO LEVEL 6 SPIKE • ${snap.activeChampionName}`,
          body: matched
            ? matched.level6Comparison
            : champ?.level6Spike.executionCombo ?? 'Level 6 reached — execute your ultimate plan!',
          voiceText: `Level six reached on ${snap.activeChampionName}. Execute your matchup ultimate rule.`,
          severity: 'spike',
          source: 'live-hud',
          tag: 'auto-level6',
        });
      }

      if (snap.firstItemJustBought) {
        const champ = championsRef.current.find((c) => c.id === myId);
        void pushNotification({
          title: `1ST ITEM WINDOW OPEN • ${snap.firstItemJustBought.displayName}`,
          body:
            champ?.firstItemWindow.fightCondition ??
            'Core item purchased! Shove mid, sweep river, and force a skirmish or objective.',
          voiceText: `${snap.firstItemJustBought.displayName} purchased. First item fight window is open.`,
          severity: 'window',
          source: 'live-hud',
          tag: 'auto-first-item',
        });
      }

      if (snap.unspentGoldAlert) {
        void pushNotification({
          title: `Unspent Gold Alert (${Math.floor(snap.currentGold)}g)`,
          body: 'You are sitting on 1,300g+ before your 1st item! Shove a cannon wave and recall cleanly before taking any river fight.',
          voiceText: 'Unspent gold warning. Find a clean recall wave before fighting.',
          severity: 'reminder',
          source: 'live-hud',
          tag: 'auto-unspent-gold',
        });
      }

      if (snap.enemyItemJustBought && snap.enemyLanerName) {
        void pushNotification({
          title: `Enemy Spike: ${snap.enemyLanerName} bought ${snap.enemyItemJustBought.displayName}`,
          body: `Respect ${snap.enemyLanerName}'s new damage spike (${snap.enemyItemJustBought.price}g) until you match their buy.`,
          voiceText: `Enemy ${snap.enemyLanerName} bought ${snap.enemyItemJustBought.displayName}. Respect their spike.`,
          severity: 'spike',
          source: 'live-hud',
          tag: `enemy-item-${snap.enemyItemJustBought.itemId}`,
        });
      }
    };

    getRiotStatus()
      .then((status) => {
        if (mounted) setRiotStatus(status);
      })
      .catch(() => undefined);

    getLiveClientSnapshot()
      .then((snap) => {
        if (mounted && snap && snap.inGame) {
          handleLiveSnapshot(snap);
        }
      })
      .catch(() => undefined);

    subscribeLiveClientUpdates(handleLiveSnapshot)
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => undefined);

    return () => {
      mounted = false;
      unlisten?.();
    };
  }, [ensureChampionProfile, pushNotification]);

  // Manual Live Match Clock Ticker (paused when Live Client 2999 is actively driving the clock)
  useEffect(() => {
    if (!liveSession.isRunning || liveTelemetry?.inGame) return;
    const interval = window.setInterval(() => {
      setLiveSession((prev) => {
        if (!prev.isRunning) return prev;
        return { ...prev, elapsedSec: prev.elapsedSec + 1 };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [liveSession.isRunning, liveTelemetry?.inGame]);

  // Evaluate due Live Cues as clock advances
  useEffect(() => {
    if (!liveSession.isRunning) return;
    const champ = state.champions.find((c) => c.id === liveSession.myChampionId);
    const due = getDueLiveCues(
      state.liveCues,
      liveSession.elapsedSec,
      liveSession.triggeredCueIds,
      champ?.role
    );
    if (due.length === 0) return;

    const matchup = state.matchups.find(
      (m) =>
        m.myChampionId === liveSession.myChampionId &&
        normalizeChampName(m.enemyChampionName) === normalizeChampName(liveSession.enemyChampionName)
    );

    setLiveSession((prev) => ({
      ...prev,
      triggeredCueIds: [...prev.triggeredCueIds, ...due.map((c) => c.id)],
    }));

    for (const cue of due) {
      let enrichedBody = cue.message;
      let severity: NotificationLogItem['severity'] = 'info';

      if (cue.category === 'level6') {
        severity = 'spike';
        if (matchup) {
          enrichedBody = `${matchup.level6Comparison}`;
        } else if (champ) {
          enrichedBody = `${champ.level6Spike.waveCondition} Lethal: ${champ.level6Spike.lethalThreshold}`;
        }
      } else if (cue.category === 'first-item') {
        severity = 'window';
        if (champ) {
          enrichedBody = `${champ.firstItemWindow.itemName} (${champ.firstItemWindow.goldCost}g) — ${champ.firstItemWindow.resetDisciplineRule}`;
        }
      }

      void pushNotification({
        title: `${cue.label}${champ ? ` • ${champ.name}` : ''}`,
        body: enrichedBody,
        voiceText: cue.voiceText,
        severity,
        source: 'live-hud',
        tag: cue.id,
      });
    }
  }, [
    liveSession.elapsedSec,
    liveSession.isRunning,
    liveSession.myChampionId,
    liveSession.enemyChampionName,
    liveSession.triggeredCueIds,
    state.liveCues,
    state.champions,
    state.matchups,
    pushNotification,
  ]);

  // Background Scheduler for Daily & Interval Accountability Reminders
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const due = getDueScheduledReminders(state.reminders, now);
      if (due.length === 0) return;

      const triggeredIds = new Set(due.map((r) => r.id));
      const nowIso = now.toISOString();

      setState((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) =>
          triggeredIds.has(r.id) ? { ...r, lastTriggeredAt: nowIso } : r
        ),
      }));

      for (const rem of due) {
        void pushNotification({
          title: rem.title,
          body: rem.message,
          voiceText: `${rem.title}. ${rem.message}`,
          severity: 'reminder',
          source: 'scheduler',
          tag: rem.id,
        });
      }
    };

    const timer = window.setInterval(checkReminders, 20_000);
    return () => window.clearInterval(timer);
  }, [state.reminders, pushNotification]);

  // Riot API Actions
  const linkRiotAccount = useCallback(
    async (gameName: string, tagLine: string, platform: string) => {
      setRiotBusy(true);
      setRiotError(null);
      try {
        const account = await lookupRiotAccount(gameName, tagLine, platform);
        setState((prev) => ({
          ...prev,
          linkedRiotAccount: account,
        }));
        await pushNotification({
          title: `Riot ID Linked: ${account.gameName}#${account.tagLine}`,
          body: `Connected to ${account.platform.toUpperCase()} (${account.regionalRouting}). You can now detect live games and audit Match-V5 timelines.`,
          severity: 'window',
          source: 'system',
        });
        return account;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setRiotError(msg);
        throw err;
      } finally {
        setRiotBusy(false);
      }
    },
    [pushNotification]
  );

  const unlinkRiotAccount = useCallback(() => {
    setState((prev) => ({
      ...prev,
      linkedRiotAccount: undefined,
      rankedProfile: undefined,
    }));
    setRiotError(null);
  }, []);

  const syncRankedProfile = useCallback(async () => {
    const account = state.linkedRiotAccount;
    if (!account) {
      setRiotError('Link your Riot ID first to sync rank and LP history.');
      return null;
    }
    setRiotBusy(true);
    setRiotError(null);
    try {
      const profile = await fetchSummonerRankedProfile(account.puuid, account.platform);
      const nowIso = new Date().toISOString();
      const solo = profile.queues.find((q) => q.queueType === 'RANKED_SOLO_5x5');

      setState((prev) => {
        const existingHistory = prev.lpHistory ?? [];
        let nextHistory = existingHistory;

        if (solo) {
          const last = existingHistory[existingHistory.length - 1];
          const changed =
            !last ||
            last.tier !== solo.tier ||
            last.rank !== solo.rank ||
            last.leaguePoints !== solo.leaguePoints ||
            last.wins !== solo.wins ||
            last.losses !== solo.losses;
          if (changed) {
            nextHistory = [
              ...existingHistory,
              {
                id: `lp-${Date.now()}`,
                recordedAt: nowIso,
                queueType: solo.queueType,
                tier: solo.tier,
                rank: solo.rank,
                leaguePoints: solo.leaguePoints,
                wins: solo.wins,
                losses: solo.losses,
              },
            ].slice(-120);
          }
        }

        return {
          ...prev,
          rankedProfile: { ...profile, syncedAt: nowIso },
          lpHistory: nextHistory,
        };
      });

      return profile;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setRiotError(msg);
      return null;
    } finally {
      setRiotBusy(false);
    }
  }, [state.linkedRiotAccount]);

  const detectLiveSpectatorMatch = useCallback(async () => {
    const account = state.linkedRiotAccount;
    if (!account) {
      setRiotError('Link your Riot ID first to detect active matches.');
      return null;
    }
    setRiotBusy(true);
    setRiotError(null);
    try {
      const match = await fetchLiveSpectator(account.puuid, account.platform);
      if (!match) {
        setRiotError('No active match found on Riot Spectator-V5 right now.');
        return null;
      }
      const myDd = findChampionInCatalog(catalogRef.current, match.myChampionId);
      const myChampName = myDd?.name ?? `Champion ${match.myChampionId}`;
      const myId = ensureChampionProfile(myChampName);

      // Pick best enemy candidate (prefer one that already has a Mid matchup note, else first enemy)
      const enemyNames = match.enemyParticipants.map(
        (p) => findChampionInCatalog(catalogRef.current, p.championId)?.name ?? `Champion ${p.championId}`
      );
      const knownMatchupEnemy = enemyNames.find((en) =>
        matchupsRef.current.some(
          (m) =>
            m.myChampionId === myId &&
            normalizeChampName(m.enemyChampionName) === normalizeChampName(en)
        )
      );
      const chosenEnemy = knownMatchupEnemy ?? enemyNames[2] ?? enemyNames[0] ?? 'Enemy Mid';
      const matched = matchupsRef.current.find(
        (m) =>
          m.myChampionId === myId &&
          normalizeChampName(m.enemyChampionName) === normalizeChampName(chosenEnemy)
      );

      setLiveSession((prev) => ({
        ...prev,
        myChampionId: myId,
        enemyChampionName: chosenEnemy,
        matchupId: matched?.id,
        elapsedSec: match.gameLengthSec,
        isRunning: true,
        triggeredCueIds: state.liveCues
          .filter((c) => c.triggerAtSec < match.gameLengthSec)
          .map((c) => c.id),
      }));

      await pushNotification({
        title: `Live Match Detected: ${myChampName} vs ${chosenEnemy}`,
        body: `Synced from Riot Spectator-V5 (${match.gameMode}). Swap enemy in Live HUD if opponents flex lanes.`,
        severity: 'window',
        source: 'live-hud',
      });

      return { match, myId, chosenEnemy, enemyNames };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setRiotError(msg);
      return null;
    } finally {
      setRiotBusy(false);
    }
  }, [state.linkedRiotAccount, state.liveCues, ensureChampionProfile, pushNotification]);

  const syncLatestMatchAudit = useCallback(async () => {
    const account = state.linkedRiotAccount;
    if (!account) {
      setRiotError('Link your Riot ID first to audit Match-V5 timelines.');
      return null;
    }
    setRiotBusy(true);
    setRiotError(null);
    try {
      const audit = await fetchLatestMatchAudit(account.puuid, account.platform);
      const myId = ensureChampionProfile(audit.championName);
      const matched = matchupsRef.current.find(
        (m) =>
          m.myChampionId === myId &&
          normalizeChampName(m.enemyChampionName) === normalizeChampName(audit.enemyChampionName)
      );

      setLastAudit(audit);
      setLiveSession((prev) => ({
        ...prev,
        myChampionId: myId,
        enemyChampionName: audit.enemyChampionName,
        matchupId: matched?.id,
        elapsedSec: audit.gameDurationSec,
        isRunning: false,
        level6ReachedAtSec: audit.level6AtSec ?? undefined,
        firstItemBoughtAtSec: audit.firstItemAtSec ?? undefined,
      }));

      await pushNotification({
        title: `Match-V5 Audit Imported: ${audit.championName} vs ${audit.enemyChampionName}`,
        body: `${audit.win ? 'Win' : 'Loss'} (${audit.kills}/${audit.deaths}/${audit.assists}) · CS@10: ${audit.csAt10} · Unspent gold deaths: ${audit.unspentGoldDeaths.length}`,
        severity: 'info',
        source: 'system',
      });

      return audit;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setRiotError(msg);
      return null;
    } finally {
      setRiotBusy(false);
    }
  }, [state.linkedRiotAccount, ensureChampionProfile, pushNotification]);

  // Core Actions
  const enableBrowserNotifications = useCallback(async () => {
    const perm = await requestBrowserNotificationPermission();
    setBrowserPerm(perm);
    if (perm === 'granted') {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, browserEnabled: true },
      }));
      await pushNotification({
        title: isTauriRuntime() ? 'Native Desktop Notifications Active' : 'Browser Notifications Active',
        body: 'Level 6 power spikes, first-item fight windows, and study reminders will now alert you directly.',
        severity: 'window',
        source: 'system',
      });
    }
    return perm;
  }, [pushNotification]);

  const updateSettings = useCallback((patch: Partial<NotificationSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const updateRolePreferences = useCallback(
    (slot: 'primary' | 'secondary', nextRole: LaneRole) => {
      setState((prev) => ({
        ...prev,
        rolePreferences: updateRolePair(prev.rolePreferences, slot, nextRole),
      }));
    },
    []
  );

  const upsertChampion = useCallback((champion: ChampionProfile) => {
    setState((prev) => {
      const exists = prev.champions.some((c) => c.id === champion.id);
      return {
        ...prev,
        champions: exists
          ? prev.champions.map((c) => (c.id === champion.id ? champion : c))
          : [champion, ...prev.champions],
      };
    });
  }, []);

  const deleteChampion = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      champions: prev.champions.filter((c) => c.id !== id),
      matchups: prev.matchups.filter((m) => m.myChampionId !== id),
    }));
  }, []);

  const upsertMatchup = useCallback((matchup: MatchupNote) => {
    setState((prev) => {
      const exists = prev.matchups.some((m) => m.id === matchup.id);
      return {
        ...prev,
        matchups: exists
          ? prev.matchups.map((m) => (m.id === matchup.id ? matchup : m))
          : [matchup, ...prev.matchups],
      };
    });
  }, []);

  const deleteMatchup = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      matchups: prev.matchups.filter((m) => m.id !== id),
    }));
  }, []);

  const markMatchupReviewed = useCallback((id: string, cleanRecall: boolean) => {
    setState((prev) => ({
      ...prev,
      matchups: prev.matchups.map((m) => {
        if (m.id !== id) return m;
        return { ...m, ...computeNextReview(m.confidence, cleanRecall) };
      }),
    }));
  }, []);

  const toggleLiveCue = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      liveCues: prev.liveCues.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c)),
    }));
  }, []);

  const upsertLiveCue = useCallback((cue: LiveCueRule) => {
    setState((prev) => {
      const exists = prev.liveCues.some((c) => c.id === cue.id);
      return {
        ...prev,
        liveCues: (exists
          ? prev.liveCues.map((c) => (c.id === cue.id ? cue : c))
          : [...prev.liveCues, cue]
        ).sort((a, b) => a.triggerAtSec - b.triggerAtSec),
      };
    });
  }, []);

  const deleteLiveCue = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      liveCues: prev.liveCues.filter((c) => c.id !== id),
    }));
  }, []);

  const upsertReminder = useCallback((reminder: ScheduledReminder) => {
    setState((prev) => {
      const exists = prev.reminders.some((r) => r.id === reminder.id);
      return {
        ...prev,
        reminders: exists
          ? prev.reminders.map((r) => (r.id === reminder.id ? reminder : r))
          : [reminder, ...prev.reminders],
      };
    });
  }, []);

  const toggleReminder = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    }));
  }, []);

  const deleteReminder = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.filter((r) => r.id !== id),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notificationLog: prev.notificationLog.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const clearNotifications = useCallback(() => {
    setState((prev) => ({ ...prev, notificationLog: [] }));
  }, []);

  const logGameReview = useCallback(
    (params: {
      myChampionId: string;
      enemyChampionName: string;
      matchupId?: string;
      outcome: 'Win' | 'Loss';
      gameDurationSec: number;
      hitLevel6AtSec?: number;
      boughtFirstItemAtSec?: number;
      focusGoals: string[];
      ratings: GameReviewEntry['ratings'];
      keyLesson: string;
      appendToMatchup: boolean;
    }) => {
      const disciplineScore = computeDisciplineScore(params.ratings);
      const entry: GameReviewEntry = {
        id: `rev-${Date.now()}`,
        createdAt: new Date().toISOString(),
        myChampionId: params.myChampionId,
        enemyChampionName: params.enemyChampionName,
        matchupId: params.matchupId,
        outcome: params.outcome,
        gameDurationSec: params.gameDurationSec,
        hitLevel6AtSec: params.hitLevel6AtSec,
        boughtFirstItemAtSec: params.boughtFirstItemAtSec,
        focusGoals: params.focusGoals,
        ratings: params.ratings,
        disciplineScore,
        keyLesson: params.keyLesson.trim(),
        appendedToMatchup: Boolean(params.appendToMatchup && params.matchupId && params.keyLesson.trim()),
      };

      setState((prev) => {
        let nextMatchups = prev.matchups;
        if (params.appendToMatchup && params.matchupId && params.keyLesson.trim()) {
          nextMatchups = prev.matchups.map((m) => {
            if (m.id !== params.matchupId) return m;
            const reviewUpdate = computeNextReview(m.confidence, disciplineScore >= 75);
            return {
              ...m,
              ...reviewUpdate,
              personalLessons: [params.keyLesson.trim(), ...m.personalLessons].slice(0, 12),
            };
          });
        }
        return {
          ...prev,
          reviews: [entry, ...prev.reviews],
          matchups: nextMatchups,
        };
      });

      setLastAudit(null);

      void pushNotification({
        title: `Post-Game Grade Logged: ${disciplineScore}/100`,
        body:
          params.outcome === 'Loss' && disciplineScore >= 75
            ? 'Disciplined loss! Process beats outcome — review logged.'
            : 'Match review saved to your accountability ledger.',
        severity: disciplineScore >= 75 ? 'window' : 'info',
        source: 'system',
      });

      return entry;
    },
    [pushNotification]
  );

  const triggerLevel6Reached = useCallback(() => {
    const champ = state.champions.find((c) => c.id === liveSession.myChampionId);
    const matchup = state.matchups.find(
      (m) =>
        m.myChampionId === liveSession.myChampionId &&
        normalizeChampName(m.enemyChampionName) === normalizeChampName(liveSession.enemyChampionName)
    );
    setLiveSession((prev) => ({
      ...prev,
      level6ReachedAtSec: prev.elapsedSec,
    }));
    void pushNotification({
      title: `LEVEL 6 SPIKE LIVE • ${champ?.name ?? 'Mid'}`,
      body: matchup
        ? matchup.level6Comparison
        : champ?.level6Spike.executionCombo ?? 'Execute your Level 6 power spike plan.',
      voiceText: `Level six reached. ${champ?.level6Spike.archetype ?? 'Power spike active'}.`,
      severity: 'spike',
      source: 'live-hud',
      tag: 'live-level6-spike',
    });
  }, [liveSession.myChampionId, liveSession.enemyChampionName, state.champions, state.matchups, pushNotification]);

  const triggerFirstItemBought = useCallback(() => {
    const champ = state.champions.find((c) => c.id === liveSession.myChampionId);
    setLiveSession((prev) => ({
      ...prev,
      firstItemBoughtAtSec: prev.elapsedSec,
    }));
    void pushNotification({
      title: `1ST ITEM FIGHT WINDOW OPEN • ${champ?.firstItemWindow.itemName ?? 'Core Item'}`,
      body:
        champ?.firstItemWindow.fightCondition ??
        'First item completed! Push mid, sweep river, and force a skirmish or objective.',
      voiceText: `First item bought. ${champ?.firstItemWindow.itemName ?? 'Core item'} fight window is open. Push mid and force an objective fight.`,
      severity: 'window',
      source: 'live-hud',
      tag: 'live-first-item-window',
    });
  }, [liveSession.myChampionId, state.champions, pushNotification]);

  const resetLiveSession = useCallback(() => {
    setLiveSession((prev) => ({
      ...prev,
      elapsedSec: 0,
      isRunning: false,
      level6ReachedAtSec: undefined,
      firstItemBoughtAtSec: undefined,
      enemyFlashExpiresAtSec: undefined,
      enemyUltExpiresAtSec: undefined,
      triggeredCueIds: [],
    }));
  }, []);

  const replaceState = useCallback((next: DisciplineState) => {
    setState(next);
  }, []);

  const resetToSeed = useCallback(() => {
    setState(INITIAL_DISCIPLINE_STATE);
  }, []);

  const unreadCount = useMemo(
    () => state.notificationLog.filter((n) => !n.read).length,
    [state.notificationLog]
  );

  return {
    state,
    toasts,
    unreadCount,
    browserPerm,
    riotStatus,
    liveTelemetry,
    lastAudit,
    riotBusy,
    riotError,
    liveSession,
    setLiveSession,
    setLastAudit,
    dismissToast,
    pushNotification,
    enableBrowserNotifications,
    linkRiotAccount,
    unlinkRiotAccount,
    syncRankedProfile,
    detectLiveSpectatorMatch,
    syncLatestMatchAudit,
    ensureChampionProfile,
    updateSettings,
    updateRolePreferences,
    upsertChampion,
    deleteChampion,
    upsertMatchup,
    deleteMatchup,
    markMatchupReviewed,
    toggleLiveCue,
    upsertLiveCue,
    deleteLiveCue,
    upsertReminder,
    toggleReminder,
    deleteReminder,
    markAllNotificationsRead,
    clearNotifications,
    logGameReview,
    triggerLevel6Reached,
    triggerFirstItemBought,
    resetLiveSession,
    replaceState,
    resetToSeed,
  };
}
