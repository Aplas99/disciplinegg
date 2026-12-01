export interface DDragonChampionSummary {
  id: string; // e.g. "MonkeyKing" or "Ahri"
  key: string; // numeric string e.g. "103"
  name: string; // display name e.g. "Wukong" or "Ahri"
  title: string;
  tags: string[];
  iconUrl: string;
}

export interface DDragonSpellInfo {
  slot: 'Q' | 'W' | 'E' | 'R';
  id: string;
  name: string;
  cooldownBurn: string; // e.g. "20/19.25/18.5/17.75/17"
  rank1Cooldown: number;
  costBurn: string;
  description: string;
  iconUrl: string;
}

export interface DDragonChampionDetail extends DDragonChampionSummary {
  passiveName: string;
  passiveDescription: string;
  spells: DDragonSpellInfo[];
}

export interface DDragonItemSummary {
  id: number;
  name: string;
  goldTotal: number;
  iconUrl: string;
}

export interface DDragonRuneSummary {
  id: number;
  key: string;
  name: string;
  iconUrl: string;
}

export interface DDragonRuneTree extends DDragonRuneSummary {
  keystones: DDragonRuneSummary[];
}

export interface DDragonSummonerSpell {
  id: string; // e.g. "SummonerFlash"
  key: string;
  name: string; // e.g. "Flash"
  iconUrl: string;
}

export interface DDragonCatalog {
  version: string;
  champions: DDragonChampionSummary[];
  byNumericKey: Record<string, DDragonChampionSummary>;
  byNormalizedName: Record<string, DDragonChampionSummary>;
  itemsById: Record<number, DDragonItemSummary>;
  itemsByNormalizedName: Record<string, DDragonItemSummary>;
  runeTrees: DDragonRuneTree[];
  summonerSpells: DDragonSummonerSpell[];
}

const DDRAGON_BASE = 'https://ddragon.leagueoflegends.com';
const CACHE_KEY_PREFIX = 'disciplinegg.ddragon.catalog.';
// Bump when the cached catalog shape changes so stale caches are discarded
const CACHE_SCHEMA = 'v2';

let memoryCatalog: DDragonCatalog | null = null;
const memoryDetailCache = new Map<string, DDragonChampionDetail>();

