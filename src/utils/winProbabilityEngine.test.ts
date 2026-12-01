import { describe, expect, it } from 'vitest';
import { REFERENCE_BUILD_MATCHES } from '../data/sampleBuildMatches';
import type { TimelineGameState } from '../types/buildAnalysis';
import {
  aggregatePersonalCorpusBenchmarks,
  analyzeMatchBuild,
  DEFAULT_WP_MODEL,
  evaluateGameStateWinProbability,
  sha256Hex,
  wpaToPips,
} from './winProbabilityEngine';

describe('Win Probability & Build Analysis Reproducibility Engine', () => {
  it('computes RFC/FIPS-180-4 exact SHA-256 digests deterministically', () => {
    // Official NIST test vector for "abc"
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });

  it('satisfies zero-sum symmetry: w(0) = 0.50 and w(-x) = 1 - w(x)', () => {
    const zero: TimelineGameState = {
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
    expect(evaluateGameStateWinProbability(zero).winProbability).toBe(0.5);

    const ahead: TimelineGameState = {
      timestampSec: 1080,
      goldDiff: 3400,
      xpDiff: 2800,
      levelDiff: 3,
      killDiff: 5,
      turretDiff: 2,
      inhibitorDiff: 0,
      dragonDiff: 2,
      voidgrubDiff: 3,
      heraldDiff: 1,
      baronDiff: 0,
      elderDiff: 0,
    };
    const behind: TimelineGameState = {
      timestampSec: ahead.timestampSec,
      goldDiff: -ahead.goldDiff,
      xpDiff: -ahead.xpDiff,
      levelDiff: -ahead.levelDiff,
      killDiff: -ahead.killDiff,
      turretDiff: -ahead.turretDiff,
      inhibitorDiff: -ahead.inhibitorDiff,
      dragonDiff: -ahead.dragonDiff,
      voidgrubDiff: -ahead.voidgrubDiff,
      heraldDiff: -ahead.heraldDiff,
      baronDiff: -ahead.baronDiff,
      elderDiff: -ahead.elderDiff,
    };

    const pAhead = evaluateGameStateWinProbability(ahead).winProbability;
    const pBehind = evaluateGameStateWinProbability(behind).winProbability;
    expect(pAhead).toBeGreaterThan(0.5);
    expect(pBehind).toBeLessThan(0.5);
    expect(pAhead + pBehind).toBeCloseTo(1.0, 12);
  });

  it('is strictly monotonic in gold & objectives (more lead => higher WP)', () => {
    const base: TimelineGameState = {
      timestampSec: 900,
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

    const wp0 = evaluateGameStateWinProbability(base).winProbability;
    const wpGold = evaluateGameStateWinProbability({ ...base, goldDiff: 2000 }).winProbability;
    const wpGoldBaron = evaluateGameStateWinProbability({
      ...base,
      goldDiff: 2000,
      baronDiff: 1,
    }).winProbability;

    expect(wpGold).toBeGreaterThan(wp0);
    expect(wpGoldBaron).toBeGreaterThan(wpGold);
  });

  it('produces bit-for-bit identical fingerprints and outputs across repeated runs and shuffled frame ordering', () => {
    const match = REFERENCE_BUILD_MATCHES[0];
    const run1 = analyzeMatchBuild(match, DEFAULT_WP_MODEL);
    const run2 = analyzeMatchBuild(match, DEFAULT_WP_MODEL);

    expect(run1.certificate.allPassed).toBe(true);
    expect(run1.certificate.inputFingerprint).toBe(run2.certificate.inputFingerprint);
    expect(run1.certificate.outputFingerprint).toBe(run2.certificate.outputFingerprint);
    expect(run1.breakpoints).toEqual(run2.breakpoints);

    // Even if frames or item events arrive out of order, output fingerprint must remain identical
    const shuffled = {
      ...match,
      frames: [...match.frames].reverse(),
      itemEvents: [...match.itemEvents].reverse(),
    };
    const runShuffled = analyzeMatchBuild(shuffled, DEFAULT_WP_MODEL);
    expect(runShuffled.certificate.outputFingerprint).toBe(run1.certificate.outputFingerprint);
    expect(runShuffled.breakpoints.map((b) => b.preBuyWp)).toEqual(
      run1.breakpoints.map((b) => b.preBuyWp)
    );
  });

  it('correctly classifies item breakpoints, skill priority, and dual WPA metrics', () => {
    const match = REFERENCE_BUILD_MATCHES[0];
    const result = analyzeMatchBuild(match);

    expect(result.skillPriority).toEqual(['E', 'Q', 'W']);

    const bpSlots = result.breakpoints.map((b) => `${b.breakpoint}:${b.itemName}`);
    expect(bpSlots).toContain('starter:Gustwalker Hatchling');
    expect(bpSlots).toContain('component:Serrated Dirk');
    expect(bpSlots).toContain("item1:Youmuu's Ghostblade");
    expect(bpSlots).toContain('item2:The Collector');
    expect(bpSlots).toContain('item3:Immortal Shieldbow');
    expect(bpSlots).toContain('boots:Plated Steelcaps');

    // Dual WPA consistency: terminalWpa === (win ? 1 : 0) - preBuyWp
    for (const bp of result.breakpoints) {
      expect(bp.terminalWpa).toBeCloseTo(1 - bp.preBuyWp, 12);
      expect(bp.nextBreakpointWpa).toBeCloseTo(bp.nextBreakpointWp - bp.preBuyWp, 12);
    }
  });

  it('aggregates Personal Corpus item benchmarks consistently across matches', () => {
    const benchmarks = aggregatePersonalCorpusBenchmarks(REFERENCE_BUILD_MATCHES, 'Graves');
    const collector2nd = benchmarks.find(
      (b) => b.breakpoint === 'item2' && b.itemName === 'The Collector'
    );
    expect(collector2nd).toBeDefined();
    expect(collector2nd!.sampleSize).toBe(3);
    expect(collector2nd!.rawWinRate).toBeCloseTo(2 / 3, 6);

    const umbral1st = benchmarks.find(
      (b) => b.breakpoint === 'item1' && b.itemName === 'Umbral Glaive'
    );
    expect(umbral1st).toBeDefined();
    expect(umbral1st!.meanPreBuyWp).toBeLessThan(0.5); // Bought while slightly behind!
    expect(umbral1st!.meanTerminalWpa).toBeGreaterThan(0.5); // Positive WPA from coming back to win!
  });

  it('maps WPA values to Coachless-style 5-pip encoding accurately', () => {
    expect(wpaToPips(0.06)).toEqual({ pips: 5, sign: 'positive' });
    expect(wpaToPips(-0.02)).toEqual({ pips: 3, sign: 'negative' });
    expect(wpaToPips(0.0)).toEqual({ pips: 0, sign: 'neutral' });
  });
});
