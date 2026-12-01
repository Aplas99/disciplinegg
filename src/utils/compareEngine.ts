import type { DDragonCatalog } from '../services/ddragon';
import type {
  ItemBreakpointSlot,
  MatchBuildTimelinePayload,
  ObjectiveKind,
  PersonalCorpusItemBenchmark,
  PlayerFrameStat,
} from '../types/buildAnalysis';
import {
  aggregatePersonalCorpusBenchmarks,
  BREAKPOINT_LABELS,
  classifyItemEvent,
  DEFAULT_WP_MODEL,
} from './winProbabilityEngine';

/**
 * Compare Analysis: summarizes a corpus of Match-V5 build timelines for one player on one
 * champion (item timings, gold held, objective timings, tempo) so two players can be compared.
 */

export const UNSPENT_GOLD_THRESHOLD = 1200;
export const GOLD_CHECKPOINT_MINUTES = [5, 10, 15, 20] as const;
export const TEMPO_CHECKPOINT_MINUTES = [10, 15] as const;
export const COMPARE_ITEM_SLOTS = ['boots', 'item1', 'item2', 'item3'] as const;
export const COMPARE_OBJECTIVES: ObjectiveKind[] = [
  'voidgrub',
  'dragon',
  'herald',
  'tower',
  'atakhan',
  'baron',
];

export const OBJECTIVE_LABELS: Record<ObjectiveKind, string> = {
  voidgrub: 'Voidgrubs',
  dragon: 'Dragon',
  elder: 'Elder Dragon',
  herald: 'Rift Herald',
  baron: 'Baron',
  atakhan: 'Atakhan',
  tower: 'Tower',
  inhibitor: 'Inhibitor',
};

type CompareItemSlot = (typeof COMPARE_ITEM_SLOTS)[number];
type GoldCheckpoint = (typeof GOLD_CHECKPOINT_MINUTES)[number];
type TempoCheckpoint = (typeof TEMPO_CHECKPOINT_MINUTES)[number];

/** An average plus how many games/samples it is based on. `value` is null when there are none. */
export interface Avg {
  value: number | null;
  samples: number;
}

export function average(values: number[]): Avg {
  if (values.length === 0) return { value: null, samples: 0 };
  const sum = values.reduce((acc, v) => acc + v, 0);
  return { value: sum / values.length, samples: values.length };
}

export interface ItemChoiceShare {
  itemId: number;
  itemName: string;
  iconUrl?: string;
  count: number;
  share: number; // 0..1 of games that reached this slot
}

export interface ItemSlotSummary {
  slot: CompareItemSlot;
  label: string;
  avgTimeSec: Avg;
  topItems: ItemChoiceShare[];
}

export interface ObjectiveSummary {
  kind: ObjectiveKind;
  label: string;
  /** Average game time of the first one your team secured (games where your team got one). */
  avgFirstTeamTakeSec: Avg;
  /** Share of games where the first one of the game went to your team. */
  firstSecuredRate: Avg;
  /** Average number your team secured per game. */
  teamTakesPerGame: Avg;
}

export interface CompareProfile {
  games: number;
  /** Games that carry per-minute player data (synced after the compare feature shipped). */
  timelineGames: number;
  wins: number;
  winRate: Avg;
  kda: number | null;
  avgKills: Avg;
  avgDeaths: Avg;
  avgAssists: Avg;
  avgDurationSec: Avg;
  csPerMin: Avg;
  goldPerMin: Avg;
  csAt: Record<TempoCheckpoint, Avg>;
  goldAt: Record<TempoCheckpoint, Avg>;
  level6AtSec: Avg;
  heldGoldAt: Record<GoldCheckpoint, Avg>;
  avgHeldGold: Avg;
  shareOfGameOverThreshold: Avg;
  unspentGoldDeathsPerGame: Avg;
  items: ItemSlotSummary[];
  objectives: ObjectiveSummary[];
}