export function normalizeChampName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function fetchDDragonCatalog(): Promise<DDragonCatalog> {
  if (memoryCatalog) return memoryCatalog;

  const versionsRes = await fetch(`${DDRAGON_BASE}/api/versions.json`);
  if (!versionsRes.ok) {
    throw new Error(`Data Dragon versions error (${versionsRes.status})`);
  }
  const versions = (await versionsRes.json()) as string[];
  const version = versions[0];

  const storageKey = `${CACHE_KEY_PREFIX}${CACHE_SCHEMA}.${version}`;
  if (typeof window !== 'undefined') {
    try {
      const cached = window.localStorage.getItem(storageKey);
      if (cached) {
        memoryCatalog = JSON.parse(cached) as DDragonCatalog;
        return memoryCatalog;
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  const [champRes, itemRes, runeRes, summonerRes] = await Promise.all([
    fetch(`${DDRAGON_BASE}/cdn/${version}/data/en_US/champion.json`),
    fetch(`${DDRAGON_BASE}/cdn/${version}/data/en_US/item.json`),
    fetch(`${DDRAGON_BASE}/cdn/${version}/data/en_US/runesReforged.json`),
    fetch(`${DDRAGON_BASE}/cdn/${version}/data/en_US/summoner.json`),
  ]);

  if (!champRes.ok || !itemRes.ok || !runeRes.ok || !summonerRes.ok) {
    throw new Error('Failed to download Data Dragon champion/item/rune/summoner catalog');
  }

  const runeJson = (await runeRes.json()) as Array<{
    id: number;
    key: string;
    name: string;
    icon: string;
    slots: Array<{ runes: Array<{ id: number; key: string; name: string; icon: string }> }>;
  }>;
  const summonerJson = (await summonerRes.json()) as {
    data: Record<string, { id: string; key: string; name: string; modes?: string[]; image: { full: string } }>;
  };

  const runeTrees: DDragonRuneTree[] = runeJson.map((tree) => ({
    id: tree.id,
    key: tree.key,
    name: tree.name,
    iconUrl: `${DDRAGON_BASE}/cdn/img/${tree.icon}`,
    keystones: (tree.slots[0]?.runes ?? []).map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      iconUrl: `${DDRAGON_BASE}/cdn/img/${r.icon}`,
    })),
  }));

  const summonerSpells: DDragonSummonerSpell[] = Object.values(summonerJson.data)
    .filter((sp) => !sp.modes || sp.modes.includes('CLASSIC'))
    .map((sp) => ({
      id: sp.id,
      key: sp.key,
      name: sp.name,
      iconUrl: `${DDRAGON_BASE}/cdn/${version}/img/spell/${sp.image.full}`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const champJson = (await champRes.json()) as {
    data: Record<
      string,
      { id: string; key: string; name: string; title: string; tags: string[] }
    >;
  };
  const itemJson = (await itemRes.json()) as {
    data: Record<
      string,
      { name: string; gold?: { total?: number; purchasable?: boolean }; maps?: Record<string, boolean> }
    >;
  };

  const champions: DDragonChampionSummary[] = [];
  const byNumericKey: Record<string, DDragonChampionSummary> = {};
  const byNormalizedName: Record<string, DDragonChampionSummary> = {};

  for (const raw of Object.values(champJson.data)) {
    const summary: DDragonChampionSummary = {
      id: raw.id,
      key: raw.key,
      name: raw.name,
      title: raw.title,
      tags: raw.tags ?? [],
      iconUrl: `${DDRAGON_BASE}/cdn/${version}/img/champion/${raw.id}.png`,
    };
    champions.push(summary);
    byNumericKey[raw.key] = summary;
    byNormalizedName[normalizeChampName(raw.name)] = summary;
    byNormalizedName[normalizeChampName(raw.id)] = summary;
  }

  champions.sort((a, b) => a.name.localeCompare(b.name));

  const itemsById: Record<number, DDragonItemSummary> = {};
  const itemsByNormalizedName: Record<string, DDragonItemSummary> = {};

  for (const [idStr, raw] of Object.entries(itemJson.data)) {
    const id = Number(idStr);
    if (!Number.isFinite(id)) continue;
    // Prefer Summoner's Rift (map 11) purchasable items when duplicate names exist
    const srAllowed = raw.maps ? raw.maps['11'] !== false : true;
    const item: DDragonItemSummary = {
      id,
      name: raw.name,
      goldTotal: raw.gold?.total ?? 0,
      iconUrl: `${DDRAGON_BASE}/cdn/${version}/img/item/${id}.png`,
    };
    itemsById[id] = item;
    const norm = normalizeChampName(raw.name);
    if (srAllowed || !itemsByNormalizedName[norm]) {
      itemsByNormalizedName[norm] = item;
    }
  }

  const catalog: DDragonCatalog = {
    version,
    champions,
    byNumericKey,
    byNormalizedName,
    itemsById,
    itemsByNormalizedName,
    runeTrees,
    summonerSpells,
  };

  memoryCatalog = catalog;

  if (typeof window !== 'undefined') {
    try {
      // Remove stale patch caches before storing the latest patch
      for (let i = window.localStorage.length - 1; i >= 0; i--) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(CACHE_KEY_PREFIX) && k !== storageKey) {
          window.localStorage.removeItem(k);
        }
      }
      window.localStorage.setItem(storageKey, JSON.stringify(catalog));
    } catch {
      // Ignore storage quota errors
    }
  }

  return catalog;
}

export function findChampionInCatalog(
  catalog: DDragonCatalog | null,
  nameOrIdOrKey: string | number | undefined
): DDragonChampionSummary | null {
  if (!catalog || nameOrIdOrKey === undefined || nameOrIdOrKey === '') return null;
  const str = String(nameOrIdOrKey);
  if (catalog.byNumericKey[str]) return catalog.byNumericKey[str];
  return catalog.byNormalizedName[normalizeChampName(str)] ?? null;
}

export function findItemInCatalog(
  catalog: DDragonCatalog | null,
  nameOrId: string | number | undefined
): DDragonItemSummary | null {
  if (!catalog || nameOrId === undefined || nameOrId === '') return null;
  if (typeof nameOrId === 'number' || /^\d+$/.test(String(nameOrId))) {
    return catalog.itemsById[Number(nameOrId)] ?? null;
  }
  const direct = catalog.itemsByNormalizedName[normalizeChampName(String(nameOrId))];
  if (direct) return direct;
  // Support names like "Hubris / Profane Hydra" or "Blackfire Torch + E Augment"
  const firstSegment = String(nameOrId).split(/[+/]/)[0].trim();
  return catalog.itemsByNormalizedName[normalizeChampName(firstSegment)] ?? null;
}

export async function fetchChampionDetail(
  catalog: DDragonCatalog,
  champId: string
): Promise<DDragonChampionDetail> {
  const cacheKey = `${catalog.version}:${champId}`;
  const cached = memoryDetailCache.get(cacheKey);
  if (cached) return cached;

  const res = await fetch(
    `${DDRAGON_BASE}/cdn/${catalog.version}/data/en_US/champion/${champId}.json`
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch champion detail for ${champId}`);
  }
  const json = (await res.json()) as {
    data: Record<
      string,
      {
        id: string;
        key: string;
        name: string;
        title: string;
        tags: string[];
        passive: { name: string; description: string };
        spells: Array<{
          id: string;
          name: string;
          cooldownBurn: string;
          cooldown?: number[];
          costBurn: string;
          description: string;
          image: { full: string };
        }>;
      }
    >;
  };

  const raw = json.data[champId] ?? Object.values(json.data)[0];
  const slots: Array<'Q' | 'W' | 'E' | 'R'> = ['Q', 'W', 'E', 'R'];

  const detail: DDragonChampionDetail = {
    id: raw.id,
    key: raw.key,
    name: raw.name,
    title: raw.title,
    tags: raw.tags ?? [],
    iconUrl: `${DDRAGON_BASE}/cdn/${catalog.version}/img/champion/${raw.id}.png`,
    passiveName: raw.passive?.name ?? '',
    passiveDescription: stripHtmlTags(raw.passive?.description ?? ''),
    spells: raw.spells.slice(0, 4).map((sp, idx) => ({
      slot: slots[idx],
      id: sp.id,
      name: sp.name,
      cooldownBurn: sp.cooldownBurn,
      rank1Cooldown: sp.cooldown?.[0] ?? Number(sp.cooldownBurn.split('/')[0]) ?? 0,
      costBurn: sp.costBurn,
      description: stripHtmlTags(sp.description),
      iconUrl: `${DDRAGON_BASE}/cdn/${catalog.version}/img/spell/${sp.image.full}`,
    })),
  };

  memoryDetailCache.set(cacheKey, detail);
  return detail;
}
