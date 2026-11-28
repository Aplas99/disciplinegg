import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_DISCIPLINE_STATE } from '../data/midPoolSeed';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  triggerMultiChannelAlert,
} from '../services/notifications';
import { loadDisciplineState, saveDisciplineState } from '../services/storage';
import type {
  ActiveLiveSession,
  ChampionProfile,
  DisciplineState,
  GameReviewEntry,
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
} from '../utils/disciplineEngine';

export interface ToastItem {
  id: string;
  title: string;
  body: string;
  severity: NotificationLogItem['severity'];
  createdAt: number;
}

export function useDisciplineStore() {
  const [state, setState] = useState<DisciplineState>(() => loadDisciplineState());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );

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

  const settingsRef = useRef(state.settings);
  settingsRef.current = state.settings;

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

      // Suppress visual toast when a modal dialog is open (modern-web-guidance)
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

  // Live Match Clock Ticker
  useEffect(() => {
    if (!liveSession.isRunning) return;
    const interval = window.setInterval(() => {
      setLiveSession((prev) => {
        if (!prev.isRunning) return prev;
        return { ...prev, elapsedSec: prev.elapsedSec + 1 };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [liveSession.isRunning]);

  // Evaluate due Live Cues as clock advances
  useEffect(() => {
    if (!liveSession.isRunning) return;
    const due = getDueLiveCues(
      state.liveCues,
      liveSession.elapsedSec,
      liveSession.triggeredCueIds
    );
    if (due.length === 0) return;

    const champ = state.champions.find((c) => c.id === liveSession.myChampionId);
    const matchup = state.matchups.find(
      (m) =>
        m.myChampionId === liveSession.myChampionId &&
        m.enemyChampionName.toLowerCase() === liveSession.enemyChampionName.toLowerCase()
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

  // Background Scheduler for Daily & Interval Accountability Reminders (checks every 20s)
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

  // Actions
  const enableBrowserNotifications = useCallback(async () => {
    const perm = await requestBrowserNotificationPermission();
    setBrowserPerm(perm);
    if (perm === 'granted') {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, browserEnabled: true },
      }));
      await pushNotification({
        title: 'Browser Notifications Active',
        body: 'Level 6 power spikes, first-item fight windows, and study reminders will now alert you even on a second monitor.',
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

  // Live session helpers
  const triggerLevel6Reached = useCallback(() => {
    const champ = state.champions.find((c) => c.id === liveSession.myChampionId);
    const matchup = state.matchups.find(
      (m) =>
        m.myChampionId === liveSession.myChampionId &&
        m.enemyChampionName.toLowerCase() === liveSession.enemyChampionName.toLowerCase()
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
    liveSession,
    setLiveSession,
    dismissToast,
    pushNotification,
    enableBrowserNotifications,
    updateSettings,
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