/** Player snapshot at minute `minute` (Riot frames land on ~60s boundaries). */
export function frameAtMinute(
  frames: PlayerFrameStat[] | undefined,
  minute: number
): PlayerFrameStat | null {
  if (!frames || frames.length === 0) return null;
  return frames.find((f) => Math.round(f.timestampSec / 60) === minute) ?? null;
}

/** Latest snapshot at or before `sec`. */
export function frameAtOrBefore(
  frames: PlayerFrameStat[] | undefined,
  sec: number
): PlayerFrameStat | null {
  if (!frames || frames.length === 0) return null;
  let best: PlayerFrameStat | null = null;
  for (const f of frames) {
    if (f.timestampSec <= sec && (!best || f.timestampSec > best.timestampSec)) best = f;
  }
  return best;
}

interface ClassifiedPurchase {
  slot: ItemBreakpointSlot;
  itemId: number;
  timestampSec: number;
}

export function classifyMatchPurchases(
  match: MatchBuildTimelinePayload,
  catalog?: DDragonCatalog | null
): ClassifiedPurchase[] {
  const sorted = [...match.itemEvents].sort((a, b) => a.timestampSec - b.timestampSec);
  let legendaryCount = 0;
  return sorted.map((ev) => {
    const slot = classifyItemEvent(ev, legendaryCount, catalog);
    if (slot === 'item1' || slot === 'item2' || slot === 'item3' || slot === 'item4plus') {
      legendaryCount += 1;
    }
    return { slot, itemId: ev.itemId, timestampSec: ev.timestampSec };
  });
}

function summarizeItems(
  matches: MatchBuildTimelinePayload[],
  catalog?: DDragonCatalog | null
): ItemSlotSummary[] {
  const perSlot = new Map<CompareItemSlot, { times: number[]; counts: Map<number, number> }>();
  for (const slot of COMPARE_ITEM_SLOTS) perSlot.set(slot, { times: [], counts: new Map() });

  for (const match of matches) {
    const purchases = classifyMatchPurchases(match, catalog);
    for (const slot of COMPARE_ITEM_SLOTS) {
      const first = purchases.find((p) => p.slot === slot);
      if (!first) continue;
      const bucket = perSlot.get(slot)!;
      bucket.times.push(first.timestampSec);
      bucket.counts.set(first.itemId, (bucket.counts.get(first.itemId) ?? 0) + 1);
    }
  }

  return COMPARE_ITEM_SLOTS.map((slot) => {
    const bucket = perSlot.get(slot)!;
    const reached = bucket.times.length;
    const topItems: ItemChoiceShare[] = Array.from(bucket.counts.entries())
      .map(([itemId, count]) => {
        const dd = catalog?.itemsById[itemId];
        return {
          itemId,
          itemName: dd?.name ?? `Item #${itemId}`,
          iconUrl: dd?.iconUrl,
          count,
          share: reached > 0 ? count / reached : 0,
        };
      })
      .sort((a, b) => b.count - a.count || a.itemId - b.itemId)
      .slice(0, 3);
    return {
      slot,
      label: BREAKPOINT_LABELS[slot],
      avgTimeSec: average(bucket.times),
      topItems,
    };
  });
}

function summarizeObjectives(matches: MatchBuildTimelinePayload[]): ObjectiveSummary[] {
  const withObjectives = matches.filter((m) => Array.isArray(m.objectiveEvents));
  return COMPARE_OBJECTIVES.map((kind) => {
    const firstTeamTimes: number[] = [];
    const firstSecured: number[] = [];
    const teamTakes: number[] = [];
    for (const match of withObjectives) {
      const events = (match.objectiveEvents ?? [])
        .filter((e) => e.kind === kind)
        .sort((a, b) => a.timestampSec - b.timestampSec);
      const mine = events.filter((e) => e.byMyTeam);
      teamTakes.push(mine.length);
      if (mine.length > 0) firstTeamTimes.push(mine[0].timestampSec);
      if (events.length > 0) firstSecured.push(events[0].byMyTeam ? 1 : 0);
    }
    return {
      kind,
      label: OBJECTIVE_LABELS[kind],
      avgFirstTeamTakeSec: average(firstTeamTimes),
      firstSecuredRate: average(firstSecured),
      teamTakesPerGame: average(teamTakes),
    };
  });
}

