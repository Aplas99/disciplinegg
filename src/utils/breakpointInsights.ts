import type {
  BreakpointWpaResult,
  MatchBuildTimelinePayload,
  PersonalCorpusItemBenchmark,
} from '../types/buildAnalysis';

/**
 * Plain-language verdicts for each item breakpoint.
 *
 * Every sentence is derived from numbers already shown on the page (pre-buy win
 * probability, the swing to the next buy, the logit breakdown, the tracked
 * player's gold frames and the personal corpus), so the description never claims
 * more than the data supports.
 */

export type BreakpointVerdictKind =
  | 'late-buy'
  | 'questionable-pick'
  | 'lost-ground'
  | 'converted'
  | 'on-track';

export type BreakpointVerdictTone = 'good' | 'warn' | 'bad' | 'neutral';

export interface BreakpointVerdict {
  kind: BreakpointVerdictKind;
  tone: BreakpointVerdictTone;
  /** One short line, e.g. "Bought late". */
  headline: string;
  /** One sentence summarising the situation. */
  summary: string;
  /** Supporting observations, most relevant first. */
  details: string[];
  /** Seconds the player held enough gold for the full item before buying it. */
  heldGoldDelaySec: number | null;
  /** Seconds after the typical timing for this slot (positive = late). */
  vsTypicalSec: number | null;
  /** A better-performing item for the same slot from the personal corpus. */
  alternative: PersonalCorpusItemBenchmark | null;
}

/** Rough solo-queue completion targets for a laner, used only as a reference point. */
export const TYPICAL_BREAKPOINT_SEC: Partial<Record<BreakpointWpaResult['breakpoint'], number>> = {
  boots: 14 * 60,
  item1: 15 * 60,
  item2: 23 * 60,
  item3: 30 * 60,
};

/** Held full item cost this long before buying counts as a delayed recall. */
export const LATE_BUY_THRESHOLD_SEC = 90;
/** Swing to the next buy at or beyond this (fraction) is called out. */
export const SWING_THRESHOLD = 0.05;
/** Corpus alternative must beat this item's mean swing-to-end by at least this much. */
export const ALTERNATIVE_EDGE = 0.05;
export const ALTERNATIVE_MIN_SAMPLE = 3;
/** Components are pieces of different items, so only these slots are compared for item choice. */
const ALTERNATIVE_SLOTS = new Set<BreakpointWpaResult['breakpoint']>(['boots', 'item1', 'item2', 'item3', 'item4plus']);

const WP_BEHIND = 0.4;
const WP_AHEAD = 0.6;

function pct(fraction: number): string {
  return `${(fraction * 100).toFixed(1)}%`;
}

function signedPts(fraction: number): string {
  const v = fraction * 100;
  return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} pts`;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r}s`;
  return r === 0 ? `${m}m` : `${m}m ${String(r).padStart(2, '0')}s`;
}

/**
 * How long before the purchase the player was already carrying enough gold for
 * the whole item. Uses the earliest frame in the unbroken run of frames (ending at
 * the last frame before the buy) where current gold covered the full cost.
 * Conservative: the item's components would have been affordable even earlier.
 */
export function computeHeldGoldDelaySec(
  bp: BreakpointWpaResult,
  match: MatchBuildTimelinePayload,
  previousBuySec: number
): number | null {
  const frames = (match.playerFrames ?? [])
    .filter((f) => f.timestampSec > previousBuySec && f.timestampSec < bp.timestampSec)
    .sort((a, b) => a.timestampSec - b.timestampSec);
  if (frames.length === 0 || bp.goldCost <= 0) return null;

  let runStart: number | null = null;
  for (let i = frames.length - 1; i >= 0; i--) {
    if (frames[i].currentGold >= bp.goldCost) runStart = frames[i].timestampSec;
    else break;
  }
  return runStart === null ? 0 : bp.timestampSec - runStart;
}

function deathsBetween(match: MatchBuildTimelinePayload, from: number, to: number): number {
  return (match.deathEvents ?? []).filter((t) => t >= from && t < to).length;
}

function stateSentence(bp: BreakpointWpaResult): string {
  const drivers = [...bp.logitBreakdown].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const top = drivers[0];
  const where =
    bp.preBuyWp < WP_BEHIND ? 'behind' : bp.preBuyWp > WP_AHEAD ? 'ahead' : 'roughly even';
  const base = `Bought ${where} at ${pct(bp.preBuyWp)} win chance`;
  if (!top || Math.abs(top.contribution) < 0.05) return `${base}.`;
  const diff = top.rawDiff >= 0 ? `+${top.rawDiff}` : `${top.rawDiff}`;
  const label = top.label.replace(/ Diff$/, '').toLowerCase();
  return `${base}; ${label} (${diff}) was the biggest factor.`;
}

