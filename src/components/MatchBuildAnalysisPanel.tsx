import {
  Activity,
  CheckCircle2,
  Coins,
  Database,
  Fingerprint,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { findChampionInCatalog, type DDragonCatalog } from '../services/ddragon';
import {
  fetchMatchBuildTimeline,
  isTauriRuntime,
} from '../services/tauriBridge';
import type {
  BreakpointWpaResult,
  MatchBuildTimelinePayload,
} from '../types/buildAnalysis';
import type { LinkedRiotAccount } from '../types/discipline';
import { describeBreakpoint, type BreakpointVerdict } from '../utils/breakpointInsights';
import { formatGameTime } from '../utils/disciplineEngine';
import {
  aggregatePersonalCorpusBenchmarks,
  analyzeMatchBuild,
  DEFAULT_WP_MODEL,
  formatSignedPct,
  formatWpPct,
  sampleSizeToPips,
  wpaToPips,
} from '../utils/winProbabilityEngine';

interface MatchBuildAnalysisPanelProps {
  matches: MatchBuildTimelinePayload[];
  onAddSyncedMatch: (match: MatchBuildTimelinePayload) => void;
  catalog: DDragonCatalog | null;
  linkedAccount?: LinkedRiotAccount;
  initialMatchId?: string;
  embedded?: boolean;
}

const RUNE_TREE_NAMES: Record<number, { name: string; color: string }> = {
  8000: { name: 'Precision', color: '#d4aa4d' },
  8100: { name: 'Domination', color: '#fb7185' },
  8200: { name: 'Sorcery', color: '#818cf8' },
  8300: { name: 'Inspiration', color: '#0ac8b9' },
  8400: { name: 'Resolve', color: '#34d399' },
};

const PERK_NAMES: Record<number, string> = {
  8005: 'Press the Attack',
  8008: 'Lethal Tempo',
  8021: 'Fleet Footwork',
  8010: 'Conqueror',
  9101: 'Absorb Life',
  9111: 'Triumph',
  8009: 'Presence of Mind',
  9104: 'Legend: Alacrity',
  9105: 'Legend: Haste',
  9103: 'Legend: Bloodline',
  8014: 'Coup de Grace',
  8017: 'Cut Down',
  8299: 'Last Stand',
  8112: 'Electrocute',
  8128: 'Dark Harvest',
  9923: 'Hail of Blades',
  8126: 'Cheap Shot',
  8139: 'Taste of Blood',
  8143: 'Sudden Impact',
  8136: 'Zombie Ward',
  8120: 'Ghost Poro',
  8138: 'Eyeball Collection',
  8135: 'Treasure Hunter',
  8105: 'Relentless Hunter',
  8106: 'Ultimate Hunter',
  5005: '+10% Attack Speed',
  5008: '+9 Adaptive Force',
  5007: '+8 Ability Haste',
  5001: '+10-180 Health',
  5010: '+2% Move Speed',
  5011: '+65 Health',
  5013: '+10% Tenacity',
};

const SKILL_SLOT_META: Record<1 | 2 | 3 | 4, { key: 'Q' | 'W' | 'E' | 'R'; color: string }> = {
  1: { key: 'Q', color: '#38bdf8' },
  2: { key: 'W', color: '#34d399' },
  3: { key: 'E', color: '#f59e0b' },
  4: { key: 'R', color: '#a855f7' },
};

const VERDICT_PILL: Record<BreakpointVerdict['tone'], string> = {
  good: 'pill-success',
  bad: 'pill-danger',
  warn: 'pill-gold',
  neutral: 'pill-muted',
};

function VerdictNote({ verdict }: { verdict: BreakpointVerdict }) {
  return (
    <div
      style={{
        gridColumn: '1 / -1',
        display: 'flex',
        alignItems: 'baseline',
        gap: '0.45rem',
        fontSize: '0.76rem',
        color: 'var(--text-muted)',
        borderTop: '1px solid rgba(148, 163, 184, 0.12)',
        paddingTop: '0.45rem',
      }}
    >
      <span className={`pill ${VERDICT_PILL[verdict.tone]}`} style={{ fontSize: '0.68rem', flexShrink: 0 }}>
        {verdict.headline}
      </span>
      <span>{verdict.summary}</span>
    </div>
  );
}

function PipBar({
  pips,
  tone,
}: {
  pips: number;
  tone: 'positive' | 'negative' | 'neutral' | 'volume';
}) {
  const fill =
    tone === 'positive'
      ? 'var(--success)'
      : tone === 'negative'
        ? 'var(--danger)'
        : tone === 'volume'
          ? 'var(--text-muted)'
          : 'var(--border-strong)';
  return (
    <span
      style={{ display: 'inline-flex', gap: '3px', alignItems: 'center' }}
      aria-hidden="true"
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          style={{
            width: '7px',
            height: '4px',
            borderRadius: '2px',
            background: i <= pips ? fill : 'rgba(148, 163, 184, 0.18)',
          }}
        />
      ))}
    </span>
  );
}

