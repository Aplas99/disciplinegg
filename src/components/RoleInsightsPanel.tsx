import { AlertTriangle, Clock, Compass, Eye, Lightbulb } from 'lucide-react';
import { getClassTips, getRoleInsight } from '../data/roleInsights';
import type { LaneRole } from '../types/discipline';
import { formatGameTime } from '../utils/disciplineEngine';

interface RoleInsightsPanelProps {
  role: LaneRole;
  /** Data Dragon class tags (e.g. ["Mage", "Assassin"]) for class-specific tips. */
  tags?: string[];
  championName?: string;
}

export function RoleInsightsPanel({ role, tags = [], championName }: RoleInsightsPanelProps) {
  const insight = getRoleInsight(role);
  const classTips = getClassTips(tags);

  return (
    <div className="stack-md">
      <section className="card card-accent-gold stack-sm">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <Compass size={17} color="var(--gold)" aria-hidden="true" />
            {role} Role Insights
          </h3>
          <span className="pill pill-muted">High-elo fundamentals</span>
        </div>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{insight.tagline}</p>
        <p style={{ fontSize: '0.86rem' }}>{insight.identity}</p>
      </section>

      <div className="grid-2">
        {insight.phases.map((phase) => (
          <section key={phase.label} className="card stack-sm">
            <h3 className="card-title">
              <Lightbulb size={16} color="var(--teal)" aria-hidden="true" />
              {phase.label}
            </h3>
            <ul className="rule-list">
              {phase.tips.map((tip, i) => (
                <li key={i}>
                  <span style={{ color: 'var(--teal)', fontWeight: 700 }}>•</span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="grid-2">
        <section className="card card-accent-teal stack-sm">
          <h3 className="card-title">
            <Eye size={16} color="var(--teal)" aria-hidden="true" />
            Always Keep Aware Of
          </h3>
          <ul className="rule-list">
            {insight.awareness.map((item, i) => (
              <li key={i}>
                <span style={{ color: 'var(--teal)', fontWeight: 700 }}>•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card stack-sm" style={{ borderColor: 'var(--danger)' }}>
          <h3 className="card-title">
            <AlertTriangle size={16} color="var(--danger)" aria-hidden="true" />
            Common Mistakes
          </h3>
          <ul className="rule-list">
            {insight.commonMistakes.map((item, i) => (
              <li key={i}>
                <span style={{ color: 'var(--danger)', fontWeight: 700 }}>•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid-2">
        <section className="card stack-sm">
          <h3 className="card-title">
            <Clock size={16} color="var(--gold)" aria-hidden="true" />
            Key Timings
          </h3>
          <ul className="rule-list">
            {insight.timings.map((t) => (
              <li key={t.atSec}>
                <span className="pill pill-gold tabular">{formatGameTime(t.atSec)}</span>
                <span>{t.label}</span>
              </li>
            ))}
          </ul>
        </section>
        {classTips.length > 0 ? (
          <section className="card card-accent-purple stack-sm">
            <h3 className="card-title">
              <Lightbulb size={16} color="var(--gold)" aria-hidden="true" />
              {championName ? `${championName} Class Tips` : 'Class Tips'}
            </h3>
            {classTips.map((ct) => (
              <div key={ct.label} className="info-block">
                <div className="info-block-label">{ct.label}</div>
                <ul className="rule-list">
                  {ct.tips.map((tip, i) => (
                    <li key={i}>
                      <span style={{ color: 'var(--gold)', fontWeight: 700 }}>•</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : null}
      </div>
    </div>
  );
}
