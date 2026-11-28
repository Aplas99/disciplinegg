import {
  ArrowRight,
  BellRing,
  BookOpen,
  CheckCircle2,
  Cpu,
  Flame,
  History,
  Link2,
  Play,
  Radar,
  RotateCcw,
  ShieldCheck,
  Swords,
  Unlink,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { findChampionInCatalog, type DDragonCatalog } from '../services/ddragon';
import { isTauriRuntime, type RiotStatus } from '../services/tauriBridge';
import type {
  AppView,
  ChampionProfile,
  GameReviewEntry,
  LinkedRiotAccount,
  MatchupNote,
} from '../types/discipline';
import {
  computeAccountabilityStats,
  formatGameTime,
  getDisciplineGrade,
  getDueMatchups,
} from '../utils/disciplineEngine';

interface DashboardViewProps {
  champions: ChampionProfile[];
  matchups: MatchupNote[];
  reviews: GameReviewEntry[];
  catalog: DDragonCatalog | null;
  linkedAccount?: LinkedRiotAccount;
  riotStatus: RiotStatus;
  riotBusy: boolean;
  riotError: string | null;
  browserPerm: NotificationPermission | 'unsupported';
  browserEnabled: boolean;
  onEnableNotifications: () => void;
  onLinkRiotAccount: (gameName: string, tagLine: string, platform: string) => Promise<unknown>;
  onUnlinkRiotAccount: () => void;
  onDetectLiveMatch: () => Promise<void>;
  onSyncLatestAudit: () => Promise<void>;
  onNavigate: (view: AppView) => void;
  onLaunchMatchup: (myChampionId: string, enemyChampionName: string, matchupId?: string) => void;
  onReviewMatchup: (matchupId: string, cleanRecall: boolean) => void;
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

export function DashboardView({
  champions,
  matchups,
  reviews,
  catalog,
  linkedAccount,
  riotStatus,
  riotBusy,
  riotError,
  browserPerm,
  browserEnabled,
  onEnableNotifications,
  onLinkRiotAccount,
  onUnlinkRiotAccount,
  onDetectLiveMatch,
  onSyncLatestAudit,
  onNavigate,
  onLaunchMatchup,
  onReviewMatchup,
  onOpenPostGameModal,
}: DashboardViewProps) {
  const stats = computeAccountabilityStats(reviews);
  const dueMatchups = getDueMatchups(matchups);
  const grade = getDisciplineGrade(stats.avgDisciplineScore);

  const [quickChampId, setQuickChampId] = useState(champions[0]?.id ?? 'ahri');
  const [quickEnemy, setQuickEnemy] = useState('Zed');

  const [riotName, setRiotName] = useState('');
  const [riotTag, setRiotTag] = useState('NA1');
  const [riotPlatform, setRiotPlatform] = useState('na1');

  const desktopMode = isTauriRuntime();
  const champMap = new Map(champions.map((c) => [c.id, c]));

  const handleQuickLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = matchups.find(
      (m) =>
        m.myChampionId === quickChampId &&
        m.enemyChampionName.toLowerCase() === quickEnemy.trim().toLowerCase()
    );
    onLaunchMatchup(quickChampId, quickEnemy.trim() || 'Enemy Mid', matched?.id);
  };

  const handleLinkRiot = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    try {
      await onLinkRiotAccount(riotName, riotTag, riotPlatform);
      setRiotName('');
    } catch {
      // Error surfaced via riotError
    }
  };

  const allEnemyOptions = catalog
    ? catalog.champions.map((c) => c.name)
    : Array.from(new Set(matchups.map((m) => m.enemyChampionName)));

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Discipline Command Center</h1>
          <p className="page-subtitle">
            Mid-Lane Accountability System — Level 6 power spikes, 1st-item fight windows, and Riot telemetry.
          </p>
        </div>
        <div className="action-row">
          {browserPerm !== 'granted' || !browserEnabled ? (
            <button type="button" className="btn btn-teal" onClick={onEnableNotifications}>
              <BellRing size={16} aria-hidden="true" />
              {desktopMode ? 'Arm Desktop Alerts' : 'Enable Second-Monitor Alerts'}
            </button>
          ) : (
            <span className="pill pill-teal">
              <BellRing size={13} aria-hidden="true" /> {desktopMode ? 'Desktop Alerts Armed' : 'Alerts Armed'}
            </span>
          )}
          <button type="button" className="btn" onClick={onOpenPostGameModal}>
            <ShieldCheck size={16} aria-hidden="true" />
            Log Post-Game Review
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('live')}>
            <Play size={16} aria-hidden="true" />
            Open Live Game HUD
          </button>
        </div>
      </div>

      {/* Riot API & Desktop Telemetry Bar */}
      <section className="card card-accent-purple stack-sm">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
            <Cpu size={18} color="var(--purple)" aria-hidden="true" />
            <h2 className="card-title">Riot API & Live Client Integration</h2>
            <span className={`pill ${desktopMode ? 'pill-teal' : 'pill-muted'}`}>
              {desktopMode ? 'Tauri Rust Desktop' : 'Web Preview Mode'}
            </span>
            {catalog ? (
              <span className="pill pill-gold tabular">Data Dragon {catalog.version}</span>
            ) : null}
            {desktopMode ? (
              <span className={`pill ${riotStatus.apiKeyConfigured ? 'pill-success' : 'pill-danger'}`}>
                {riotStatus.apiKeyConfigured
                  ? `API Key Loaded (${riotStatus.keySource})`
                  : 'No Key in .env'}
              </span>
            ) : null}
            {desktopMode ? (
              <span className={`pill ${riotStatus.liveClientConnected ? 'pill-teal' : 'pill-muted'}`}>
                Live Client 2999: {riotStatus.liveClientConnected ? 'In Game' : 'Listening'}
              </span>
            ) : null}
          </div>

          {linkedAccount ? (
            <div className="action-row">
              <span className="pill pill-gold">
                {linkedAccount.gameName}#{linkedAccount.tagLine} ({linkedAccount.platform.toUpperCase()})
              </span>
              <button
                type="button"
                className="btn btn-teal btn-sm"
                disabled={riotBusy}
                onClick={() => void onDetectLiveMatch()}
              >
                <Radar size={14} aria-hidden="true" /> Detect Live Match
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={riotBusy}
                onClick={() => void onSyncLatestAudit()}
              >
                <History size={14} aria-hidden="true" /> Audit Latest Match
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onUnlinkRiotAccount}
                aria-label="Unlink Riot account"
              >
                <Unlink size={14} aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>

        {!linkedAccount ? (
          <form
            onSubmit={handleLinkRiot}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(160px, 1.4fr) minmax(100px, 0.8fr) auto auto',
              gap: '0.65rem',
              alignItems: 'end',
            }}
          >
            <div className="field">
              <label htmlFor="riot-game-name">Riot Game Name</label>
              <input
                id="riot-game-name"
                className="input"
                required
                placeholder="e.g. Faker"
                value={riotName}
                onChange={(e) => setRiotName(e.target.value)}
                data-error="riot-name-err"
              />
              <span id="riot-name-err" className="error-msg">
                Error: Enter your Riot Game Name.
              </span>
            </div>
            <div className="field">
              <label htmlFor="riot-tag">Tag</label>
              <input
                id="riot-tag"
                className="input"
                required
                placeholder="NA1"
                value={riotTag}
                onChange={(e) => setRiotTag(e.target.value)}
                data-error="riot-tag-err"
              />
              <span id="riot-tag-err" className="error-msg">
                Error: Enter your Riot Tag.
              </span>
            </div>
            <div className="field">
              <label htmlFor="riot-platform">Region</label>
              <select
                id="riot-platform"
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
              <Link2 size={15} aria-hidden="true" /> {riotBusy ? 'Linking...' : 'Link Riot ID'}
            </button>
          </form>
        ) : null}

        {!desktopMode ? (
          <div style={{ fontSize: '0.79rem', color: 'var(--text-muted)' }}>
            Data Dragon portraits &amp; cooldowns work in browser mode. Launch the desktop app (<code>npm run tauri:dev</code>) to use your <code>VITE_RGKEY</code> securely in Rust for Account-V1, Spectator-V5, Match-V5 Timeline audits, and automatic <code>127.0.0.1:2999</code> Live Client detection.
          </div>
        ) : null}

        {riotError ? (
          <div style={{ fontSize: '0.82rem', color: 'var(--danger)', fontWeight: 600 }}>
            {riotError}
          </div>
        ) : null}
      </section>

      {/* KPI Row */}
      <div className="grid-4">
        <div className="card card-accent-gold">
          <div className="stat-label">Discipline Score</div>
          <div className="stat-value tabular" style={{ color: 'var(--gold)' }}>
            {stats.avgDisciplineScore}
            <span style={{ fontSize: '1rem', color: 'var(--text-muted)', marginLeft: '0.35rem' }}>
              ({grade.grade})
            </span>
          </div>
          <div className="stat-sub">
            {grade.label} · {stats.disciplinedLosses} disciplined {stats.disciplinedLosses === 1 ? 'loss' : 'losses'}
          </div>
        </div>

        <div className="card card-accent-purple">
          <div className="stat-label">Level 6 Execution</div>
          <div className="stat-value tabular" style={{ color: 'var(--purple)' }}>
            {stats.level6ExecutionRate}%
          </div>
          <div className="stat-sub">Wave 6 (~5:25) spike &amp; ult discipline</div>
        </div>

        <div className="card card-accent-teal">
          <div className="stat-label">1st Item Fight Windows</div>
          <div className="stat-value tabular" style={{ color: 'var(--teal)' }}>
            {stats.firstItemExecutionRate}%
          </div>
          <div className="stat-sub">Clean spike recall &amp; tempo conversion</div>
        </div>

        <div className="card">
          <div className="stat-label">Accountability Streak</div>
          <div className="stat-value tabular">
            {stats.streakCount} {stats.streakCount === 1 ? 'game' : 'games'}
          </div>
          <div className="stat-sub">
            {stats.todayGamesCount} reviewed today · {dueMatchups.length} matchups due
          </div>
        </div>
      </div>

      {/* Quick Pre-Game Launch Bar */}
      <form className="card card-accent-teal" onSubmit={handleQuickLaunch}>
        <div className="card-header" style={{ marginBottom: '0.65rem' }}>
          <h2 className="card-title">
            <Swords size={18} color="var(--teal)" aria-hidden="true" />
            Pre-Game Matchup Lock-In
          </h2>
          <span className="pill pill-teal">All {allEnemyOptions.length} Champions Supported</span>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(160px, 1fr) minmax(160px, 1fr) auto',
            gap: '0.75rem',
            alignItems: 'end',
          }}
        >
          <div className="field">
            <label htmlFor="quick-champ">My Champion</label>
            <select
              id="quick-champ"
              className="select"
              value={quickChampId}
              onChange={(e) => setQuickChampId(e.target.value)}
            >
              {champions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {c.firstItemWindow.itemName}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="quick-enemy">Enemy Mid Laner</label>
            <input
              id="quick-enemy"
              className="input"
              list="known-enemies"
              value={quickEnemy}
              onChange={(e) => setQuickEnemy(e.target.value)}
              placeholder="Search any League champion..."
            />
            <datalist id="known-enemies">
              {allEnemyOptions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>
          <button type="submit" className="btn btn-teal">
            Launch Live HUD <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </form>

      <div className="grid-2">
        {/* Spaced Repetition Matchup Review Queue */}
        <section className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <BookOpen size={18} color="var(--gold)" aria-hidden="true" />
              Due Matchup Drills ({dueMatchups.length})
            </h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('matchups')}>
              All Matchups
            </button>
          </div>

          {dueMatchups.length === 0 ? (
            <div className="info-block" style={{ textAlign: 'center', padding: '1.25rem' }}>
              <CheckCircle2 size={22} color="var(--success)" style={{ marginBottom: '0.35rem' }} aria-hidden="true" />
              <div style={{ fontWeight: 700 }}>All matchup drills caught up!</div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Spaced repetition will notify you when your next matchup review is due.
              </div>
            </div>
          ) : (
            <div className="stack-sm">
              {dueMatchups.slice(0, 3).map((m) => {
                const myChamp = champMap.get(m.myChampionId);
                const myDd = findChampionInCatalog(catalog, myChamp?.name);
                const enemyDd = findChampionInCatalog(catalog, m.enemyChampionName);
                return (
                  <div key={m.id} className="info-block stack-sm">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {myDd ? <img src={myDd.iconUrl} alt="" className="champ-avatar" /> : null}
                        <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                          {myChamp?.name ?? m.myChampionId} vs {m.enemyChampionName}
                        </div>
                        {enemyDd ? <img src={enemyDd.iconUrl} alt="" className="champ-avatar" /> : null}
                      </div>
                      <span
                        className={`pill ${
                          m.threatTier === 'Respect' || m.threatTier === 'Volatile'
                            ? 'pill-danger'
                            : m.threatTier === 'Favored'
                              ? 'pill-success'
                              : 'pill-gold'
                        }`}
                      >
                        {m.threatTier}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      <strong style={{ color: 'var(--gold)' }}>Lvl 6:</strong> {m.level6Comparison}
                    </div>
                    <div className="action-row" style={{ justifyContent: 'space-between' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onLaunchMatchup(m.myChampionId, m.enemyChampionName, m.id)}
                      >
                        Load HUD
                      </button>
                      <div className="action-row">
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => onReviewMatchup(m.id, false)}
                        >
                          <RotateCcw size={13} aria-hidden="true" /> Drill Again
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-teal"
                          onClick={() => onReviewMatchup(m.id, true)}
                        >
                          <CheckCircle2 size={13} aria-hidden="true" /> Mastered
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Fundamental Structures Cheat Sheet */}
        <section className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <Flame size={18} color="var(--teal)" aria-hidden="true" />
              Core Mid-Lane Fundamental Pillars
            </h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('champions')}>
              Champion Vault
            </button>
          </div>

          <div className="info-block">
            <div className="info-block-label" style={{ color: 'var(--gold)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Zap size={13} aria-hidden="true" /> Pillar 1 · Level 6 Power Spike (Wave 6 ~05:25)
            </div>
            <p style={{ fontSize: '0.84rem' }}>
              Solo laners hit Level 6 on the <strong>1st melee minion of Wave 6</strong>. Slow-push Wave 5 to hit 6 first and walk forward before the enemy levels up — or concede prio immediately if you are behind in XP.
            </p>
          </div>

          <div className="info-block">
            <div className="info-block-label" style={{ color: 'var(--teal)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Flame size={13} aria-hidden="true" /> Pillar 2 · First Item Bought Fight Window (~09:30–12:00)
            </div>
            <p style={{ fontSize: '0.84rem' }}>
              <strong>Never fight on unspent gold.</strong> Shove a cannon wave when approaching 2,600–3,000g, recall to finish your 1st core item, and spend the next <strong>2:30</strong> forcing skirmishes or objective vision while holding an item lead.
            </p>
          </div>

          <div className="info-block">
            <div className="info-block-label" style={{ color: 'var(--purple)' }}>
              Pillar 3 &amp; 4 · Live Cooldowns + Match-V5 Audit Loop
            </div>
            <p style={{ fontSize: '0.84rem' }}>
              Check official Data Dragon Q/W/E/R cooldowns for any lane opponent before Wave 1, then run a post-game Match-V5 Timeline audit so every Level 6 miss or unspent-gold death turns into a concrete matchup rule.
            </p>
          </div>
        </section>
      </div>

      {/* Recent Accountability Reviews */}
      <section className="card stack-md">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h2 className="card-title">Recent Accountability Ledger</h2>
          <span className="pill pill-muted">{reviews.length} logged games</span>
        </div>

        {reviews.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            No post-game reviews yet. Play a game with the Live HUD and log your first discipline score!
          </p>
        ) : (
          <div className="stack-sm">
            {reviews.slice(0, 5).map((rev) => {
              const myChamp = champMap.get(rev.myChampionId);
              const g = getDisciplineGrade(rev.disciplineScore);
              return (
                <div
                  key={rev.id}
                  className="info-block"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
                    gap: '0.9rem',
                    alignItems: 'center',
                  }}
                >
                  <div
                    className="tabular"
                    style={{
                      width: '50px',
                      height: '50px',
                      borderRadius: '10px',
                      display: 'grid',
                      placeItems: 'center',
                      fontWeight: 800,
                      fontSize: '1.05rem',
                      background: rev.disciplineScore >= 75 ? 'var(--teal-soft)' : 'var(--danger-soft)',
                      color: rev.disciplineScore >= 75 ? 'var(--teal)' : 'var(--danger)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {g.grade}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
                      <strong>
                        {myChamp?.name ?? rev.myChampionId} vs {rev.enemyChampionName}
                      </strong>
                      <span className={`pill ${rev.outcome === 'Win' ? 'pill-success' : 'pill-muted'}`}>
                        {rev.outcome}
                      </span>
                      <span className="pill pill-gold tabular">Discipline {rev.disciplineScore}/100</span>
                      {rev.hitLevel6AtSec ? (
                        <span className="pill pill-muted tabular">Lvl 6 @ {formatGameTime(rev.hitLevel6AtSec)}</span>
                      ) : null}
                      {rev.boughtFirstItemAtSec ? (
                        <span className="pill pill-muted tabular">1st Item @ {formatGameTime(rev.boughtFirstItemAtSec)}</span>
                      ) : null}
                    </div>
                    <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      {rev.keyLesson}
                    </p>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'right' }}>
                    {new Date(rev.createdAt).toLocaleDateString()}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
