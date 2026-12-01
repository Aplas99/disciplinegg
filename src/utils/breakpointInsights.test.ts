import { describe, expect, it } from 'vitest';
import type {
  BreakpointWpaResult,
  MatchBuildTimelinePayload,
  PersonalCorpusItemBenchmark,
  PlayerFrameStat,
} from '../types/buildAnalysis';
import { computeHeldGoldDelaySec, describeBreakpoint } from './breakpointInsights';

const zeroState = {
  timestampSec: 0,
  goldDiff: 0,
  xpDiff: 0,
  levelDiff: 0,
  killDiff: 0,
  turretDiff: 0,
  inhibitorDiff: 0,
  dragonDiff: 0,
  voidgrubDiff: 0,
  heraldDiff: 0,
  baronDiff: 0,
  elderDiff: 0,
};

function frames(goldByMinute: number[]): PlayerFrameStat[] {
  return goldByMinute.map((currentGold, minute) => ({
    timestampSec: minute * 60,
    currentGold,
    totalGold: 0,
    xp: 0,
    level: 1,
    minionsKilled: 0,
    jungleMinionsKilled: 0,
  }));
}

function match(overrides: Partial<MatchBuildTimelinePayload> = {}): MatchBuildTimelinePayload {
  return {
    matchId: 'NA1_1',
    patch: '16.23',
    queueId: 420,
    queueLabel: 'Ranked',
    gameCreationMs: 1,
    gameDurationSec: 1800,
    win: false,
    championName: 'Akali',
    championId: 84,
    role: 'MIDDLE',
    kills: 0,
    deaths: 0,
    assists: 0,
    cs: 0,
    goldEarned: 0,
    summoner1Id: 4,
    summoner2Id: 14,
    finalItems: [],
    enemyChampionName: 'Syndra',
    participants: [],
    frames: [],
    itemEvents: [],
    skillEvents: [],
    runes: { primaryStyleId: 8100, subStyleId: 8300, primaryPerkIds: [], subPerkIds: [], statShardIds: [] },
    playerFrames: frames(Array.from({ length: 31 }, () => 200)),
    deathEvents: [],
    ...overrides,
  };
}

function bp(overrides: Partial<BreakpointWpaResult> = {}): BreakpointWpaResult {
  return {
    id: 'bp-item1',
    breakpoint: 'item1',
    label: '1st Item',
    itemId: 3146,
    itemName: 'Hextech Gunblade',
    goldCost: 3000,
    timestampSec: 900,
    preBuyState: zeroState,
    preBuyWp: 0.5,
    nextBreakpointSec: 1200,
    nextBreakpointLabel: '2nd Item (20m)',
    nextBreakpointWp: 0.51,
    nextBreakpointWpa: 0.01,
    terminalWp: 0,
    terminalWpa: -0.5,
    logitBreakdown: [],
    ...overrides,
  };
}

const prev = bp({ id: 'bp-comp', breakpoint: 'component', timestampSec: 400, goldCost: 1100 });

function corpusRow(overrides: Partial<PersonalCorpusItemBenchmark>): PersonalCorpusItemBenchmark {
  return {
    source: 'personal-corpus',
    championName: 'Akali',
    breakpoint: 'item1',
    itemId: 3146,
    itemName: 'Hextech Gunblade',
    goldCost: 3000,
    sampleSize: 4,
    meanPreBuyWp: 0.5,
    meanTerminalWpa: -0.1,
    meanNextBreakpointWpa: 0,
    rawWinRate: 0.4,
    stdError: 0.05,
    ...overrides,
  };
}

describe('describeBreakpoint', () => {
  it('flags a late buy when the full cost was held for several minutes', () => {
    const gold = Array.from({ length: 31 }, (_, m) => (m >= 11 && m < 15 ? 3200 : 200));
    const m = match({ playerFrames: frames(gold) });
    const target = bp();
    expect(computeHeldGoldDelaySec(target, m, prev.timestampSec)).toBe(240);
    const v = describeBreakpoint(target, m, [prev, target]);
    expect(v.kind).toBe('late-buy');
    expect(v.summary).toContain('4m');
  });

  it('suggests a better-performing alternative from the personal corpus', () => {
    const target = bp();
    const corpus = [
      corpusRow({}),
      corpusRow({ itemId: 6655, itemName: "Luden's Companion", meanTerminalWpa: 0.08 }),
    ];
    const v = describeBreakpoint(target, match(), [prev, target], corpus);
    expect(v.kind).toBe('questionable-pick');
    expect(v.alternative?.itemName).toBe("Luden's Companion");
  });

  it('ignores alternatives with too few games', () => {
    const target = bp();
    const corpus = [corpusRow({ itemId: 6655, itemName: "Luden's Companion", meanTerminalWpa: 0.3, sampleSize: 1 })];
    expect(describeBreakpoint(target, match(), [prev, target], corpus).alternative).toBeNull();
  });

  it('calls out a wasted spike when win chance drops with deaths in the window', () => {
    const target = bp({ nextBreakpointWpa: -0.12 });
    const v = describeBreakpoint(target, match({ deathEvents: [1000, 1100] }), [prev, target]);
    expect(v.kind).toBe('lost-ground');
    expect(v.headline).toBe('Spike wasted');
  });

  it('credits a converted spike and an on-time steady buy', () => {
    const up = bp({ nextBreakpointWpa: 0.09 });
    expect(describeBreakpoint(up, match(), [prev, up]).kind).toBe('converted');
    const steady = bp();
    expect(describeBreakpoint(steady, match(), [prev, steady]).kind).toBe('on-track');
  });

  it('never applies held-gold timing to the starter item', () => {
    const starter = bp({ id: 's', breakpoint: 'starter', label: 'Starter', timestampSec: 28, goldCost: 400 });
    const v = describeBreakpoint(starter, match({ playerFrames: frames([500]) }), [starter]);
    expect(v.heldGoldDelaySec).toBeNull();
  });
});
