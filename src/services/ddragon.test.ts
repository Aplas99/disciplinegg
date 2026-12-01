import { describe, expect, it } from 'vitest';
import {
  findChampionInCatalog,
  findItemInCatalog,
  normalizeChampName,
  stripHtmlTags,
  type DDragonCatalog,
} from './ddragon';

const mockCatalog: DDragonCatalog = {
  version: '15.22.1',
  champions: [
    {
      id: 'Ahri',
      key: '103',
      name: 'Ahri',
      title: 'the Nine-Tailed Fox',
      tags: ['Mage', 'Assassin'],
      iconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.22.1/img/champion/Ahri.png',
    },
    {
      id: 'MonkeyKing',
      key: '62',
      name: 'Wukong',
      title: 'the Monkey King',
      tags: ['Fighter', 'Tank'],
      iconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.22.1/img/champion/MonkeyKing.png',
    },
  ],
  byNumericKey: {
    '103': {
      id: 'Ahri',
      key: '103',
      name: 'Ahri',
      title: 'the Nine-Tailed Fox',
      tags: ['Mage', 'Assassin'],
      iconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.22.1/img/champion/Ahri.png',
    },
    '62': {
      id: 'MonkeyKing',
      key: '62',
      name: 'Wukong',
      title: 'the Monkey King',
      tags: ['Fighter', 'Tank'],
      iconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.22.1/img/champion/MonkeyKing.png',
    },
  },
  byNormalizedName: {
    ahri: {
      id: 'Ahri',
      key: '103',
      name: 'Ahri',
      title: 'the Nine-Tailed Fox',
      tags: ['Mage', 'Assassin'],
      iconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.22.1/img/champion/Ahri.png',
    },
    wukong: {
      id: 'MonkeyKing',
      key: '62',
      name: 'Wukong',
      title: 'the Monkey King',
      tags: ['Fighter', 'Tank'],
      iconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.22.1/img/champion/MonkeyKing.png',
    },
    monkeyking: {
      id: 'MonkeyKing',
      key: '62',
      name: 'Wukong',
      title: 'the Monkey King',
      tags: ['Fighter', 'Tank'],
      iconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.22.1/img/champion/MonkeyKing.png',
    },
  },
  itemsById: {
    3118: {
      id: 3118,
      name: 'Malignance',
      goldTotal: 2700,
      iconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.22.1/img/item/3118.png',
    },
  },
  itemsByNormalizedName: {
    malignance: {
      id: 3118,
      name: 'Malignance',
      goldTotal: 2700,
      iconUrl: 'https://ddragon.leagueoflegends.com/cdn/15.22.1/img/item/3118.png',
    },
  },
  runeTrees: [],
  summonerSpells: [],
};

describe('ddragon helpers', () => {
  it('normalizes champion names and strips spell HTML tags', () => {
    expect(normalizeChampName("Kha'Zix")).toBe('khazix');
    expect(normalizeChampName('Aurelion Sol')).toBe('aurelionsol');
    expect(stripHtmlTags('Deals <magicDamage>80 damage</magicDamage> &amp; slows.')).toBe(
      'Deals 80 damage &amp; slows.'
    );
  });

  it('finds champions by numeric key, display name, or internal id', () => {
    expect(findChampionInCatalog(mockCatalog, 103)?.name).toBe('Ahri');
    expect(findChampionInCatalog(mockCatalog, 'Wukong')?.id).toBe('MonkeyKing');
    expect(findChampionInCatalog(mockCatalog, 'MonkeyKing')?.name).toBe('Wukong');
  });

  it('finds items by numeric ID, exact name, or slash/plus combined profile names', () => {
    expect(findItemInCatalog(mockCatalog, 3118)?.name).toBe('Malignance');
    expect(findItemInCatalog(mockCatalog, 'Malignance + Sorc Shoes')?.goldTotal).toBe(2700);
  });
});
