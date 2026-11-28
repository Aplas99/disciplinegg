import { Edit3, Flame, Plus, Search, Shield, Trash2, Zap } from 'lucide-react';
import { useState } from 'react';
import { findChampionInCatalog, findItemInCatalog, type DDragonCatalog } from '../services/ddragon';
import type { ChampionProfile, LaneRole, SpikeArchetype } from '../types/discipline';
import { formatGameTime } from '../utils/disciplineEngine';
import { EnemySpellStrip } from './EnemySpellStrip';
import { ModalDialog } from './ModalDialog';

interface ChampionsViewProps {
  champions: ChampionProfile[];
  catalog: DDragonCatalog | null;
  onUpsertChampion: (champion: ChampionProfile) => void;
  onDeleteChampion: (id: string) => void;
  onLaunchChampion: (championId: string) => void;
}

const ROLES: LaneRole[] = ['Mid', 'Top', 'Jungle', 'ADC', 'Support'];
const SPIKE_ARCHETYPES: SpikeArchetype[] = [
  'Kill Threat',
  'Roam Unlock',
  'Skirmish Turn',
  'Safe Neutralize',
  'Teamfight Control',
];

function createEmptyChampion(): ChampionProfile {
  return {
    id: `champ-${Date.now()}`,
    name: '',
    title: '',
    role: 'Mid',
    archetype: 'Control Mage',
    accentColor: '#0ac8b9',
    masteryLevel: 3,
    winCondition: '',
    levels1to5Plan: '',
    keyCooldowns: [],
    level6Spike: {
      archetype: 'Kill Threat',
      powerRating: 4,
      typicalTimingSec: 325,
      waveCondition: 'Hit Level 6 on 1st melee minion of Wave 6 (~5:25).',
      lethalThreshold: '',
      executionCombo: '',
      respectRule: '',
    },
    firstItemWindow: {
      itemName: '',
      goldCost: 2800,
      componentSpike: 'Lost Chapter (1200g)',
      targetTimingSec: 630,
      windowDurationSec: 150,
      fightCondition: '',
      objectivePriority: '',
      resetDisciplineRule: '',
    },
    disciplineRules: [],
    updatedAt: new Date().toISOString(),
  };
}

