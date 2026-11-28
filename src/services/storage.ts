import { INITIAL_DISCIPLINE_STATE } from '../data/midPoolSeed';
import type { DisciplineState } from '../types/discipline';

const STORAGE_KEY = 'disciplinegg.state.v1';

export function loadDisciplineState(): DisciplineState {
  if (typeof window === 'undefined') return INITIAL_DISCIPLINE_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_DISCIPLINE_STATE;
    const parsed = JSON.parse(raw) as Partial<DisciplineState>;
    if (!parsed || !Array.isArray(parsed.champions) || !Array.isArray(parsed.matchups)) {
      return INITIAL_DISCIPLINE_STATE;
    }
    return {
      ...INITIAL_DISCIPLINE_STATE,
      ...parsed,
      settings: {
        ...INITIAL_DISCIPLINE_STATE.settings,
        ...(parsed.settings ?? {}),
      },
    };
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
