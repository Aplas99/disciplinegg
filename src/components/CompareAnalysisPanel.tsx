import { Coins, Flag, Package, RefreshCw, Square, Timer, UserPlus, Users, X } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  clearCorpus,
  loadCorpus,
  loadFavoritePlayers,
  parseRiotId,
  saveFavoritePlayers,
  syncChampionCorpus,
  type CorpusSyncProgress,
  type StoredCorpus,
} from '../services/compareStore';
import { findChampionInCatalog, type DDragonCatalog } from '../services/ddragon';
import { isTauriRuntime, lookupRiotAccount } from '../services/tauriBridge';
import type { ComparePlayer } from '../types/buildAnalysis';
import type { LinkedRiotAccount } from '../types/discipline';
import {
  buildCompareProfile,
  buildCompareRows,
  compareItemWpa,
  compareVerdict,
  formatMetric,
  formatMetricDelta,
  type CompareGroup,
  type CompareProfile,
  type CompareVerdict,
} from '../utils/compareEngine';
import { BREAKPOINT_LABELS, formatSignedPct } from '../utils/winProbabilityEngine';

interface CompareAnalysisPanelProps {
  catalog: DDragonCatalog | null;
  linkedAccount?: LinkedRiotAccount;
}

const PLATFORMS = [
  { id: 'na1', label: 'NA' },
  { id: 'euw1', label: 'EUW' },
  { id: 'eun1', label: 'EUNE' },
  { id: 'kr', label: 'KR' },
  { id: 'br1', label: 'BR' },
  { id: 'la1', label: 'LAN' },
  { id: 'la2', label: 'LAS' },
  { id: 'oc1', label: 'OCE' },
  { id: 'jp1', label: 'JP' },
];

const TARGET_OPTIONS = [10, 20, 30];

const GROUP_ICONS: Record<CompareGroup, ReactNode> = {
  Overview: <Users size={15} aria-hidden="true" />,
  'Laning tempo': <Timer size={15} aria-hidden="true" />,
  'Gold held': <Coins size={15} aria-hidden="true" />,
  'Item timings': <Package size={15} aria-hidden="true" />,
  Objectives: <Flag size={15} aria-hidden="true" />,
};

const VERDICT_PILL: Record<CompareVerdict, { className: string; label: string }> = {
  ahead: { className: 'pill pill-success', label: 'You ahead' },
  behind: { className: 'pill pill-danger', label: 'Behind' },
  even: { className: 'pill pill-muted', label: 'Even' },
  'n/a': { className: 'pill pill-muted', label: '—' },
};

const cellStyle = { padding: '0.38rem 0.35rem' } as const;
const numCellStyle = { ...cellStyle, textAlign: 'right' as const };

function riotIdLabel(p: { gameName: string; tagLine: string }): string {
  return `${p.gameName}#${p.tagLine}`;
}

