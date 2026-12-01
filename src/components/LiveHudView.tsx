import {
  CheckCircle2,
  Clock,
  FastForward,
  Flame,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Swords,
  Timer,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getRoleInsight } from '../data/roleInsights';
import {
  findChampionInCatalog,
  findItemInCatalog,
  normalizeChampName,
  type DDragonCatalog,
} from '../services/ddragon';
import type { LiveClientSnapshot } from '../services/tauriBridge';
import type {
  ActiveLiveSession,
  ChampionProfile,
  LiveCueRule,
  MatchupNote,
} from '../types/discipline';
import {
  cueMatchesRole,
  formatGameTime,
  getFirstItemWindowStatus,
  parseGameTime,
} from '../utils/disciplineEngine';
import { EnemySpellStrip } from './EnemySpellStrip';

interface LiveHudViewProps {
  champions: ChampionProfile[];
  matchups: MatchupNote[];
  liveCues: LiveCueRule[];
  catalog: DDragonCatalog | null;
  liveTelemetry: LiveClientSnapshot | null;
  session: ActiveLiveSession;
  onUpdateSession: React.Dispatch<React.SetStateAction<ActiveLiveSession>>;
  onTriggerLevel6: () => void;
  onTriggerFirstItem: () => void;
  onResetSession: () => void;
  onOpenPostGameModal: () => void;
  onQuickCreateMatchup: (myChampionId: string, enemyChampionName: string) => void;
}

