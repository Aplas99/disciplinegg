import {
  ArrowLeft,
  BellRing,
  ChevronRight,
  Cpu,
  History,
  Link2,
  Play,
  Radar,
  RefreshCw,
  Shield,
  ShieldCheck,
  TrendingUp,
  Trophy,
  Unlink,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { findChampionInCatalog, type DDragonCatalog } from '../services/ddragon';
import {
  fetchMatchBuildTimeline,
  fetchRecentMatchIds,
  isTauriRuntime,
  type RiotStatus,
} from '../services/tauriBridge';
import type { MatchBuildTimelinePayload } from '../types/buildAnalysis';
import type {
  AppView,
  GameReviewEntry,
  LinkedRiotAccount,
  LpSnapshotPoint,
  MatchupNote,
  SummonerRankedProfile,
} from '../types/discipline';
import {
  computeAccountabilityStats,
  formatGameTime,
  getDisciplineGrade,
} from '../utils/disciplineEngine';
import {
  analyzeMatchBuild,
  DEFAULT_WP_MODEL,
  formatSignedPct,
  wpaToPips,
} from '../utils/winProbabilityEngine';
import { MatchBuildAnalysisPanel } from './MatchBuildAnalysisPanel';

interface DashboardViewProps {
  matchups: MatchupNote[];
  reviews: GameReviewEntry[];
  buildMatches: MatchBuildTimelinePayload[];
  onAddSyncedMatch: (match: MatchBuildTimelinePayload) => void;
  catalog: DDragonCatalog | null;
  linkedAccount?: LinkedRiotAccount;
  rankedProfile?: SummonerRankedProfile;
  lpHistory: LpSnapshotPoint[];
  riotStatus: RiotStatus;
  riotBusy: boolean;
  riotError: string | null;
  browserPerm: NotificationPermission | 'unsupported';
  browserEnabled: boolean;
  onEnableNotifications: () => void;
  onLinkRiotAccount: (gameName: string, tagLine: string, platform: string) => Promise<unknown>;
  onUnlinkRiotAccount: () => void;
  onSyncRankedProfile: () => Promise<unknown>;
  onDetectLiveMatch: () => Promise<void>;
  onSyncLatestAudit: () => Promise<void>;
  onNavigate: (view: AppView) => void;
  onOpenPostGameModal: () => void;
}

const PLATFORMS = [
  { id: 'na1', label: 'NA1' },
  { id: 'euw1', label: 'EUW1' },
  { id: 'eun1', label: 'EUN1' },
  { id: 'kr', label: 'KR' },
  { id: 'br1', label: 'BR1' },
  { id: 'la1', label: 'LAN' },
  { id: 'la2', label: 'LAS' },
  { id: 'oc1', label: 'OCE' },
  { id: 'jp1', label: 'JP1' },
];

type HubTab = 'overview' | 'champion-pool' | 'lp-history';

function formatTierLabel(tier: string, rank: string): string {
  if (!tier || tier === 'UNRANKED') return 'Unranked';
  const pretty = tier.charAt(0).toUpperCase() + tier.slice(1).toLowerCase();
  return rank ? `${pretty} ${rank}` : pretty;
}

function tierToNumericLp(tier: string, rank: string, lp: number): number {
  const tiers = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
  const ranks = ['IV', 'III', 'II', 'I'];
  const tIdx = Math.max(0, tiers.indexOf(tier.toUpperCase()));
  const rIdx = Math.max(0, ranks.indexOf(rank.toUpperCase()));
  return tIdx * 400 + rIdx * 100 + lp;
}

function formatDayBucket(ms: number): string {
  if (!ms) return 'Recent Session';
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function DashboardView({
  matchups,
  reviews,
  buildMatches,
  onAddSyncedMatch,
  catalog,
  linkedAccount,
  rankedProfile,
  lpHistory,
  riotStatus,
  riotBusy,
  riotError,
  browserPerm,
  browserEnabled,
  onEnableNotifications,
  onLinkRiotAccount,
  onUnlinkRiotAccount,
  onSyncRankedProfile,
  onDetectLiveMatch,
  onSyncLatestAudit,
  onNavigate,
  onOpenPostGameModal,
}: DashboardViewProps) {
  const [hubTab, setHubTab] = useState<HubTab>('overview');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [riotName, setRiotName] = useState('');
  const [riotTag, setRiotTag] = useState('NA1');
  const [riotPlatform, setRiotPlatform] = useState('na1');
  const [syncingHub, setSyncingHub] = useState(false);
  const [hubSyncError, setHubSyncError] = useState<string | null>(null);

  const desktopMode = isTauriRuntime();
  const stats = computeAccountabilityStats(reviews);
  const grade = getDisciplineGrade(stats.avgDisciplineScore);

  const soloQueue = rankedProfile?.queues.find((q) => q.queueType === 'RANKED_SOLO_5x5');
  const flexQueue = rankedProfile?.queues.find((q) => q.queueType === 'RANKED_FLEX_SR');

  const handleLinkRiot = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    try {
      await onLinkRiotAccount(riotName, riotTag, riotPlatform);
      setRiotName('');
    } catch {
      // surfaced via riotError
    }
  };

  const handleSyncAllHubData = async () => {
    if (!linkedAccount) return;
    setSyncingHub(true);
    setHubSyncError(null);
    try {
      await onSyncRankedProfile();
      const ids = await fetchRecentMatchIds(linkedAccount.puuid, linkedAccount.platform, 5);
      for (const id of ids) {
        if (buildMatches.some((m) => m.matchId === id)) continue;
        const payload = await fetchMatchBuildTimeline(
          linkedAccount.puuid,
          linkedAccount.platform,
          id
        );
        onAddSyncedMatch(payload);
      }
    } catch (err: unknown) {
      setHubSyncError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncingHub(false);
    }
  };

  // Group matches by session/day (Image 1 style)
  const groupedSessions = useMemo(() => {
    const groups = new Map<string, MatchBuildTimelinePayload[]>();
    const sorted = [...buildMatches].sort((a, b) => b.gameCreationMs - a.gameCreationMs);
    for (const m of sorted) {
      const key = formatDayBucket(m.gameCreationMs);
      const arr = groups.get(key) ?? [];
      arr.push(m);
      groups.set(key, arr);
    }
    return Array.from(groups.entries()).map(([dayLabel, games]) => {
      const wins = games.filter((g) => g.win).length;
      const losses = games.length - wins;
      const wr = games.length > 0 ? Math.round((wins / games.length) * 100) : 0;
      const totalKills = games.reduce((s, g) => s + g.kills, 0);
      const totalAssists = games.reduce((s, g) => s + g.assists, 0);
      const totalDeaths = games.reduce((s, g) => s + g.deaths, 0);
      const avgKda = ((totalKills + totalAssists) / Math.max(1, totalDeaths)).toFixed(1);

      // Per-champion mini W/L pills
      const byChamp = new Map<string, { wins: number; losses: number }>();
      for (const g of games) {
        const rec = byChamp.get(g.championName) ?? { wins: 0, losses: 0 };
        if (g.win) rec.wins += 1;
        else rec.losses += 1;
        byChamp.set(g.championName, rec);
      }
      return {
        dayLabel,
        games,
        wins,
        losses,
        wr,
        avgKda,
        champSummary: Array.from(byChamp.entries()),
      };
    });
  }, [buildMatches]);

  // Champion Pool aggregation across synced games
  const championPoolStats = useMemo(() => {
    const map = new Map<
      string,
      {
        championName: string;
        games: number;
        wins: number;
        kills: number;
        deaths: number;
        assists: number;
        csPerMinSum: number;
        item1Wpas: number[];
      }
    >();
    for (const m of buildMatches) {
      const analysis = analyzeMatchBuild(m, DEFAULT_WP_MODEL, catalog);
      const item1 = analysis.breakpoints.find((b) => b.breakpoint === 'item1');
      const rec = map.get(m.championName) ?? {
        championName: m.championName,
        games: 0,
        wins: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        csPerMinSum: 0,
        item1Wpas: [],
      };
      rec.games += 1;
      if (m.win) rec.wins += 1;
      rec.kills += m.kills;
      rec.deaths += m.deaths;
      rec.assists += m.assists;
      rec.csPerMinSum += m.cs / Math.max(1, m.gameDurationSec / 60);
      if (item1) rec.item1Wpas.push(item1.terminalWpa);
      map.set(m.championName, rec);
    }
    return Array.from(map.values()).sort((a, b) => b.games - a.games);
  }, [buildMatches, catalog]);

  // LP History sparkline points (real snapshots from Local LP Ledger)
  const lpPlotPoints = useMemo(() => {
    return lpHistory.map((pt, idx) => ({
      ...pt,
      idx,
      absLp: tierToNumericLp(pt.tier, pt.rank, pt.leaguePoints),
    }));
  }, [lpHistory]);

  // Combined discipline/note events for LP History overlay
  const timelineDisciplineEvents = useMemo(() => {
    const events: Array<{ timestamp: string; kind: 'review' | 'note'; title: string; detail: string }> = [];
    for (const rev of reviews) {
      events.push({
        timestamp: rev.createdAt,
        kind: 'review',
        title: `Discipline Review (${rev.disciplineScore}/100 · ${rev.outcome})`,
        detail: rev.keyLesson,
      });
    }
    for (const m of matchups) {
      events.push({
        timestamp: m.lastReviewedAt,
        kind: 'note',
        title: `Matchup Note Reviewed: ${m.myChampionId} vs ${m.enemyChampionName}`,
        detail: `${m.threatTier} · Confidence ${m.confidence}/5`,
      });
    }
    return events
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 12);
  }, [reviews, matchups]);

  const ddVersion = catalog?.version ?? '16.23.1';
  const profileIconUrl = `https://ddragon.leagueoflegends.com/cdn/${ddVersion}/img/profileicon/${rankedProfile?.profileIconId ?? 29}.png`;

  const soloGames = soloQueue ? soloQueue.wins + soloQueue.losses : 0;
  const soloWr = soloGames > 0 ? ((soloQueue!.wins / soloGames) * 100).toFixed(1) : '0.0';

  const totalMatchesWins = buildMatches.filter((m) => m.win).length;
  const totalMatchesLosses = buildMatches.length - totalMatchesWins;

  return (
    <div className="stack-lg">
      {/* Account Hub Header (Image 1 style) */}
      <section className="card stack-md" style={{ paddingBottom: '0.85rem' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
            <div style={{ position: 'relative', width: '58px', height: '58px', flexShrink: 0 }}>
              <img
                src={profileIconUrl}
                alt="Summoner profile icon"
                style={{
                  width: '58px',
                  height: '58px',
                  borderRadius: '50%',
                  border: '2px solid var(--border-strong)',
                  objectFit: 'cover',
                }}
              />
              {rankedProfile ? (
                <span
                  className="tabular"
                  style={{
                    position: 'absolute',
                    bottom: '-4px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: '999px',
                    padding: '0 0.4rem',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    color: 'var(--text)',
                  }}
                >
                  {rankedProfile.summonerLevel}
                </span>
              ) : null}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem', flexWrap: 'wrap' }}>
                <h1 className="page-title" style={{ fontSize: '1.35rem', margin: 0 }}>
                  {linkedAccount ? linkedAccount.gameName : 'Command Center'}
                </h1>
                {linkedAccount ? (
                  <span style={{ color: 'var(--text-muted)', fontSize: '1.05rem', fontWeight: 600 }}>
                    #{linkedAccount.tagLine}
                  </span>
                ) : null}
                {linkedAccount ? (
                  <span className="pill pill-muted">{linkedAccount.platform.toUpperCase()}</span>
                ) : null}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.3rem', flexWrap: 'wrap' }}>
                <span className={`pill ${desktopMode ? 'pill-teal' : 'pill-muted'}`} style={{ fontSize: '0.72rem' }}>
                  <Cpu size={11} aria-hidden="true" /> {desktopMode ? 'Desktop Sync Ready' : 'Web Preview'}
                </span>
                {catalog ? (
                  <span className="pill pill-gold tabular" style={{ fontSize: '0.72rem' }}>
                    Patch {catalog.version}
                  </span>
                ) : null}
                {desktopMode ? (
                  <span
                    className={`pill ${riotStatus.liveClientConnected ? 'pill-teal' : 'pill-muted'}`}
                    style={{ fontSize: '0.72rem' }}
                  >
                    Live 2999: {riotStatus.liveClientConnected ? 'In Game' : 'Listening'}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="action-row">
            {linkedAccount ? (
              <>
                <button
                  type="button"
                  className="btn btn-teal btn-sm"
                  disabled={riotBusy || syncingHub || !desktopMode}
                  onClick={() => void handleSyncAllHubData()}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {syncingHub ? 'Syncing...' : 'Sync Rank & Matches'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={riotBusy || !desktopMode}
                  onClick={() => void onDetectLiveMatch()}
                >
                  <Radar size={14} aria-hidden="true" /> Live Check
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={riotBusy || !desktopMode}
                  onClick={() => void onSyncLatestAudit()}
                >
                  <History size={14} aria-hidden="true" /> Audit Latest
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={onUnlinkRiotAccount}
                  aria-label="Unlink Riot account"
                >
                  <Unlink size={14} aria-hidden="true" />
                </button>
              </>
            ) : null}

            {browserPerm !== 'granted' || !browserEnabled ? (
              <button type="button" className="btn btn-sm" onClick={onEnableNotifications}>
                <BellRing size={14} aria-hidden="true" /> Arm Alerts
              </button>
            ) : null}

            <button type="button" className="btn btn-sm" onClick={onOpenPostGameModal}>
              <ShieldCheck size={14} aria-hidden="true" /> Log Review
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('live')}>
              <Play size={14} aria-hidden="true" /> Live HUD
            </button>
          </div>
        </div>

        {/* Link Riot ID bar if not linked */}
        {!linkedAccount ? (
          <form
            onSubmit={handleLinkRiot}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(160px, 1.4fr) minmax(95px, 0.7fr) auto auto',
              gap: '0.6rem',
              alignItems: 'end',
              paddingTop: '0.5rem',
              borderTop: '1px solid var(--border)',
            }}
          >
            <div className="field">
              <label htmlFor="hub-riot-name">Riot Game Name</label>
              <input
                id="hub-riot-name"
                className="input"
                required
                placeholder="e.g. Vicious"
                value={riotName}
                onChange={(e) => setRiotName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="hub-riot-tag">Tag</label>
              <input
                id="hub-riot-tag"
                className="input"
                required
                placeholder="NA1"
                value={riotTag}
                onChange={(e) => setRiotTag(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="hub-riot-platform">Region</label>
              <select
                id="hub-riot-platform"
                className="select"
                value={riotPlatform}
                onChange={(e) => setRiotPlatform(e.target.value)}
              >
                {PLATFORMS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-primary" disabled={riotBusy || !desktopMode}>
              <Link2 size={14} aria-hidden="true" /> {riotBusy ? 'Linking...' : 'Link Riot ID'}
            </button>
          </form>
        ) : null}

        {riotError || hubSyncError ? (
          <div style={{ fontSize: '0.8rem', color: 'var(--danger)', fontWeight: 600 }}>
            {hubSyncError ?? riotError}
          </div>
        ) : null}

        {/* Hub Navigation Tabs (Overview | Champion Pool | LP History) */}
        <div
          style={{
            display: 'flex',
            gap: '1.25rem',
            borderTop: '1px solid var(--border)',
            paddingTop: '0.65rem',
          }}
        >
          {(
            [
              ['overview', 'Overview'],
              ['champion-pool', 'Champion Pool'],
              ['lp-history', 'LP History'],
            ] as const
          ).map(([id, label]) => {
            const active = hubTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setHubTab(id);
                  if (id !== 'overview') setSelectedMatchId(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  borderBottom: active ? '2px solid var(--gold)' : '2px solid transparent',
                  padding: '0.2rem 0.1rem 0.45rem',
                  color: active ? 'var(--text)' : 'var(--text-muted)',
                  fontWeight: active ? 700 : 500,
                  fontSize: '0.9rem',
                  cursor: 'pointer',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: OVERVIEW (Image 1 Two-Column Layout) */}
      {hubTab === 'overview' ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(270px, 310px) minmax(0, 1fr)',
            gap: '1rem',
            alignItems: 'start',
          }}
        >
          {/* Left Rail: Ranked Solo, LP History Sparkline, Secondary Queues, Discipline Stats */}
          <div className="stack-md">
            {/* Ranked Solo Card */}
            <section className="card card-accent-teal stack-sm">
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                Ranked Solo
              </div>
              {soloQueue ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '10px',
                        background: 'var(--teal-soft)',
                        border: '1px solid var(--teal)',
                        display: 'grid',
                        placeItems: 'center',
                        color: 'var(--teal)',
                      }}
                    >
                      <Trophy size={22} aria-hidden="true" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                        <strong style={{ color: 'var(--teal)', fontSize: '1rem' }}>
                          {formatTierLabel(soloQueue.tier, soloQueue.rank)}
                        </strong>
                        <span className="tabular" style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                          {soloQueue.leaguePoints} LP
                        </span>
                      </div>
                      <div
                        style={{
                          height: '6px',
                          borderRadius: '999px',
                          background: 'var(--bg-elevated)',
                          overflow: 'hidden',
                          margin: '0.35rem 0',
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(4, soloQueue.leaguePoints))}%`,
                            height: '100%',
                            background: 'var(--teal)',
                          }}
                        />
                      </div>
                      <div
                        className="tabular"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.76rem',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <span>{soloWr}% WR</span>
                        <span>
                          {soloQueue.wins}W - {soloQueue.losses}L
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="info-block" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: '0.2rem' }}>
                    {linkedAccount ? 'Not synced yet' : 'Link Riot ID to load Solo/Duo Rank'}
                  </div>
                  <div className="tabular">
                    Loaded corpus: {totalMatchesWins}W - {totalMatchesLosses}L (
                    {buildMatches.length > 0
                      ? `${Math.round((totalMatchesWins / buildMatches.length) * 100)}%`
                      : '0%'}
                    )
                  </div>
                </div>
              )}

              {/* LP History Mini Sparkline */}
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.7rem', marginTop: '0.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>LP History</span>
                  <span className="tabular" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {lpPlotPoints.length} snapshots
                  </span>
                </div>

                {lpPlotPoints.length >= 2 ? (
                  <svg viewBox="0 0 240 60" style={{ width: '100%', height: '60px', display: 'block' }}>
                    {(() => {
                      const vals = lpPlotPoints.map((p) => p.absLp);
                      const minV = Math.min(...vals);
                      const maxV = Math.max(...vals);
                      const span = Math.max(10, maxV - minV);
                      const pts = lpPlotPoints.map((p, i) => {
                        const x = 10 + (i / Math.max(1, lpPlotPoints.length - 1)) * 220;
                        const y = 50 - ((p.absLp - minV) / span) * 40;
                        return { x, y, lp: p.leaguePoints };
                      });
                      return (
                        <>
                          <polyline
                            fill="none"
                            stroke="var(--teal)"
                            strokeWidth="1.8"
                            points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                          />
                          {pts.map((p, i) => (
                            <circle key={i} cx={p.x} cy={p.y} r="3" fill="var(--teal)" />
                          ))}
                        </>
                      );
                    })()}
                  </svg>
                ) : (
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', padding: '0.5rem 0' }}>
                    Sync after games to plot LP changes over time (with note &amp; discipline overlays).
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ width: '100%', justifyContent: 'center', marginTop: '0.25rem', fontSize: '0.74rem' }}
                  onClick={() => setHubTab('lp-history')}
                >
                  VIEW FULL HISTORY
                </button>
              </div>
            </section>

            {/* Secondary Queues Card (Image 1 bottom-left) */}
            <section className="card stack-sm" style={{ fontSize: '0.82rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-muted)' }}>Ranked Flex</span>
                <strong style={{ color: flexQueue ? 'var(--teal)' : 'var(--text-muted)' }}>
                  {flexQueue
                    ? `${formatTierLabel(flexQueue.tier, flexQueue.rank)} ${flexQueue.leaguePoints} LP`
                    : 'Unranked'}
                </strong>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderTop: '1px solid var(--border)',
                  paddingTop: '0.5rem',
                }}
              >
                <span style={{ color: 'var(--text-muted)' }}>Discipline Score</span>
                <strong className="tabular" style={{ color: 'var(--gold)' }}>
                  {stats.avgDisciplineScore} ({grade.grade})
                </strong>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderTop: '1px solid var(--border)',
                  paddingTop: '0.5rem',
                }}
              >
                <span style={{ color: 'var(--text-muted)' }}>Lvl 6 / 1st Item Exec</span>
                <strong className="tabular">
                  {stats.level6ExecutionRate}% / {stats.firstItemExecutionRate}%
                </strong>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderTop: '1px solid var(--border)',
                  paddingTop: '0.5rem',
                }}
              >
                <span style={{ color: 'var(--text-muted)' }}>Review Streak</span>
                <strong className="tabular">{stats.streakCount} games</strong>
              </div>
            </section>
          </div>

          {/* Right Rail: Match History OR Selected Game Build & WPA Analysis */}
          <div className="stack-md">
            {selectedMatchId ? (
              <div className="stack-md">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSelectedMatchId(null)}
                  >
                    <ArrowLeft size={14} aria-hidden="true" /> Back to Match History
                  </button>
                  <span className="pill pill-gold">Selected Game Analysis · Build &amp; WPA</span>
                </div>
                <MatchBuildAnalysisPanel
                  matches={buildMatches}
                  onAddSyncedMatch={onAddSyncedMatch}
                  catalog={catalog}
                  linkedAccount={linkedAccount}
                  initialMatchId={selectedMatchId}
                  embedded
                />
              </div>
            ) : (
              groupedSessions.map((session) => (
                <section key={session.dayLabel} className="stack-sm">
                  {/* Session Summary Header (Image 1 style) */}
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0 0.25rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.84rem' }}>
                      <strong>{session.dayLabel}</strong>
                      <span className="tabular" style={{ color: 'var(--text-muted)' }}>
                        {session.wins}W {session.losses}L ({session.wr}%)
                      </span>
                      <span className="tabular" style={{ color: 'var(--text-muted)' }}>
                        · {session.avgKda} KDA
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {session.champSummary.map(([champName, rec]) => {
                        const dd = findChampionInCatalog(catalog, champName);
                        return (
                          <span
                            key={champName}
                            className="pill pill-muted tabular"
                            style={{ fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                          >
                            {dd ? (
                              <img
                                src={dd.iconUrl}
                                alt={champName}
                                style={{ width: '16px', height: '16px', borderRadius: '4px' }}
                              />
                            ) : null}
                            {rec.wins}W {rec.losses}L
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* Match Rows */}
                  {session.games.map((game) => {
                    const dd = findChampionInCatalog(catalog, game.championName);
                    const kda =
                      game.deaths === 0
                        ? 'Perfect'
                        : ((game.kills + game.assists) / game.deaths).toFixed(1);
                    const csPerMin = (game.cs / Math.max(1, game.gameDurationSec / 60)).toFixed(1);
                    const gpm = Math.round(game.goldEarned / Math.max(1, game.gameDurationSec / 60));

                    return (
                      <button
                        key={game.matchId}
                        type="button"
                        onClick={() => setSelectedMatchId(game.matchId)}
                        className="card"
                        style={{
                          textAlign: 'left',
                          cursor: 'pointer',
                          width: '100%',
                          padding: '0.85rem 1rem',
                          borderLeft: `4px solid ${game.win ? 'var(--teal)' : 'var(--danger)'}`,
                          display: 'grid',
                          gridTemplateColumns: 'auto minmax(140px, 1fr) auto auto',
                          gap: '0.9rem',
                          alignItems: 'center',
                        }}
                      >
                        {dd ? (
                          <img
                            src={dd.iconUrl}
                            alt={game.championName}
                            style={{
                              width: '48px',
                              height: '48px',
                              borderRadius: '10px',
                              border: `1px solid ${game.win ? 'var(--teal)' : 'var(--danger)'}`,
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: '48px',
                              height: '48px',
                              borderRadius: '10px',
                              background: 'var(--bg-elevated)',
                              display: 'grid',
                              placeItems: 'center',
                              fontWeight: 700,
                            }}
                          >
                            {game.championName.slice(0, 2)}
                          </div>
                        )}

                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <strong style={{ color: game.win ? 'var(--teal)' : 'var(--danger)' }}>
                              {game.win ? 'Victory' : 'Defeat'}
                            </strong>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              · {game.queueLabel} · {formatGameTime(game.gameDurationSec)}
                            </span>
                          </div>
                          <div
                            className="tabular"
                            style={{
                              display: 'flex',
                              gap: '0.9rem',
                              marginTop: '0.3rem',
                              fontSize: '0.82rem',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span>
                              <strong>{kda} KDA</strong>{' '}
                              <span style={{ color: 'var(--text-muted)' }}>
                                ({game.kills}/{game.deaths}/{game.assists})
                              </span>
                            </span>
                            <span>
                              <strong>{csPerMin} CS/m</strong>{' '}
                              <span style={{ color: 'var(--text-muted)' }}>({game.cs})</span>
                            </span>
                            <span>
                              <strong>{gpm} GPM</strong>
                            </span>
                          </div>
                        </div>

                        {/* Final Items Strip */}
                        <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap', maxWidth: '165px' }}>
                          {game.finalItems
                            .filter((id) => id > 0)
                            .slice(0, 6)
                            .map((id, i) => {
                              const itemDd = catalog?.itemsById[id];
                              return itemDd ? (
                                <img
                                  key={`${id}-${i}`}
                                  src={itemDd.iconUrl}
                                  alt={itemDd.name}
                                  title={itemDd.name}
                                  style={{
                                    width: '24px',
                                    height: '24px',
                                    borderRadius: '5px',
                                    border: '1px solid var(--border)',
                                  }}
                                />
                              ) : null;
                            })}
                        </div>

                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            color: 'var(--gold)',
                          }}
                        >
                          Build &amp; WPA <ChevronRight size={15} aria-hidden="true" />
                        </div>
                      </button>
                    );
                  })}
                </section>
              ))
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 2: CHAMPION POOL */}
      {hubTab === 'champion-pool' ? (
        <section className="card stack-md">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="card-title">
              <Shield size={18} color="var(--gold)" aria-hidden="true" />
              Champion Pool Performance
            </h2>
            <span className="pill pill-muted">{buildMatches.length} analyzed games</span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                  <th style={{ padding: '0.5rem 0.4rem' }}>Champion</th>
                  <th style={{ padding: '0.5rem 0.4rem', textAlign: 'right' }}>Games</th>
                  <th style={{ padding: '0.5rem 0.4rem', textAlign: 'right' }}>W - L</th>
                  <th style={{ padding: '0.5rem 0.4rem', textAlign: 'right' }}>Win Rate</th>
                  <th style={{ padding: '0.5rem 0.4rem', textAlign: 'right' }}>Avg KDA</th>
                  <th style={{ padding: '0.5rem 0.4rem', textAlign: 'right' }}>Avg CS/m</th>
                  <th style={{ padding: '0.5rem 0.4rem', textAlign: 'right' }}>Avg 1st-Item ΔW</th>
                </tr>
              </thead>
              <tbody>
                {championPoolStats.map((row) => {
                  const dd = findChampionInCatalog(catalog, row.championName);
                  const wr = Math.round((row.wins / Math.max(1, row.games)) * 100);
                  const kda = ((row.kills + row.assists) / Math.max(1, row.deaths)).toFixed(2);
                  const csM = (row.csPerMinSum / Math.max(1, row.games)).toFixed(1);
                  const avgWpa =
                    row.item1Wpas.length > 0
                      ? row.item1Wpas.reduce((s, v) => s + v, 0) / row.item1Wpas.length
                      : 0;
                  const pips = wpaToPips(avgWpa);
                  return (
                    <tr key={row.championName} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                      <td style={{ padding: '0.55rem 0.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
                        {dd ? (
                          <img src={dd.iconUrl} alt={row.championName} style={{ width: '28px', height: '28px', borderRadius: '6px' }} />
                        ) : null}
                        {row.championName}
                      </td>
                      <td className="tabular" style={{ padding: '0.55rem 0.4rem', textAlign: 'right' }}>{row.games}</td>
                      <td className="tabular" style={{ padding: '0.55rem 0.4rem', textAlign: 'right' }}>
                        {row.wins}W - {row.games - row.wins}L
                      </td>
                      <td
                        className="tabular"
                        style={{
                          padding: '0.55rem 0.4rem',
                          textAlign: 'right',
                          fontWeight: 700,
                          color: wr >= 50 ? 'var(--teal)' : 'var(--danger)',
                        }}
                      >
                        {wr}%
                      </td>
                      <td className="tabular" style={{ padding: '0.55rem 0.4rem', textAlign: 'right' }}>{kda}</td>
                      <td className="tabular" style={{ padding: '0.55rem 0.4rem', textAlign: 'right' }}>{csM}</td>
                      <td
                        className="tabular"
                        style={{
                          padding: '0.55rem 0.4rem',
                          textAlign: 'right',
                          fontWeight: 700,
                          color: pips.sign === 'positive' ? 'var(--success)' : pips.sign === 'negative' ? 'var(--danger)' : 'var(--text-muted)',
                        }}
                      >
                        {formatSignedPct(avgWpa)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* TAB 3: LP HISTORY + DISCIPLINE & NOTE EVENTS OVERLAY */}
      {hubTab === 'lp-history' ? (
        <div className="stack-md">
          <section className="card stack-md">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h2 className="card-title">
                <TrendingUp size={18} color="var(--teal)" aria-hidden="true" />
                LP History &amp; Discipline Timeline
              </h2>
              <span className="pill pill-muted tabular">{lpPlotPoints.length} local LP snapshots</span>
            </div>

            {lpPlotPoints.length === 0 ? (
              <div className="info-block" style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                No LP snapshots recorded yet. Click <strong>Sync Rank &amp; Matches</strong> in the desktop app after games — each change is automatically timestamped here so we can correlate LP swings with notes added and discipline tasks completed.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                      <th style={{ padding: '0.45rem 0.4rem' }}>Recorded</th>
                      <th style={{ padding: '0.45rem 0.4rem' }}>Rank</th>
                      <th style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }}>LP</th>
                      <th style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }}>Record</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...lpPlotPoints].reverse().map((pt) => (
                      <tr key={pt.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                        <td className="tabular" style={{ padding: '0.45rem 0.4rem', color: 'var(--text-muted)' }}>
                          {new Date(pt.recordedAt).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.45rem 0.4rem', fontWeight: 700, color: 'var(--teal)' }}>
                          {formatTierLabel(pt.tier, pt.rank)}
                        </td>
                        <td className="tabular" style={{ padding: '0.45rem 0.4rem', textAlign: 'right', fontWeight: 700 }}>
                          {pt.leaguePoints} LP
                        </td>
                        <td className="tabular" style={{ padding: '0.45rem 0.4rem', textAlign: 'right' }}>
                          {pt.wins}W - {pt.losses}L
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Discipline Tasks & Notes Overlay Feed */}
          <section className="card stack-sm">
            <h2 className="card-title">Notes &amp; Discipline Tasks Timeline</h2>
            {timelineDisciplineEvents.length === 0 ? (
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Post-game reviews and matchup notes will appear here as markers alongside your LP history.
              </p>
            ) : (
              timelineDisciplineEvents.map((ev, i) => (
                <div
                  key={`${ev.timestamp}-${i}`}
                  className="info-block"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span className={`pill ${ev.kind === 'review' ? 'pill-gold' : 'pill-teal'}`} style={{ fontSize: '0.68rem' }}>
                        {ev.kind === 'review' ? 'Discipline Review' : 'Matchup Note'}
                      </span>
                      <strong style={{ fontSize: '0.84rem' }}>{ev.title}</strong>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      {ev.detail}
                    </div>
                  </div>
                  <span className="tabular" style={{ fontSize: '0.74rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(ev.timestamp).toLocaleDateString()}
                  </span>
                </div>
              ))
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
