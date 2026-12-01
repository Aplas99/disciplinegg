import { describe, expect, it } from 'vitest';
import {
  computeAccountabilityStats,
  computeDisciplineScore,
  computeNextReview,
  formatGameTime,
  getDueLiveCues,
  getDueMatchups,
  getDueScheduledReminders,
  getFirstItemWindowStatus,
  mapRiotPositionToRole,
  parseGameTime,
  updateRolePair,
} from './disciplineEngine';
import { SEED_CHAMPIONS, SEED_LIVE_CUES, SEED_MATCHUPS } from '../data/midPoolSeed';
import type { GameReviewEntry, ScheduledReminder } from '../types/discipline';

describe('disciplineEngine', () => {
  it('formats and parses game timestamps cleanly', () => {
    expect(formatGameTime(325)).toBe('05:25');
    expect(formatGameTime(0)).toBe('00:00');
    expect(parseGameTime('05:25')).toBe(325);
    expect(parseGameTime('10:05')).toBe(605);
    expect(parseGameTime('99:99')).toBeNull();
  });

  it('scores discipline independently of Win/Loss', () => {
    const score = computeDisciplineScore({
      level6Discipline: 'executed',
      firstItemWindow: 'executed',
      matchupScript: 'partial',
      resetAndComposure: 'executed',
    });
    expect(score).toBe(89);

    const autopilot = computeDisciplineScore({
      level6Discipline: 'missed',
      firstItemWindow: 'missed',
      matchupScript: 'missed',
      resetAndComposure: 'missed',
    });
    expect(autopilot).toBe(0);
  });

  it('triggers due live cues once inside their trigger window', () => {
    const dueAt455 = getDueLiveCues(SEED_LIVE_CUES, 295, []);
    expect(dueAt455.map((c) => c.id)).toEqual(['cue-lvl6-prep']);

    const afterTriggered = getDueLiveCues(SEED_LIVE_CUES, 298, ['cue-lvl6-prep']);
    expect(afterTriggered).toEqual([]);
  });

  it('computes First Item fight window lifecycle (pre-buy -> active -> expired)', () => {
    const ahri = SEED_CHAMPIONS[0];
    const preBuy = getFirstItemWindowStatus(ahri, 300, undefined);
    expect(preBuy.state).toBe('pre-buy');
    expect(preBuy.progressPct).toBe(50);

    const active = getFirstItemWindowStatus(ahri, 650, 600);
    expect(active.state).toBe('active');
    expect(active.remainingSec).toBe(100);

    const expired = getFirstItemWindowStatus(ahri, 800, 600);
    expect(expired.state).toBe('expired');
    expect(expired.remainingSec).toBe(0);
  });

  it('evaluates spaced repetition matchups and updates review schedule', () => {
    const now = new Date();
    const due = getDueMatchups(SEED_MATCHUPS, now);
    expect(due.length).toBeGreaterThanOrEqual(1);

    const bumped = computeNextReview(3, true, now);
    expect(bumped.confidence).toBe(4);
    expect(new Date(bumped.nextReviewAt).getTime() - now.getTime()).toBe(7 * 86_400_000);

    const dropped = computeNextReview(2, false, now);
    expect(dropped.confidence).toBe(1);
    expect(new Date(dropped.nextReviewAt).getTime() - now.getTime()).toBe(1 * 86_400_000);
  });

  it('fires daily-time and interval reminders accurately', () => {
    const now = new Date(2026, 10, 27, 19, 0, 0);
    const reminders: ScheduledReminder[] = [
      {
        id: 'daily',
        title: 'Warmup',
        message: 'Check matchups',
        kind: 'daily-time',
        timeOfDay: '19:00',
        category: 'warmup',
        enabled: true,
      },
      {
        id: 'interval',
        title: 'Break',
        message: 'Reset tilt',
        kind: 'interval-minutes',
        intervalMinutes: 30,
        category: 'tilt-check',
        enabled: true,
        lastTriggeredAt: new Date(now.getTime() - 35 * 60_000).toISOString(),
      },
      {
        id: 'disabled',
        title: 'Off',
        message: 'Disabled',
        kind: 'daily-time',
        timeOfDay: '19:00',
        category: 'warmup',
        enabled: false,
      },
    ];

    const due = getDueScheduledReminders(reminders, now);
    expect(due.map((r) => r.id)).toEqual(['daily', 'interval']);
  });

  it('computes rolling accountability metrics and streaks', () => {
    const now = new Date('2026-11-27T18:00:00.000Z');
    const reviews: GameReviewEntry[] = [
      {
        id: 'r1',
        createdAt: '2026-11-27T17:00:00.000Z',
        myChampionId: 'ahri',
        enemyChampionName: 'Zed',
        outcome: 'Loss',
        gameDurationSec: 1800,
        focusGoals: [],
        ratings: {
          level6Discipline: 'executed',
          firstItemWindow: 'executed',
          matchupScript: 'executed',
          resetAndComposure: 'partial',
        },
        disciplineScore: 89,
        keyLesson: 'Good discipline despite loss',
        appendedToMatchup: false,
      },
      {
        id: 'r2',
        createdAt: '2026-11-26T17:00:00.000Z',
        myChampionId: 'orianna',
        enemyChampionName: 'Syndra',
        outcome: 'Win',
        gameDurationSec: 1600,
        focusGoals: [],
        ratings: {
          level6Discipline: 'missed',
          firstItemWindow: 'partial',
          matchupScript: 'missed',
          resetAndComposure: 'missed',
        },
        disciplineScore: 14,
        keyLesson: 'Autopilot win',
        appendedToMatchup: false,
      },
    ];

    const stats = computeAccountabilityStats(reviews, now);
    expect(stats.disciplinedLosses).toBe(1);
    expect(stats.streakCount).toBe(1);
    expect(stats.todayGamesCount).toBe(1);
    expect(stats.level6ExecutionRate).toBe(50);
  });

  it('enforces two distinct roles and filters live cues by active role', () => {
    const swapped = updateRolePair({ primary: 'Mid', secondary: 'Jungle' }, 'primary', 'Jungle');
    expect(swapped).toEqual({ primary: 'Jungle', secondary: 'Mid' });

    const changed = updateRolePair({ primary: 'Mid', secondary: 'Jungle' }, 'secondary', 'Top');
    expect(changed).toEqual({ primary: 'Mid', secondary: 'Top' });

    expect(mapRiotPositionToRole('JUNGLE')).toBe('Jungle');
    expect(mapRiotPositionToRole('MIDDLE')).toBe('Mid');

    const midCuesAt90 = getDueLiveCues(SEED_LIVE_CUES, 90, [], 'Mid');
    expect(midCuesAt90.map((c) => c.id)).toEqual(['cue-wave-1']);

    const jgCuesAt90 = getDueLiveCues(SEED_LIVE_CUES, 90, [], 'Jungle');
    expect(jgCuesAt90.map((c) => c.id)).toEqual(['cue-jg-first-clear']);
  });
});
