import { describe, expect, it } from 'vitest';
import { formatMatchupSetup, setupForEditing } from './matchupSetup';

describe('matchup setup helpers', () => {
  it('composes runes, summoners, and notes into one display string', () => {
    expect(
      formatMatchupSetup({
        primaryTree: 'Domination',
        keystone: 'Electrocute',
        secondaryTree: 'Resolve',
        summoners: ['Flash', 'Ignite'],
        notes: ' Bone Plating ',
      })
    ).toBe('Electrocute (Domination) / Resolve secondary + Flash / Ignite — Bone Plating');
  });

  it('handles partial selections', () => {
    expect(
      formatMatchupSetup({ primaryTree: '', keystone: '', secondaryTree: '', summoners: ['Flash', ''], notes: '' })
    ).toBe('Flash');
  });

  it('moves legacy free-text setup into notes when editing', () => {
    const setup = setupForEditing({ runeAndSummonerSetup: 'Phase Rush + Barrier' });
    expect(setup.notes).toBe('Phase Rush + Barrier');
    expect(setup.keystone).toBe('');
  });
});
