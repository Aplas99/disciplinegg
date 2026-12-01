import { describe, expect, it } from 'vitest';
import { mergeCorpusMatches, parseRiotId } from '../services/compareStore';
import type { MatchBuildTimelinePayload, PlayerFrameStat } from '../types/buildAnalysis';
import {
  buildCompareProfile,
  buildCompareRows,
  compareVerdict,
  formatMetric,
  formatMetricDelta,
  type CompareRow,
} from './compareEngine';

function frames(goldByMinute: number[], csPerMinute = 7): PlayerFrameStat[] {
  return goldByMinute.map((currentGold, minute) => ({
    timestampSec: minute * 60,
    currentGold,
    totalGold: 500 + minute * 400,
    xp: minute * 450,
    level: Math.min(18, 1 + Math.floor(minute / 1.5)),
    minionsKilled: 0,
    jungleMinionsKilled: minute * csPerMinute,
  }));
}

function makeMatch(overrides: Partial<MatchBuildTimelinePayload> = {}): MatchBuildTimelinePayload {
  return {
    matchId: 'NA1_1',
    patch: '16.23',
    queueId: 420,
    queueLabel: 'Ranked Solo/Duo',
    gameCreationMs: 1,
    gameDurationSec: 1800,
    win: true,
    championName: 'Graves',
    championId: 104,
    role: 'JUNGLE',
    kills: 6,
    deaths: 2,
    assists: 6,
    cs: 210,
    goldEarned: 13500,
    summoner1Id: 4,
    summoner2Id: 11,
    finalItems: [],
    enemyChampionName: 'Lee Sin',
    participants: [],
    frames: [],
    itemEvents: [
      { timestampSec: 30, itemId: 1103 }, // starter pet
      { timestampSec: 420, itemId: 3134 }, // Serrated Dirk (component)
      { timestampSec: 600, itemId: 3142, goldCost: 2800 }, // Youmuu's -> item1
      { timestampSec: 720, itemId: 3047 }, // Steelcaps -> boots
      { timestampSec: 1080, itemId: 6676, goldCost: 3000 }, // Collector -> item2
    ],
    skillEvents: [1, 2, 3, 4, 5, 6].map((level) => ({
      level,
      skillSlot: (level === 6 ? 4 : ((level - 1) % 3) + 1) as 1 | 2 | 3 | 4,
      timestampSec: level * 60,
    })),
    runes: { primaryStyleId: 8000, subStyleId: 8100, primaryPerkIds: [], subPerkIds: [], statShardIds: [] },
    playerFrames: frames(Array.from({ length: 31 }, (_, m) => (m === 0 ? 500 : 300))),
    objectiveEvents: [
      { timestampSec: 330, kind: 'voidgrub', byMyTeam: true },
      { timestampSec: 340, kind: 'voidgrub', byMyTeam: true },
      { timestampSec: 400, kind: 'dragon', byMyTeam: false },
      { timestampSec: 700, kind: 'dragon', byMyTeam: true },
      { timestampSec: 840, kind: 'tower', byMyTeam: true },
    ],
    deathEvents: [500, 1200],
    ...overrides,
  };
}

