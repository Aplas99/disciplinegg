import type { MatchupNote, MatchupSetup } from '../types/discipline';

export function emptyMatchupSetup(): MatchupSetup {
  return { primaryTree: '', keystone: '', secondaryTree: '', summoners: ['', ''], notes: '' };
}

/** Structured setup for editing; legacy notes without one keep their text in `notes`. */
export function setupForEditing(matchup: Pick<MatchupNote, 'setup' | 'runeAndSummonerSetup'>): MatchupSetup {
  if (matchup.setup) return { ...matchup.setup, summoners: [...matchup.setup.summoners] };
  return { ...emptyMatchupSetup(), notes: matchup.runeAndSummonerSetup ?? '' };
}

/** e.g. "Electrocute (Domination) / Resolve secondary + Flash / Ignite — Bone Plating". */
export function formatMatchupSetup(setup: MatchupSetup): string {
  const runeParts: string[] = [];
  if (setup.keystone) {
    runeParts.push(setup.primaryTree ? `${setup.keystone} (${setup.primaryTree})` : setup.keystone);
  } else if (setup.primaryTree) {
    runeParts.push(setup.primaryTree);
  }
  if (setup.secondaryTree) runeParts.push(`${setup.secondaryTree} secondary`);

  const summoners = setup.summoners.filter(Boolean).join(' / ');
  const core = [runeParts.join(' / '), summoners].filter(Boolean).join(' + ');
  const notes = setup.notes.trim();
  if (core && notes) return `${core} — ${notes}`;
  return core || notes;
}

/** Offline fallback when Data Dragon is unreachable; live catalog data always wins. */
export const FALLBACK_RUNE_TREES: Array<{ name: string; keystones: string[] }> = [
  { name: 'Precision', keystones: ['Press the Attack', 'Lethal Tempo', 'Fleet Footwork', 'Conqueror'] },
  { name: 'Domination', keystones: ['Electrocute', 'Dark Harvest', 'Hail of Blades'] },
  { name: 'Sorcery', keystones: ['Summon Aery', 'Arcane Comet', 'Phase Rush'] },
  { name: 'Resolve', keystones: ['Grasp of the Undying', 'Aftershock', 'Guardian'] },
  { name: 'Inspiration', keystones: ['Glacial Augment', 'Unsealed Spellbook', 'First Strike'] },
];

export const FALLBACK_SUMMONERS = [
  'Barrier',
  'Cleanse',
  'Exhaust',
  'Flash',
  'Ghost',
  'Heal',
  'Ignite',
  'Smite',
  'Teleport',
];

/** Keeps a saved value selectable even if it is no longer in the current patch's list. */
export function withCurrentValue(options: string[], current: string): string[] {
  return current && !options.includes(current) ? [current, ...options] : options;
}