export function buildCompareProfile(
  matches: MatchBuildTimelinePayload[],
  catalog?: DDragonCatalog | null
): CompareProfile {
  const games = matches.length;
  const wins = matches.filter((m) => m.win).length;
  const totalKills = matches.reduce((a, m) => a + m.kills, 0);
  const totalDeaths = matches.reduce((a, m) => a + m.deaths, 0);
  const totalAssists = matches.reduce((a, m) => a + m.assists, 0);

  const timelineMatches = matches.filter((m) => (m.playerFrames?.length ?? 0) > 0);

  const checkpoint = <M extends number>(
    minutes: readonly M[],
    pick: (f: PlayerFrameStat) => number
  ): Record<M, Avg> => {
    const out = {} as Record<M, Avg>;
    for (const minute of minutes) {
      const values: number[] = [];
      for (const m of timelineMatches) {
        const f = frameAtMinute(m.playerFrames, minute);
        if (f) values.push(pick(f));
      }
      out[minute] = average(values);
    }
    return out;
  };

  const heldGoldPerGame: number[] = [];
  const overThresholdPerGame: number[] = [];
  const unspentDeathsPerGame: number[] = [];
  for (const m of timelineMatches) {
    // Skip the spawn frames (500g starting gold) so early shopping isn't counted as "held".
    const live = (m.playerFrames ?? []).filter((f) => f.timestampSec >= 90);
    if (live.length > 0) {
      heldGoldPerGame.push(average(live.map((f) => f.currentGold)).value ?? 0);
      overThresholdPerGame.push(
        live.filter((f) => f.currentGold >= UNSPENT_GOLD_THRESHOLD).length / live.length
      );
    }
    if (Array.isArray(m.deathEvents)) {
      const unspent = m.deathEvents.filter((ts) => {
        const f = frameAtOrBefore(m.playerFrames, ts);
        return f !== null && f.currentGold >= UNSPENT_GOLD_THRESHOLD;
      }).length;
      unspentDeathsPerGame.push(unspent);
    }
  }

  const level6Times = matches
    .map((m) => m.skillEvents.find((s) => s.level === 6)?.timestampSec)
    .filter((t): t is number => typeof t === 'number');

  return {
    games,
    timelineGames: timelineMatches.length,
    wins,
    winRate: average(matches.map((m) => (m.win ? 1 : 0))),
    kda: games > 0 ? (totalKills + totalAssists) / Math.max(1, totalDeaths) : null,
    avgKills: average(matches.map((m) => m.kills)),
    avgDeaths: average(matches.map((m) => m.deaths)),
    avgAssists: average(matches.map((m) => m.assists)),
    avgDurationSec: average(matches.map((m) => m.gameDurationSec)),
    csPerMin: average(matches.map((m) => m.cs / Math.max(1, m.gameDurationSec / 60))),
    goldPerMin: average(matches.map((m) => m.goldEarned / Math.max(1, m.gameDurationSec / 60))),
    csAt: checkpoint(TEMPO_CHECKPOINT_MINUTES, (f) => f.minionsKilled + f.jungleMinionsKilled),
    goldAt: checkpoint(TEMPO_CHECKPOINT_MINUTES, (f) => f.totalGold),
    level6AtSec: average(level6Times),
    heldGoldAt: checkpoint(GOLD_CHECKPOINT_MINUTES, (f) => f.currentGold),
    avgHeldGold: average(heldGoldPerGame),
    shareOfGameOverThreshold: average(overThresholdPerGame),
    unspentGoldDeathsPerGame: average(unspentDeathsPerGame),
    items: summarizeItems(matches, catalog),
    objectives: summarizeObjectives(matches),
  };
}

export type MetricFormat = 'time' | 'gold' | 'pct' | 'number' | 'decimal';
export type MetricDirection = 'higher' | 'lower' | 'none';
export type CompareGroup = 'Overview' | 'Laning tempo' | 'Gold held' | 'Item timings' | 'Objectives';

