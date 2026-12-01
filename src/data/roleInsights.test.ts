import { describe, expect, it } from 'vitest';
import { ALL_LANE_ROLES } from '../utils/disciplineEngine';
import { CHAMPION_ROLES, getChampionRoles, getClassTips, ROLE_INSIGHTS } from './roleInsights';

describe('roleInsights', () => {
  it('has complete insights for every role', () => {
    for (const role of ALL_LANE_ROLES) {
      const insight = ROLE_INSIGHTS[role];
      expect(insight.role).toBe(role);
      expect(insight.phases.length).toBeGreaterThan(0);
      expect(insight.phases.every((p) => p.tips.length > 0)).toBe(true);
      expect(insight.awareness.length).toBeGreaterThan(0);
      expect(insight.hudReminders.length).toBeGreaterThan(0);
    }
  });

  it('maps known champions and infers roles for unknown ones from tags', () => {
    expect(getChampionRoles('LeeSin')).toEqual(['Jungle']);
    expect(getChampionRoles('BrandNewChamp', ['Marksman'])).toEqual(['ADC']);
    expect(getChampionRoles('BrandNewChamp', ['Tank', 'Support'])).toEqual(['Top']);
    expect(getChampionRoles('BrandNewChamp', [])).toEqual(['Mid']);
  });

  it('only uses valid roles in the champion map', () => {
    for (const roles of Object.values(CHAMPION_ROLES)) {
      expect(roles.length).toBeGreaterThan(0);
      expect(roles.every((r) => ALL_LANE_ROLES.includes(r))).toBe(true);
    }
  });

  it('returns class tips for known Data Dragon tags only', () => {
    expect(getClassTips(['Mage', 'Unknown']).map((t) => t.label)).toEqual(['Mage']);
  });
});
