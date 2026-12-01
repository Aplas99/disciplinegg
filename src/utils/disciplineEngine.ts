import type {
  ChampionProfile,
  GameReviewEntry,
  LaneRole,
  LiveCueRule,
  MatchupNote,
  PillarRating,
  RolePreferences,
  ScheduledReminder,
} from '../types/discipline';

export const ALL_LANE_ROLES: LaneRole[] = ['Mid', 'Jungle', 'Top', 'ADC', 'Support'];

export function mapRiotPositionToRole(position?: string): LaneRole {
  const norm = (position ?? '').trim().toUpperCase();
  if (norm === 'JUNGLE' || norm === 'JG') return 'Jungle';
  if (norm === 'TOP') return 'Top';
  if (norm === 'BOTTOM' || norm === 'BOT' || norm === 'ADC') return 'ADC';
  if (norm === 'UTILITY' || norm === 'SUPPORT' || norm === 'SUP') return 'Support';
  return 'Mid';
}

export function updateRolePair(
  current: RolePreferences,
  slot: 'primary' | 'secondary',
  nextRole: LaneRole
): RolePreferences {
  if (slot === 'primary') {
    if (nextRole === current.secondary) {
      return { primary: nextRole, secondary: current.primary };
    }
    return { primary: nextRole, secondary: current.secondary };
  }
  if (nextRole === current.primary) {
    return { primary: current.secondary, secondary: nextRole };
  }
  return { primary: current.primary, secondary: nextRole };
}

export function cueMatchesRole(cue: LiveCueRule, activeRole?: LaneRole): boolean {
  if (!activeRole || !cue.roles || cue.roles.length === 0) return true;
  return cue.roles.includes(activeRole);
}

export const PILLAR_POINTS: Record<PillarRating, number> = {
  executed: 25,
  partial: 14,
  missed: 0,
};

export function formatGameTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function parseGameTime(input: string): number | null {
  const trimmed = input.trim();
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(trimmed);
  if (!match) return null;
  const mins = Number(match[1]);
  const secs = Number(match[2]);
  return mins * 60 + secs;
}

export function computeDisciplineScore(ratings: GameReviewEntry['ratings']): number {
  return (
    PILLAR_POINTS[ratings.level6Discipline] +
    PILLAR_POINTS[ratings.firstItemWindow] +
    PILLAR_POINTS[ratings.matchupScript] +
    PILLAR_POINTS[ratings.resetAndComposure]
  );
}

export function getDisciplineGrade(score: number): {
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  label: string;
} {
  if (score >= 90) return { grade: 'S', label: 'Iron Will' };
  if (score >= 78) return { grade: 'A', label: 'Disciplined' };
  if (score >= 62) return { grade: 'B', label: 'Steady' };
  if (score >= 45) return { grade: 'C', label: 'Slipping' };
  return { grade: 'D', label: 'Autopilot' };
}

export function getDueLiveCues(
  cues: LiveCueRule[],
  elapsedSec: number,
  alreadyTriggeredIds: string[],
  activeRole?: LaneRole
): LiveCueRule[] {
  const triggered = new Set(alreadyTriggeredIds);
  return cues
    .filter(
      (cue) =>
        cue.enabled &&
        cueMatchesRole(cue, activeRole) &&
        !triggered.has(cue.id) &&
        elapsedSec >= cue.triggerAtSec &&
        elapsedSec <= cue.triggerAtSec + 15
    )
    .sort((a, b) => a.triggerAtSec - b.triggerAtSec);
}

export interface FirstItemWindowStatus {
  state: 'pre-buy' | 'active' | 'expired';
  remainingSec: number;
  progressPct: number;
  goldHint: string;
}

export function getFirstItemWindowStatus(
  champion: ChampionProfile | undefined,
  elapsedSec: number,
  firstItemBoughtAtSec: number | undefined
): FirstItemWindowStatus {
  const duration = champion?.firstItemWindow.windowDurationSec ?? 150;
  const targetTiming = champion?.firstItemWindow.targetTimingSec ?? 630;
  const goldCost = champion?.firstItemWindow.goldCost ?? 2800;

  if (firstItemBoughtAtSec === undefined) {
    const untilTarget = Math.max(0, targetTiming - elapsedSec);
    return {
      state: 'pre-buy',
      remainingSec: untilTarget,
      progressPct: Math.min(100, Math.round((elapsedSec / Math.max(1, targetTiming)) * 100)),
      goldHint: `Target ${goldCost}g around ${formatGameTime(targetTiming)}`,
    };
  }

  const elapsedSinceBuy = Math.max(0, elapsedSec - firstItemBoughtAtSec);
  const remainingSec = Math.max(0, duration - elapsedSinceBuy);
  const progressPct = Math.min(100, Math.round((elapsedSinceBuy / Math.max(1, duration)) * 100));

  return {
    state: remainingSec > 0 ? 'active' : 'expired',
    remainingSec,
    progressPct,
    goldHint:
      remainingSec > 0
        ? `Spike Window LIVE — ${formatGameTime(remainingSec)} left to force tempo!`
        : 'Prime 1-item window closed — stabilize waves & play around 2nd item.',
  };
}

