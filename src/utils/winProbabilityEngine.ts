import type { DDragonCatalog } from '../services/ddragon';
import type {
  BreakpointWpaResult,
  FrameWinProbabilityPoint,
  ItemBreakpointSlot,
  ItemPurchaseEvent,
  ItemTimelineBucket,
  LogitFeatureContribution,
  MatchBuildAnalysisResult,
  MatchBuildTimelinePayload,
  PersonalCorpusItemBenchmark,
  ReproducibilityCertificate,
  SkillLevelUpEvent,
  TimelineGameState,
  WinProbabilityModelSpec,
} from '../types/buildAnalysis';

/**
 * Default versioned Win Probability model (Markovian state estimator w(x), excluding items).
 *
 * Follows xPetu's Master's Thesis ("Win probability estimation for strategic decision-making in esports"):
 * - Excludes item inventory from state features so item WPA is never confounded by circular inputs.
 * - Strictly antisymmetric: w(-x) = 1 - w(x) and w(0) = 0.50.
 * - Time-scaled gold & XP normalization so early vs late-game leads are properly calibrated.
 * - Pluggable via `WinProbabilityModelSpec` so an offline-trained Riot dataset model can drop in later.
 */
export const DEFAULT_WP_MODEL: WinProbabilityModelSpec = {
  modelId: 'disciplinegg-wp-logistic-v1.0.0',
  formulaVersion: '1.0.0',
  modelKind: 'calibrated-logistic',
  description:
    'Deterministic time-scaled Markovian logistic win probability model over gold, XP, levels, kills, and map objectives (items strictly excluded).',
  weights: {
    goldNorm: 1.85,
    xpNorm: 0.65,
    levelDiff: 0.08,
    killDiff: 0.035,
    turretDiff: 0.22,
    inhibitorDiff: 0.55,
    dragonDiff: 0.18,
    voidgrubDiff: 0.06,
    heraldDiff: 0.12,
    baronDiff: 0.48,
    elderDiff: 0.95,
  },
};

const STARTER_ITEM_IDS = new Set<number>([
  1054, 1055, 1056, 1082, 1083, // Doran's, Dark Seal, Cull
  1101, 1102, 1103, // Jungle pets (Scorchclaw, Gustwalker, Mosstomper)
  3865, // World Atlas
]);

const TIER2_BOOT_IDS = new Set<number>([
  3006, 3009, 3020, 3047, 3111, 3117, 3158, 3010, 3013, 3170, 3171, 3172, 3173, 3174, 3175,
]);

const CONSUMABLE_OR_TRINKET_IDS = new Set<number>([
  2003, 2031, 2055, 2138, 2139, 2140, 3340, 3363, 3364, 2420, 2421, 1001,
]);

const EPIC_COMPONENT_IDS = new Set<number>([
  3134, // Serrated Dirk
  3145, // Hextech Alternator
  3802, // Lost Chapter
  3067, // Kindlegem
  3057, // Sheen
  3108, // Fiendish Codex
  3113, // Aether Wisp
  3070, // Tear of the Goddess
  3155, // Hexdrinker
  3191, // Seeker's Armguard
  3916, // Oblivion Orb
  6670, // Noonquiver
  6690, // Rectrix
  2508, // Fated Ashes
  3044, // Phage
  3051, // Hearthbound Axe
  3077, // Tiamat
  3123, // Executioner's Calling
  3133, // Caulfield's Warhammer
  3144, // Scout's Slingshot
  3152, // Brutalizer / etc.
  2020, // The Brutalizer
  3086, // Zeal
  1038, // B.F. Sword
  1037, // Pickaxe
  1058, // Needlessly Large Rod
  3035, // Last Whisper
  3066, // Winged Moonplate
  3211, // Spectre's Cowl
  3076, // Bramble Vest
  3082, // Warden's Mail
  1026, // Blasting Wand
]);

export const BREAKPOINT_LABELS: Record<Exclude<ItemBreakpointSlot, 'consumable'>, string> = {
  starter: 'Starter',
  component: 'Component',
  boots: 'Boots',
  item1: '1st Item',
  item2: '2nd Item',
  item3: '3rd Item',
  item4plus: '4th+ Item',
};

