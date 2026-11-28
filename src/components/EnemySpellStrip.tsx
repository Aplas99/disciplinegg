import { ShieldAlert } from 'lucide-react';
import { useChampionDetail } from '../hooks/useDDragon';
import type { DDragonCatalog } from '../services/ddragon';

interface EnemySpellStripProps {
  catalog: DDragonCatalog | null;
  championName: string;
  label?: string;
}

export function EnemySpellStrip({ catalog, championName, label }: EnemySpellStripProps) {
  const { summary, detail, loading } = useChampionDetail(catalog, championName);

  if (!summary && !loading) {
    return null;
  }

  return (
    <div className="info-block stack-sm">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
        <div className="info-block-label" style={{ marginBottom: 0, display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--teal)' }}>
          <ShieldAlert size={13} aria-hidden="true" />
          {label ?? `${summary?.name ?? championName} Official Cooldowns`}
        </div>
        {catalog ? (
          <span className="pill pill-muted tabular">Patch {catalog.version}</span>
        ) : null}
      </div>

      {loading && !detail ? (
        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Loading official Riot Data Dragon cooldowns...
        </div>
      ) : detail ? (
        <div className="spell-grid">
          {detail.spells.map((spell) => (
            <div key={spell.id} className="spell-card" title={spell.description}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <img
                  src={spell.iconUrl}
                  alt={`${detail.name} ${spell.slot}: ${spell.name}`}
                  className="spell-icon"
                  loading="lazy"
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.78rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <span style={{ color: spell.slot === 'R' ? 'var(--gold)' : 'var(--teal)' }}>{spell.slot}</span> · {spell.name}
                  </div>
                  <div className="tabular" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    CD: <strong style={{ color: 'var(--text)' }}>{spell.cooldownBurn}s</strong>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
