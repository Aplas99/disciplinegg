import type { MatchBuildTimelinePayload } from '../types/buildAnalysis';
import type { SummonerRankedProfile } from '../types/discipline';

export interface RiotStatus {
  apiKeyConfigured: boolean;
  keySource: string;
  liveClientConnected: boolean;
  platformOs?: string;
}

export interface RiotAccount {
  puuid: string;
  gameName: string;
  tagLine: string;
  platform: string;
  regionalRouting: string;
}

export interface SpectatorParticipant {
  puuid?: string;
  riotId?: string;
  championId: number;
  teamId: number;
  spell1Id: number;
  spell2Id: number;
}

export interface SpectatorMatch {
  gameId: number;
  gameMode: string;
  gameLengthSec: number;
  myChampionId: number;
  myTeamId: number;
  allyParticipants: SpectatorParticipant[];
  enemyParticipants: SpectatorParticipant[];
}

export interface MatchAuditSummary {
  matchId: string;
  championName: string;
  enemyChampionName: string;
  lanePosition: string;
  win: boolean;
  gameDurationSec: number;
  kills: number;
  deaths: number;
  assists: number;
  csAt10: number;
  csAt14: number;
  controlWardsBought: number;
  level6AtSec?: number | null;
  enemyLevel6AtSec?: number | null;
  diedNearLevel6: boolean;
  firstItemId?: number | null;
  firstItemAtSec?: number | null;
  enemyFirstItemAtSec?: number | null;
  firstItemWindowTakedowns: number;
  firstItemWindowObjectives: number;
  unspentGoldDeaths: number[];
}

export interface LiveItemInfo {
  itemId: number;
  displayName: string;
  price: number;
}

export interface LivePlayerSummary {
  championName: string;
  riotId: string;
  position: string;
  team: string;
  level: number;
  items: LiveItemInfo[];
}

