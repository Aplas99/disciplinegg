import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Edit3,
  Flame,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Swords,
  Trash2,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { findChampionInCatalog, type DDragonCatalog } from '../services/ddragon';
import type {
  ChampionProfile,
  LaneRole,
  MatchupNote,
  MatchupSetup,
  MatchupThreatTier,
  RolePreferences,
} from '../types/discipline';
import { getDueMatchups } from '../utils/disciplineEngine';
import {
  emptyMatchupSetup,
  FALLBACK_RUNE_TREES,
  FALLBACK_SUMMONERS,
  formatMatchupSetup,
  setupForEditing,
  withCurrentValue,
} from '../utils/matchupSetup';
import { ModalDialog } from './ModalDialog';

interface MatchupsViewProps {
  champions: ChampionProfile[];
  matchups: MatchupNote[];
  rolePreferences: RolePreferences;
  catalog: DDragonCatalog | null;
  prefillNewMatchup?: { myChampionId: string; enemyChampionName: string } | null;
  onClearPrefill: () => void;
  onUpsertMatchup: (matchup: MatchupNote) => void;
  onDeleteMatchup: (id: string) => void;
  onReviewMatchup: (id: string, cleanRecall: boolean) => void;
  onLaunchMatchup: (myChampionId: string, enemyChampionName: string, matchupId?: string) => void;
}

const TIERS: MatchupThreatTier[] = ['Favored', 'Skill', 'Volatile', 'Respect'];

function createEmptyMatchup(
  defaultChampId: string,
  enemyName = '',
  enemyRole: LaneRole = 'Mid'
): MatchupNote {
  const now = new Date().toISOString();
  return {
    id: `m-${Date.now()}`,
    myChampionId: defaultChampId,
    enemyChampionName: enemyName,
    enemyRole,
    threatTier: 'Skill',
    confidence: 2,
    runeAndSummonerSetup: '',
    levels1to5Script: '',
    level6Comparison: '',
    firstItemComparison: '',
    keyPunishWindow: '',
    personalLessons: [],
    lastReviewedAt: now,
    nextReviewAt: now,
  };
}