export function ChampionsView({
  champions,
  catalog,
  onUpsertChampion,
  onDeleteChampion,
  onLaunchChampion,
}: ChampionsViewProps) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | LaneRole>('All');
  const [selectedId, setSelectedId] = useState<string>(champions[0]?.id ?? '');
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<ChampionProfile>(() => createEmptyChampion());
  const [cooldownsText, setCooldownsText] = useState('');
  const [rulesText, setRulesText] = useState('');

  const filtered = champions.filter((c) => {
    const matchesRole = roleFilter === 'All' || c.role === roleFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.archetype.toLowerCase().includes(q) ||
      c.firstItemWindow.itemName.toLowerCase().includes(q);
    return matchesRole && matchesQuery;
  });

  const selected = filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? champions[0];

  const openCreateModal = () => {
    const fresh = createEmptyChampion();
    setDraft(fresh);
    setCooldownsText('');
    setRulesText('');
    setModalOpen(true);
  };

  const openEditModal = (champ: ChampionProfile) => {
    setDraft(structuredClone(champ));
    setCooldownsText(champ.keyCooldowns.join('\n'));
    setRulesText(champ.disciplineRules.join('\n'));
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;

    const saved: ChampionProfile = {
      ...draft,
      name: draft.name.trim(),
      title: draft.title.trim() || `${draft.role} Specialist`,
      keyCooldowns: cooldownsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      disciplineRules: rulesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      updatedAt: new Date().toISOString(),
    };
    onUpsertChampion(saved);
    setSelectedId(saved.id);
    setModalOpen(false);
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Champion Profiles Vault</h1>
          <p className="page-subtitle">
            Structured identity, Level 6 power spikes, and 1st-item fight windows for your champion pool.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={16} aria-hidden="true" /> Add Champion Profile
        </button>
      </div>

      {/* Filter bar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '360px' }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
            aria-hidden="true"
          />
          <input
            className="input"
            style={{ paddingLeft: '2.2rem' }}
            placeholder="Search champion, archetype, 1st item..."
            aria-label="Search champion profiles"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="segmented" role="group" aria-label="Filter by role">
          {(['All', ...ROLES] as const).map((r) => (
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
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(250px, 320px) minmax(0, 1fr)', gap: '1.15rem', alignItems: 'start' }}>
        {/* Roster List */}
        <div className="stack-sm">
          {filtered.map((c) => {
            const isSelected = selected?.id === c.id;
            const dd = findChampionInCatalog(catalog, c.name);
            return (
              <button
                key={c.id}
                type="button"
                className="card"
                onClick={() => setSelectedId(c.id)}
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  padding: '0.9rem',
                  borderColor: isSelected ? 'var(--gold)' : undefined,
                  background: isSelected ? 'var(--gold-soft)' : undefined,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                    {dd ? (
                      <img src={dd.iconUrl} alt={c.name} className="champ-avatar" />
                    ) : (
                      <span
                        style={{
                          width: '10px',
                          height: '10px',
                          borderRadius: '50%',
                          background: c.accentColor,
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <strong style={{ fontSize: '0.98rem' }}>{c.name}</strong>
                  </div>
                  <span className="pill pill-muted">{c.role}</span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  {c.archetype} · 1st: {c.firstItemWindow.itemName} ({c.firstItemWindow.goldCost}g)
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.55rem' }}>
                  <span className="pill pill-gold">{c.level6Spike.archetype}</span>
                  <div className="pips" title={`Level 6 Spike Power ${c.level6Spike.powerRating}/5`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span
                        key={n}
                        className={`pip ${n <= c.level6Spike.powerRating ? 'filled-gold' : ''}`}
                      />
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
          {filtered.length === 0 ? (
            <div className="card" style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              No champions match your filter.
            </div>
          ) : null}
        </div>

        {/* Detailed Inspector */}
        {selected ? (
          <div className="stack-md">
            <div className="card card-accent-gold">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  {(() => {
                    const dd = findChampionInCatalog(catalog, selected.name);
                    return dd ? <img src={dd.iconUrl} alt={selected.name} className="champ-avatar-lg" /> : null;
                  })()}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                      <h2 style={{ fontSize: '1.45rem', fontWeight: 800 }}>{selected.name}</h2>
                      <span className="pill pill-gold">{selected.role}</span>
                      <span className="pill pill-muted">{selected.archetype}</span>
                    </div>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: '0.2rem' }}>
                      {selected.title}
                    </p>
                  </div>
                </div>
                <div className="action-row">
                  <button
                    type="button"
                    className="btn btn-teal btn-sm"
                    onClick={() => onLaunchChampion(selected.id)}
                  >
                    Load in Live HUD
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => openEditModal(selected)}
                  >
                    <Edit3 size={14} aria-hidden="true" /> Edit
                  </button>
                  {champions.length > 1 ? (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onDeleteChampion(selected.id)}
                      aria-label={`Delete ${selected.name}`}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="grid-2" style={{ marginTop: '1rem' }}>
                <div className="info-block">
                  <div className="info-block-label">Win Condition</div>
                  <p style={{ fontSize: '0.86rem' }}>{selected.winCondition}</p>
                </div>
                <div className="info-block">
                  <div className="info-block-label">Levels 1–5 Wave Blueprint</div>
                  <p style={{ fontSize: '0.86rem' }}>{selected.levels1to5Plan}</p>
                </div>
              </div>
            </div>

            <EnemySpellStrip
              catalog={catalog}
              championName={selected.name}
              label={`${selected.name} Official Q/W/E/R Cooldowns (Riot Data Dragon)`}
            />

            <div className="grid-2">
              {/* Level 6 Power Spike Structure */}
              <section className="card card-accent-purple stack-sm">
                <div className="card-header" style={{ marginBottom: 0 }}>
                  <h3 className="card-title">
                    <Zap size={17} color="var(--gold)" aria-hidden="true" />
                    Level 6 Power Spike
                  </h3>
                  <span className="pill pill-gold tabular">
                    ~{formatGameTime(selected.level6Spike.typicalTimingSec)} · {selected.level6Spike.powerRating}/5
                  </span>
                </div>
                <div className="info-block">
                  <div className="info-block-label">Wave Condition</div>
                  <p style={{ fontSize: '0.84rem' }}>{selected.level6Spike.waveCondition}</p>
                </div>
                <div className="info-block">
                  <div className="info-block-label">Lethal Threshold</div>
                  <p style={{ fontSize: '0.84rem' }}>{selected.level6Spike.lethalThreshold}</p>
                </div>
                <div className="info-block">
                  <div className="info-block-label">Combo Sequence</div>
                  <p style={{ fontSize: '0.84rem' }}>{selected.level6Spike.executionCombo}</p>
                </div>
                <div className="info-block" style={{ borderColor: 'var(--danger)' }}>
                  <div className="info-block-label" style={{ color: 'var(--danger)' }}>
                    Respect Rule
                  </div>
                  <p style={{ fontSize: '0.84rem' }}>{selected.level6Spike.respectRule}</p>
                </div>
              </section>

              {/* First Item Bought Fight Window Structure */}
              <section className="card card-accent-teal stack-sm">
                <div className="card-header" style={{ marginBottom: 0 }}>
                  <h3 className="card-title">
                    {(() => {
                      const item = findItemInCatalog(catalog, selected.firstItemWindow.itemName);
                      return item ? (
                        <img src={item.iconUrl} alt={item.name} className="item-icon" />
                      ) : (
                        <Flame size={17} color="var(--teal)" aria-hidden="true" />
                      );
                    })()}
                    First Item Fight Window
                  </h3>
                  <span className="pill pill-teal tabular">
                    {selected.firstItemWindow.itemName} · {findItemInCatalog(catalog, selected.firstItemWindow.itemName)?.goldTotal || selected.firstItemWindow.goldCost}g
                  </span>
                </div>
                <div className="info-block">
                  <div className="info-block-label">Component Spike</div>
                  <p style={{ fontSize: '0.84rem' }}>{selected.firstItemWindow.componentSpike}</p>
                </div>
                <div className="info-block">
                  <div className="info-block-label">
                    Prime Fight Window ({formatGameTime(selected.firstItemWindow.windowDurationSec)} after buy)
                  </div>
                  <p style={{ fontSize: '0.84rem' }}>{selected.firstItemWindow.fightCondition}</p>
                </div>
                <div className="info-block">
                  <div className="info-block-label">Objective Priority</div>
                  <p style={{ fontSize: '0.84rem' }}>{selected.firstItemWindow.objectivePriority}</p>
                </div>
                <div className="info-block" style={{ borderColor: 'var(--border-strong)' }}>
                  <div className="info-block-label" style={{ color: 'var(--gold)' }}>
                    Reset & Recall Discipline
                  </div>
                  <p style={{ fontSize: '0.84rem' }}>{selected.firstItemWindow.resetDisciplineRule}</p>
                </div>
              </section>
            </div>

            <div className="grid-2">
              <div className="card stack-sm">
                <h3 className="card-title">
                  <Shield size={16} color="var(--gold)" aria-hidden="true" />
                  Personal Discipline Rules
                </h3>
                <ul className="rule-list">
                  {selected.disciplineRules.map((rule, i) => (
                    <li key={i}>
                      <span style={{ color: 'var(--gold)', fontWeight: 700 }}>•</span>
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="card stack-sm">
                <h3 className="card-title">Key Self Cooldowns</h3>
                <ul className="rule-list">
                  {selected.keyCooldowns.map((cd, i) => (
                    <li key={i}>
                      <span style={{ color: 'var(--teal)', fontWeight: 700 }}>•</span>
                      <span>{cd}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Add / Edit Champion Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={champions.some((c) => c.id === draft.id) ? `Edit ${draft.name}` : 'New Champion Profile'}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="champion-profile-form" className="btn btn-primary">
              Save Champion Profile
            </button>
          </>
        }
      >
        <form id="champion-profile-form" className="form-grid" onSubmit={handleSave}>
          <div className="field">
            <label htmlFor="champ-name">Champion Name</label>
            <input
              id="champ-name"
              className="input"
              required
              minLength={2}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              data-error="champ-name-err"
            />
            <span id="champ-name-err" className="error-msg">
              Error: Enter a champion name (at least 2 characters).
            </span>
          </div>

          <div className="field">
            <label htmlFor="champ-role">Role</label>
            <select
              id="champ-role"
              className="select"
              value={draft.role}
              onChange={(e) => setDraft({ ...draft, role: e.target.value as LaneRole })}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="champ-archetype">Archetype</label>
            <input
              id="champ-archetype"
              className="input"
              required
              value={draft.archetype}
              onChange={(e) => setDraft({ ...draft, archetype: e.target.value })}
              data-error="champ-arch-err"
            />
            <span id="champ-arch-err" className="error-msg">
              Error: Specify archetype (e.g. Control Mage, Assassin).
            </span>
          </div>

          <div className="field">
            <label htmlFor="champ-l6-type">Level 6 Spike Type</label>
            <select
              id="champ-l6-type"
              className="select"
              value={draft.level6Spike.archetype}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  level6Spike: { ...draft.level6Spike, archetype: e.target.value as SpikeArchetype },
                })
              }
            >
              {SPIKE_ARCHETYPES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div className="field full">
            <label htmlFor="champ-wincon">Win Condition</label>
            <textarea
              id="champ-wincon"
              className="textarea"
              required
              value={draft.winCondition}
              onChange={(e) => setDraft({ ...draft, winCondition: e.target.value })}
              data-error="champ-wincon-err"
            />
            <span id="champ-wincon-err" className="error-msg">
              Error: Describe how this champion wins the game.
            </span>
          </div>

          <div className="field full">
            <label htmlFor="champ-l15">Levels 1–5 Wave Plan</label>
            <textarea
              id="champ-l15"
              className="textarea"
              value={draft.levels1to5Plan}
              onChange={(e) => setDraft({ ...draft, levels1to5Plan: e.target.value })}
            />
          </div>

          <div className="field full">
            <label htmlFor="champ-l6-wave">Level 6 Wave Setup & Lethal Threshold</label>
            <textarea
              id="champ-l6-wave"
              className="textarea"
              required
              value={draft.level6Spike.waveCondition}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  level6Spike: { ...draft.level6Spike, waveCondition: e.target.value },
                })
              }
              data-error="champ-l6-wave-err"
            />
            <span id="champ-l6-wave-err" className="error-msg">
              Error: Add the Level 6 wave setup rule.
            </span>
          </div>

          <div className="field">
            <label htmlFor="champ-l6-lethal">Lethal Threshold</label>
            <input
              id="champ-l6-lethal"
              className="input"
              value={draft.level6Spike.lethalThreshold}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  level6Spike: { ...draft.level6Spike, lethalThreshold: e.target.value },
                })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="champ-l6-combo">Level 6 Execution Combo</label>
            <input
              id="champ-l6-combo"
              className="input"
              value={draft.level6Spike.executionCombo}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  level6Spike: { ...draft.level6Spike, executionCombo: e.target.value },
                })
              }
            />
          </div>

          <div className="field full">
            <label htmlFor="champ-l6-respect">Level 6 Respect / Guardrail Rule</label>
            <input
              id="champ-l6-respect"
              className="input"
              value={draft.level6Spike.respectRule}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  level6Spike: { ...draft.level6Spike, respectRule: e.target.value },
                })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="champ-item-name">First Core Item</label>
            <input
              id="champ-item-name"
              className="input"
              required
              value={draft.firstItemWindow.itemName}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  firstItemWindow: { ...draft.firstItemWindow, itemName: e.target.value },
                })
              }
              data-error="champ-item-err"
            />
            <span id="champ-item-err" className="error-msg">
              Error: Enter the first core item name.
            </span>
          </div>

          <div className="field">
            <label htmlFor="champ-item-gold">Item Gold Cost</label>
            <input
              id="champ-item-gold"
              type="number"
              min={2000}
              max={4000}
              step={50}
              className="input"
              value={draft.firstItemWindow.goldCost}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  firstItemWindow: { ...draft.firstItemWindow, goldCost: Number(e.target.value) || 2800 },
                })
              }
            />
          </div>

          <div className="field full">
            <label htmlFor="champ-item-fight">First Item Fight Window Plan</label>
            <textarea
              id="champ-item-fight"
              className="textarea"
              required
              value={draft.firstItemWindow.fightCondition}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  firstItemWindow: { ...draft.firstItemWindow, fightCondition: e.target.value },
                })
              }
              data-error="champ-item-fight-err"
            />
            <span id="champ-item-fight-err" className="error-msg">
              Error: Define what fight/tempo window opens once 1st item is bought.
            </span>
          </div>

          <div className="field full">
            <label htmlFor="champ-item-reset">Reset & Recall Discipline Rule</label>
            <input
              id="champ-item-reset"
              className="input"
              value={draft.firstItemWindow.resetDisciplineRule}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  firstItemWindow: { ...draft.firstItemWindow, resetDisciplineRule: e.target.value },
                })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="champ-cds">Key Cooldowns (one per line)</label>
            <textarea
              id="champ-cds"
              className="textarea"
              value={cooldownsText}
              onChange={(e) => setCooldownsText(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="champ-rules">Discipline Rules (one per line)</label>
            <textarea
              id="champ-rules"
              className="textarea"
              value={rulesText}
              onChange={(e) => setRulesText(e.target.value)}
            />
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