export function getDueMatchups(matchups: MatchupNote[], now: Date = new Date()): MatchupNote[] {
  const nowMs = now.getTime();
  return matchups
    .filter((m) => new Date(m.nextReviewAt).getTime() <= nowMs)
    .sort((a, b) => new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime());
}

export function computeNextReview(
  currentConfidence: MatchupNote['confidence'],
  reviewedCleanly: boolean,
  now: Date = new Date()
): { confidence: MatchupNote['confidence']; lastReviewedAt: string; nextReviewAt: string } {
  const nextConfidence = (
    reviewedCleanly ? Math.min(5, currentConfidence + 1) : Math.max(1, currentConfidence - 1)
  ) as MatchupNote['confidence'];

  const intervalDaysByConfidence: Record<MatchupNote['confidence'], number> = {
    1: 1,
    2: 2,
    3: 4,
    4: 7,
    5: 14,
  };

  const days = intervalDaysByConfidence[nextConfidence];
  return {
    confidence: nextConfidence,
    lastReviewedAt: now.toISOString(),
    nextReviewAt: new Date(now.getTime() + days * 86_400_000).toISOString(),
  };
}

export function getDueScheduledReminders(
  reminders: ScheduledReminder[],
  now: Date = new Date()
): ScheduledReminder[] {
  const nowMs = now.getTime();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const currentHHMM = `${hh}:${mm}`;
  const todayDateStr = now.toISOString().slice(0, 10);

  return reminders.filter((rem) => {
    if (!rem.enabled) return false;

    if (rem.kind === 'daily-time' && rem.timeOfDay) {
      if (rem.timeOfDay !== currentHHMM) return false;
      if (rem.lastTriggeredAt && rem.lastTriggeredAt.slice(0, 10) === todayDateStr) {
        return false;
      }
      return true;
    }

    if (rem.kind === 'interval-minutes' && rem.intervalMinutes && rem.intervalMinutes > 0) {
      if (!rem.lastTriggeredAt) return true;
      const elapsedMs = nowMs - new Date(rem.lastTriggeredAt).getTime();
      return elapsedMs >= rem.intervalMinutes * 60_000;
    }

    return false;
  });
}

export interface AccountabilityStats {
  avgDisciplineScore: number;
  level6ExecutionRate: number;
  firstItemExecutionRate: number;
  disciplinedLosses: number;
  totalReviews: number;
  streakCount: number;
  todayGamesCount: number;
}

export function computeAccountabilityStats(
  reviews: GameReviewEntry[],
  now: Date = new Date()
): AccountabilityStats {
  if (reviews.length === 0) {
    return {
      avgDisciplineScore: 0,
      level6ExecutionRate: 0,
      firstItemExecutionRate: 0,
      disciplinedLosses: 0,
      totalReviews: 0,
      streakCount: 0,
      todayGamesCount: 0,
    };
  }

  const sorted = [...reviews].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const avgDisciplineScore = Math.round(
    sorted.reduce((sum, r) => sum + r.disciplineScore, 0) / sorted.length
  );

  const l6Score = sorted.reduce(
    (sum, r) => sum + (r.ratings.level6Discipline === 'executed' ? 1 : r.ratings.level6Discipline === 'partial' ? 0.5 : 0),
    0
  );
  const itemScore = sorted.reduce(
    (sum, r) => sum + (r.ratings.firstItemWindow === 'executed' ? 1 : r.ratings.firstItemWindow === 'partial' ? 0.5 : 0),
    0
  );

  const disciplinedLosses = sorted.filter(
    (r) => r.outcome === 'Loss' && r.disciplineScore >= 75
  ).length;

  let streakCount = 0;
  for (const rev of sorted) {
    if (rev.disciplineScore >= 70) streakCount += 1;
    else break;
  }

  const todayPrefix = now.toISOString().slice(0, 10);
  const todayGamesCount = sorted.filter((r) => r.createdAt.slice(0, 10) === todayPrefix).length;

  return {
    avgDisciplineScore,
    level6ExecutionRate: Math.round((l6Score / sorted.length) * 100),
    firstItemExecutionRate: Math.round((itemScore / sorted.length) * 100),
    disciplinedLosses,
    totalReviews: sorted.length,
    streakCount,
    todayGamesCount,
  };
}