export function MatchupsView({
  champions,
  matchups,
  rolePreferences,
  catalog,
  prefillNewMatchup,
  onClearPrefill,
  onUpsertMatchup,
  onDeleteMatchup,
  onReviewMatchup,
  onLaunchMatchup,
}: MatchupsViewProps) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | LaneRole>('All');
  const [champFilter, setChampFilter] = useState<string>('All');
  const [tierFilter, setTierFilter] = useState<'All' | MatchupThreatTier>('All');
  const [dueOnly, setDueOnly] = useState(false);
  const [quickChampId, setQuickChampId] = useState(champions[0]?.id ?? 'ahri');
  const [quickEnemy, setQuickEnemy] = useState('Zed');

  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<MatchupNote>(() =>
    createEmptyMatchup(champions[0]?.id ?? 'ahri', '', champions[0]?.role ?? rolePreferences.primary)
  );
  const [lessonsText, setLessonsText] = useState('');
  const [setupDraft, setSetupDraft] = useState<MatchupSetup>(emptyMatchupSetup);

  useEffect(() => {
    if (prefillNewMatchup) {
      const prefillChamp = champions.find((c) => c.id === prefillNewMatchup.myChampionId);
      setDraft(
        createEmptyMatchup(
          prefillNewMatchup.myChampionId,
          prefillNewMatchup.enemyChampionName,
          prefillChamp?.role ?? rolePreferences.primary
        )
      );
      setLessonsText('');
      setSetupDraft(emptyMatchupSetup());
      setModalOpen(true);
      onClearPrefill();
    }
  }, [prefillNewMatchup, onClearPrefill, champions, rolePreferences.primary]);

  const champMap = new Map(champions.map((c) => [c.id, c]));
  const dueMatchups = getDueMatchups(matchups);
  const dueIds = new Set(dueMatchups.map((m) => m.id));
  const allEnemyOptions = catalog
    ? catalog.champions.map((c) => c.name)
    : Array.from(new Set(matchups.map((m) => m.enemyChampionName))).sort((a, b) => a.localeCompare(b));
  const runeTrees = catalog?.runeTrees?.length
    ? catalog.runeTrees.map((t) => ({ name: t.name, keystones: t.keystones.map((k) => k.name) }))
    : FALLBACK_RUNE_TREES;
  const summonerOptions = catalog?.summonerSpells?.length
    ? catalog.summonerSpells.map((sp) => sp.name)
    : FALLBACK_SUMMONERS;
  const treeNames = runeTrees.map((t) => t.name);
  const keystoneOptions =
    runeTrees.find((t) => t.name === setupDraft.primaryTree)?.keystones ??
    runeTrees.flatMap((t) => t.keystones);

  const handleQuickLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = matchups.find(
      (m) =>
        m.myChampionId === quickChampId &&
        m.enemyChampionName.toLowerCase() === quickEnemy.trim().toLowerCase()
    );
    onLaunchMatchup(quickChampId, quickEnemy.trim() || 'Enemy Laner', matched?.id);
  };

  const filtered = matchups.filter((m) => {
    const myRole = champMap.get(m.myChampionId)?.role ?? m.enemyRole;
    if (roleFilter !== 'All' && myRole !== roleFilter) return false;
    if (champFilter !== 'All' && m.myChampionId !== champFilter) return false;
    if (tierFilter !== 'All' && m.threatTier !== tierFilter) return false;
    if (dueOnly && !dueIds.has(m.id)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const myName = champMap.get(m.myChampionId)?.name.toLowerCase() ?? '';
    return (
      myName.includes(q) ||
      m.enemyChampionName.toLowerCase().includes(q) ||
      m.level6Comparison.toLowerCase().includes(q) ||
      m.keyPunishWindow.toLowerCase().includes(q)
    );
  });

  const openCreate = () => {
    const defaultChamp =
      roleFilter === 'All'
        ? champions[0]
        : champions.find((c) => c.role === roleFilter) ?? champions[0];
    setDraft(
      createEmptyMatchup(
        defaultChamp?.id ?? 'ahri',
        '',
        defaultChamp?.role ?? (roleFilter === 'All' ? rolePreferences.primary : roleFilter)
      )
    );
    setLessonsText('');
    setSetupDraft(emptyMatchupSetup());
    setModalOpen(true);
  };

  const openEdit = (m: MatchupNote) => {
    setDraft(structuredClone(m));
    setLessonsText(m.personalLessons.join('\n'));
    setSetupDraft(setupForEditing(m));
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;

    const setup: MatchupSetup = { ...setupDraft, notes: setupDraft.notes.trim() };
    onUpsertMatchup({
      ...draft,
      enemyChampionName: draft.enemyChampionName.trim(),
      setup,
      runeAndSummonerSetup: formatMatchupSetup(setup),
      personalLessons: lessonsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setModalOpen(false);
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Matchup-Specific Notes Ledger</h1>
          <p className="page-subtitle">
            Head-to-head Level 6 comparisons, 1st-item fight windows, cooldown punish rules, and spaced-repetition drills.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} aria-hidden="true" /> New Matchup Sheet
        </button>
      </div>

      {/* Pre-Game Matchup Lock-In (moved from Command Center) */}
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
            <label htmlFor="matchup-quick-champ">My Champion</label>
            <select
              id="matchup-quick-champ"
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
            <label htmlFor="matchup-quick-enemy">Enemy Opponent</label>
            <input
              id="matchup-quick-enemy"
              className="input"
              list="matchup-known-enemies"
              value={quickEnemy}
              onChange={(e) => setQuickEnemy(e.target.value)}
              placeholder="Search any League champion..."
            />
            <datalist id="matchup-known-enemies">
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

      {/* Due Matchup Drills & Core Fundamental Pillars (moved from Command Center) */}
      <div className="grid-2">
        <section className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <BookOpen size={18} color="var(--gold)" aria-hidden="true" />
              Due Matchup Drills ({dueMatchups.length})
            </h2>
            <span className="pill pill-muted">Spaced Repetition</span>
          </div>

          {dueMatchups.length === 0 ? (
            <div className="info-block" style={{ textAlign: 'center', padding: '1.1rem' }}>
              <CheckCircle2 size={20} color="var(--success)" style={{ marginBottom: '0.3rem' }} aria-hidden="true" />
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>All matchup drills caught up!</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Spaced repetition will surface your next matchup review when due.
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
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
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
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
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

        <section className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <Flame size={18} color="var(--teal)" aria-hidden="true" />
              Core Matchup Fundamental Pillars
            </h2>
          </div>

          <div className="info-block">
            <div className="info-block-label" style={{ color: 'var(--gold)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Zap size={13} aria-hidden="true" /> Pillar 1 · Level 6 Power Spike (Wave 6 ~05:25)
            </div>
            <p style={{ fontSize: '0.82rem' }}>
              Solo laners hit Level 6 on the <strong>1st melee minion of Wave 6</strong>. Slow-push Wave 5 to hit 6 first — or concede prio immediately if behind in XP.
            </p>
          </div>

          <div className="info-block">
            <div className="info-block-label" style={{ color: 'var(--teal)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Flame size={13} aria-hidden="true" /> Pillar 2 · First Item Fight Window (~09:30–12:00)
            </div>
            <p style={{ fontSize: '0.82rem' }}>
              <strong>Never fight on unspent gold.</strong> Shove a cannon wave approaching 2,600–3,000g, recall for your 1st core item, and spend the next <strong>2:30</strong> forcing tempo.
            </p>
          </div>

          <div className="info-block">
            <div className="info-block-label" style={{ color: 'var(--purple)' }}>
              Pillar 3 &amp; 4 · Live Cooldowns + Match-V5 Audit Loop
            </div>
            <p style={{ fontSize: '0.82rem' }}>
              Check official Data Dragon Q/W/E/R cooldowns before Wave 1, then turn every Level 6 miss or unspent-gold death into a concrete matchup rule.
            </p>
          </div>
        </section>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: '300px' }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
            aria-hidden="true"
          />
          <input
            className="input"
            style={{ paddingLeft: '2.2rem' }}
            placeholder="Search enemy, punish window..."
            aria-label="Search matchup notes"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="segmented" role="group" aria-label="Filter matchups by role">
          {(['All', rolePreferences.primary, rolePreferences.secondary] as const).map((r) => (
            <button
              key={r}
              type="button"
              className={roleFilter === r ? 'active' : ''}
              onClick={() => setRoleFilter(r)}
            >
              {r}
            </button>
          ))}
        </div>

        <select
          className="select"
          style={{ width: 'auto' }}
          aria-label="Filter by my champion"
          value={champFilter}
          onChange={(e) => setChampFilter(e.target.value)}
        >
          <option value="All">All My Champions</option>
          {champions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.role})
            </option>
          ))}
        </select>

        <div className="segmented" role="group" aria-label="Filter by threat tier">
          {(['All', ...TIERS] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              className={tierFilter === tier ? 'active' : ''}
              onClick={() => setTierFilter(tier)}
            >
              {tier}
            </button>
          ))}
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} />
          <span>Due for Review ({dueIds.size})</span>
        </label>
      </div>

      {/* Matchup Cards */}
      <div className="grid-2">
        {filtered.map((m) => {
          const myChamp = champMap.get(m.myChampionId);
          const myDd = findChampionInCatalog(catalog, myChamp?.name);
          const enemyDd = findChampionInCatalog(catalog, m.enemyChampionName);
          const isDue = dueIds.has(m.id);

          return (
            <article
              key={m.id}
              className="card stack-sm"
              style={{ borderColor: isDue ? 'var(--border-strong)' : undefined }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.65rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    {myDd ? <img src={myDd.iconUrl} alt="" className="champ-avatar" /> : null}
                    <h2 style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                      {myChamp?.name ?? m.myChampionId} vs {m.enemyChampionName}
                    </h2>
                    {enemyDd ? <img src={enemyDd.iconUrl} alt="" className="champ-avatar" /> : null}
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
                    {isDue ? <span className="pill pill-purple">Drill Due</span> : null}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.3rem', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    <span>Confidence:</span>
                    <div className="pips">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span key={n} className={`pip ${n <= m.confidence ? 'filled-teal' : ''}`} />
                      ))}
                    </div>
                    <span>· Next review {new Date(m.nextReviewAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="action-row">
                  <button
                    type="button"
                    className="btn btn-teal btn-sm"
                    onClick={() => onLaunchMatchup(m.myChampionId, m.enemyChampionName, m.id)}
                  >
                    <Play size={12} aria-hidden="true" /> HUD
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => openEdit(m)} aria-label="Edit matchup">
                    <Edit3 size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => onDeleteMatchup(m.id)}
                    aria-label="Delete matchup"
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {m.runeAndSummonerSetup ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <strong>Setup:</strong> {m.runeAndSummonerSetup}
                </div>
              ) : null}

              <div className="info-block">
                <div className="info-block-label">Levels 1–5 Script</div>
                <p style={{ fontSize: '0.83rem' }}>{m.levels1to5Script}</p>
              </div>

              <div className="info-block" style={{ borderColor: 'var(--border-strong)' }}>
                <div className="info-block-label" style={{ color: 'var(--gold)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Zap size={12} aria-hidden="true" /> Level 6 Power Spike Comparison
                </div>
                <p style={{ fontSize: '0.84rem' }}>{m.level6Comparison}</p>
              </div>

              <div className="info-block" style={{ borderColor: 'color-mix(in srgb, var(--teal) 45%, transparent)' }}>
                <div className="info-block-label" style={{ color: 'var(--teal)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Flame size={12} aria-hidden="true" /> First Item Fight Window Comparison
                </div>
                <p style={{ fontSize: '0.84rem' }}>{m.firstItemComparison}</p>
              </div>

              <div className="info-block" style={{ borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)' }}>
                <div className="info-block-label" style={{ color: 'var(--danger)' }}>
                  Key Punish Cooldown Window
                </div>
                <p style={{ fontSize: '0.84rem', fontWeight: 600 }}>{m.keyPunishWindow}</p>
              </div>

              {m.personalLessons.length > 0 ? (
                <div className="info-block">
                  <div className="info-block-label">Logged Post-Game Lessons ({m.personalLessons.length})</div>
                  <ul className="rule-list">
                    {m.personalLessons.slice(0, 3).map((lesson, i) => (
                      <li key={i} style={{ fontSize: '0.82rem' }}>
                        <Sparkles size={13} color="var(--gold)" style={{ marginTop: '3px', flexShrink: 0 }} aria-hidden="true" />
                        <span>{lesson}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="action-row" style={{ justifyContent: 'flex-end', paddingTop: '0.2rem' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onReviewMatchup(m.id, false)}
                >
                  <RotateCcw size={13} aria-hidden="true" /> Needs Drill
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-teal"
                  onClick={() => onReviewMatchup(m.id, true)}
                >
                  <CheckCircle2 size={13} aria-hidden="true" /> Clean Recall
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          No matchup notes match your current filters. Click &ldquo;New Matchup Sheet&rdquo; to add one.
        </div>
      ) : null}

      {/* Add / Edit Matchup Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={matchups.some((m) => m.id === draft.id) ? 'Edit Matchup Note' : 'New Matchup Note'}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="matchup-note-form" className="btn btn-primary">
              Save Matchup Note
            </button>
          </>
        }
      >
        <form id="matchup-note-form" className="form-grid" onSubmit={handleSave}>
          <div className="field">
            <label htmlFor="m-my-champ">My Champion</label>
            <select
              id="m-my-champ"
              className="select"
              value={draft.myChampionId}
              onChange={(e) => {
                const nextId = e.target.value;
                const nextChamp = champions.find((c) => c.id === nextId);
                setDraft({
                  ...draft,
                  myChampionId: nextId,
                  enemyRole: nextChamp?.role ?? draft.enemyRole,
                });
              }}
            >
              {champions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="m-enemy">Enemy Champion</label>
            <select
              id="m-enemy"
              className="select"
              required
              value={draft.enemyChampionName}
              onChange={(e) => setDraft({ ...draft, enemyChampionName: e.target.value })}
              data-error="m-enemy-err"
            >
              <option value="">Select enemy champion…</option>
              {withCurrentValue(allEnemyOptions, draft.enemyChampionName).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <span id="m-enemy-err" className="error-msg">
              Error: Select the enemy champion.
            </span>
          </div>

          <div className="field">
            <label htmlFor="m-tier">Threat Tier</label>
            <select
              id="m-tier"
              className="select"
              value={draft.threatTier}
              onChange={(e) => setDraft({ ...draft, threatTier: e.target.value as MatchupThreatTier })}
            >
              {TIERS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="m-primary-tree">Primary Rune Tree</label>
            <select
              id="m-primary-tree"
              className="select"
              value={setupDraft.primaryTree}
              onChange={(e) => {
                const primaryTree = e.target.value;
                const treeKeystones = runeTrees.find((t) => t.name === primaryTree)?.keystones ?? [];
                setSetupDraft({
                  ...setupDraft,
                  primaryTree,
                  keystone: treeKeystones.includes(setupDraft.keystone) ? setupDraft.keystone : '',
                  secondaryTree: setupDraft.secondaryTree === primaryTree ? '' : setupDraft.secondaryTree,
                });
              }}
            >
              <option value="">Select tree…</option>
              {withCurrentValue(treeNames, setupDraft.primaryTree).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="m-keystone">Keystone</label>
            <select
              id="m-keystone"
              className="select"
              value={setupDraft.keystone}
              onChange={(e) => {
                const keystone = e.target.value;
                const owningTree = runeTrees.find((t) => t.keystones.includes(keystone))?.name;
                setSetupDraft({
                  ...setupDraft,
                  keystone,
                  primaryTree: owningTree ?? setupDraft.primaryTree,
                  secondaryTree:
                    owningTree && setupDraft.secondaryTree === owningTree ? '' : setupDraft.secondaryTree,
                });
              }}
            >
              <option value="">Select keystone…</option>
              {withCurrentValue(keystoneOptions, setupDraft.keystone).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="m-secondary-tree">Secondary Rune Tree</label>
            <select
              id="m-secondary-tree"
              className="select"
              value={setupDraft.secondaryTree}
              onChange={(e) => setSetupDraft({ ...setupDraft, secondaryTree: e.target.value })}
            >
              <option value="">Select tree…</option>
              {withCurrentValue(
                treeNames.filter((name) => name !== setupDraft.primaryTree),
                setupDraft.secondaryTree
              ).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="m-summoner-d">Summoner Spells</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {([0, 1] as const).map((slot) => {
                const other = setupDraft.summoners[slot === 0 ? 1 : 0];
                return (
                  <select
                    key={slot}
                    id={slot === 0 ? 'm-summoner-d' : 'm-summoner-f'}
                    className="select"
                    aria-label={`Summoner spell ${slot === 0 ? 'D' : 'F'}`}
                    value={setupDraft.summoners[slot]}
                    onChange={(e) => {
                      const summoners: [string, string] = [...setupDraft.summoners];
                      summoners[slot] = e.target.value;
                      setSetupDraft({ ...setupDraft, summoners });
                    }}
                  >
                    <option value="">{slot === 0 ? 'D spell…' : 'F spell…'}</option>
                    {withCurrentValue(
                      summonerOptions.filter((name) => name !== other),
                      setupDraft.summoners[slot]
                    ).map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                );
              })}
            </div>
          </div>

          <div className="field full">
            <label htmlFor="m-setup-notes">Setup Notes (optional)</label>
            <input
              id="m-setup-notes"
              className="input"
              placeholder="e.g. Bone Plating secondary, swap Ignite → Barrier vs. dive comps"
              value={setupDraft.notes}
              onChange={(e) => setSetupDraft({ ...setupDraft, notes: e.target.value })}
            />
          </div>

          <div className="field full">
            <label htmlFor="m-l15">Levels 1–5 Lane Script</label>
            <textarea
              id="m-l15"
              className="textarea"
              required
              value={draft.levels1to5Script}
              onChange={(e) => setDraft({ ...draft, levels1to5Script: e.target.value })}
              data-error="m-l15-err"
            />
            <span id="m-l15-err" className="error-msg">
              Error: Add your Levels 1–5 wave and spacing script.
            </span>
          </div>

          <div className="field full">
            <label htmlFor="m-l6">Level 6 Power Spike Comparison</label>
            <textarea
              id="m-l6"
              className="textarea"
              required
              value={draft.level6Comparison}
              onChange={(e) => setDraft({ ...draft, level6Comparison: e.target.value })}
              data-error="m-l6-err"
            />
            <span id="m-l6-err" className="error-msg">
              Error: Specify who wins Level 6 and the exact survival/kill rule.
            </span>
          </div>

          <div className="field full">
            <label htmlFor="m-item">First Item Fight Window Comparison</label>
            <textarea
              id="m-item"
              className="textarea"
              required
              value={draft.firstItemComparison}
              onChange={(e) => setDraft({ ...draft, firstItemComparison: e.target.value })}
              data-error="m-item-err"
            />
            <span id="m-item-err" className="error-msg">
              Error: Describe the 1-item spike comparison and fight window.
            </span>
          </div>

          <div className="field full">
            <label htmlFor="m-punish">Key Enemy Cooldown Punish Window</label>
            <input
              id="m-punish"
              className="input"
              required
              placeholder="e.g. Enemy E is 16s CD — punish aggressively immediately after it whiffs."
              value={draft.keyPunishWindow}
              onChange={(e) => setDraft({ ...draft, keyPunishWindow: e.target.value })}
              data-error="m-punish-err"
            />
            <span id="m-punish-err" className="error-msg">
              Error: Identify at least one key enemy cooldown to punish.
            </span>
          </div>

          <div className="field full">
            <label htmlFor="m-lessons">Personal Lessons (one per line)</label>
            <textarea
              id="m-lessons"
              className="textarea"
              value={lessonsText}
              onChange={(e) => setLessonsText(e.target.value)}
            />
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