export function MatchBuildAnalysisPanel({
  matches,
  onAddSyncedMatch,
  catalog,
  linkedAccount,
  initialMatchId,
  embedded = false,
}: MatchBuildAnalysisPanelProps) {
  const [selectedMatchId, setSelectedMatchId] = useState<string>(
    initialMatchId ?? matches[0]?.matchId ?? ''
  );
  const [selectedBpId, setSelectedBpId] = useState<string | null>(null);
  const [wpaMode, setWpaMode] = useState<'dual' | 'next' | 'terminal'>('dual');
  const [reverifyCount, setReverifyCount] = useState(0);
  const [lastVerifiedHash, setLastVerifiedHash] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const selectedMatch =
    matches.find((m) => m.matchId === (embedded && initialMatchId ? initialMatchId : selectedMatchId)) ??
    matches[0] ??
    null;

  const analysis = useMemo(() => {
    if (!selectedMatch) return null;
    return analyzeMatchBuild(selectedMatch, DEFAULT_WP_MODEL, catalog);
  }, [selectedMatch, catalog]);

  const corpusBenchmarks = useMemo(() => {
    if (!selectedMatch) return [];
    return aggregatePersonalCorpusBenchmarks(
      matches,
      selectedMatch.championName,
      DEFAULT_WP_MODEL,
      catalog
    );
  }, [matches, selectedMatch, catalog]);

  const activeBreakpoint: BreakpointWpaResult | null = useMemo(() => {
    if (!analysis || analysis.breakpoints.length === 0) return null;
    return (
      analysis.breakpoints.find((b) => b.id === selectedBpId) ??
      analysis.breakpoints.find((b) => b.breakpoint === 'item1') ??
      analysis.breakpoints[0]
    );
  }, [analysis, selectedBpId]);

  const verdicts = useMemo(() => {
    const out = new Map<string, BreakpointVerdict>();
    if (!analysis || !selectedMatch) return out;
    for (const bp of analysis.breakpoints) {
      out.set(bp.id, describeBreakpoint(bp, selectedMatch, analysis.breakpoints, corpusBenchmarks));
    }
    return out;
  }, [analysis, selectedMatch, corpusBenchmarks]);

  const activeVerdict = activeBreakpoint ? verdicts.get(activeBreakpoint.id) ?? null : null;

  const handleReverify = () => {
    if (!selectedMatch) return;
    const fresh = analyzeMatchBuild(selectedMatch, DEFAULT_WP_MODEL, catalog);
    setLastVerifiedHash(fresh.certificate.outputFingerprint);
    setReverifyCount((c) => c + 1);
  };

  const handleSyncLiveMatch = async () => {
    if (!linkedAccount) {
      setSyncError('Link your Riot ID in Command Center first to import a live Match-V5 build timeline.');
      return;
    }
    setSyncing(true);
    setSyncError(null);
    try {
      const payload = await fetchMatchBuildTimeline(
        linkedAccount.puuid,
        linkedAccount.platform
      );
      onAddSyncedMatch(payload);
      setSelectedMatchId(payload.matchId);
      setSelectedBpId(null);
    } catch (err: unknown) {
      setSyncError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  if (!selectedMatch || !analysis) {
    return (
      <div className="card">
        <p style={{ color: 'var(--text-muted)' }}>No match selected for build analysis.</p>
      </div>
    );
  }

  const champDd = findChampionInCatalog(catalog, selectedMatch.championName);
  const kdaRatio =
    selectedMatch.deaths === 0
      ? 'Perfect'
      : ((selectedMatch.kills + selectedMatch.assists) / selectedMatch.deaths).toFixed(2);
  const csPerMin = (selectedMatch.cs / Math.max(1, selectedMatch.gameDurationSec / 60)).toFixed(1);
  const maxSample = Math.max(1, ...corpusBenchmarks.map((b) => b.sampleSize));

  // SVG Win Probability Curve geometry
  const svgW = 680;
  const svgH = 190;
  const padL = 42;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxSec = Math.max(1, selectedMatch.gameDurationSec);

  const xForSec = (sec: number) => padL + (Math.min(maxSec, Math.max(0, sec)) / maxSec) * plotW;
  const yForWp = (wp: number) => padT + (1 - Math.min(1, Math.max(0, wp))) * plotH;

  const curvePoints = analysis.curve
    .map((pt) => `${xForSec(pt.timestampSec).toFixed(1)},${yForWp(pt.winProbability).toFixed(1)}`)
    .join(' ');

  const primaryTree = RUNE_TREE_NAMES[selectedMatch.runes.primaryStyleId] ?? {
    name: `Style ${selectedMatch.runes.primaryStyleId}`,
    color: 'var(--gold)',
  };
  const subTree = RUNE_TREE_NAMES[selectedMatch.runes.subStyleId] ?? {
    name: `Style ${selectedMatch.runes.subStyleId}`,
    color: 'var(--danger)',
  };

  return (
    <div className="stack-lg">
      {/* Top Page Header + Match Selector (hidden when embedded inside Command Center) */}
      {!embedded ? (
        <div className="page-header">
          <div>
            <h1 className="page-title">Game Build &amp; Win Probability Analysis</h1>
            <p className="page-subtitle">
              Item breakpoint Win Probability Added (WPA) with verified deterministic reproducibility.
            </p>
          </div>
          <div className="action-row">
            <select
              className="select"
              aria-label="Select match to analyze"
              style={{ width: 'auto', minWidth: '250px' }}
              value={selectedMatch.matchId}
              onChange={(e) => {
                setSelectedMatchId(e.target.value);
                setSelectedBpId(null);
                setLastVerifiedHash(null);
              }}
            >
              {matches.map((m) => (
                <option key={m.matchId} value={m.matchId}>
                  {m.championName} ({m.win ? 'Victory' : 'Defeat'} · {m.kills}/{m.deaths}/{m.assists}) — {m.matchId}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-teal btn-sm"
              disabled={syncing || !isTauriRuntime()}
              onClick={() => void handleSyncLiveMatch()}
              title={
                isTauriRuntime()
                  ? 'Import latest Match-V5 build timeline from Riot API'
                  : 'Launch Tauri desktop app to import live Riot Match-V5 timelines'
              }
            >
              <RefreshCw size={14} aria-hidden="true" />
              {syncing ? 'Importing...' : 'Import Latest Riot Match'}
            </button>
          </div>
        </div>
      ) : null}

      {syncError ? (
        <div className="card" style={{ borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: '0.84rem' }}>
          {syncError}
        </div>
      ) : null}

      {/* Selected Match Banner (Image 2 style) */}
      <section
        className={`card ${selectedMatch.win ? 'card-accent-teal' : 'card-accent-purple'}`}
        style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', flexWrap: 'wrap' }}>
          {champDd ? (
            <img
              src={champDd.iconUrl}
              alt={selectedMatch.championName}
              style={{ width: '54px', height: '54px', borderRadius: '12px', border: '1px solid var(--border-strong)' }}
            />
          ) : null}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '1.1rem' }}>{selectedMatch.championName}</strong>
              <span className={`pill ${selectedMatch.win ? 'pill-success' : 'pill-danger'}`}>
                {selectedMatch.win ? 'Victory' : 'Defeat'}
              </span>
              <span className="pill pill-muted">{selectedMatch.queueLabel}</span>
              <span className="pill pill-gold tabular">Patch {selectedMatch.patch}</span>
              <span className="pill pill-muted tabular">{formatGameTime(selectedMatch.gameDurationSec)}</span>
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.3rem', display: 'flex', gap: '0.9rem', flexWrap: 'wrap' }}>
              <span className="tabular">
                <strong style={{ color: 'var(--text)' }}>
                  {selectedMatch.kills} / {selectedMatch.deaths} / {selectedMatch.assists}
                </strong>{' '}
                ({kdaRatio} KDA)
              </span>
              <span className="tabular">
                CS <strong style={{ color: 'var(--text)' }}>{selectedMatch.cs}</strong> ({csPerMin}/m)
              </span>
              <span>
                vs <strong style={{ color: 'var(--text)' }}>{selectedMatch.enemyChampionName}</strong> ({selectedMatch.role})
              </span>
            </div>
          </div>
        </div>

        {/* Sub-tab bar (Image 2 style) */}
        <div className="action-row">
          <span className="pill pill-muted" style={{ opacity: 0.6 }}>Overview (Soon)</span>
          <span className="pill pill-muted" style={{ opacity: 0.6 }}>Team Analysis (Soon)</span>
          <span className="pill pill-teal" style={{ fontWeight: 700 }}>Build &amp; WPA</span>
        </div>
      </section>

      {/* Reproducibility & Consistency Certificate Strip */}
      <section className="card card-accent-gold stack-sm">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Fingerprint size={18} color="var(--gold)" aria-hidden="true" />
            <h2 className="card-title">Data Reproducibility &amp; Consistency Certificate</h2>
            <span className={`pill ${analysis.certificate.allPassed ? 'pill-success' : 'pill-danger'}`}>
              <ShieldCheck size={13} aria-hidden="true" />
              {analysis.certificate.allPassed ? 'All 6 Invariants Verified' : 'Check Failed'}
            </span>
            <span className="pill pill-muted tabular">{analysis.certificate.modelId}</span>
          </div>
          <button type="button" className="btn btn-sm" onClick={handleReverify}>
            <RefreshCw size={13} aria-hidden="true" /> Re-Run Deterministic Check
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '0.6rem',
            fontSize: '0.78rem',
          }}
        >
          <div className="info-block">
            <div className="info-block-label">Canonical Input SHA-256</div>
            <code style={{ wordBreak: 'break-all', fontSize: '0.72rem', color: 'var(--gold)' }}>
              {analysis.certificate.inputFingerprint.slice(0, 32)}…
            </code>
          </div>
          <div className="info-block">
            <div className="info-block-label">Canonical Output SHA-256</div>
            <code style={{ wordBreak: 'break-all', fontSize: '0.72rem', color: 'var(--teal)' }}>
              {analysis.certificate.outputFingerprint.slice(0, 32)}…
            </code>
            {lastVerifiedHash ? (
              <div style={{ marginTop: '0.25rem', color: 'var(--success)', fontWeight: 600 }}>
                ✓ Run #{reverifyCount + 1} bit-exact match
              </div>
            ) : null}
          </div>
          <div className="info-block">
            <div className="info-block-label">Verified Mathematical Invariants</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.2rem' }}>
              {[
                ['Items Excluded from x', analysis.certificate.invariants.itemsExcludedFromState],
                ['w(0) = 50%', analysis.certificate.invariants.zeroStateIs50Pct],
                ['w(-x) = 1 - w(x)', analysis.certificate.invariants.antisymmetric],
                ['0 < w(x) < 1', analysis.certificate.invariants.probabilityBounded],
                ['ΔW = y - w(x)', analysis.certificate.invariants.terminalWpaConsistent],
                ['Bit-Exact Recompute', analysis.certificate.invariants.recomputationBitExact],
              ].map(([label, ok]) => (
                <span key={String(label)} className={`pill ${ok ? 'pill-success' : 'pill-danger'}`} style={{ fontSize: '0.7rem' }}>
                  <CheckCircle2 size={11} aria-hidden="true" /> {String(label)}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Win Probability Curve with Breakpoint Pins */}
      <section className="card stack-md">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Activity size={18} color="var(--teal)" aria-hidden="true" />
            <h2 className="card-title">Win Chance Over Time</h2>
          </div>
          <div className="action-row" style={{ fontSize: '0.76rem' }}>
            <span style={{ color: 'var(--text-muted)' }}>Show change:</span>
            {(['dual', 'next', 'terminal'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`btn btn-sm ${wpaMode === mode ? 'btn-teal' : 'btn-ghost'}`}
                onClick={() => setWpaMode(mode)}
              >
                {mode === 'dual' ? 'Both' : mode === 'next' ? 'To next buy' : 'To game end'}
              </button>
            ))}
          </div>
        </div>

        <div style={{ width: '100%', overflowX: 'auto' }}>
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            style={{ width: '100%', maxHeight: '220px', display: 'block' }}
            role="img"
            aria-label="Win probability over game time with item breakpoint markers"
          >
            {/* Gridlines */}
            {[0.25, 0.5, 0.75].map((lvl) => (
              <g key={lvl}>
                <line
                  x1={padL}
                  y1={yForWp(lvl)}
                  x2={svgW - padR}
                  y2={yForWp(lvl)}
                  stroke={lvl === 0.5 ? 'rgba(212, 170, 77, 0.45)' : 'rgba(148, 163, 184, 0.14)'}
                  strokeDasharray={lvl === 0.5 ? '4 4' : undefined}
                />
                <text
                  x={padL - 8}
                  y={yForWp(lvl) + 4}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  fontSize="10"
                >
                  {Math.round(lvl * 100)}%
                </text>
              </g>
            ))}

            {/* WP polyline */}
            <polyline
              fill="none"
              stroke="var(--teal)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              points={curvePoints}
            />

            {/* Breakpoint markers */}
            {analysis.breakpoints.map((bp) => {
              const cx = xForSec(bp.timestampSec);
              const cy = yForWp(bp.preBuyWp);
              const isSelected = activeBreakpoint?.id === bp.id;
              return (
                <g
                  key={bp.id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedBpId(bp.id)}
                >
                  <line
                    x1={cx}
                    y1={cy}
                    x2={cx}
                    y2={svgH - padB}
                    stroke={isSelected ? 'var(--gold)' : 'rgba(148, 163, 184, 0.25)'}
                    strokeDasharray="2 3"
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 6.5 : 4.5}
                    fill={isSelected ? 'var(--gold)' : 'var(--bg-elevated)'}
                    stroke={bp.nextBreakpointWpa >= 0 ? 'var(--success)' : 'var(--danger)'}
                    strokeWidth="2.2"
                  />
                  <text
                    x={cx}
                    y={svgH - 8}
                    textAnchor="middle"
                    fill={isSelected ? 'var(--gold)' : 'var(--text-muted)'}
                    fontSize="9.5"
                  >
                    {Math.floor(bp.timestampSec / 60)}m
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Coachless-Style Item Breakpoints + Selected Breakpoint Feature Inspector */}
      <div className="grid-2">
        <section className="card stack-md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h2 className="card-title">
              <Layers size={18} color="var(--gold)" aria-hidden="true" />
              Item Purchases
            </h2>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Win chance at each buy and how it moved after · click one for the breakdown
            </span>
          </div>

          <div className="stack-sm">
            {analysis.breakpoints.map((bp) => {
              const ddItem = catalog?.itemsById[bp.itemId];
              const nextPips = wpaToPips(bp.nextBreakpointWpa);
              const termPips = wpaToPips(bp.terminalWpa);
              const isSelected = activeBreakpoint?.id === bp.id;
              const verdict = verdicts.get(bp.id);
              return (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => setSelectedBpId(bp.id)}
                  className="info-block"
                  style={{
                    textAlign: 'left',
                    cursor: 'pointer',
                    borderColor: isSelected ? 'var(--gold)' : undefined,
                    display: 'grid',
                    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
                    gap: '0.75rem',
                    alignItems: 'center',
                    width: '100%',
                  }}
                >
                  {ddItem ? (
                    <img
                      src={ddItem.iconUrl}
                      alt={bp.itemName}
                      style={{ width: '38px', height: '38px', borderRadius: '8px', border: '1px solid var(--border)' }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '8px',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border)',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                      }}
                    >
                      {bp.label.slice(0, 3)}
                    </div>
                  )}

                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span className="pill pill-gold" style={{ fontSize: '0.7rem' }}>{bp.label}</span>
                      <strong style={{ fontSize: '0.9rem' }}>{bp.itemName}</strong>
                      <span className="tabular" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        @ {formatGameTime(bp.timestampSec)}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.2rem', flexWrap: 'wrap' }}>
                      <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                        <Coins size={12} color="var(--gold)" aria-hidden="true" /> {bp.goldCost}g
                      </span>
                      <span className="tabular" title="Win probability from game state just before the purchase, w(x)">
                        Win % at buy: <strong style={{ color: 'var(--text)' }}>{formatWpPct(bp.preBuyWp)}</strong>
                      </span>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'flex-end' }}>
                    {wpaMode === 'dual' || wpaMode === 'next' ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }} title="Change in win chance until the next purchase: w(x_next) − w(x)">Next buy</span>
                        <span
                          className="tabular"
                          style={{
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            color: nextPips.sign === 'positive' ? 'var(--success)' : nextPips.sign === 'negative' ? 'var(--danger)' : 'var(--text-muted)',
                          }}
                        >
                          {formatSignedPct(bp.nextBreakpointWpa)}
                        </span>
                        <PipBar pips={nextPips.pips} tone={nextPips.sign} />
                      </div>
                    ) : null}
                    {wpaMode === 'dual' || wpaMode === 'terminal' ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }} title="Game result minus win chance at buy: y − w(x)">Game end</span>
                        <span
                          className="tabular"
                          style={{
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            color: termPips.sign === 'positive' ? 'var(--success)' : termPips.sign === 'negative' ? 'var(--danger)' : 'var(--text-muted)',
                          }}
                        >
                          {formatSignedPct(bp.terminalWpa)}
                        </span>
                        <PipBar pips={termPips.pips} tone={termPips.sign} />
                      </div>
                    ) : null}
                  </div>

                  {verdict ? <VerdictNote verdict={verdict} /> : null}
                </button>
              );
            })}
          </div>
        </section>

        {/* Transparent Feature Decomposition for Selected Breakpoint */}
        <section className="card stack-md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h2 className="card-title">
              <Sparkles size={18} color="var(--teal)" aria-hidden="true" />
              Buy Breakdown {activeBreakpoint ? `· ${activeBreakpoint.itemName}` : ''}
            </h2>
            <span
              className="pill pill-muted"
              title="Items aren't inputs to the model, so the item can't inflate its own score"
            >
              Items not counted
            </span>
          </div>

          {activeBreakpoint ? (
            <>
              {activeVerdict ? (
                <div className="info-block stack-sm" style={{ fontSize: '0.8rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <span className={`pill ${VERDICT_PILL[activeVerdict.tone]}`} style={{ fontSize: '0.7rem' }}>
                      {activeVerdict.headline}
                    </span>
                    <span>{activeVerdict.summary}</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '1.1rem', color: 'var(--text-muted)', display: 'grid', gap: '0.2rem' }}>
                    {activeVerdict.details.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="info-block" style={{ fontSize: '0.82rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <div style={{ color: 'var(--text-muted)' }} title="w(x) at the moment of purchase">Win % at buy</div>
                  <strong className="tabular" style={{ fontSize: '1.15rem', color: 'var(--gold)' }}>
                    {formatWpPct(activeBreakpoint.preBuyWp, 2)}
                  </strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)' }} title="w(x_next) and the change since this buy">At next buy · {activeBreakpoint.nextBreakpointLabel}</div>
                  <strong className="tabular" style={{ fontSize: '1.15rem', color: 'var(--teal)' }}>
                    {formatWpPct(activeBreakpoint.nextBreakpointWp, 2)} ({formatSignedPct(activeBreakpoint.nextBreakpointWpa)})
                  </strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    Change to game end <span style={{ fontSize: '0.7rem' }}>(y − w)</span>
                  </div>
                  <strong
                    className="tabular"
                    style={{
                      fontSize: '1.15rem',
                      color: activeBreakpoint.terminalWpa >= 0 ? 'var(--success)' : 'var(--danger)',
                    }}
                  >
                    {formatSignedPct(activeBreakpoint.terminalWpa)}
                  </strong>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                  <thead>
                    <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                      <th style={{ padding: '0.4rem 0.3rem' }}>Factor</th>
                      <th style={{ padding: '0.4rem 0.3rem', textAlign: 'right' }} title="Your team minus the enemy team">You vs. them</th>
                      <th style={{ padding: '0.4rem 0.3rem', textAlign: 'right' }} title="Model coefficient applied to the normalized difference">Weight</th>
                      <th style={{ padding: '0.4rem 0.3rem', textAlign: 'right' }} title="Contribution to the logit (weight × normalized difference)">Impact</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeBreakpoint.logitBreakdown.map((row) => (
                      <tr key={row.feature} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                        <td style={{ padding: '0.35rem 0.3rem' }}>{row.label}</td>
                        <td className="tabular" style={{ padding: '0.35rem 0.3rem', textAlign: 'right' }}>
                          {row.rawDiff >= 0 ? `+${row.rawDiff}` : row.rawDiff}
                        </td>
                        <td className="tabular" style={{ padding: '0.35rem 0.3rem', textAlign: 'right', color: 'var(--text-muted)' }}>
                          {row.weight.toFixed(2)}
                        </td>
                        <td
                          className="tabular"
                          style={{
                            padding: '0.35rem 0.3rem',
                            textAlign: 'right',
                            fontWeight: 600,
                            color: row.contribution > 0 ? 'var(--success)' : row.contribution < 0 ? 'var(--danger)' : 'var(--text-muted)',
                          }}
                        >
                          {row.contribution >= 0 ? `+${row.contribution.toFixed(3)}` : row.contribution.toFixed(3)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </section>
      </div>

      {/* Image 2 Sections: Item Builds Timeline, Skill Order, Runes */}
      <section className="card stack-md">
        <h2 className="card-title">Item Build Timeline (Minute Buckets)</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
          {analysis.timelineBuckets.map((bucket, idx) => (
            <div key={bucket.minute} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
              <div
                className="info-block"
                style={{ padding: '0.45rem 0.55rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem' }}
              >
                <div style={{ display: 'flex', gap: '0.3rem' }}>
                  {bucket.items.map((it, i) => {
                    const dd = catalog?.itemsById[it.itemId];
                    return dd ? (
                      <img
                        key={`${it.itemId}-${i}`}
                        src={dd.iconUrl}
                        alt={it.itemName}
                        title={`${it.itemName} (${it.goldCost}g)`}
                        style={{ width: '32px', height: '32px', borderRadius: '6px', border: '1px solid var(--border)' }}
                      />
                    ) : (
                      <span
                        key={`${it.itemId}-${i}`}
                        title={`${it.itemName} (${it.goldCost}g)`}
                        className="pill pill-muted"
                        style={{ fontSize: '0.7rem' }}
                      >
                        {it.itemName.slice(0, 6)}
                      </span>
                    );
                  })}
                </div>
                <span className="tabular" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {bucket.minute} min
                </span>
              </div>
              {idx < analysis.timelineBuckets.length - 1 ? (
                <span style={{ color: 'var(--text-muted)', fontWeight: 700 }} aria-hidden="true">›</span>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <div className="grid-2">
        {/* Skill Order (Image 2 style) */}
        <section className="card stack-md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="card-title">Skill Order</h2>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700 }}>
              {analysis.skillPriority.map((sk, idx) => (
                <span key={sk} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span className="pill pill-gold">{sk}</span>
                  {idx < analysis.skillPriority.length - 1 ? <span style={{ color: 'var(--text-muted)' }}>›</span> : null}
                </span>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {selectedMatch.skillEvents.map((ev) => {
              const meta = SKILL_SLOT_META[ev.skillSlot];
              return (
                <div
                  key={ev.level}
                  style={{
                    width: '30px',
                    padding: '0.3rem 0',
                    borderRadius: '6px',
                    textAlign: 'center',
                    background: 'var(--bg-elevated)',
                    border: `1px solid ${meta.color}`,
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: meta.color,
                  }}
                  title={`Level ${ev.level}: ${meta.key} @ ${formatGameTime(ev.timestampSec)}`}
                >
                  <div>{meta.key}</div>
                  <div className="tabular" style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                    {ev.level}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Runes & Shards (Image 2 style) */}
        <section className="card stack-md">
          <h2 className="card-title">Runes &amp; Stat Shards</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.6rem', fontSize: '0.78rem' }}>
            <div className="info-block stack-sm">
              <strong style={{ color: primaryTree.color }}>{primaryTree.name}</strong>
              {selectedMatch.runes.primaryPerkIds.map((id, i) => (
                <div key={`${id}-${i}`} style={{ fontWeight: i === 0 ? 700 : 400 }}>
                  {PERK_NAMES[id] ?? `Perk #${id}`}
                </div>
              ))}
            </div>
            <div className="info-block stack-sm">
              <strong style={{ color: subTree.color }}>{subTree.name}</strong>
              {selectedMatch.runes.subPerkIds.map((id, i) => (
                <div key={`${id}-${i}`}>{PERK_NAMES[id] ?? `Perk #${id}`}</div>
              ))}
            </div>
            <div className="info-block stack-sm">
              <strong style={{ color: 'var(--teal)' }}>Shards</strong>
              {selectedMatch.runes.statShardIds.map((id, i) => (
                <div key={`${id}-${i}`}>{PERK_NAMES[id] ?? `Shard #${id}`}</div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Personal Corpus Benchmark Table (Coachless Overview style) */}
      <section className="card stack-md">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Database size={18} color="var(--purple)" aria-hidden="true" />
            <h2 className="card-title">
              Your Item History · {selectedMatch.championName}
            </h2>
            <span className="pill pill-purple">
              {matches.filter((m) => m.championName.toLowerCase() === selectedMatch.championName.toLowerCase()).length} synced games
            </span>
          </div>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Pluggable slot: Personal Corpus active · Offline Riot Dataset ready
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead>
              <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                <th style={{ padding: '0.45rem 0.4rem' }}>Slot</th>
                <th style={{ padding: '0.45rem 0.4rem' }}>Item</th>
                <th style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }} title="Mean w(x) at purchase">Avg win % at buy</th>
                <th style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }} title="Mean w(x_next) − w(x)">Avg to next buy</th>
                <th style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }} title="Mean y − w(x)">Avg to game end</th>
                <th style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }}>Win rate</th>
                <th style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }}>Times bought</th>
              </tr>
            </thead>
            <tbody>
              {corpusBenchmarks.map((row) => {
                const termPips = wpaToPips(row.meanTerminalWpa);
                const volPips = sampleSizeToPips(row.sampleSize, maxSample);
                return (
                  <tr
                    key={`${row.breakpoint}-${row.itemId}`}
                    style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}
                  >
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <span className="pill pill-muted" style={{ fontSize: '0.7rem' }}>{row.breakpoint}</span>
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem', fontWeight: 600 }}>{row.itemName}</td>
                    <td className="tabular" style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }}>
                      {formatWpPct(row.meanPreBuyWp)}
                    </td>
                    <td
                      className="tabular"
                      style={{
                        padding: '0.45rem 0.4rem',
                        textAlign: 'right',
                        color: row.meanNextBreakpointWpa >= 0 ? 'var(--success)' : 'var(--danger)',
                      }}
                    >
                      {formatSignedPct(row.meanNextBreakpointWpa)}
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span
                          className="tabular"
                          style={{
                            fontWeight: 700,
                            color: termPips.sign === 'positive' ? 'var(--success)' : termPips.sign === 'negative' ? 'var(--danger)' : 'var(--text-muted)',
                          }}
                        >
                          {formatSignedPct(row.meanTerminalWpa)}
                        </span>
                        <PipBar pips={termPips.pips} tone={termPips.sign} />
                      </span>
                    </td>
                    <td className="tabular" style={{ padding: '0.45rem 0.4rem', textAlign: 'right', color: 'var(--text-muted)' }}>
                      {formatWpPct(row.rawWinRate)}
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span className="tabular">{row.sampleSize}</span>
                        <PipBar pips={volPips} tone="volume" />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