export interface CompareRow {
  id: string;
  group: CompareGroup;
  label: string;
  mine: Avg;
  theirs: Avg;
  format: MetricFormat;
  better: MetricDirection;
  hint?: string;
}

export function buildCompareRows(me: CompareProfile, them: CompareProfile): CompareRow[] {
  const rows: CompareRow[] = [];
  const add = (
    id: string,
    group: CompareGroup,
    label: string,
    pick: (p: CompareProfile) => Avg,
    format: MetricFormat,
    better: MetricDirection,
    hint?: string
  ) => rows.push({ id, group, label, mine: pick(me), theirs: pick(them), format, better, hint });

  const kdaAvg = (p: CompareProfile): Avg => ({ value: p.kda, samples: p.games });

  add('win-rate', 'Overview', 'Win rate', (p) => p.winRate, 'pct', 'higher');
  add('kda', 'Overview', 'KDA', kdaAvg, 'decimal', 'higher');
  add('deaths', 'Overview', 'Deaths / game', (p) => p.avgDeaths, 'decimal', 'lower');
  add('duration', 'Overview', 'Game length', (p) => p.avgDurationSec, 'time', 'none');
  add('cs-min', 'Overview', 'CS / min', (p) => p.csPerMin, 'decimal', 'higher');
  add('gold-min', 'Overview', 'Gold / min', (p) => p.goldPerMin, 'number', 'higher');

  for (const minute of TEMPO_CHECKPOINT_MINUTES) {
    add(`cs-${minute}`, 'Laning tempo', `CS @ ${minute}`, (p) => p.csAt[minute], 'number', 'higher');
  }
  for (const minute of TEMPO_CHECKPOINT_MINUTES) {
    add(`gold-${minute}`, 'Laning tempo', `Total gold @ ${minute}`, (p) => p.goldAt[minute], 'gold', 'higher');
  }
  add('lvl6', 'Laning tempo', 'Level 6 reached', (p) => p.level6AtSec, 'time', 'lower');

  add(
    'held-avg',
    'Gold held',
    'Avg unspent gold',
    (p) => p.avgHeldGold,
    'gold',
    'lower',
    'Mean gold sitting in inventory across each minute snapshot.'
  );
  for (const minute of GOLD_CHECKPOINT_MINUTES) {
    add(`held-${minute}`, 'Gold held', `Unspent gold @ ${minute}`, (p) => p.heldGoldAt[minute], 'gold', 'lower');
  }
  add(
    'held-over',
    'Gold held',
    `Time holding ≥${UNSPENT_GOLD_THRESHOLD.toLocaleString()}g`,
    (p) => p.shareOfGameOverThreshold,
    'pct',
    'lower'
  );
  add(
    'unspent-deaths',
    'Gold held',
    'Unspent-gold deaths / game',
    (p) => p.unspentGoldDeathsPerGame,
    'decimal',
    'lower',
    `Deaths where the last minute snapshot showed ≥${UNSPENT_GOLD_THRESHOLD.toLocaleString()}g unspent.`
  );

  for (const slot of COMPARE_ITEM_SLOTS) {
    const pick = (p: CompareProfile) =>
      p.items.find((i) => i.slot === slot)?.avgTimeSec ?? { value: null, samples: 0 };
    add(`item-${slot}`, 'Item timings', `${BREAKPOINT_LABELS[slot]} completed`, pick, 'time', 'lower');
  }

  for (const kind of COMPARE_OBJECTIVES) {
    const obj = (p: CompareProfile) => p.objectives.find((o) => o.kind === kind)!;
    const label = OBJECTIVE_LABELS[kind];
    add(`obj-${kind}-time`, 'Objectives', `First ${label} (team)`, (p) => obj(p).avgFirstTeamTakeSec, 'time', 'lower');
    add(`obj-${kind}-first`, 'Objectives', `First ${label} secured`, (p) => obj(p).firstSecuredRate, 'pct', 'higher');
    if (kind === 'dragon' || kind === 'voidgrub' || kind === 'tower') {
      add(`obj-${kind}-count`, 'Objectives', `${label} taken / game`, (p) => obj(p).teamTakesPerGame, 'decimal', 'higher');
    }
  }

  return rows;
}

