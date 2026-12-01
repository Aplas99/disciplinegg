export type LaneRole = 'Mid' | 'Top' | 'Jungle' | 'ADC' | 'Support';

export interface RolePreferences {
  primary: LaneRole;
  secondary: LaneRole;
}

export type SpikeArchetype =
  | 'Kill Threat'
  | 'Roam Unlock'
  | 'Skirmish Turn'
  | 'Safe Neutralize'
  | 'Teamfight Control';

export type MatchupThreatTier = 'Favored' | 'Skill' | 'Volatile' | 'Respect';

export type PillarRating = 'executed' | 'partial' | 'missed';

export type AppView = 'dashboard' | 'builds' | 'live' | 'champions' | 'matchups' | 'notifications';

export interface Level6SpikeProfile {
  archetype: SpikeArchetype;
  powerRating: 1 | 2 | 3 | 4 | 5;
  typicalTimingSec: number; // e.g., 325 (~5:25 solo lane wave 6)
  waveCondition: string;
  lethalThreshold: string;
  executionCombo: string;
  respectRule: string;
}

export interface FirstItemWindowProfile {
  itemName: string;
  goldCost: number;
  componentSpike: string;
  targetTimingSec: number; // e.g., 630 (~10:30)
  windowDurationSec: number; // e.g., 150 (2:30 prime spike window)
  fightCondition: string;
  objectivePriority: string;
  resetDisciplineRule: string;
}

export interface ChampionProfile {
  id: string;
  name: string;
  title: string;
  role: LaneRole;
  archetype: string;
  accentColor: string;
  masteryLevel: 1 | 2 | 3 | 4 | 5;
  winCondition: string;
  levels1to5Plan: string;
  keyCooldowns: string[];
  level6Spike: Level6SpikeProfile;
  firstItemWindow: FirstItemWindowProfile;
  disciplineRules: string[];
  updatedAt: string;
}

/** Structured rune + summoner choices, picked from Data Dragon dropdowns. Values are display names. */
export interface MatchupSetup {
  primaryTree: string; // e.g. "Domination"
  keystone: string; // e.g. "Electrocute"
  secondaryTree: string; // e.g. "Resolve"
  summoners: [string, string]; // e.g. ["Flash", "Ignite"]
  notes: string; // free-form extras ("Bone Plating secondary", "swap to TP if blind")
}

export interface MatchupNote {
  id: string;
  myChampionId: string;
  enemyChampionName: string;
  enemyRole: LaneRole;
  threatTier: MatchupThreatTier;
  confidence: 1 | 2 | 3 | 4 | 5;
  /** Display string; composed from `setup` when present, legacy free text otherwise. */
  runeAndSummonerSetup: string;
  setup?: MatchupSetup;
  levels1to5Script: string;
  level6Comparison: string;
  firstItemComparison: string;
  keyPunishWindow: string;
  personalLessons: string[];
  lastReviewedAt: string;
  nextReviewAt: string;
}

export interface LiveCueRule {
  id: string;
  label: string;
  triggerAtSec: number;
  category: 'wave' | 'level6' | 'first-item' | 'objective' | 'custom';
  roles?: LaneRole[]; // Omit or empty = applies to all roles
  message: string;
  voiceText: string;
  enabled: boolean;
}

export interface ScheduledReminder {
  id: string;
  title: string;
  message: string;
  kind: 'daily-time' | 'interval-minutes';
  timeOfDay?: string; // "HH:MM"
  intervalMinutes?: number;
  category: 'warmup' | 'matchup-drill' | 'post-session' | 'tilt-check';
  enabled: boolean;
  lastTriggeredAt?: string;
}

export interface GameReviewEntry {
  id: string;
  createdAt: string;
  myChampionId: string;
  enemyChampionName: string;
  matchupId?: string;
  outcome: 'Win' | 'Loss';
  gameDurationSec: number;
  hitLevel6AtSec?: number;
  boughtFirstItemAtSec?: number;
  focusGoals: string[];
  ratings: {
    level6Discipline: PillarRating;
    firstItemWindow: PillarRating;
    matchupScript: PillarRating;
    resetAndComposure: PillarRating;
  };
  disciplineScore: number; // 0-100, independent of Win/Loss
  keyLesson: string;
  appendedToMatchup: boolean;
}

export interface NotificationLogItem {
  id: string;
  createdAt: string;
  title: string;
  body: string;
  severity: 'info' | 'spike' | 'window' | 'reminder';
  read: boolean;
  source: 'live-hud' | 'scheduler' | 'system';
}

export interface NotificationSettings {
  browserEnabled: boolean;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  volume: number; // 0 to 1
  themePreference: 'dark' | 'light' | 'system';
}

export interface ActiveLiveSession {
  myChampionId: string;
  enemyChampionName: string;
  matchupId?: string;
  focusGoals: string[];
  elapsedSec: number;
  isRunning: boolean;
  level6ReachedAtSec?: number;
  firstItemBoughtAtSec?: number;
  enemyFlashExpiresAtSec?: number;
  enemyUltExpiresAtSec?: number;
  triggeredCueIds: string[];
}

export interface LinkedRiotAccount {
  puuid: string;
  gameName: string;
  tagLine: string;
  platform: string;
  regionalRouting: string;
}

export interface RankedQueueEntry {
  queueType: string; // e.g. 'RANKED_SOLO_5x5' | 'RANKED_FLEX_SR'
  tier: string; // e.g. 'PLATINUM'
  rank: string; // e.g. 'III'
  leaguePoints: number;
  wins: number;
  losses: number;
}

export interface SummonerRankedProfile {
  puuid: string;
  profileIconId: number;
  summonerLevel: number;
  queues: RankedQueueEntry[];
  syncedAt?: string;
}

export interface LpSnapshotPoint {
  id: string;
  recordedAt: string;
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
  annotations?: Array<{
    kind: 'note' | 'discipline-task' | 'review';
    label: string;
  }>;
}

export interface DisciplineState {
  champions: ChampionProfile[];
  matchups: MatchupNote[];
  liveCues: LiveCueRule[];
  reminders: ScheduledReminder[];
  reviews: GameReviewEntry[];
  notificationLog: NotificationLogItem[];
  settings: NotificationSettings;
  rolePreferences: RolePreferences;
  dailyGoalGames: number;
  linkedRiotAccount?: LinkedRiotAccount;
  rankedProfile?: SummonerRankedProfile;
  lpHistory?: LpSnapshotPoint[];
}