export function LiveHudView({
  champions,
  matchups,
  liveCues,
  catalog,
  liveTelemetry,
  session,
  onUpdateSession,
  onTriggerLevel6,
  onTriggerFirstItem,
  onResetSession,
  onOpenPostGameModal,
  onQuickCreateMatchup,
}: LiveHudViewProps) {
  const [syncTimeInput, setSyncTimeInput] = useState('');
  const [newGoalInput, setNewGoalInput] = useState('');
  const [checkedGoals, setCheckedGoals] = useState<Record<number, boolean>>({});

  const champ = champions.find((c) => c.id === session.myChampionId) ?? champions[0];
  const matchup = matchups.find(
    (m) =>
      m.myChampionId === session.myChampionId &&
      normalizeChampName(m.enemyChampionName) === normalizeChampName(session.enemyChampionName)
  );

  const myDd = findChampionInCatalog(catalog, champ?.name);
  const enemyDd = findChampionInCatalog(catalog, session.enemyChampionName);
  const firstItemDd = findItemInCatalog(catalog, champ?.firstItemWindow.itemName);

  const itemWindow = getFirstItemWindowStatus(
    champ,
    session.elapsedSec,
    session.firstItemBoughtAtSec
  );

  const flashRemaining =
    session.enemyFlashExpiresAtSec !== undefined
      ? Math.max(0, session.enemyFlashExpiresAtSec - session.elapsedSec)
      : 0;

  const ultRemaining =
    session.enemyUltExpiresAtSec !== undefined
      ? Math.max(0, session.enemyUltExpiresAtSec - session.elapsedSec)
      : 0;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog:modal')) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'Space') {
        e.preventDefault();
        onUpdateSession((prev) => ({ ...prev, isRunning: !prev.isRunning }));
      } else if (e.key === '6') {
        e.preventDefault();
        onTriggerLevel6();
      } else if (e.key.toLowerCase() === 'i') {
        e.preventDefault();
        onTriggerFirstItem();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        onUpdateSession((prev) => ({
          ...prev,
          enemyFlashExpiresAtSec: prev.elapsedSec + 300,
        }));
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        onUpdateSession((prev) => ({
          ...prev,
          enemyUltExpiresAtSec: prev.elapsedSec + 120,
        }));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onUpdateSession, onTriggerLevel6, onTriggerFirstItem]);

  const handleSyncClock = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseGameTime(syncTimeInput);
    if (parsed === null) return;
    onUpdateSession((prev) => ({
      ...prev,
      elapsedSec: parsed,
      triggeredCueIds: liveCues.filter((c) => c.triggerAtSec < parsed).map((c) => c.id),
    }));
    setSyncTimeInput('');
  };

  const jumpToTimestamp = (sec: number) => {
    onUpdateSession((prev) => ({
      ...prev,
      elapsedSec: sec,
      isRunning: true,
      triggeredCueIds: liveCues.filter((c) => c.triggerAtSec < sec).map((c) => c.id),
    }));
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGoalInput.trim();
    if (!trimmed) return;
    onUpdateSession((prev) => ({
      ...prev,
      focusGoals: [...prev.focusGoals, trimmed].slice(0, 5),
    }));
    setNewGoalInput('');
  };

  const level6Countdown = champ
    ? Math.max(0, champ.level6Spike.typicalTimingSec - session.elapsedSec)
    : 0;

  const enemyOptions = catalog
    ? catalog.champions.map((c) => c.name)
    : Array.from(new Set(matchups.map((m) => m.enemyChampionName)));

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Second-Monitor Live Game HUD</h1>
          <p className="page-subtitle">
            Hotkeys: <span className="kbd">Space</span> Clock · <span className="kbd">6</span> Level 6 Hit ·{' '}
            <span className="kbd">I</span> 1st Item Bought · <span className="kbd">F</span> Manual Flash ·{' '}
            <span className="kbd">R</span> Manual Ult
          </p>
        </div>
        <div className="action-row">
          <button type="button" className="btn" onClick={onResetSession}>
            <RotateCcw size={15} aria-hidden="true" /> Reset Clock
          </button>
          <button type="button" className="btn btn-primary" onClick={onOpenPostGameModal}>
            <CheckCircle2 size={15} aria-hidden="true" /> End Game &amp; Grade Discipline
          </button>
        </div>
      </div>

      {/* Live Client 127.0.0.1:2999 Active Telemetry Banner */}
      {liveTelemetry?.inGame ? (
        <div className="telemetry-strip" role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <Radio size={18} color="var(--teal)" aria-hidden="true" />
            <strong style={{ color: 'var(--teal)' }}>LIVE CLIENT 2999 SYNCED</strong>
            <span className="pill pill-gold tabular">Lvl {liveTelemetry.activeLevel}</span>
            <span className="pill pill-teal tabular">
              Gold: {Math.floor(liveTelemetry.currentGold)}g
            </span>
            <span className="pill pill-muted">{liveTelemetry.gameMode}</span>
          </div>
          {liveTelemetry.enemyTeam.length > 0 ? (
            <div className="action-row">
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Swap opponent:</span>
              {liveTelemetry.enemyTeam.map((ep) => (
                <button
                  key={ep.championName}
                  type="button"
                  className={`btn btn-sm ${
                    normalizeChampName(ep.championName) === normalizeChampName(session.enemyChampionName)
                      ? 'btn-teal'
                      : ''
                  }`}
                  onClick={() =>
                    onUpdateSession((prev) => ({ ...prev, enemyChampionName: ep.championName }))
                  }
                >
                  {ep.championName}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Matchup & Clock Strip */}
      <div className="card card-accent-gold">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(240px, 1fr) auto',
            gap: '1.25rem',
            alignItems: 'center',
          }}
        >
          <div className="form-grid">
            <div className="field">
              <label htmlFor="hud-my-champ">My Champion</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                {myDd ? (
                  <img src={myDd.iconUrl} alt={myDd.name} className="champ-avatar" />
                ) : null}
                <select
                  id="hud-my-champ"
                  className="select"
                  value={session.myChampionId}
                  onChange={(e) =>
                    onUpdateSession((prev) => ({ ...prev, myChampionId: e.target.value }))
                  }
                >
                  {champions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.archetype})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="hud-enemy">
                {champ?.role === 'Jungle' ? 'Enemy Jungler' : `Enemy ${champ?.role ?? 'Mid'} Laner`}
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                {enemyDd ? (
                  <img src={enemyDd.iconUrl} alt={enemyDd.name} className="champ-avatar" />
                ) : null}
                <input
                  id="hud-enemy"
                  className="input"
                  list="hud-enemy-list"
                  value={session.enemyChampionName}
                  onChange={(e) =>
                    onUpdateSession((prev) => ({ ...prev, enemyChampionName: e.target.value }))
                  }
                />
              </div>
              <datalist id="hud-enemy-list">
                {enemyOptions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.65rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <div className="clock-display tabular" aria-live="off">
                {formatGameTime(session.elapsedSec)}
              </div>
              <button
                type="button"
                className={`btn ${session.isRunning ? 'btn-danger' : 'btn-teal'}`}
                onClick={() => onUpdateSession((prev) => ({ ...prev, isRunning: !prev.isRunning }))}
              >
                {session.isRunning ? (
                  <>
                    <Pause size={16} aria-hidden="true" /> Pause
                  </>
                ) : (
                  <>
                    <Play size={16} aria-hidden="true" /> Start Clock
                  </>
                )}
              </button>
            </div>

            <div className="action-row">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  onUpdateSession((prev) => ({ ...prev, elapsedSec: Math.max(0, prev.elapsedSec - 10) }))
                }
              >
                -10s
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  onUpdateSession((prev) => ({ ...prev, elapsedSec: prev.elapsedSec + 10 }))
                }
              >
                +10s
              </button>
              <button
                type="button"
                className="btn btn-sm"
                title="Jump to 04:50 right before Level 6 Wave 6 cue"
                onClick={() => jumpToTimestamp(290)}
              >
                <FastForward size={13} aria-hidden="true" /> 04:50 (Lvl 6)
              </button>
              <button
                type="button"
                className="btn btn-sm"
                title="Jump to 09:25 right before 1st Item Gold Check"
                onClick={() => jumpToTimestamp(565)}
              >
                <FastForward size={13} aria-hidden="true" /> 09:25 (1st Item)
              </button>
              <form onSubmit={handleSyncClock} style={{ display: 'inline-flex', gap: '0.3rem' }}>
                <input
                  className="input"
                  style={{ width: '76px', padding: '0.32rem 0.5rem', fontSize: '0.8rem' }}
                  placeholder="MM:SS"
                  aria-label="Sync exact game time MM:SS"
                  value={syncTimeInput}
                  onChange={(e) => setSyncTimeInput(e.target.value)}
                />
                <button type="submit" className="btn btn-sm">
                  Sync
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Pulsing First Item Fight Window Banner */}
      {itemWindow.state === 'active' && champ ? (
        <div className="window-banner" role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            {firstItemDd ? (
              <img src={firstItemDd.iconUrl} alt={firstItemDd.name} className="champ-avatar" />
            ) : (
              <Flame size={28} color="var(--teal)" aria-hidden="true" />
            )}
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--teal)' }}>
                1ST ITEM FIGHT WINDOW LIVE — {champ.firstItemWindow.itemName.toUpperCase()}
              </div>
              <div style={{ fontSize: '0.88rem' }}>{champ.firstItemWindow.fightCondition}</div>
            </div>
          </div>
          <div style={{ textAlign: 'right', minWidth: '150px' }}>
            <div className="tabular" style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--gold)' }}>
              {formatGameTime(itemWindow.remainingSec)}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Window remaining</div>
          </div>
        </div>
      ) : null}

      {/* Tactical Hotkey Action Deck */}
      <div className="hotkey-grid">
        <button
          type="button"
          className={`hotkey-card ${session.level6ReachedAtSec !== undefined ? 'spike-active' : ''}`}
          onClick={onTriggerLevel6}
        >
          <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="pill pill-gold">
              <Zap size={12} aria-hidden="true" /> Level 6 Spike
            </span>
            <span className="kbd">6</span>
          </div>
          <div className="tabular" style={{ fontWeight: 800, fontSize: '1.15rem' }}>
            {session.level6ReachedAtSec !== undefined
              ? `Hit @ ${formatGameTime(session.level6ReachedAtSec)}`
              : level6Countdown > 0
                ? `In ~${formatGameTime(level6Countdown)}`
                : 'Wave 6 Ready'}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            {champ?.level6Spike.archetype ?? 'Power Spike'} · Auto or hotkey
          </div>
        </button>

        <button
          type="button"
          className={`hotkey-card ${itemWindow.state === 'active' ? 'active' : ''}`}
          onClick={onTriggerFirstItem}
        >
          <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="pill pill-teal">
              <Flame size={12} aria-hidden="true" /> 1st Item Bought
            </span>
            <span className="kbd">I</span>
          </div>
          <div className="tabular" style={{ fontWeight: 800, fontSize: '1.15rem' }}>
            {itemWindow.state === 'active'
              ? `${formatGameTime(itemWindow.remainingSec)} LIVE`
              : session.firstItemBoughtAtSec !== undefined
                ? `Bought @ ${formatGameTime(session.firstItemBoughtAtSec)}`
                : champ?.firstItemWindow.itemName ?? 'Core Item'}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Starts {Math.round(((champ?.firstItemWindow.windowDurationSec ?? 150) / 60) * 10) / 10}m fight window
          </div>
        </button>

        <button
          type="button"
          className={`hotkey-card ${flashRemaining > 0 ? 'spike-active' : ''}`}
          onClick={() =>
            onUpdateSession((prev) => ({
              ...prev,
              enemyFlashExpiresAtSec: prev.elapsedSec + 300,
            }))
          }
        >
          <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="pill pill-purple">
              <Timer size={12} aria-hidden="true" /> Manual Flash
            </span>
            <span className="kbd">F</span>
          </div>
          <div className="tabular" style={{ fontWeight: 800, fontSize: '1.15rem' }}>
            {flashRemaining > 0
              ? `Up @ ${formatGameTime(session.enemyFlashExpiresAtSec ?? 0)} (${formatGameTime(flashRemaining)})`
              : 'Tap When Used'}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Manual 5:00 scratchpad timer
          </div>
        </button>

        <button
          type="button"
          className={`hotkey-card ${ultRemaining > 0 ? 'active' : ''}`}
          onClick={() =>
            onUpdateSession((prev) => ({
              ...prev,
              enemyUltExpiresAtSec: prev.elapsedSec + 120,
            }))
          }
        >
          <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="pill pill-danger">
              <ShieldAlert size={12} aria-hidden="true" /> Manual Ult
            </span>
            <span className="kbd">R</span>
          </div>
          <div className="tabular" style={{ fontWeight: 800, fontSize: '1.15rem' }}>
            {ultRemaining > 0 ? `${formatGameTime(ultRemaining)} CD` : 'Tap When Used'}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Manual 2:00 scratchpad timer
          </div>
        </button>
      </div>

      {/* Main Split Tactical Briefing */}
      {champ ? (
        <div className="grid-2">
          {/* Level 6 Power Spike Panel */}
          <section className="card card-accent-purple stack-md">
            <div className="card-header" style={{ marginBottom: 0 }}>
              <h2 className="card-title">
                <Zap size={18} color="var(--gold)" aria-hidden="true" />
                Level 6 Power Spike · {champ.name}
              </h2>
              <span className="pill pill-gold">{champ.level6Spike.archetype}</span>
            </div>

            <div className="info-block">
              <div className="info-block-label">Wave 6 Setup (~{formatGameTime(champ.level6Spike.typicalTimingSec)})</div>
              <p style={{ fontSize: '0.86rem' }}>{champ.level6Spike.waveCondition}</p>
            </div>

            <div className="grid-2" style={{ gap: '0.65rem' }}>
              <div className="info-block">
                <div className="info-block-label">Lethal Threshold</div>
                <p style={{ fontSize: '0.83rem' }}>{champ.level6Spike.lethalThreshold}</p>
              </div>
              <div className="info-block">
                <div className="info-block-label">Execution Combo</div>
                <p style={{ fontSize: '0.83rem' }}>{champ.level6Spike.executionCombo}</p>
              </div>
            </div>

            <div className="info-block" style={{ borderColor: 'var(--danger)' }}>
              <div className="info-block-label" style={{ color: 'var(--danger)' }}>
                Discipline Guardrail (Respect Rule)
              </div>
              <p style={{ fontSize: '0.84rem' }}>{champ.level6Spike.respectRule}</p>
            </div>

            {matchup ? (
              <div className="info-block" style={{ borderColor: 'var(--gold)' }}>
                <div className="info-block-label" style={{ color: 'var(--gold)' }}>
                  Matchup Rule: {champ.name} vs {matchup.enemyChampionName} @ Level 6
                </div>
                <p style={{ fontSize: '0.86rem', fontWeight: 600 }}>{matchup.level6Comparison}</p>
              </div>
            ) : null}
          </section>

          {/* First Item Bought Fight Window Panel */}
          <section className="card card-accent-teal stack-md">
            <div className="card-header" style={{ marginBottom: 0 }}>
              <h2 className="card-title">
                {firstItemDd ? (
                  <img src={firstItemDd.iconUrl} alt={firstItemDd.name} className="item-icon" />
                ) : (
                  <Flame size={18} color="var(--teal)" aria-hidden="true" />
                )}
                First Item Fight Window · {champ.firstItemWindow.itemName}
              </h2>
              <span className="pill pill-teal tabular">
                {firstItemDd?.goldTotal || champ.firstItemWindow.goldCost}g
              </span>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '0.35rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>{itemWindow.goldHint}</span>
                <span className="tabular" style={{ fontWeight: 700 }}>
                  {itemWindow.progressPct}%
                </span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${itemWindow.progressPct}%` }} />
              </div>
            </div>

            <div className="info-block">
              <div className="info-block-label">Component Mini-Spike</div>
              <p style={{ fontSize: '0.85rem' }}>{champ.firstItemWindow.componentSpike}</p>
            </div>

            <div className="info-block">
              <div className="info-block-label">Immediate Action After Buying ({formatGameTime(champ.firstItemWindow.windowDurationSec)} Window)</div>
              <p style={{ fontSize: '0.85rem' }}>{champ.firstItemWindow.fightCondition}</p>
              <p style={{ fontSize: '0.82rem', color: 'var(--teal)', marginTop: '0.35rem', fontWeight: 600 }}>
                Objective Priority: {champ.firstItemWindow.objectivePriority}
              </p>
            </div>

            <div className="info-block" style={{ borderColor: 'var(--border-strong)' }}>
              <div className="info-block-label" style={{ color: 'var(--gold)' }}>
                Reset &amp; Unspent Gold Discipline
              </div>
              <p style={{ fontSize: '0.84rem' }}>{champ.firstItemWindow.resetDisciplineRule}</p>
            </div>

            {matchup ? (
              <div className="info-block" style={{ borderColor: 'var(--teal)' }}>
                <div className="info-block-label" style={{ color: 'var(--teal)' }}>
                  Matchup Rule: 1-Item Comparison vs {matchup.enemyChampionName}
                </div>
                <p style={{ fontSize: '0.85rem', fontWeight: 600 }}>{matchup.firstItemComparison}</p>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      {/* Bottom Row: Matchup Script + Data Dragon Enemy Cooldowns + Pre-Game Contract */}
      <div className="grid-2">
        <section className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <Swords size={18} color="var(--gold)" aria-hidden="true" />
              Matchup Script: {champ?.name} vs {session.enemyChampionName || 'Enemy'}
            </h2>
            {matchup ? (
              <span className="pill pill-danger">{matchup.threatTier}</span>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-teal"
                onClick={() => onQuickCreateMatchup(session.myChampionId, session.enemyChampionName)}
              >
                <Plus size={13} aria-hidden="true" /> Create Matchup Note
              </button>
            )}
          </div>

          {/* Official Data Dragon Enemy Cooldowns for ANY champion */}
          <EnemySpellStrip
            catalog={catalog}
            championName={session.enemyChampionName}
            label={`Enemy ${session.enemyChampionName} Abilities & Rank Cooldowns`}
          />

          {matchup ? (
            <>
              <div className="info-block">
                <div className="info-block-label">Runes &amp; Summoners</div>
                <p style={{ fontSize: '0.84rem' }}>{matchup.runeAndSummonerSetup}</p>
              </div>
              <div className="info-block">
                <div className="info-block-label">Levels 1–5 Lane Script</div>
                <p style={{ fontSize: '0.84rem' }}>{matchup.levels1to5Script}</p>
              </div>
              <div className="info-block" style={{ borderColor: 'var(--danger)' }}>
                <div className="info-block-label" style={{ color: 'var(--danger)' }}>
                  Key Enemy Cooldown Punish Window
                </div>
                <p style={{ fontSize: '0.86rem', fontWeight: 600 }}>{matchup.keyPunishWindow}</p>
              </div>
              {matchup.personalLessons.length > 0 ? (
                <div className="info-block">
                  <div className="info-block-label">Your Past Matchup Lessons</div>
                  <ul className="rule-list">
                    {matchup.personalLessons.slice(0, 3).map((lesson, i) => (
                      <li key={i}>
                        <Sparkles size={14} color="var(--gold)" style={{ marginTop: '3px', flexShrink: 0 }} aria-hidden="true" />
                        <span>{lesson}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : (
            <div className="info-block stack-sm">
              <div style={{ fontWeight: 700 }}>No saved matchup note for this pairing yet.</div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Use the official enemy Q/W/E/R cooldowns above to identify punish windows, and follow your{' '}
                <strong>{champ?.name}</strong> Levels 1–5 plan: {champ?.levels1to5Plan}
              </p>
            </div>
          )}
        </section>

        <div className="stack-md">
          {/* Discipline Focus Contract */}
          <section className="card stack-sm">
            <div className="card-header" style={{ marginBottom: 0 }}>
              <h2 className="card-title">Pre-Game Discipline Contract</h2>
              <span className="pill pill-muted">Stay off autopilot</span>
            </div>
            <ul className="rule-list">
              {session.focusGoals.map((goal, idx) => (
                <li key={idx}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(checkedGoals[idx])}
                      onChange={(e) =>
                        setCheckedGoals((prev) => ({ ...prev, [idx]: e.target.checked }))
                      }
                    />
                    <span
                      style={{
                        textDecoration: checkedGoals[idx] ? 'line-through' : 'none',
                        color: checkedGoals[idx] ? 'var(--text-muted)' : 'var(--text)',
                      }}
                    >
                      {goal}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <form onSubmit={handleAddGoal} style={{ display: 'flex', gap: '0.5rem', marginTop: '0.35rem' }}>
              <input
                className="input"
                placeholder="Add game focus rule..."
                aria-label="Add game focus rule"
                value={newGoalInput}
                onChange={(e) => setNewGoalInput(e.target.value)}
              />
              <button type="submit" className="btn btn-sm">
                Add
              </button>
            </form>
          </section>

          {/* Role awareness (general high-elo reminders for the current role) */}
          {champ ? (
            <section className="card card-accent-teal stack-sm">
              <div className="card-header" style={{ marginBottom: 0 }}>
                <h2 className="card-title">
                  <Radio size={16} color="var(--teal)" aria-hidden="true" />
                  {champ.role} Awareness
                </h2>
                <span className="pill pill-muted">Role fundamentals</span>
              </div>
              <ul className="rule-list">
                {getRoleInsight(champ.role).hudReminders.map((r, i) => (
                  <li key={i}>
                    <span style={{ color: 'var(--teal)', fontWeight: 700 }}>•</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
              <div className="stack-sm">
                {getRoleInsight(champ.role).timings.map((t) => {
                  const near = Math.abs(t.atSec - session.elapsedSec) <= 35;
                  const past = session.elapsedSec > t.atSec + 35;
                  return (
                    <div
                      key={t.atSec}
                      className="info-block"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                        opacity: past ? 0.6 : 1,
                        borderColor: near ? 'var(--gold)' : undefined,
                      }}
                    >
                      <span style={{ fontSize: '0.8rem' }}>{t.label}</span>
                      <span className="pill pill-muted tabular">{formatGameTime(t.atSec)}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Automated Cue Timeline */}
          <section className="card stack-sm">
            <div className="card-header" style={{ marginBottom: 0 }}>
              <h2 className="card-title">
                <Clock size={16} color="var(--teal)" aria-hidden="true" />
                Live Alert Timeline
              </h2>
              <span className="pill pill-teal">Auto-notifies</span>
            </div>
            <div className="stack-sm">
              {liveCues
                .filter((c) => c.enabled && cueMatchesRole(c, champ?.role))
                .map((cue) => {
                  const fired = session.triggeredCueIds.includes(cue.id);
                  return (
                    <div
                      key={cue.id}
                      className="info-block"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                        opacity: fired ? 0.6 : 1,
                        borderColor:
                          !fired && Math.abs(cue.triggerAtSec - session.elapsedSec) <= 35
                            ? 'var(--gold)'
                            : undefined,
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{cue.label}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{cue.category}</div>
                      </div>
                      <span className={`pill tabular ${fired ? 'pill-success' : 'pill-muted'}`}>
                        {fired ? 'Fired' : formatGameTime(cue.triggerAtSec)}
                      </span>
                    </div>
                  );
                })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
