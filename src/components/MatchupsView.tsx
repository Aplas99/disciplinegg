import {
  CheckCircle2,
  Edit3,
  Flame,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { findChampionInCatalog, type DDragonCatalog } from '../services/ddragon';
import type { ChampionProfile, MatchupNote, MatchupThreatTier } from '../types/discipline';
import { getDueMatchups } from '../utils/disciplineEngine';
import { ModalDialog } from './ModalDialog';

interface MatchupsViewProps {
  champions: ChampionProfile[];
  matchups: MatchupNote[];
  catalog: DDragonCatalog | null;
  prefillNewMatchup?: { myChampionId: string; enemyChampionName: string } | null;
  onClearPrefill: () => void;
  onUpsertMatchup: (matchup: MatchupNote) => void;
  onDeleteMatchup: (id: string) => void;
  onReviewMatchup: (id: string, cleanRecall: boolean) => void;
  onLaunchMatchup: (myChampionId: string, enemyChampionName: string, matchupId: string) => void;
}

const TIERS: MatchupThreatTier[] = ['Favored', 'Skill', 'Volatile', 'Respect'];

function createEmptyMatchup(defaultChampId: string, enemyName = ''): MatchupNote {
  const now = new Date().toISOString();
  return {
    id: `m-${Date.now()}`,
    myChampionId: defaultChampId,
    enemyChampionName: enemyName,
    enemyRole: 'Mid',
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
  catalog,
  prefillNewMatchup,
  onClearPrefill,
  onUpsertMatchup,
  onDeleteMatchup,
  onReviewMatchup,
  onLaunchMatchup,
}: MatchupsViewProps) {
  const [search, setSearch] = useState('');
  const [champFilter, setChampFilter] = useState<string>('All');
  const [tierFilter, setTierFilter] = useState<'All' | MatchupThreatTier>('All');
  const [dueOnly, setDueOnly] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<MatchupNote>(() =>
    createEmptyMatchup(champions[0]?.id ?? 'ahri')
  );
  const [lessonsText, setLessonsText] = useState('');

  useEffect(() => {
    if (prefillNewMatchup) {
      setDraft(createEmptyMatchup(prefillNewMatchup.myChampionId, prefillNewMatchup.enemyChampionName));
      setLessonsText('');
      setModalOpen(true);
      onClearPrefill();
    }
  }, [prefillNewMatchup, onClearPrefill]);

  const champMap = new Map(champions.map((c) => [c.id, c]));
  const dueIds = new Set(getDueMatchups(matchups).map((m) => m.id));

  const filtered = matchups.filter((m) => {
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
    setDraft(createEmptyMatchup(champions[0]?.id ?? 'ahri'));
    setLessonsText('');
    setModalOpen(true);
  };

  const openEdit = (m: MatchupNote) => {
    setDraft(structuredClone(m));
    setLessonsText(m.personalLessons.join('\n'));
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;

    onUpsertMatchup({
      ...draft,
      enemyChampionName: draft.enemyChampionName.trim(),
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
              {c.name}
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
              onChange={(e) => setDraft({ ...draft, myChampionId: e.target.value })}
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
            <input
              id="m-enemy"
              className="input"
              required
              minLength={2}
              placeholder="e.g. Yasuo, LeBlanc, Akali..."
              value={draft.enemyChampionName}
              onChange={(e) => setDraft({ ...draft, enemyChampionName: e.target.value })}
              data-error="m-enemy-err"
            />
            <span id="m-enemy-err" className="error-msg">
              Error: Enter the enemy champion name.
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
            <label htmlFor="m-setup">Runes & Summoner Setup</label>
            <input
              id="m-setup"
              className="input"
              placeholder="e.g. Phase Rush + Bone Plating + Barrier"
              value={draft.runeAndSummonerSetup}
              onChange={(e) => setDraft({ ...draft, runeAndSummonerSetup: e.target.value })}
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
