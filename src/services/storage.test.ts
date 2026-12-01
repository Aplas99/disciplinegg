import { describe, expect, it } from 'vitest';
import {
  INITIAL_DISCIPLINE_STATE,
  SEED_CHAMPIONS,
  SEED_MATCHUPS,
} from '../data/midPoolSeed';
import { mergeNewSeedEntities } from './storage';

describe('Akali seed profile and storage sync', () => {
  it('includes Pobelter guide Akali profile and matchups in seed data', () => {
    const akali = SEED_CHAMPIONS.find((c) => c.id === 'akali');
    expect(akali).toBeDefined();
    expect(akali?.name).toBe('Akali');
    expect(akali?.title).toBe('The Rogue Assassin');
    expect(akali?.role).toBe('Mid');
    expect(akali?.firstItemWindow.itemName).toBe('Hextech Gunblade');
    expect(akali?.firstItemWindow.goldCost).toBe(3000);
    expect(akali?.level6Spike.archetype).toBe('Kill Threat');

    const akaliMatchups = SEED_MATCHUPS.filter((m) => m.myChampionId === 'akali');
    expect(akaliMatchups.map((m) => m.enemyChampionName)).toEqual(['Orianna', 'Syndra']);
  });

  it('merges newly added Akali seed profile into existing v1 saved state without resurrecting deleted legacy champs', () => {
    const legacyState = {
      ...INITIAL_DISCIPLINE_STATE,
      champions: SEED_CHAMPIONS.filter((c) => c.id !== 'akali' && c.id !== 'zed'),
      matchups: SEED_MATCHUPS.filter((m) => m.myChampionId !== 'akali'),
    };

    const syncedV1 = {
      championIds: ['ahri', 'orianna', 'syndra', 'sylas', 'zed', 'viktor'],
      matchupIds: [
        'ahri-vs-zed',
        'ahri-vs-sylas',
        'orianna-vs-syndra',
        'syndra-vs-zed',
        'sylas-vs-ahri',
        'viktor-vs-orianna',
      ],
    };

    const firstMerge = mergeNewSeedEntities(legacyState, syncedV1);
    expect(firstMerge.changed).toBe(true);
    expect(firstMerge.state.champions.some((c) => c.id === 'akali')).toBe(true);
    expect(firstMerge.state.champions.some((c) => c.id === 'zed')).toBe(false);
    expect(
      firstMerge.state.matchups.filter((m) => m.myChampionId === 'akali').length
    ).toBe(2);

    // If the user later deletes Akali, subsequent loads do not re-add her
    const afterUserDelete = {
      ...firstMerge.state,
      champions: firstMerge.state.champions.filter((c) => c.id !== 'akali'),
      matchups: firstMerge.state.matchups.filter((m) => m.myChampionId !== 'akali'),
    };
    const secondMerge = mergeNewSeedEntities(afterUserDelete, firstMerge.nextSynced);
    expect(secondMerge.changed).toBe(false);
    expect(secondMerge.state.champions.some((c) => c.id === 'akali')).toBe(false);
  });

  it('upgrades an untouched Data Dragon auto-imported Akali stub to the full guide profile', () => {
    const stubState = {
      ...INITIAL_DISCIPLINE_STATE,
      champions: [
        ...SEED_CHAMPIONS.filter((c) => c.id !== 'akali'),
        {
          ...SEED_CHAMPIONS[0],
          id: 'akali',
          name: 'Akali',
          winCondition:
            'Auto-imported Akali profile from Riot Data Dragon. Customize your win condition and spike timings after your first game.',
          firstItemWindow: {
            ...SEED_CHAMPIONS[0].firstItemWindow,
            itemName: 'Hubris',
          },
        },
      ],
      matchups: SEED_MATCHUPS.filter((m) => m.myChampionId !== 'akali'),
    };

    const merged = mergeNewSeedEntities(stubState, {
      championIds: ['ahri', 'orianna', 'syndra', 'sylas', 'zed', 'viktor'],
      matchupIds: [],
    });

    const akali = merged.state.champions.find((c) => c.id === 'akali');
    expect(akali?.firstItemWindow.itemName).toBe('Hextech Gunblade');
  });
});