export type CompareVerdict = 'ahead' | 'behind' | 'even' | 'n/a';

/** Is "mine" ahead of "theirs" for this metric? Small differences count as even. */
export function compareVerdict(row: CompareRow): CompareVerdict {
  const a = row.mine.value;
  const b = row.theirs.value;
  if (a === null || b === null || row.better === 'none') return 'n/a';
  const diff = a - b;
  const tolerance =
    row.format === 'time'
      ? 10
      : row.format === 'pct'
        ? 0.02
        : Math.max(Math.abs(b) * 0.03, row.format === 'number' || row.format === 'gold' ? 1 : 0.01);
  if (Math.abs(diff) <= tolerance) return 'even';
  const mineHigher = diff > 0;
  return (row.better === 'higher') === mineHigher ? 'ahead' : 'behind';
}

export function formatMetric(value: number | null, format: MetricFormat): string {
  if (value === null || Number.isNaN(value)) return '—';
  switch (format) {
    case 'time': {
      const total = Math.round(value);
      const m = Math.floor(total / 60);
      const s = total % 60;
      return `${m}:${String(s).padStart(2, '0')}`;
    }
    case 'gold':
      return `${Math.round(value).toLocaleString()}g`;
    case 'pct':
      return `${(value * 100).toFixed(0)}%`;
    case 'number':
      return Math.round(value).toLocaleString();
    case 'decimal':
      return value.toFixed(2);
  }
}

export function formatMetricDelta(mine: number | null, theirs: number | null, format: MetricFormat): string {
  if (mine === null || theirs === null) return '—';
  const diff = mine - theirs;
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '±';
  const abs = Math.abs(diff);
  if (format === 'pct') return `${sign}${(abs * 100).toFixed(0)} pts`;
  if (format === 'time') {
    const total = Math.round(abs);
    return total >= 60 ? `${sign}${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}` : `${sign}${total}s`;
  }
  return `${sign}${formatMetric(abs, format)}`;
}

export interface ItemWpaCompareRow {
  key: string;
  breakpoint: Exclude<ItemBreakpointSlot, 'consumable'>;
  itemId: number;
  itemName: string;
  mine?: PersonalCorpusItemBenchmark;
  theirs?: PersonalCorpusItemBenchmark;
}

/** Side-by-side item WPA (same deterministic model) for boots + completed items. */
export function compareItemWpa(
  myMatches: MatchBuildTimelinePayload[],
  theirMatches: MatchBuildTimelinePayload[],
  championName: string,
  catalog?: DDragonCatalog | null
): ItemWpaCompareRow[] {
  const relevant = new Set<string>(['boots', 'item1', 'item2', 'item3']);
  const mine = aggregatePersonalCorpusBenchmarks(myMatches, championName, DEFAULT_WP_MODEL, catalog);
  const theirs = aggregatePersonalCorpusBenchmarks(theirMatches, championName, DEFAULT_WP_MODEL, catalog);
  const rows = new Map<string, ItemWpaCompareRow>();
  const upsert = (b: PersonalCorpusItemBenchmark, side: 'mine' | 'theirs') => {
    if (!relevant.has(b.breakpoint)) return;
    const key = `${b.breakpoint}::${b.itemId}`;
    const row = rows.get(key) ?? {
      key,
      breakpoint: b.breakpoint,
      itemId: b.itemId,
      itemName: b.itemName,
    };
    row[side] = b;
    rows.set(key, row);
  };
  mine.forEach((b) => upsert(b, 'mine'));
  theirs.forEach((b) => upsert(b, 'theirs'));
  const order = ['boots', 'item1', 'item2', 'item3'];
  return Array.from(rows.values()).sort(
    (a, b) =>
      order.indexOf(a.breakpoint) - order.indexOf(b.breakpoint) ||
      (b.mine?.sampleSize ?? 0) + (b.theirs?.sampleSize ?? 0) -
        ((a.mine?.sampleSize ?? 0) + (a.theirs?.sampleSize ?? 0))
  );
}
