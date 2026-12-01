import {
  INITIAL_DISCIPLINE_STATE,
  SEED_CHAMPIONS,
  SEED_MATCHUPS,
} from '../data/midPoolSeed';
import type { DisciplineState } from '../types/discipline';
import { normalizeChampName } from './ddragon';

const STORAGE_KEY = 'disciplinegg.state.v1';
const SEED_SYNC_KEY = 'disciplinegg.seedSync.v1';

// Seed IDs that shipped in v1.0 before later champion guide additions.
// Preserves user deletions of original seed items while still auto-adding new guide profiles once.
const LEGACY_V1_CHAMPION_IDS = ['ahri', 'orianna', 'syndra', 'sylas', 'zed', 'viktor'];
const LEGACY_V1_MATCHUP_IDS = [
  'ahri-vs-zed',
  'ahri-vs-sylas',
  'orianna-vs-syndra',
  'syndra-vs-zed',
  'sylas-vs-ahri',
  'viktor-vs-orianna',
];

export interface SeedSyncRecord {
  championIds: string[];
  matchupIds: string[];
}

export function mergeNewSeedEntities(
  state: DisciplineState,
  synced: SeedSyncRecord
): { state: DisciplineState; nextSynced: SeedSyncRecord; changed: boolean } {
  const syncedChampSet = new Set(synced.championIds);
  const syncedMatchupSet = new Set(synced.matchupIds);

  let nextChampions = [...state.champions];
  let changed = false;

  for (const seedChamp of SEED_CHAMPIONS) {
    if (syncedChampSet.has(seedChamp.id)) continue;

    const existingIdx = nextChampions.findIndex(
      (c) =>
        c.id === seedChamp.id ||
        normalizeChampName(c.name) === normalizeChampName(seedChamp.name)
    );

    if (existingIdx === -1) {
      nextChampions.push(seedChamp);
      changed = true;
    } else if (nextChampions[existingIdx].winCondition.startsWith('Auto-imported ')) {
      // Upgrade an untouched Data Dragon auto-stub to the full guide-backed seed profile
      nextChampions[existingIdx] = seedChamp;
      changed = true;
    }

    syncedChampSet.add(seedChamp.id);
  }

  let nextMatchups = [...state.matchups];
  const activeChampIds = new Set(nextChampions.map((c) => c.id));

  for (const seedMatchup of SEED_MATCHUPS) {
    if (syncedMatchupSet.has(seedMatchup.id)) continue;

    const alreadyExists = nextMatchups.some(
      (m) =>
        m.id === seedMatchup.id ||
        (m.myChampionId === seedMatchup.myChampionId &&
          normalizeChampName(m.enemyChampionName) ===
            normalizeChampName(seedMatchup.enemyChampionName))
    );

    if (!alreadyExists && activeChampIds.has(seedMatchup.myChampionId)) {
      nextMatchups.push(seedMatchup);
      changed = true;
    }

    syncedMatchupSet.add(seedMatchup.id);
  }

  return {
    state: changed
      ? {
          ...state,
          champions: nextChampions,
          matchups: nextMatchups,
        }
      : state,
    nextSynced: {
      championIds: Array.from(syncedChampSet),
      matchupIds: Array.from(syncedMatchupSet),
    },
    changed,
  };
}

function loadSeedSyncRecord(): SeedSyncRecord {
  try {
    const raw = window.localStorage.getItem(SEED_SYNC_KEY);
    if (!raw) {
      return {
        championIds: [...LEGACY_V1_CHAMPION_IDS],
        matchupIds: [...LEGACY_V1_MATCHUP_IDS],
      };
    }
    const parsed = JSON.parse(raw) as Partial<SeedSyncRecord>;
    return {
      championIds: Array.isArray(parsed.championIds) ? parsed.championIds : [],
      matchupIds: Array.isArray(parsed.matchupIds) ? parsed.matchupIds : [],
    };
  } catch {
    return {
      championIds: [...LEGACY_V1_CHAMPION_IDS],
      matchupIds: [...LEGACY_V1_MATCHUP_IDS],
    };
  }
}

function saveSeedSyncRecord(record: SeedSyncRecord): void {
  try {
    window.localStorage.setItem(SEED_SYNC_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadDisciplineState(): DisciplineState {
  if (typeof window === 'undefined') return INITIAL_DISCIPLINE_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      saveSeedSyncRecord({
        championIds: SEED_CHAMPIONS.map((c) => c.id),
        matchupIds: SEED_MATCHUPS.map((m) => m.id),
      });
      return INITIAL_DISCIPLINE_STATE;
    }
    const parsed = JSON.parse(raw) as Partial<DisciplineState>;
    if (!parsed || !Array.isArray(parsed.champions) || !Array.isArray(parsed.matchups)) {
      return INITIAL_DISCIPLINE_STATE;
    }
    const hydrated: DisciplineState = {
      ...INITIAL_DISCIPLINE_STATE,
      ...parsed,
      settings: {
        ...INITIAL_DISCIPLINE_STATE.settings,
        ...(parsed.settings ?? {}),
      },
    };
    const merged = mergeNewSeedEntities(hydrated, loadSeedSyncRecord());
    saveSeedSyncRecord(merged.nextSynced);
    return merged.state;
  } catch {
    return INITIAL_DISCIPLINE_STATE;
  }
}

export function saveDisciplineState(state: DisciplineState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota exceeded or unavailable
  }
}

export function exportDisciplineStateJson(state: DisciplineState): string {
  return JSON.stringify(
    {
      schema: 'disciplinegg.backup.v1',
      exportedAt: new Date().toISOString(),
      data: state,
    },
    null,
    2
  );
}

export function parseImportedDisciplineState(rawJson: string): DisciplineState | null {
  try {
    const parsed = JSON.parse(rawJson) as { data?: Partial<DisciplineState> } & Partial<DisciplineState>;
    const candidate = parsed.data ?? parsed;
    if (!Array.isArray(candidate.champions) || !Array.isArray(candidate.matchups)) {
      return null;
    }
    return {
      ...INITIAL_DISCIPLINE_STATE,
      ...candidate,
      settings: {
        ...INITIAL_DISCIPLINE_STATE.settings,
        ...(candidate.settings ?? {}),
      },
    };
  } catch {
    return null;
  }
}