export interface LiveClientSnapshot {
  inGame: boolean;
  gameTimeSec: number;
  gameMode: string;
  activeChampionName: string;
  activePosition: string;
  activeLevel: number;
  currentGold: number;
  activeItems: LiveItemInfo[];
  enemyLanerName?: string | null;
  enemyLanerItems: LiveItemInfo[];
  enemyTeam: LivePlayerSummary[];
  allyTeam: LivePlayerSummary[];
  level6JustReached: boolean;
  firstItemJustBought?: LiveItemInfo | null;
  enemyItemJustBought?: LiveItemInfo | null;
  unspentGoldAlert: boolean;
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

export async function getRiotStatus(): Promise<RiotStatus> {
  if (!isTauriRuntime()) {
    return {
      apiKeyConfigured: false,
      keySource: '',
      liveClientConnected: false,
    };
  }
  return tauriInvoke<RiotStatus>('get_riot_status');
}

export async function lookupRiotAccount(
  gameName: string,
  tagLine: string,
  platform: string
): Promise<RiotAccount> {
  if (!isTauriRuntime()) {
    throw new Error('Riot API lookups run securely in the Tauri desktop app (`npm run tauri:dev`).');
  }
  return tauriInvoke<RiotAccount>('lookup_riot_account', {
    gameName,
    tagLine,
    platform,
  });
}

export async function fetchLiveSpectator(
  puuid: string,
  platform: string
): Promise<SpectatorMatch | null> {
  if (!isTauriRuntime()) {
    throw new Error('Live Spectator-V5 checks run in the Tauri desktop app.');
  }
  return tauriInvoke<SpectatorMatch | null>('fetch_live_spectator', {
    puuid,
    platform,
  });
}

export async function fetchLatestMatchAudit(
  puuid: string,
  platform: string
): Promise<MatchAuditSummary> {
  if (!isTauriRuntime()) {
    throw new Error('Match-V5 timeline audits run in the Tauri desktop app.');
  }
  return tauriInvoke<MatchAuditSummary>('fetch_latest_match_audit', {
    puuid,
    platform,
  });
}

export async function fetchRecentMatchIds(
  puuid: string,
  platform: string,
  count = 10
): Promise<string[]> {
  if (!isTauriRuntime()) {
    throw new Error('Match-V5 history runs in the Tauri desktop app.');
  }
  return tauriInvoke<string[]>('fetch_recent_match_ids', {
    puuid,
    platform,
    count,
  });
}

export async function fetchMatchBuildTimeline(
  puuid: string,
  platform: string,
  matchId?: string
): Promise<MatchBuildTimelinePayload> {
  if (!isTauriRuntime()) {
    throw new Error('Match-V5 build timelines run in the Tauri desktop app.');
  }
  return tauriInvoke<MatchBuildTimelinePayload>('fetch_match_build_timeline', {
    puuid,
    platform,
    matchId: matchId ?? null,
  });
}

/** Paged Match-V5 IDs (newest first, up to 100 per page). queue 420 = Ranked Solo/Duo. */
export async function fetchMatchIdsPage(
  puuid: string,
  platform: string,
  options: { start?: number; count?: number; queue?: number } = {}
): Promise<string[]> {
  if (!isTauriRuntime()) {
    throw new Error('Match-V5 history runs in the Tauri desktop app.');
  }
  return tauriInvoke<string[]>('fetch_match_ids_page', {
    puuid,
    platform,
    start: options.start ?? 0,
    count: options.count ?? 100,
    queue: options.queue ?? null,
  });
}

/**
 * Downloads a match's build timeline only if `puuid` played `championName` (Data Dragon id,
 * e.g. "Graves"). Resolves to null for other champions, which costs a single API request.
 */
export async function fetchChampionMatchTimeline(
  puuid: string,
  platform: string,
  matchId: string,
  championName: string
): Promise<MatchBuildTimelinePayload | null> {
  if (!isTauriRuntime()) {
    throw new Error('Match-V5 build timelines run in the Tauri desktop app.');
  }
  return tauriInvoke<MatchBuildTimelinePayload | null>('fetch_champion_match_timeline', {
    puuid,
    platform,
    matchId,
    championName,
  });
}

export async function fetchSummonerRankedProfile(
  puuid: string,
  platform: string
): Promise<SummonerRankedProfile> {
  if (!isTauriRuntime()) {
    throw new Error('Summoner-V4 & League-V4 lookups run in the Tauri desktop app.');
  }
  return tauriInvoke<SummonerRankedProfile>('fetch_summoner_ranked_profile', {
    puuid,
    platform,
  });
}

export async function getLiveClientSnapshot(): Promise<LiveClientSnapshot | null> {
  if (!isTauriRuntime()) return null;
  return tauriInvoke<LiveClientSnapshot>('get_live_client_snapshot');
}

export async function subscribeLiveClientUpdates(
  onUpdate: (snapshot: LiveClientSnapshot) => void
): Promise<() => void> {
  if (!isTauriRuntime()) return () => undefined;
  const { listen } = await import('@tauri-apps/api/event');
  const unlisten = await listen<LiveClientSnapshot>('live-game-update', (event) => {
    onUpdate(event.payload);
  });
  return unlisten;
}

export async function sendNativeDesktopNotification(
  title: string,
  body: string
): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  try {
    const mod = await import('@tauri-apps/plugin-notification');
    let granted = await mod.isPermissionGranted();
    if (!granted) {
      const perm = await mod.requestPermission();
      granted = perm === 'granted';
    }
    if (!granted) return false;
    mod.sendNotification({ title, body });
    return true;
  } catch {
    return false;
  }
}

export async function requestNativeDesktopNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isTauriRuntime()) return 'unsupported';
  try {
    const mod = await import('@tauri-apps/plugin-notification');
    const granted = await mod.isPermissionGranted();
    if (granted) return 'granted';
    const perm = await mod.requestPermission();
    return perm === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}
