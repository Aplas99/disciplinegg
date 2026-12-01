export type ItemBreakpointSlot =
  | 'starter'
  | 'component'
  | 'boots'
  | 'item1'
  | 'item2'
  | 'item3'
  | 'item4plus'
  | 'consumable';

export interface TimelineGameState {
  timestampSec: number;
  goldDiff: number;
  xpDiff: number;
  levelDiff: number;
  killDiff: number;
  turretDiff: number;
  inhibitorDiff: number;
  dragonDiff: number;
  voidgrubDiff: number;
  heraldDiff: number;
  baronDiff: number;
  elderDiff: number;
}

export interface ItemPurchaseEvent {
  timestampSec: number;
  itemId: number;
  itemName?: string;
  goldCost?: number;
  slotHint?: ItemBreakpointSlot;
}

export interface SkillLevelUpEvent {
  level: number;
  skillSlot: 1 | 2 | 3 | 4;
  timestampSec: number;
}

export interface MatchRunesSetup {
  primaryStyleId: number;
  subStyleId: number;
  primaryPerkIds: number[];
  subPerkIds: number[];
  statShardIds: number[];
}

export interface MatchParticipantBrief {
  riotId: string;
  championName: string;
  teamId: number;
  isMe: boolean;
}

export interface MatchBuildTimelinePayload {
  matchId: string;
  patch: string;
  queueId: number;
  queueLabel: string;
  gameCreationMs: number;
  gameDurationSec: number;
  win: boolean;
  championName: string;
  championId: number;
  role: string;
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  goldEarned: number;
  summoner1Id: number;
  summoner2Id: number;
  finalItems: number[];
  enemyChampionName: string;
  participants: MatchParticipantBrief[];
  frames: TimelineGameState[];
  itemEvents: ItemPurchaseEvent[];
  skillEvents: SkillLevelUpEvent[];
  runes: MatchRunesSetup;
  /** puuid of the player this payload is centered on (absent on older/reference payloads). */
  playerPuuid?: string;
  /** Per-minute snapshots of the tracked player. */
  playerFrames?: PlayerFrameStat[];
  /** Elite monster + structure kills, tagged by whether the tracked player's team secured them. */
  objectiveEvents?: ObjectiveEvent[];
  /** Timestamps (sec) when the tracked player died. */
  deathEvents?: number[];
}

export interface PlayerFrameStat {
  timestampSec: number;
  currentGold: number;
  totalGold: number;
  xp: number;
  level: number;
  minionsKilled: number;
  jungleMinionsKilled: number;
}

export type ObjectiveKind =
  | 'dragon'
  | 'elder'
  | 'voidgrub'
  | 'herald'
  | 'baron'
  | 'atakhan'
  | 'tower'
  | 'inhibitor';

export interface ObjectiveEvent {
  timestampSec: number;
  kind: ObjectiveKind;
  byMyTeam: boolean;
}

/** A saved player you compare yourself against (or yourself). */
export interface ComparePlayer {
  puuid: string;
  gameName: string;
  tagLine: string;
  platform: string;
}

export interface WinProbabilityModelWeights {
  goldNorm: number;
  xpNorm: number;
  levelDiff: number;
  killDiff: number;
  turretDiff: number;
  inhibitorDiff: number;
  dragonDiff: number;
  voidgrubDiff: number;
  heraldDiff: number;
  baronDiff: number;
  elderDiff: number;
}

export interface WinProbabilityModelSpec {
  modelId: string;
  formulaVersion: string;
  modelKind: 'calibrated-logistic' | 'offline-trained-dataset';
  description: string;
  trainedPatch?: string;
  sampleSize?: number;
  reportedAccuracy?: number;
  reportedEce?: number;
  weights: WinProbabilityModelWeights;
}

export interface LogitFeatureContribution {
  feature: string;
  label: string;
  rawDiff: number;
  normalizedValue: number;
  weight: number;
  contribution: number;
}

export interface FrameWinProbabilityPoint {
  timestampSec: number;
  winProbability: number; // 0..1
  logit: number;
  goldDiff: number;
  state: TimelineGameState;
}

export interface BreakpointWpaResult {
  id: string;
  breakpoint: Exclude<ItemBreakpointSlot, 'consumable'>;
  label: string;
  itemId: number;
  itemName: string;
  goldCost: number;
  timestampSec: number;
  preBuyState: TimelineGameState;
  preBuyWp: number; // W(d) = w(x_buy)
  nextBreakpointSec: number;
  nextBreakpointLabel: string;
  nextBreakpointWp: number; // w(x_next)
  nextBreakpointWpa: number; // w(x_next) - w(x_buy)
  terminalWp: number; // 0 or 1
  terminalWpa: number; // y - w(x_buy)
  logitBreakdown: LogitFeatureContribution[];
}

export interface ItemTimelineBucket {
  minute: number;
  items: Array<{
    itemId: number;
    itemName: string;
    goldCost: number;
    timestampSec: number;
    breakpoint: ItemBreakpointSlot;
  }>;
}

export interface PersonalCorpusItemBenchmark {
  source: 'personal-corpus' | 'offline-dataset';
  championName: string;
  breakpoint: Exclude<ItemBreakpointSlot, 'consumable'>;
  itemId: number;
  itemName: string;
  goldCost: number;
  sampleSize: number;
  meanPreBuyWp: number;
  meanTerminalWpa: number;
  meanNextBreakpointWpa: number;
  rawWinRate: number;
  stdError: number;
}

export interface ReproducibilityInvariants {
  itemsExcludedFromState: boolean;
  zeroStateIs50Pct: boolean;
  antisymmetric: boolean;
  probabilityBounded: boolean;
  terminalWpaConsistent: boolean;
  recomputationBitExact: boolean;
}

export interface ReproducibilityCertificate {
  matchId: string;
  patch: string;
  modelId: string;
  formulaVersion: string;
  inputFingerprint: string;
  outputFingerprint: string;
  frameCount: number;
  breakpointCount: number;
  invariants: ReproducibilityInvariants;
  allPassed: boolean;
}

export interface MatchBuildAnalysisResult {
  match: MatchBuildTimelinePayload;
  model: WinProbabilityModelSpec;
  curve: FrameWinProbabilityPoint[];
  breakpoints: BreakpointWpaResult[];
  timelineBuckets: ItemTimelineBucket[];
  skillPriority: Array<'Q' | 'W' | 'E'>;
  certificate: ReproducibilityCertificate;
}