function ProfileSummaryCard({
  title,
  profile,
  corpus,
  accent,
}: {
  title: string;
  profile: CompareProfile;
  corpus: StoredCorpus;
  accent: string;
}) {
  return (
    <div className="info-block stack-sm" style={{ borderLeft: `3px solid ${accent}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
        <strong>{title}</strong>
        <span className="pill pill-muted tabular">
          {profile.games} game{profile.games === 1 ? '' : 's'}
        </span>
      </div>
      <div className="tabular" style={{ fontSize: '0.84rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
        <span>WR {formatMetric(profile.winRate.value, 'pct')}</span>
        <span>KDA {formatMetric(profile.kda, 'decimal')}</span>
        <span>CS/m {formatMetric(profile.csPerMin.value, 'decimal')}</span>
      </div>
      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
        {corpus.updatedAt ? `Synced ${new Date(corpus.updatedAt).toLocaleString()}` : 'Not synced yet'}
        {profile.games > 0 && profile.timelineGames < profile.games
          ? ` · ${profile.games - profile.timelineGames} older game(s) missing gold/objective data`
          : ''}
      </div>
    </div>
  );
}

export function CompareAnalysisPanel({ catalog, linkedAccount }: CompareAnalysisPanelProps) {
  const desktop = isTauriRuntime();
  const [favorites, setFavorites] = useState<ComparePlayer[]>(() => loadFavoritePlayers());
  const [selectedPuuid, setSelectedPuuid] = useState<string>(() => loadFavoritePlayers()[0]?.puuid ?? '');
  const [addInput, setAddInput] = useState('');
  const [addPlatform, setAddPlatform] = useState(linkedAccount?.platform ?? 'na1');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [championInput, setChampionInput] = useState('Graves');
  const [target, setTarget] = useState(20);
  const [syncing, setSyncing] = useState<'me' | 'them' | null>(null);
  const [progress, setProgress] = useState<CorpusSyncProgress | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const [reloadTick, setReloadTick] = useState(0);

  const me: ComparePlayer | null = linkedAccount
    ? {
        puuid: linkedAccount.puuid,
        gameName: linkedAccount.gameName,
        tagLine: linkedAccount.tagLine,
        platform: linkedAccount.platform,
      }
    : null;
  const them = favorites.find((f) => f.puuid === selectedPuuid) ?? null;

  const champ = findChampionInCatalog(catalog, championInput);
  const championId = champ?.id ?? championInput.trim();
  const championLabel = champ?.name ?? championInput.trim();

  const [myCorpus, setMyCorpus] = useState<StoredCorpus>({ matches: [], scannedIds: [], updatedAt: null });
  const [theirCorpus, setTheirCorpus] = useState<StoredCorpus>({ matches: [], scannedIds: [], updatedAt: null });

  useEffect(() => {
    const empty: StoredCorpus = { matches: [], scannedIds: [], updatedAt: null };
    setMyCorpus(me && championId ? loadCorpus(me.puuid, championId) : empty);
    setTheirCorpus(them && championId ? loadCorpus(them.puuid, championId) : empty);
  }, [me?.puuid, them?.puuid, championId, reloadTick]);

  const myMatches = useMemo(() => myCorpus.matches.slice(0, target), [myCorpus, target]);
  const theirMatches = useMemo(() => theirCorpus.matches.slice(0, target), [theirCorpus, target]);
  const myProfile = useMemo(() => buildCompareProfile(myMatches, catalog), [myMatches, catalog]);
  const theirProfile = useMemo(() => buildCompareProfile(theirMatches, catalog), [theirMatches, catalog]);
  const rows = useMemo(() => buildCompareRows(myProfile, theirProfile), [myProfile, theirProfile]);
  const wpaRows = useMemo(
    () => compareItemWpa(myMatches, theirMatches, championId, catalog),
    [myMatches, theirMatches, championId, catalog]
  );

  const groupedRows = useMemo(() => {
    const groups = new Map<CompareGroup, typeof rows>();
    for (const row of rows) {
      if (row.mine.value === null && row.theirs.value === null) continue;
      groups.set(row.group, [...(groups.get(row.group) ?? []), row]);
    }
    return Array.from(groups.entries());
  }, [rows]);

  const scoreline = useMemo(() => {
    const verdicts = rows.map(compareVerdict);
    return {
      ahead: verdicts.filter((v) => v === 'ahead').length,
      behind: verdicts.filter((v) => v === 'behind').length,
    };
  }, [rows]);

  const updateFavorites = (next: ComparePlayer[]) => {
    setFavorites(next);
    saveFavoritePlayers(next);
  };

  const handleAddFavorite = async () => {
    const parsed = parseRiotId(addInput);
    if (!parsed) {
      setAddError('Enter a Riot ID like Scanning#kai (or paste a profile link ending in /na/Scanning-kai).');
      return;
    }
    const platform = parsed.platform ?? addPlatform;
    setAdding(true);
    setAddError(null);
    try {
      const account = await lookupRiotAccount(parsed.gameName, parsed.tagLine, platform);
      const player: ComparePlayer = {
        puuid: account.puuid,
        gameName: account.gameName,
        tagLine: account.tagLine,
        platform: account.platform,
      };
      if (me && player.puuid === me.puuid) {
        setAddError('That is your linked account — add someone else to compare against.');
        return;
      }
      updateFavorites([player, ...favorites.filter((f) => f.puuid !== player.puuid)]);
      setSelectedPuuid(player.puuid);
      setAddInput('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : String(err));
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveFavorite = (puuid: string) => {
    const next = favorites.filter((f) => f.puuid !== puuid);
    updateFavorites(next);
    if (selectedPuuid === puuid) setSelectedPuuid(next[0]?.puuid ?? '');
  };

  const handleSync = async () => {
    if (!championId) return;
    cancelRef.current = false;
    setSyncError(null);
    const queue: Array<['me' | 'them', ComparePlayer]> = [];
    if (me) queue.push(['me', me]);
    if (them) queue.push(['them', them]);
    try {
      for (const [side, player] of queue) {
        if (cancelRef.current) break;
        setSyncing(side);
        setProgress(null);
        const next = await syncChampionCorpus(player, championId, {
          target,
          onProgress: setProgress,
          isCancelled: () => cancelRef.current,
        });
        if (side === 'me') setMyCorpus(next);
        else setTheirCorpus(next);
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
      setReloadTick((t) => t + 1); // pick up any partial progress that was saved
    } finally {
      setSyncing(null);
      setProgress(null);
    }
  };

  const handleClear = () => {
    if (me) clearCorpus(me.puuid, championId);
    if (them) clearCorpus(them.puuid, championId);
    setReloadTick((t) => t + 1);
  };

  const themLabel = them ? riotIdLabel(them) : 'Favorite player';
  const syncingLabel = syncing === 'me' ? (me ? riotIdLabel(me) : 'You') : themLabel;
  const hasData = myProfile.games > 0 || theirProfile.games > 0;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Compare Analysis</h1>
          <p className="page-subtitle">
            You vs. players you follow on the same champion: item timings, gold held, objective
            timings and item WPA from Riot Match-V5 timelines.
          </p>
        </div>
      </div>

      {/* Players */}
      <section className="card stack-md">
        <h2 className="card-title">
          <Users size={18} color="var(--teal)" aria-hidden="true" />
          Players
        </h2>
        <div style={{ fontSize: '0.84rem' }}>
          <span style={{ color: 'var(--text-muted)' }}>You: </span>
          {me ? (
            <strong>{riotIdLabel(me)}</strong>
          ) : (
            <span style={{ color: 'var(--danger)' }}>
              Link your Riot ID in Command Center to sync your own games.
            </span>
          )}
        </div>

        {favorites.length > 0 ? (
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }} role="group" aria-label="Favorite players">
            {favorites.map((f) => (
              <div key={f.puuid} className="segmented">
                <button
                  type="button"
                  className={f.puuid === selectedPuuid ? 'active-teal' : ''}
                  aria-pressed={f.puuid === selectedPuuid}
                  onClick={() => setSelectedPuuid(f.puuid)}
                >
                  {riotIdLabel(f)} · {f.platform.toUpperCase()}
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${riotIdLabel(f)}`}
                  title="Remove from favorites"
                  onClick={() => handleRemoveFavorite(f.puuid)}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <form
          className="action-row"
          style={{ flexWrap: 'wrap' }}
          onSubmit={(e) => {
            e.preventDefault();
            void handleAddFavorite();
          }}
        >
          <input
            className="input"
            style={{ flex: '1 1 240px' }}
            aria-label="Riot ID of player to compare against"
            placeholder="Scanning#kai or a profile link"
            value={addInput}
            onChange={(e) => setAddInput(e.target.value)}
          />
          <select
            className="select"
            style={{ width: 'auto' }}
            aria-label="Region"
            value={addPlatform}
            onChange={(e) => setAddPlatform(e.target.value)}
          >
            {PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="btn btn-teal btn-sm"
            disabled={adding || !desktop || addInput.trim() === ''}
            title={desktop ? 'Look up Riot ID via Account-V1' : 'Riot lookups run in the desktop app'}
          >
            <UserPlus size={14} aria-hidden="true" />
            {adding ? 'Looking up…' : 'Add player'}
          </button>
        </form>
        {addError ? <div className="error-msg">{addError}</div> : null}
      </section>

      {/* Champion + sync */}
      <section className="card stack-md">
        <div className="action-row" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="field" style={{ flex: '1 1 180px' }}>
            <span className="stat-label">Champion</span>
            <input
              className="input"
              list="compare-champion-options"
              value={championInput}
              onChange={(e) => setChampionInput(e.target.value)}
            />
            <datalist id="compare-champion-options">
              {(catalog?.champions ?? []).map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
          </label>
          <label className="field">
            <span className="stat-label">Recent games</span>
            <select
              className="select"
              style={{ width: 'auto' }}
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
            >
              {TARGET_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {syncing ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                cancelRef.current = true;
              }}
            >
              <Square size={14} aria-hidden="true" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!desktop || !championId || (!me && !them)}
              onClick={() => void handleSync()}
              title={desktop ? 'Sync ranked games from Riot Match-V5' : 'Syncing runs in the desktop app'}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Sync {championLabel || 'champion'} games
            </button>
          )}
          {hasData && !syncing ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleClear}>
              Clear synced games
            </button>
          ) : null}
        </div>

        {!desktop ? (
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 }}>
            Syncing uses the Riot API from the desktop app (<code>npm run tauri:dev</code>).
          </p>
        ) : null}

        {syncing ? (
          <div className="stack-sm" aria-live="polite">
            <div style={{ fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
              <span>
                Syncing {syncingLabel}: found {progress?.found ?? 0}/{target} {championLabel} games
              </span>
              <span className="tabular" style={{ color: 'var(--text-muted)' }}>
                checked {progress?.scanned ?? 0}/{progress?.toScan ?? '…'} new matches
              </span>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${Math.min(100, ((progress?.found ?? 0) / Math.max(1, target)) * 100)}%` }}
              />
            </div>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              Development keys allow ~100 requests per 2 minutes; the app pauses automatically when
              Riot asks it to slow down.
            </span>
          </div>
        ) : null}
        {syncError ? <div className="error-msg">{syncError}</div> : null}
      </section>

      {hasData ? (
        <>
          <section className="grid-2">
            <ProfileSummaryCard
              title={me ? `You · ${riotIdLabel(me)}` : 'You'}
              profile={myProfile}
              corpus={myCorpus}
              accent="var(--gold)"
            />
            <ProfileSummaryCard title={themLabel} profile={theirProfile} corpus={theirCorpus} accent="var(--teal)" />
          </section>

          <section className="card stack-md">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <h2 className="card-title">{championLabel}: you vs {themLabel}</h2>
              <span className="pill pill-muted tabular">
                Ahead on {scoreline.ahead} · behind on {scoreline.behind}
              </span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                    <th style={cellStyle}>Metric</th>
                    <th style={numCellStyle}>You</th>
                    <th style={numCellStyle}>{them ? them.gameName : 'Them'}</th>
                    <th style={numCellStyle}>Difference</th>
                    <th style={{ ...cellStyle, textAlign: 'center' }}>Verdict</th>
                  </tr>
                </thead>
                <tbody>
                  {groupedRows.map(([group, groupRows]) => (
                    <Fragment key={group}>
                      <tr>
                        <th
                          colSpan={5}
                          scope="colgroup"
                          style={{ ...cellStyle, paddingTop: '0.8rem', textAlign: 'left', color: 'var(--gold)' }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                            {GROUP_ICONS[group]}
                            {group}
                          </span>
                        </th>
                      </tr>
                      {groupRows.map((row) => {
                        const verdict = VERDICT_PILL[compareVerdict(row)];
                        return (
                          <tr key={row.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                            <td style={cellStyle} title={row.hint}>
                              {row.label}
                            </td>
                            <td className="tabular" style={numCellStyle}>
                              {formatMetric(row.mine.value, row.format)}
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}> n={row.mine.samples}</span>
                            </td>
                            <td className="tabular" style={numCellStyle}>
                              {formatMetric(row.theirs.value, row.format)}
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}> n={row.theirs.samples}</span>
                            </td>
                            <td className="tabular" style={numCellStyle}>
                              {formatMetricDelta(row.mine.value, row.theirs.value, row.format)}
                            </td>
                            <td style={{ ...cellStyle, textAlign: 'center' }}>
                              <span className={verdict.className}>{verdict.label}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', margin: 0 }}>
              n = games behind each number. With fewer than ~15 games per side, treat differences as a
              direction to look into, not a verdict. Objective rows are team results, so they reflect
              the whole team, not just one player.
            </p>
          </section>

          <section className="card stack-md">
            <h2 className="card-title">
              <Package size={18} color="var(--gold)" aria-hidden="true" />
              Item choices by slot
            </h2>
            <div className="grid-2">
              {myProfile.items.map((mySlot) => {
                const theirSlot = theirProfile.items.find((i) => i.slot === mySlot.slot);
                return (
                  <div key={mySlot.slot} className="info-block stack-sm">
                    <div className="info-block-label">{mySlot.label}</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', fontSize: '0.78rem' }}>
                      {[
                        { who: 'You', slot: mySlot },
                        { who: them?.gameName ?? 'Them', slot: theirSlot },
                      ].map(({ who, slot }) => (
                        <div key={who} className="stack-sm">
                          <span style={{ color: 'var(--text-muted)' }}>
                            {who} · avg {formatMetric(slot?.avgTimeSec.value ?? null, 'time')}
                          </span>
                          {slot && slot.topItems.length > 0 ? (
                            slot.topItems.map((item) => (
                              <span key={item.itemId} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                {item.iconUrl ? (
                                  <img className="item-icon" src={item.iconUrl} alt="" width={20} height={20} />
                                ) : null}
                                <span style={{ flex: 1 }}>{item.itemName}</span>
                                <span className="tabular" style={{ color: 'var(--text-muted)' }}>
                                  {formatMetric(item.share, 'pct')}
                                </span>
                              </span>
                            ))
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>—</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {wpaRows.length > 0 ? (
            <section className="card stack-md">
              <h2 className="card-title">Item Win Probability Added: you vs {themLabel}</h2>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                      <th style={cellStyle}>Slot</th>
                      <th style={cellStyle}>Item</th>
                      <th style={numCellStyle}>Your WPA (n)</th>
                      <th style={numCellStyle}>{them ? them.gameName : 'Their'} WPA (n)</th>
                      <th style={numCellStyle}>Your pre-buy WP</th>
                      <th style={numCellStyle}>Their pre-buy WP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wpaRows.map((row) => (
                      <tr key={row.key} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                        <td style={cellStyle}>{BREAKPOINT_LABELS[row.breakpoint]}</td>
                        <td style={cellStyle}>{row.itemName}</td>
                        {[row.mine, row.theirs].map((b, i) => (
                          <td
                            key={i}
                            className="tabular"
                            style={{
                              ...numCellStyle,
                              color: !b ? 'var(--text-muted)' : b.meanNextBreakpointWpa >= 0 ? 'var(--success)' : 'var(--danger)',
                            }}
                          >
                            {b ? `${formatSignedPct(b.meanNextBreakpointWpa, 1)} (${b.sampleSize})` : '—'}
                          </td>
                        ))}
                        {[row.mine, row.theirs].map((b, i) => (
                          <td key={`wp-${i}`} className="tabular" style={numCellStyle}>
                            {b ? formatMetric(b.meanPreBuyWp, 'pct') : '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', margin: 0 }}>
                WPA = change in estimated win probability from buying the item to the next item
                breakpoint, using the same model as the Build tab. Pre-buy WP shows whether the item
                is usually bought from ahead (&gt;50%) or behind.
              </p>
            </section>
          ) : null}
        </>
      ) : (
        <section className="card">
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.86rem' }}>
            {them
              ? `Press "Sync ${championLabel} games" to pull your and ${themLabel}'s recent ranked ${championLabel} games.`
              : 'Add a player above (for example Scanning#kai on NA), pick a champion, then sync.'}
          </p>
        </section>
      )}
    </div>
  );
}