export function describeBreakpoint(
  bp: BreakpointWpaResult,
  match: MatchBuildTimelinePayload,
  allBreakpoints: BreakpointWpaResult[],
  corpus: PersonalCorpusItemBenchmark[] = []
): BreakpointVerdict {
  const idx = allBreakpoints.findIndex((b) => b.id === bp.id);
  const previousBuySec = idx > 0 ? allBreakpoints[idx - 1].timestampSec : 0;
  const isStarter = bp.breakpoint === 'starter';

  const heldGoldDelaySec = isStarter ? null : computeHeldGoldDelaySec(bp, match, previousBuySec);
  const typical = TYPICAL_BREAKPOINT_SEC[bp.breakpoint];
  const vsTypicalSec = typical === undefined ? null : bp.timestampSec - typical;

  const thisItemStats = corpus.find(
    (c) => c.breakpoint === bp.breakpoint && c.itemId === bp.itemId
  );
  const alternative = !ALTERNATIVE_SLOTS.has(bp.breakpoint)
    ? null
    : corpus
      .filter(
        (c) =>
          c.breakpoint === bp.breakpoint &&
          c.itemId !== bp.itemId &&
          c.sampleSize >= ALTERNATIVE_MIN_SAMPLE &&
          c.meanTerminalWpa - (thisItemStats?.meanTerminalWpa ?? bp.terminalWpa) >= ALTERNATIVE_EDGE
      )
      .sort((a, b) => b.meanTerminalWpa - a.meanTerminalWpa)[0] ?? null;

  const swing = bp.nextBreakpointWpa;
  const windowSec = Math.max(0, bp.nextBreakpointSec - bp.timestampSec);
  const deaths = deathsBetween(match, bp.timestampSec, bp.nextBreakpointSec);
  const nextName =
    bp.nextBreakpointLabel === 'Game End'
      ? 'the end of the game'
      : `your next buy at ${formatClock(bp.nextBreakpointSec)}`;

  const details: string[] = [stateSentence(bp)];

  if (heldGoldDelaySec !== null && heldGoldDelaySec >= LATE_BUY_THRESHOLD_SEC) {
    details.push(
      `You were carrying the full ${bp.goldCost}g for about ${formatDuration(heldGoldDelaySec)} before buying — an earlier recall puts the stats online sooner.`
    );
  }
  if (vsTypicalSec !== null) {
    details.push(
      vsTypicalSec > 60
        ? `Finished ${formatDuration(vsTypicalSec)} after the typical ~${formatDuration(typical!)} mark for this slot.`
        : vsTypicalSec < -60
          ? `Finished ${formatDuration(-vsTypicalSec)} ahead of the typical ~${formatDuration(typical!)} mark.`
          : `On schedule with the typical ~${formatDuration(typical!)} mark.`
    );
  }
  details.push(
    `Win chance moved ${signedPts(swing)} over the ${formatDuration(windowSec)} until ${nextName}${
      deaths > 0 ? `, with ${deaths} death${deaths === 1 ? '' : 's'} in that window` : ''
    }.`
  );
  if (alternative) {
    details.push(
      `In your ${alternative.championName} games, ${alternative.itemName} in this slot averages ${signedPts(alternative.meanTerminalWpa)} to game end over ${alternative.sampleSize} buys${
        thisItemStats ? `, vs ${signedPts(thisItemStats.meanTerminalWpa)} for ${bp.itemName}` : ''
      }.`
    );
  }

  const base = { details, heldGoldDelaySec, vsTypicalSec, alternative };

  if (heldGoldDelaySec !== null && heldGoldDelaySec >= LATE_BUY_THRESHOLD_SEC) {
    return {
      ...base,
      kind: 'late-buy',
      tone: 'warn',
      headline: 'Bought late',
      summary: `You had the gold for ${bp.itemName} ${formatDuration(heldGoldDelaySec)} before you bought it.`,
    };
  }
  if (alternative) {
    return {
      ...base,
      kind: 'questionable-pick',
      tone: 'warn',
      headline: 'Questionable pick',
      summary: `${alternative.itemName} has worked better for you in this slot than ${bp.itemName}.`,
    };
  }
  if (swing <= -SWING_THRESHOLD) {
    return {
      ...base,
      kind: 'lost-ground',
      tone: 'bad',
      headline: deaths > 0 ? 'Spike wasted' : 'Lost ground after buying',
      summary:
        deaths > 0
          ? `The item didn't turn into pressure — ${deaths} death${deaths === 1 ? '' : 's'} before ${nextName} cost ${signedPts(swing)}.`
          : `Win chance fell ${signedPts(swing)} before ${nextName}; the item didn't stop the slide.`,
    };
  }
  if (swing >= SWING_THRESHOLD) {
    return {
      ...base,
      kind: 'converted',
      tone: 'good',
      headline: 'Spike converted',
      summary: `You turned ${bp.itemName} into a ${signedPts(swing)} gain before ${nextName}.`,
    };
  }
  if (vsTypicalSec !== null && vsTypicalSec > 120) {
    return {
      ...base,
      kind: 'late-buy',
      tone: 'warn',
      headline: 'Behind schedule',
      summary: `${bp.itemName} landed ${formatDuration(vsTypicalSec)} later than usual — look for missed farm or long fights before it.`,
    };
  }
  return {
    ...base,
    kind: 'on-track',
    tone: 'neutral',
    headline: 'Held steady',
    summary: `Timing and choice look fine; win chance stayed close (${signedPts(swing)}) until ${nextName}.`,
  };
}
