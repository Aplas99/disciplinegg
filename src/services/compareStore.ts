import type { ComparePlayer, MatchBuildTimelinePayload } from '../types/buildAnalysis';
import { normalizeChampName } from './ddragon';
import { fetchChampionMatchTimeline, fetchMatchIdsPage } from './tauriBridge';

const FAVORITES_KEY = 'disciplinegg.compare.favorites.v1';
const CORPUS_KEY_PREFIX = 'disciplinegg.compare.corpus.v1.';
export const MAX_STORED_MATCHES = 30;
const MAX_SCANNED_IDS = 600;
export const RANKED_SOLO_QUEUE = 420;

export interface StoredCorpus {
  matches: MatchBuildTimelinePayload[];
  /** Match IDs already checked (hits and misses) so re-syncs only spend requests on new games. */
  scannedIds: string[];
  updatedAt: string | null;
}

const EMPTY_CORPUS: StoredCorpus = { matches: [], scannedIds: [], updatedAt: null };

function corpusKey(puuid: string, championId: string): string {
  return `${CORPUS_KEY_PREFIX}${puuid}.${normalizeChampName(championId)}`;
}

export function loadFavoritePlayers(): ComparePlayer[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter(
          (p): p is ComparePlayer =>
            typeof p?.puuid === 'string' && typeof p?.gameName === 'string' && typeof p?.platform === 'string'
        )
      : [];
  } catch {
    return [];
  }
}

export function saveFavoritePlayers(players: ComparePlayer[]): void {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(players));
}

export function loadCorpus(puuid: string, championId: string): StoredCorpus {
  try {
    const raw = localStorage.getItem(corpusKey(puuid, championId));
    if (!raw) return { ...EMPTY_CORPUS };
    const parsed = JSON.parse(raw) as Partial<StoredCorpus>;
    return {
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      scannedIds: Array.isArray(parsed.scannedIds) ? parsed.scannedIds : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return { ...EMPTY_CORPUS };
  }
}

export function saveCorpus(puuid: string, championId: string, corpus: StoredCorpus): void {
  try {
    localStorage.setItem(corpusKey(puuid, championId), JSON.stringify(corpus));
  } catch (err) {
    throw new Error(
      `Could not save synced matches locally (${err instanceof Error ? err.message : String(err)}). ` +
        'Clear old comparison data or sync fewer games.'
    );
  }
}

export function clearCorpus(puuid: string, championId: string): void {
  localStorage.removeItem(corpusKey(puuid, championId));
}

export function mergeCorpusMatches(
  existing: MatchBuildTimelinePayload[],
  incoming: MatchBuildTimelinePayload[],
  limit = MAX_STORED_MATCHES
): MatchBuildTimelinePayload[] {
  const byId = new Map<string, MatchBuildTimelinePayload>();
  for (const m of existing) byId.set(m.matchId, m);
  for (const m of incoming) byId.set(m.matchId, m);
  return Array.from(byId.values())
    .sort((a, b) => b.gameCreationMs - a.gameCreationMs)
    .slice(0, limit);
}

export interface CorpusSyncProgress {
  scanned: number;
  toScan: number;
  found: number;
  target: number;
}

export interface CorpusSyncOptions {
  /** How many recent games on the champion to aim for. */
  target: number;
  /** How many recent match IDs to look through (max 100 per page). */
  scanDepth?: number;
  queue?: number;
  onProgress?: (p: CorpusSyncProgress) => void;
  isCancelled?: () => boolean;
}

/**
 * Pulls a player's recent games on `championId` (Data Dragon id, e.g. "Graves") into local storage.
 * Each non-matching game costs one request, each matching game two (details + timeline).
 * Already-scanned IDs are skipped, so repeat syncs only touch new games.
 */
export async function syncChampionCorpus(
  player: ComparePlayer,
  championId: string,
  options: CorpusSyncOptions
): Promise<StoredCorpus> {
  const { target, scanDepth = 100, queue = RANKED_SOLO_QUEUE, onProgress, isCancelled } = options;
  const corpus = loadCorpus(player.puuid, championId);

  const ids = await fetchMatchIdsPage(player.puuid, player.platform, {
    start: 0,
    count: Math.min(100, Math.max(1, scanDepth)),
    queue,
  });
  const idSet = new Set(ids);
  const scanned = new Set(corpus.scannedIds);
  const haveIds = new Set(corpus.matches.map((m) => m.matchId));

  const recentHave = corpus.matches.filter((m) => idSet.has(m.matchId)).length;
  const pending = ids.filter((id) => !scanned.has(id) && !haveIds.has(id));
  const fresh: MatchBuildTimelinePayload[] = [];
  let checked = 0;

  const report = () =>
    onProgress?.({
      scanned: checked,
      toScan: pending.length,
      found: Math.min(target, recentHave + fresh.length),
      target,
    });
  report();

  const persist = () => {
    const next: StoredCorpus = {
      matches: mergeCorpusMatches(corpus.matches, fresh),
      scannedIds: Array.from(scanned).slice(-MAX_SCANNED_IDS),
      updatedAt: new Date().toISOString(),
    };
    saveCorpus(player.puuid, championId, next);
    return next;
  };

  try {
    for (const matchId of pending) {
      if (recentHave + fresh.length >= target || isCancelled?.()) break;
      const payload = await fetchChampionMatchTimeline(player.puuid, player.platform, matchId, championId);
      scanned.add(matchId);
      if (payload) fresh.push(payload);
      checked += 1;
      report();
    }
  } catch (err) {
    persist();
    throw err;
  }

  return persist();
}

const OPGG_REGION_TO_PLATFORM: Record<string, string> = {
  na: 'na1',
  euw: 'euw1',
  eune: 'eun1',
  kr: 'kr',
  br: 'br1',
  lan: 'la1',
  las: 'la2',
  oce: 'oc1',
  jp: 'jp1',
  tr: 'tr1',
  ru: 'ru',
};

/**
 * Parses "Name#TAG", "Name-TAG", or a pasted profile URL such as
 * ".../lol/summoners/na/Scanning-kai" (only the text is parsed; nothing is fetched from that site).
 */
export function parseRiotId(
  input: string
): { gameName: string; tagLine: string; platform?: string } | null {
  let trimmed = input.trim();
  const urlMatch = trimmed.match(/summoners\/([a-z]+)\/([^/?#]+)/i);
  if (urlMatch) {
    const parsed = parseRiotId(decodeURIComponent(urlMatch[2]));
    if (!parsed) return null;
    const platform = OPGG_REGION_TO_PLATFORM[urlMatch[1].toLowerCase()];
    return platform ? { ...parsed, platform } : parsed;
  }
  trimmed = trimmed.replace(/^@/, '');
  const hashIdx = trimmed.lastIndexOf('#');
  if (hashIdx > 0 && hashIdx < trimmed.length - 1) {
    return { gameName: trimmed.slice(0, hashIdx).trim(), tagLine: trimmed.slice(hashIdx + 1).trim() };
  }
  const dashIdx = trimmed.lastIndexOf('-');
  if (dashIdx > 0 && dashIdx < trimmed.length - 1) {
    return { gameName: trimmed.slice(0, dashIdx).trim(), tagLine: trimmed.slice(dashIdx + 1).trim() };
  }
  return null;
}