describe('buildCompareProfile', () => {
  it('summarizes tempo, gold held, items and objectives from timelines', () => {
    const gold: number[] = Array.from({ length: 31 }, (_, m) => (m === 0 ? 500 : 300));
    gold[8] = 1500; // holding gold right before the 8:20 death
    const match = makeMatch({ playerFrames: frames(gold) });
    const profile = buildCompareProfile([match]);

    expect(profile.games).toBe(1);
    expect(profile.timelineGames).toBe(1);
    expect(profile.winRate.value).toBe(1);
    expect(profile.kda).toBe(6);
    expect(profile.csAt[10].value).toBe(70);
    expect(profile.level6AtSec.value).toBe(360);
    expect(profile.heldGoldAt[10].value).toBe(300);
    expect(profile.unspentGoldDeathsPerGame.value).toBe(1); // 500s death after 1500g frame; 1200s death at 300g

    const item1 = profile.items.find((i) => i.slot === 'item1')!;
    expect(item1.avgTimeSec.value).toBe(600);
    expect(item1.topItems[0]).toMatchObject({ itemId: 3142, count: 1, share: 1 });
    expect(profile.items.find((i) => i.slot === 'boots')!.avgTimeSec.value).toBe(720);
    expect(profile.items.find((i) => i.slot === 'item2')!.avgTimeSec.value).toBe(1080);

    const dragon = profile.objectives.find((o) => o.kind === 'dragon')!;
    expect(dragon.avgFirstTeamTakeSec.value).toBe(700);
    expect(dragon.firstSecuredRate.value).toBe(0); // enemy took the first drake
    expect(dragon.teamTakesPerGame.value).toBe(1);
    expect(profile.objectives.find((o) => o.kind === 'voidgrub')!.teamTakesPerGame.value).toBe(2);
  });

  it('handles older payloads without per-player timeline data', () => {
    const legacy = makeMatch({ playerFrames: undefined, objectiveEvents: undefined, deathEvents: undefined });
    const profile = buildCompareProfile([legacy]);
    expect(profile.timelineGames).toBe(0);
    expect(profile.heldGoldAt[10]).toEqual({ value: null, samples: 0 });
    expect(profile.objectives[0].avgFirstTeamTakeSec.samples).toBe(0);
    expect(profile.items.find((i) => i.slot === 'item1')!.avgTimeSec.value).toBe(600);
  });

  it('returns empty averages for an empty corpus', () => {
    const profile = buildCompareProfile([]);
    expect(profile.games).toBe(0);
    expect(profile.kda).toBeNull();
    expect(profile.winRate.value).toBeNull();
  });
});

describe('compare rows & verdicts', () => {
  it('marks faster item timings and lower held gold as ahead', () => {
    const me = buildCompareProfile([makeMatch()]);
    const slowerEvents = makeMatch().itemEvents.map((e) => ({ ...e, timestampSec: e.timestampSec + 90 }));
    const them = buildCompareProfile([
      makeMatch({ itemEvents: slowerEvents, playerFrames: frames(Array.from({ length: 31 }, () => 900)) }),
    ]);
    const rows = buildCompareRows(me, them);
    const byId = (id: string) => rows.find((r) => r.id === id)!;
    expect(compareVerdict(byId('item-item1'))).toBe('ahead');
    expect(compareVerdict(byId('held-10'))).toBe('ahead');
    expect(compareVerdict(byId('win-rate'))).toBe('even');
    expect(compareVerdict(byId('duration'))).toBe('n/a');
  });

  it('treats tiny differences as even', () => {
    const row: CompareRow = {
      id: 't',
      group: 'Item timings',
      label: 't',
      mine: { value: 605, samples: 3 },
      theirs: { value: 600, samples: 3 },
      format: 'time',
      better: 'lower',
    };
    expect(compareVerdict(row)).toBe('even');
    expect(compareVerdict({ ...row, mine: { value: 640, samples: 3 } })).toBe('behind');
  });

  it('formats metrics and deltas', () => {
    expect(formatMetric(605, 'time')).toBe('10:05');
    expect(formatMetric(0.534, 'pct')).toBe('53%');
    expect(formatMetric(null, 'gold')).toBe('—');
    expect(formatMetricDelta(540, 600, 'time')).toBe('−1:00');
    expect(formatMetricDelta(0.6, 0.5, 'pct')).toBe('+10 pts');
  });
});

describe('compare store helpers', () => {
  it('parses Riot IDs and pasted profile URLs', () => {
    expect(parseRiotId('Scanning#kai')).toEqual({ gameName: 'Scanning', tagLine: 'kai' });
    expect(parseRiotId('Scanning-kai')).toEqual({ gameName: 'Scanning', tagLine: 'kai' });
    expect(parseRiotId('https://op.gg/lol/summoners/na/Scanning-kai')).toEqual({
      gameName: 'Scanning',
      tagLine: 'kai',
      platform: 'na1',
    });
    expect(parseRiotId('NoTag')).toBeNull();
  });

  it('merges corpora newest-first without duplicates', () => {
    const a = makeMatch({ matchId: 'A', gameCreationMs: 1 });
    const b = makeMatch({ matchId: 'B', gameCreationMs: 3 });
    const a2 = makeMatch({ matchId: 'A', gameCreationMs: 1, kills: 9 });
    const merged = mergeCorpusMatches([a], [b, a2], 5);
    expect(merged.map((m) => m.matchId)).toEqual(['B', 'A']);
    expect(merged[1].kills).toBe(9);
    expect(mergeCorpusMatches([a], [b], 1).map((m) => m.matchId)).toEqual(['B']);
  });
});