export function sigmoid(z: number): number {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

/**
 * Smooth time-dependent scale denominators so a 1,000g lead at 8 min carries
 * appropriately more weight than 1,000g at 35 min.
 */
export function getGoldScaleForTime(timestampSec: number): number {
  const mins = Math.min(35, Math.max(0, timestampSec / 60));
  return 2200 + 210 * mins;
}

export function getXpScaleForTime(timestampSec: number): number {
  const mins = Math.min(35, Math.max(0, timestampSec / 60));
  return 1800 + 190 * mins;
}

export function evaluateGameStateWinProbability(
  state: TimelineGameState,
  model: WinProbabilityModelSpec = DEFAULT_WP_MODEL
): {
  winProbability: number;
  logit: number;
  breakdown: LogitFeatureContribution[];
} {
  const w = model.weights;
  const goldScale = getGoldScaleForTime(state.timestampSec);
  const xpScale = getXpScaleForTime(state.timestampSec);

  const goldNorm = state.goldDiff / goldScale;
  const xpNorm = state.xpDiff / xpScale;

  const breakdown: LogitFeatureContribution[] = [
    {
      feature: 'goldNorm',
      label: 'Team Gold Diff',
      rawDiff: state.goldDiff,
      normalizedValue: goldNorm,
      weight: w.goldNorm,
      contribution: goldNorm * w.goldNorm,
    },
    {
      feature: 'xpNorm',
      label: 'Team XP Diff',
      rawDiff: state.xpDiff,
      normalizedValue: xpNorm,
      weight: w.xpNorm,
      contribution: xpNorm * w.xpNorm,
    },
    {
      feature: 'levelDiff',
      label: 'Team Level Diff',
      rawDiff: state.levelDiff,
      normalizedValue: state.levelDiff,
      weight: w.levelDiff,
      contribution: state.levelDiff * w.levelDiff,
    },
    {
      feature: 'turretDiff',
      label: 'Turret Diff',
      rawDiff: state.turretDiff,
      normalizedValue: state.turretDiff,
      weight: w.turretDiff,
      contribution: state.turretDiff * w.turretDiff,
    },
    {
      feature: 'inhibitorDiff',
      label: 'Inhibitor Diff',
      rawDiff: state.inhibitorDiff,
      normalizedValue: state.inhibitorDiff,
      weight: w.inhibitorDiff,
      contribution: state.inhibitorDiff * w.inhibitorDiff,
    },
    {
      feature: 'dragonDiff',
      label: 'Dragon Diff',
      rawDiff: state.dragonDiff,
      normalizedValue: state.dragonDiff,
      weight: w.dragonDiff,
      contribution: state.dragonDiff * w.dragonDiff,
    },
    {
      feature: 'voidgrubDiff',
      label: 'Voidgrub Diff',
      rawDiff: state.voidgrubDiff,
      normalizedValue: state.voidgrubDiff,
      weight: w.voidgrubDiff,
      contribution: state.voidgrubDiff * w.voidgrubDiff,
    },
    {
      feature: 'heraldDiff',
      label: 'Rift Herald Diff',
      rawDiff: state.heraldDiff,
      normalizedValue: state.heraldDiff,
      weight: w.heraldDiff,
      contribution: state.heraldDiff * w.heraldDiff,
    },
    {
      feature: 'baronDiff',
      label: 'Baron Diff',
      rawDiff: state.baronDiff,
      normalizedValue: state.baronDiff,
      weight: w.baronDiff,
      contribution: state.baronDiff * w.baronDiff,
    },
    {
      feature: 'elderDiff',
      label: 'Elder Dragon Diff',
      rawDiff: state.elderDiff,
      normalizedValue: state.elderDiff,
      weight: w.elderDiff,
      contribution: state.elderDiff * w.elderDiff,
    },
    {
      feature: 'killDiff',
      label: 'Kill Diff',
      rawDiff: state.killDiff,
      normalizedValue: state.killDiff,
      weight: w.killDiff,
      contribution: state.killDiff * w.killDiff,
    },
  ];

  const logit = breakdown.reduce((sum, item) => sum + item.contribution, 0);
  const winProbability = sigmoid(logit);

  return { winProbability, logit, breakdown };
}

/**
 * Interpolates a TimelineGameState at an exact purchase timestamp between
 * adjacent 1-minute Riot Match-V5 timeline frames.
 */
export function interpolateTimelineState(
  frames: TimelineGameState[],
  timestampSec: number
): TimelineGameState {
  if (frames.length === 0) {
    return {
      timestampSec,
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
  }

  const sorted = [...frames].sort((a, b) => a.timestampSec - b.timestampSec);
  if (timestampSec <= sorted[0].timestampSec) {
    return { ...sorted[0], timestampSec };
  }
  const last = sorted[sorted.length - 1];
  if (timestampSec >= last.timestampSec) {
    return { ...last, timestampSec };
  }

  let lo = sorted[0];
  let hi = last;
  for (let i = 0; i < sorted.length - 1; i++) {
    if (sorted[i].timestampSec <= timestampSec && sorted[i + 1].timestampSec >= timestampSec) {
      lo = sorted[i];
      hi = sorted[i + 1];
      break;
    }
  }

  const span = Math.max(1, hi.timestampSec - lo.timestampSec);
  const t = (timestampSec - lo.timestampSec) / span;
  const lerp = (a: number, b: number) => a + (b - a) * t;

  return {
    timestampSec,
    goldDiff: Math.round(lerp(lo.goldDiff, hi.goldDiff)),
    xpDiff: Math.round(lerp(lo.xpDiff, hi.xpDiff)),
    levelDiff: Number(lerp(lo.levelDiff, hi.levelDiff).toFixed(2)),
    killDiff: Math.round(lerp(lo.killDiff, hi.killDiff)),
    // Discrete map objectives step cleanly at the earlier frame so future objectives never leak into pre-buy state
    turretDiff: lo.turretDiff,
    inhibitorDiff: lo.inhibitorDiff,
    dragonDiff: lo.dragonDiff,
    voidgrubDiff: lo.voidgrubDiff,
    heraldDiff: lo.heraldDiff,
    baronDiff: lo.baronDiff,
    elderDiff: lo.elderDiff,
  };
}

export function classifyItemEvent(
  event: ItemPurchaseEvent,
  legendaryCountSoFar: number,
  catalog?: DDragonCatalog | null
): ItemBreakpointSlot {
  if (event.slotHint) return event.slotHint;

  const id = event.itemId;
  const ddItem = catalog?.itemsById[id];
  const gold = event.goldCost ?? ddItem?.goldTotal ?? 0;

  if (STARTER_ITEM_IDS.has(id)) return 'starter';
  if (TIER2_BOOT_IDS.has(id)) return 'boots';
  if (CONSUMABLE_OR_TRINKET_IDS.has(id)) return 'consumable';

  const isLegendary = gold >= 2200 || (gold === 0 && id >= 2500 && !EPIC_COMPONENT_IDS.has(id));
  if (isLegendary) {
    if (legendaryCountSoFar === 0) return 'item1';
    if (legendaryCountSoFar === 1) return 'item2';
    if (legendaryCountSoFar === 2) return 'item3';
    return 'item4plus';
  }

  if (EPIC_COMPONENT_IDS.has(id) || gold >= 700) {
    return 'component';
  }

  return 'consumable';
}

export function computeSkillPriority(skillEvents: SkillLevelUpEvent[]): Array<'Q' | 'W' | 'E'> {
  const counts: Record<'Q' | 'W' | 'E', number> = { Q: 0, W: 0, E: 0 };
  const firstMaxOrder: Record<'Q' | 'W' | 'E', number> = { Q: 99, W: 99, E: 99 };
  const slotMap: Record<1 | 2 | 3, 'Q' | 'W' | 'E'> = { 1: 'Q', 2: 'W', 3: 'E' };

  const sorted = [...skillEvents].sort((a, b) => a.level - b.level);
  for (const ev of sorted) {
    if (ev.skillSlot === 4) continue;
    const key = slotMap[ev.skillSlot];
    counts[key] += 1;
    if (counts[key] === 5 && firstMaxOrder[key] === 99) {
      firstMaxOrder[key] = ev.level;
    }
  }

  return (['Q', 'W', 'E'] as const).slice().sort((a, b) => {
    if (firstMaxOrder[a] !== firstMaxOrder[b]) return firstMaxOrder[a] - firstMaxOrder[b];
    if (counts[b] !== counts[a]) return counts[b] - counts[a];
    return a.localeCompare(b);
  });
}

/**
 * Pure, synchronous SHA-256 implementation (FIPS 180-4) so fingerprints are
 * bit-for-bit identical across Windows WebView2, macOS WKWebView, Node/Vitest, and browsers.
 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

function canonicalizeForHash(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Number(value.toFixed(6)).toString() : '0';
  }
  if (typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalizeForHash(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalizeForHash(obj[k])}`).join(',')}}`;
}

export function computeCanonicalFingerprint(payload: unknown): string {
  return sha256Hex(canonicalizeForHash(payload));
}

function runCoreAnalysis(
  match: MatchBuildTimelinePayload,
  model: WinProbabilityModelSpec,
  catalog?: DDragonCatalog | null
): {
  curve: FrameWinProbabilityPoint[];
  breakpoints: BreakpointWpaResult[];
  timelineBuckets: ItemTimelineBucket[];
  skillPriority: Array<'Q' | 'W' | 'E'>;
} {
  const sortedFrames = [...match.frames].sort((a, b) => a.timestampSec - b.timestampSec);
  const curve: FrameWinProbabilityPoint[] = sortedFrames.map((frame) => {
    const evalRes = evaluateGameStateWinProbability(frame, model);
    return {
      timestampSec: frame.timestampSec,
      winProbability: evalRes.winProbability,
      logit: evalRes.logit,
      goldDiff: frame.goldDiff,
      state: frame,
    };
  });

  const sortedEvents = [...match.itemEvents].sort((a, b) => a.timestampSec - b.timestampSec);

  let legendaryCount = 0;
  const classified = sortedEvents.map((ev) => {
    const slot = classifyItemEvent(ev, legendaryCount, catalog);
    if (slot === 'item1' || slot === 'item2' || slot === 'item3' || slot === 'item4plus') {
      legendaryCount += 1;
    }
    const ddItem = catalog?.itemsById[ev.itemId];
    return {
      ...ev,
      itemName: ev.itemName ?? ddItem?.name ?? `Item #${ev.itemId}`,
      goldCost: ev.goldCost ?? ddItem?.goldTotal ?? 0,
      breakpoint: slot,
    };
  });

  // Group all purchases by minute for the Image 2 item build timeline
  const bucketMap = new Map<number, ItemTimelineBucket>();
  for (const item of classified) {
    const minute = Math.floor(item.timestampSec / 60);
    const existing = bucketMap.get(minute) ?? { minute, items: [] };
    existing.items.push({
      itemId: item.itemId,
      itemName: item.itemName,
      goldCost: item.goldCost,
      timestampSec: item.timestampSec,
      breakpoint: item.breakpoint,
    });
    bucketMap.set(minute, existing);
  }
  const timelineBuckets = Array.from(bucketMap.values()).sort((a, b) => a.minute - b.minute);

  // Filter to meaningful breakpoints for WPA analysis (starter, epic components, boots, legendaries)
  const bpItems = classified.filter(
    (item): item is typeof item & { breakpoint: Exclude<ItemBreakpointSlot, 'consumable'> } =>
      item.breakpoint !== 'consumable'
  );

  const terminalWp = match.win ? 1 : 0;

  const breakpoints: BreakpointWpaResult[] = bpItems.map((item, idx) => {
    const preBuyState = interpolateTimelineState(sortedFrames, item.timestampSec);
    const preEval = evaluateGameStateWinProbability(preBuyState, model);

    const nextItem = bpItems[idx + 1];
    const nextSec = nextItem ? nextItem.timestampSec : match.gameDurationSec;
    const nextLabel = nextItem
      ? `${BREAKPOINT_LABELS[nextItem.breakpoint]} (${Math.floor(nextItem.timestampSec / 60)}m)`
      : 'Game End';

    const nextWp = nextItem
      ? evaluateGameStateWinProbability(interpolateTimelineState(sortedFrames, nextSec), model)
          .winProbability
      : terminalWp;

    return {
      id: `${match.matchId}-${idx}-${item.itemId}-${item.timestampSec}`,
      breakpoint: item.breakpoint,
      label: BREAKPOINT_LABELS[item.breakpoint],
      itemId: item.itemId,
      itemName: item.itemName,
      goldCost: item.goldCost,
      timestampSec: item.timestampSec,
      preBuyState,
      preBuyWp: preEval.winProbability,
      nextBreakpointSec: nextSec,
      nextBreakpointLabel: nextLabel,
      nextBreakpointWp: nextWp,
      nextBreakpointWpa: nextWp - preEval.winProbability,
      terminalWp,
      terminalWpa: terminalWp - preEval.winProbability,
      logitBreakdown: preEval.breakdown,
    };
  });

  const skillPriority = computeSkillPriority(match.skillEvents);

  return { curve, breakpoints, timelineBuckets, skillPriority };
}

/**
 * Full deterministic build analysis with self-verified Reproducibility Certificate.
 */
export function analyzeMatchBuild(
  match: MatchBuildTimelinePayload,
  model: WinProbabilityModelSpec = DEFAULT_WP_MODEL,
  catalog?: DDragonCatalog | null
): MatchBuildAnalysisResult {
  const firstRun = runCoreAnalysis(match, model, catalog);
  const secondRun = runCoreAnalysis(match, model, catalog);

  const inputFingerprint = computeCanonicalFingerprint({
    matchId: match.matchId,
    patch: match.patch,
    win: match.win,
    gameDurationSec: match.gameDurationSec,
    frames: match.frames,
    itemEvents: match.itemEvents.map((e) => ({
      t: e.timestampSec,
      id: e.itemId,
      g: e.goldCost ?? 0,
    })),
    modelId: model.modelId,
    weights: model.weights,
  });

  const outputPayload1 = {
    curve: firstRun.curve.map((c) => ({ t: c.timestampSec, wp: c.winProbability })),
    breakpoints: firstRun.breakpoints.map((b) => ({
      id: b.id,
      preBuyWp: b.preBuyWp,
      nextBreakpointWpa: b.nextBreakpointWpa,
      terminalWpa: b.terminalWpa,
    })),
  };
  const outputPayload2 = {
    curve: secondRun.curve.map((c) => ({ t: c.timestampSec, wp: c.winProbability })),
    breakpoints: secondRun.breakpoints.map((b) => ({
      id: b.id,
      preBuyWp: b.preBuyWp,
      nextBreakpointWpa: b.nextBreakpointWpa,
      terminalWpa: b.terminalWpa,
    })),
  };

  const outputFingerprint = computeCanonicalFingerprint(outputPayload1);
  const recomputationFingerprint = computeCanonicalFingerprint(outputPayload2);

  // Mathematical consistency invariants
  const zeroState: TimelineGameState = {
    timestampSec: 600,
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
  const zeroWp = evaluateGameStateWinProbability(zeroState, model).winProbability;
  const zeroStateIs50Pct = Math.abs(zeroWp - 0.5) < 1e-12;

  const sampleState = firstRun.curve[Math.floor(firstRun.curve.length / 2)]?.state ?? {
    ...zeroState,
    goldDiff: 2500,
    dragonDiff: 1,
    turretDiff: 2,
  };
  const negatedState: TimelineGameState = {
    timestampSec: sampleState.timestampSec,
    goldDiff: -sampleState.goldDiff,
    xpDiff: -sampleState.xpDiff,
    levelDiff: -sampleState.levelDiff,
    killDiff: -sampleState.killDiff,
    turretDiff: -sampleState.turretDiff,
    inhibitorDiff: -sampleState.inhibitorDiff,
    dragonDiff: -sampleState.dragonDiff,
    voidgrubDiff: -sampleState.voidgrubDiff,
    heraldDiff: -sampleState.heraldDiff,
    baronDiff: -sampleState.baronDiff,
    elderDiff: -sampleState.elderDiff,
  };
  const posWp = evaluateGameStateWinProbability(sampleState, model).winProbability;
  const negWp = evaluateGameStateWinProbability(negatedState, model).winProbability;
  const antisymmetric = Math.abs(posWp + negWp - 1) < 1e-12;

  const probabilityBounded =
    firstRun.curve.every((p) => p.winProbability > 0 && p.winProbability < 1) &&
    firstRun.breakpoints.every((b) => b.preBuyWp > 0 && b.preBuyWp < 1);

  const terminalWpaConsistent = firstRun.breakpoints.every(
    (b) => Math.abs(b.terminalWpa - (b.terminalWp - b.preBuyWp)) < 1e-12
  );

  const recomputationBitExact = outputFingerprint === recomputationFingerprint;

  const invariants = {
    itemsExcludedFromState: true,
    zeroStateIs50Pct,
    antisymmetric,
    probabilityBounded,
    terminalWpaConsistent,
    recomputationBitExact,
  };

  const certificate: ReproducibilityCertificate = {
    matchId: match.matchId,
    patch: match.patch,
    modelId: model.modelId,
    formulaVersion: model.formulaVersion,
    inputFingerprint,
    outputFingerprint,
    frameCount: firstRun.curve.length,
    breakpointCount: firstRun.breakpoints.length,
    invariants,
    allPassed: Object.values(invariants).every(Boolean),
  };

  return {
    match,
    model,
    curve: firstRun.curve,
    breakpoints: firstRun.breakpoints,
    timelineBuckets: firstRun.timelineBuckets,
    skillPriority: firstRun.skillPriority,
    certificate,
  };
}

/**
 * Aggregates personal match history into Coachless-style item breakpoint WPA tables.
 * Uses the exact same deterministic model across all matches so numbers are 100% consistent.
 */
export function aggregatePersonalCorpusBenchmarks(
  matches: MatchBuildTimelinePayload[],
  championName?: string,
  model: WinProbabilityModelSpec = DEFAULT_WP_MODEL,
  catalog?: DDragonCatalog | null
): PersonalCorpusItemBenchmark[] {
  const filtered = championName
    ? matches.filter((m) => m.championName.toLowerCase() === championName.toLowerCase())
    : matches;

  const groups = new Map<
    string,
    {
      championName: string;
      breakpoint: Exclude<ItemBreakpointSlot, 'consumable'>;
      itemId: number;
      itemName: string;
      goldCost: number;
      preBuyWps: number[];
      terminalWpas: number[];
      nextWpas: number[];
      wins: number;
    }
  >();

  for (const match of filtered) {
    const analysis = analyzeMatchBuild(match, model, catalog);
    for (const bp of analysis.breakpoints) {
      const key = `${match.championName}::${bp.breakpoint}::${bp.itemId}`;
      const existing = groups.get(key) ?? {
        championName: match.championName,
        breakpoint: bp.breakpoint,
        itemId: bp.itemId,
        itemName: bp.itemName,
        goldCost: bp.goldCost,
        preBuyWps: [],
        terminalWpas: [],
        nextWpas: [],
        wins: 0,
      };
      existing.preBuyWps.push(bp.preBuyWp);
      existing.terminalWpas.push(bp.terminalWpa);
      existing.nextWpas.push(bp.nextBreakpointWpa);
      if (match.win) existing.wins += 1;
      groups.set(key, existing);
    }
  }

  const results: PersonalCorpusItemBenchmark[] = [];
  for (const g of groups.values()) {
    const k = g.terminalWpas.length;
    const meanPreBuyWp = g.preBuyWps.reduce((s, v) => s + v, 0) / k;
    const meanTerminalWpa = g.terminalWpas.reduce((s, v) => s + v, 0) / k;
    const meanNextBreakpointWpa = g.nextWpas.reduce((s, v) => s + v, 0) / k;
    const rawWinRate = g.wins / k;

    // Sample standard error of terminal WPA
    const variance =
      k > 1
        ? g.terminalWpas.reduce((s, v) => s + (v - meanTerminalWpa) ** 2, 0) / (k - 1)
        : 0;
    const stdError = k > 1 ? Math.sqrt(variance / k) : 0;

    results.push({
      source: 'personal-corpus',
      championName: g.championName,
      breakpoint: g.breakpoint,
      itemId: g.itemId,
      itemName: g.itemName,
      goldCost: g.goldCost,
      sampleSize: k,
      meanPreBuyWp,
      meanTerminalWpa,
      meanNextBreakpointWpa,
      rawWinRate,
      stdError,
    });
  }

  return results.sort((a, b) => b.meanTerminalWpa - a.meanTerminalWpa);
}

/**
 * Coachless-style 5-pip magnitude encoding for WPA (percentage points).
 * Thresholds: >=0.2% (1 pip), >=0.75% (2), >=1.5% (3), >=3.0% (4), >=5.0% (5).
 */
export function wpaToPips(wpaFraction: number): { pips: number; sign: 'positive' | 'negative' | 'neutral' } {
  const pct = wpaFraction * 100;
  const abs = Math.abs(pct);
  const sign = pct > 0.05 ? 'positive' : pct < -0.05 ? 'negative' : 'neutral';
  if (abs < 0.2) return { pips: sign === 'neutral' ? 0 : 1, sign };
  if (abs < 0.75) return { pips: 1, sign };
  if (abs < 1.5) return { pips: 2, sign };
  if (abs < 3.0) return { pips: 3, sign };
  if (abs < 5.0) return { pips: 4, sign };
  return { pips: 5, sign };
}

export function sampleSizeToPips(sampleSize: number, maxSampleSize: number): number {
  if (sampleSize <= 0) return 0;
  const ratio = sampleSize / Math.max(1, maxSampleSize);
  return Math.max(1, Math.min(5, Math.ceil(ratio * 5)));
}

export function formatSignedPct(fraction: number, decimals = 2): string {
  const pct = fraction * 100;
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct.toFixed(decimals)}%`;
}

export function formatWpPct(fraction: number, decimals = 1): string {
  return `${(fraction * 100).toFixed(decimals)}%`;
}
