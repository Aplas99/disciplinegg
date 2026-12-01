use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;
use std::env;
use std::path::PathBuf;
use std::time::Duration;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RiotStatus {
    pub api_key_configured: bool,
    pub key_source: String,
    pub live_client_connected: bool,
    pub platform_os: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RiotAccount {
    pub puuid: String,
    pub game_name: String,
    pub tag_line: String,
    pub platform: String,
    pub regional_routing: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpectatorParticipant {
    pub puuid: Option<String>,
    pub riot_id: Option<String>,
    pub champion_id: i64,
    pub team_id: i64,
    pub spell1_id: i64,
    pub spell2_id: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpectatorMatch {
    pub game_id: i64,
    pub game_mode: String,
    pub game_length_sec: i64,
    pub my_champion_id: i64,
    pub my_team_id: i64,
    pub ally_participants: Vec<SpectatorParticipant>,
    pub enemy_participants: Vec<SpectatorParticipant>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchAuditSummary {
    pub match_id: String,
    pub champion_name: String,
    pub enemy_champion_name: String,
    pub lane_position: String,
    pub win: bool,
    pub game_duration_sec: i64,
    pub kills: i64,
    pub deaths: i64,
    pub assists: i64,
    pub cs_at_10: i64,
    pub cs_at_14: i64,
    pub control_wards_bought: i64,
    pub level6_at_sec: Option<i64>,
    pub enemy_level6_at_sec: Option<i64>,
    pub died_near_level6: bool,
    pub first_item_id: Option<i64>,
    pub first_item_at_sec: Option<i64>,
    pub enemy_first_item_at_sec: Option<i64>,
    pub first_item_window_takedowns: i64,
    pub first_item_window_objectives: i64,
    pub unspent_gold_deaths: Vec<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineGameState {
    pub timestamp_sec: i64,
    pub gold_diff: i64,
    pub xp_diff: i64,
    pub level_diff: i64,
    pub kill_diff: i64,
    pub turret_diff: i64,
    pub inhibitor_diff: i64,
    pub dragon_diff: i64,
    pub voidgrub_diff: i64,
    pub herald_diff: i64,
    pub baron_diff: i64,
    pub elder_diff: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemPurchaseEvent {
    pub timestamp_sec: i64,
    pub item_id: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillLevelUpEvent {
    pub level: i64,
    pub skill_slot: i64,
    pub timestamp_sec: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchRunesSetup {
    pub primary_style_id: i64,
    pub sub_style_id: i64,
    pub primary_perk_ids: Vec<i64>,
    pub sub_perk_ids: Vec<i64>,
    pub stat_shard_ids: Vec<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchParticipantBrief {
    pub riot_id: String,
    pub champion_name: String,
    pub team_id: i64,
    pub is_me: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchBuildTimelinePayload {
    pub match_id: String,
    pub patch: String,
    pub queue_id: i64,
    pub queue_label: String,
    pub game_creation_ms: i64,
    pub game_duration_sec: i64,
    pub win: bool,
    pub champion_name: String,
    pub champion_id: i64,
    pub role: String,
    pub kills: i64,
    pub deaths: i64,
    pub assists: i64,
    pub cs: i64,
    pub gold_earned: i64,
    pub summoner1_id: i64,
    pub summoner2_id: i64,
    pub final_items: Vec<i64>,
    pub enemy_champion_name: String,
    pub participants: Vec<MatchParticipantBrief>,
    pub frames: Vec<TimelineGameState>,
    pub item_events: Vec<ItemPurchaseEvent>,
    pub skill_events: Vec<SkillLevelUpEvent>,
    pub runes: MatchRunesSetup,
    /// puuid of the player this payload is centered on (you, or a favorite player being compared)
    pub player_puuid: String,
    /// Per-minute snapshots of the tracked player (unspent gold, CS, level)
    pub player_frames: Vec<PlayerFrameStat>,
    /// Elite monster + structure kills, tagged by whether the tracked player's team secured them
    pub objective_events: Vec<ObjectiveEvent>,
    /// Timestamps (sec) when the tracked player died
    pub death_events: Vec<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayerFrameStat {
    pub timestamp_sec: i64,
    pub current_gold: i64,
    pub total_gold: i64,
    pub xp: i64,
    pub level: i64,
    pub minions_killed: i64,
    pub jungle_minions_killed: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ObjectiveEvent {
    pub timestamp_sec: i64,
    /// dragon | elder | voidgrub | herald | baron | atakhan | tower | inhibitor
    pub kind: String,
    pub by_my_team: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RankedQueueEntry {
    pub queue_type: String,
    pub tier: String,
    pub rank: String,
    pub league_points: i64,
    pub wins: i64,
    pub losses: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SummonerRankedProfile {
    pub puuid: String,
    pub profile_icon_id: i64,
    pub summoner_level: i64,
    pub queues: Vec<RankedQueueEntry>,
}

/// Loads `.env` across dev repo paths, executable directory, and OS-standard app config dir
/// (macOS `~/Library/Application Support/com.disciplinegg.app/.env` & Windows `%APPDATA%\com.disciplinegg.app\.env`).
pub fn load_dotenv_files(app_config_dir: Option<PathBuf>) {
    let mut candidates: Vec<PathBuf> = vec![PathBuf::from(".env"), PathBuf::from("..").join(".env")];

    if let Ok(exe) = env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            candidates.push(exe_dir.join(".env"));
        }
    }

    if let Some(cfg_dir) = app_config_dir {
        candidates.push(cfg_dir.join(".env"));
    }

    for path in candidates {
        if path.is_file() {
            let _ = dotenvy::from_path(&path);
        }
    }
}

/// Resolves the Riot API key from RIOT_API_KEY or VITE_RGKEY without ever returning the secret.
pub fn resolve_api_key(app_config_dir: Option<PathBuf>) -> Option<(String, &'static str)> {
    load_dotenv_files(app_config_dir);
    if let Ok(val) = env::var("RIOT_API_KEY") {
        let trimmed = val.trim().to_string();
        if !trimmed.is_empty() {
            return Some((trimmed, "RIOT_API_KEY"));
        }
    }
    if let Ok(val) = env::var("VITE_RGKEY") {
        let trimmed = val.trim().to_string();
        if !trimmed.is_empty() {
            return Some((trimmed, "VITE_RGKEY"));
        }
    }
    None
}

pub fn platform_to_regional(platform: &str) -> &'static str {
    match platform.to_ascii_lowercase().as_str() {
        "na1" | "br1" | "la1" | "la2" => "americas",
        "euw1" | "eun1" | "tr1" | "ru" | "me1" => "europe",
        "kr" | "jp1" => "asia",
        "oc1" | "ph2" | "sg2" | "th2" | "tw2" | "vn2" => "sea",
        _ => "americas",
    }
}

fn riot_http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))
}

fn map_riot_http_error(status: reqwest::StatusCode, context: &str) -> String {
    match status.as_u16() {
        401 | 403 => format!(
            "{context}: Riot API key rejected ({status}). Development keys expire every 24h — check VITE_RGKEY in .env."
        ),
        404 => format!("{context}: Not found (404)."),
        429 => format!("{context}: Riot API rate limit hit (429). Wait a few seconds and retry."),
        _ => format!("{context}: Riot API returned HTTP {status}."),
    }
}

/// GET a Riot API JSON document, honoring `Retry-After` on HTTP 429 (dev keys: 20 req/s, 100 req/2min).
async fn riot_get_json(
    client: &reqwest::Client,
    url: &str,
    api_key: &str,
    context: &str,
) -> Result<Value, String> {
    let mut attempt = 0;
    loop {
        attempt += 1;
        let resp = client
            .get(url)
            .header("X-Riot-Token", api_key)
            .send()
            .await
            .map_err(|e| format!("{context}: network error: {e}"))?;
        let status = resp.status();
        if status.as_u16() == 429 && attempt < 4 {
            let wait_secs = resp
                .headers()
                .get("Retry-After")
                .and_then(|v| v.to_str().ok())
                .and_then(|v| v.trim().parse::<u64>().ok())
                .unwrap_or(5)
                .clamp(1, 125);
            tokio::time::sleep(Duration::from_secs(wait_secs)).await;
            continue;
        }
        if !status.is_success() {
            return Err(map_riot_http_error(status, context));
        }
        return resp
            .json::<Value>()
            .await
            .map_err(|e| format!("{context}: failed to parse response: {e}"));
    }
}

pub async fn lookup_account_impl(
    game_name: String,
    tag_line: String,
    platform: String,
    app_config_dir: Option<PathBuf>,
) -> Result<RiotAccount, String> {
    let (api_key, _) = resolve_api_key(app_config_dir).ok_or_else(|| {
        "No Riot API key configured. Add VITE_RGKEY or RIOT_API_KEY to .env.".to_string()
    })?;

    let regional = platform_to_regional(&platform);
    let clean_name = game_name.trim();
    let clean_tag = tag_line.trim().trim_start_matches('#');

    if clean_name.is_empty() || clean_tag.is_empty() {
        return Err("Enter both Riot Game Name and Tag Line (e.g. Faker #KR1).".to_string());
    }

    let url = format!(
        "https://{regional}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/{}/{}",
        urlencoding::encode(clean_name),
        urlencoding::encode(clean_tag)
    );

    let client = riot_http_client()?;
    let resp = client
        .get(&url)
        .header("X-Riot-Token", api_key)
        .send()
        .await
        .map_err(|e| format!("Network error contacting Riot Account-V1: {e}"))?;

    if !resp.status().is_success() {
        return Err(map_riot_http_error(resp.status(), "Account lookup"));
    }

    let payload: Value = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Account-V1 response: {e}"))?;

    let puuid = payload["puuid"]
        .as_str()
        .ok_or_else(|| "Account-V1 response missing puuid".to_string())?
        .to_string();

    Ok(RiotAccount {
        puuid,
        game_name: payload["gameName"].as_str().unwrap_or(clean_name).to_string(),
        tag_line: payload["tagLine"].as_str().unwrap_or(clean_tag).to_string(),
        platform: platform.to_ascii_lowercase(),
        regional_routing: regional.to_string(),
    })
}

pub async fn fetch_live_spectator_impl(
    puuid: String,
    platform: String,
    app_config_dir: Option<PathBuf>,
) -> Result<Option<SpectatorMatch>, String> {
    let (api_key, _) = resolve_api_key(app_config_dir).ok_or_else(|| {
        "No Riot API key configured. Add VITE_RGKEY or RIOT_API_KEY to .env.".to_string()
    })?;

    let plat = platform.to_ascii_lowercase();
    let url = format!(
        "https://{plat}.api.riotgames.com/lol/spectator/v5/active-games/by-summoner/{}",
        urlencoding::encode(puuid.trim())
    );

    let client = riot_http_client()?;
    let resp = client
        .get(&url)
        .header("X-Riot-Token", api_key)
        .send()
        .await
        .map_err(|e| format!("Network error contacting Riot Spectator-V5: {e}"))?;

    if resp.status().as_u16() == 404 {
        return Ok(None);
    }
    if !resp.status().is_success() {
        return Err(map_riot_http_error(resp.status(), "Live match check"));
    }

    let payload: Value = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Spectator-V5 response: {e}"))?;

    let participants = payload["participants"]
        .as_array()
        .ok_or_else(|| "Spectator-V5 missing participants".to_string())?;

    let mut my_champ_id = 0_i64;
    let mut my_team_id = 100_i64;

    let mut parsed: Vec<SpectatorParticipant> = Vec::new();
    for p in participants {
        let p_puuid = p["puuid"].as_str().map(|s| s.to_string());
        let champ_id = p["championId"].as_i64().unwrap_or(0);
        let team_id = p["teamId"].as_i64().unwrap_or(100);
        if p_puuid.as_deref() == Some(puuid.trim()) {
            my_champ_id = champ_id;
            my_team_id = team_id;
        }
        parsed.push(SpectatorParticipant {
            puuid: p_puuid,
            riot_id: p["riotId"].as_str().map(|s| s.to_string()),
            champion_id: champ_id,
            team_id,
            spell1_id: p["spell1Id"].as_i64().unwrap_or(0),
            spell2_id: p["spell2Id"].as_i64().unwrap_or(0),
        });
    }

    let ally_participants = parsed
        .iter()
        .filter(|p| p.team_id == my_team_id)
        .cloned()
        .collect();
    let enemy_participants = parsed
        .iter()
        .filter(|p| p.team_id != my_team_id)
        .cloned()
        .collect();

    Ok(Some(SpectatorMatch {
        game_id: payload["gameId"].as_i64().unwrap_or(0),
        game_mode: payload["gameMode"].as_str().unwrap_or("CLASSIC").to_string(),
        game_length_sec: payload["gameLength"].as_i64().unwrap_or(0).max(0),
        my_champion_id: my_champ_id,
        my_team_id,
        ally_participants,
        enemy_participants,
    }))
}

fn is_non_legendary_item(item_id: i64) -> bool {
    // Exclude consumables, wards, starter items, boots, and common early components
    const IGNORED: &[i64] = &[
        1001, 1004, 1006, 1011, 1018, 1026, 1027, 1028, 1029, 1031, 1033, 1036, 1037, 1038,
        1042, 1043, 1052, 1053, 1054, 1055, 1056, 1057, 1058, 1082, 1083, 2003, 2031, 2055,
        2138, 2139, 2140, 2420, 2421, 3006, 3009, 3020, 3047, 3111, 3117, 3158, 3340, 3363,
        3364, 3802, 3134, 3145, 3067, 2508, 3108, 3057, 3070, 3113, 3147, 3155, 3191, 3916,
    ];
    item_id < 2500 || IGNORED.contains(&item_id)
}

pub async fn fetch_latest_match_audit_impl(
    puuid: String,
    platform: String,
    app_config_dir: Option<PathBuf>,
) -> Result<MatchAuditSummary, String> {
    let (api_key, _) = resolve_api_key(app_config_dir).ok_or_else(|| {
        "No Riot API key configured. Add VITE_RGKEY or RIOT_API_KEY to .env.".to_string()
    })?;

    let regional = platform_to_regional(&platform);
    let client = riot_http_client()?;

    // 1. Get latest match ID
    let ids_url = format!(
        "https://{regional}.api.riotgames.com/lol/match/v5/matches/by-puuid/{}/ids?start=0&count=1",
        urlencoding::encode(puuid.trim())
    );
    let ids_resp = client
        .get(&ids_url)
        .header("X-Riot-Token", &api_key)
        .send()
        .await
        .map_err(|e| format!("Network error contacting Match-V5 IDs: {e}"))?;

    if !ids_resp.status().is_success() {
        return Err(map_riot_http_error(ids_resp.status(), "Match history lookup"));
    }

    let match_ids: Vec<String> = ids_resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse match IDs: {e}"))?;

    let match_id = match_ids
        .first()
        .ok_or_else(|| "No recent League matches found for this Riot ID.".to_string())?
        .clone();

    // 2. Fetch Match Summary + Match Timeline concurrently
    let match_url = format!(
        "https://{regional}.api.riotgames.com/lol/match/v5/matches/{match_id}"
    );
    let timeline_url = format!(
        "https://{regional}.api.riotgames.com/lol/match/v5/matches/{match_id}/timeline"
    );

    let (m_res, t_res) = tokio::join!(
        client.get(&match_url).header("X-Riot-Token", &api_key).send(),
        client.get(&timeline_url).header("X-Riot-Token", &api_key).send()
    );

    let m_resp = m_res.map_err(|e| format!("Match-V5 fetch failed: {e}"))?;
    if !m_resp.status().is_success() {
        return Err(map_riot_http_error(m_resp.status(), "Match details"));
    }
    let match_json: Value = m_resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Match-V5 details: {e}"))?;

    let t_resp = t_res.map_err(|e| format!("Match-V5 timeline fetch failed: {e}"))?;
    if !t_resp.status().is_success() {
        return Err(map_riot_http_error(t_resp.status(), "Match timeline"));
    }
    let timeline_json: Value = t_resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Match-V5 timeline: {e}"))?;

    let participants = match_json["info"]["participants"]
        .as_array()
        .ok_or_else(|| "Match details missing participants".to_string())?;

    let me = participants
        .iter()
        .find(|p| p["puuid"].as_str() == Some(puuid.trim()))
        .ok_or_else(|| "Could not locate player in match details".to_string())?;

    let my_pid = me["participantId"].as_i64().unwrap_or(1);
    let my_team_id = me["teamId"].as_i64().unwrap_or(100);
    let my_pos = me["teamPosition"]
        .as_str()
        .filter(|s| !s.is_empty())
        .or_else(|| me["individualPosition"].as_str())
        .unwrap_or("MIDDLE")
        .to_string();

    let enemy_laner = participants
        .iter()
        .find(|p| {
            p["teamId"].as_i64() != Some(my_team_id)
                && (p["teamPosition"].as_str() == Some(my_pos.as_str())
                    || p["individualPosition"].as_str() == Some(my_pos.as_str()))
        })
        .or_else(|| participants.iter().find(|p| p["teamId"].as_i64() != Some(my_team_id)));

    let enemy_pid = enemy_laner
        .and_then(|e| e["participantId"].as_i64())
        .unwrap_or(-1);

    // Collect final core items owned by me & enemy to distinguish completed legendary purchases cleanly
    let collect_final_items = |p: &Value| -> HashSet<i64> {
        let mut set = HashSet::new();
        for slot in ["item0", "item1", "item2", "item3", "item4", "item5"] {
            if let Some(id) = p[slot].as_i64() {
                if !is_non_legendary_item(id) {
                    set.insert(id);
                }
            }
        }
        set
    };
    let my_final_items = collect_final_items(me);
    let enemy_final_items = enemy_laner
        .map(collect_final_items)
        .unwrap_or_default();

    let mut level6_at_sec: Option<i64> = None;
    let mut enemy_level6_at_sec: Option<i64> = None;
    let mut first_item_id: Option<i64> = None;
    let mut first_item_at_sec: Option<i64> = None;
    let mut enemy_first_item_at_sec: Option<i64> = None;
    let mut my_death_secs: Vec<i64> = Vec::new();
    let mut unspent_gold_deaths: Vec<i64> = Vec::new();
    let mut cs_at_10: i64 = 0;
    let mut cs_at_14: i64 = 0;

    let frames = timeline_json["info"]["frames"]
        .as_array()
        .cloned()
        .unwrap_or_default();

    let my_pid_key = my_pid.to_string();

    // First pass: levels, first items, CS@10/14, death timestamps + unspent gold
    for (frame_idx, frame) in frames.iter().enumerate() {
        let p_frame = &frame["participantFrames"][&my_pid_key];
        let cs = p_frame["minionsKilled"].as_i64().unwrap_or(0)
            + p_frame["jungleMinionsKilled"].as_i64().unwrap_or(0);
        if frame_idx == 10 {
            cs_at_10 = cs;
        } else if frame_idx == 14 {
            cs_at_14 = cs;
        }

        let prev_gold = if frame_idx > 0 {
            frames[frame_idx - 1]["participantFrames"][&my_pid_key]["currentGold"]
                .as_i64()
                .unwrap_or(0)
        } else {
            0
        };
        let frame_gold = p_frame["currentGold"].as_i64().unwrap_or(0);

        if let Some(events) = frame["events"].as_array() {
            for ev in events {
                let ev_type = ev["type"].as_str().unwrap_or("");
                let ts_sec = ev["timestamp"].as_i64().unwrap_or(0) / 1000;

                if ev_type == "LEVEL_UP" && ev["level"].as_i64() == Some(6) {
                    let pid = ev["participantId"].as_i64().unwrap_or(-1);
                    if pid == my_pid && level6_at_sec.is_none() {
                        level6_at_sec = Some(ts_sec);
                    } else if pid == enemy_pid && enemy_level6_at_sec.is_none() {
                        enemy_level6_at_sec = Some(ts_sec);
                    }
                } else if ev_type == "ITEM_PURCHASED" {
                    let pid = ev["participantId"].as_i64().unwrap_or(-1);
                    let item_id = ev["itemId"].as_i64().unwrap_or(0);
                    if pid == my_pid
                        && first_item_at_sec.is_none()
                        && !is_non_legendary_item(item_id)
                        && (my_final_items.is_empty() || my_final_items.contains(&item_id))
                    {
                        first_item_id = Some(item_id);
                        first_item_at_sec = Some(ts_sec);
                    } else if pid == enemy_pid
                        && enemy_first_item_at_sec.is_none()
                        && !is_non_legendary_item(item_id)
                        && (enemy_final_items.is_empty() || enemy_final_items.contains(&item_id))
                    {
                        enemy_first_item_at_sec = Some(ts_sec);
                    }
                } else if ev_type == "CHAMPION_KILL" && ev["victimId"].as_i64() == Some(my_pid) {
                    my_death_secs.push(ts_sec);
                    if prev_gold >= 1200 || frame_gold >= 1200 {
                        unspent_gold_deaths.push(ts_sec);
                    }
                }
            }
        }
    }

    // Second pass: 1st item fight window conversion (within +150s of first_item_at_sec)
    let mut window_takedowns = 0_i64;
    let mut window_objectives = 0_i64;
    if let Some(buy_sec) = first_item_at_sec {
        let win_end = buy_sec + 150;
        for frame in &frames {
            if let Some(events) = frame["events"].as_array() {
                for ev in events {
                    let ts_sec = ev["timestamp"].as_i64().unwrap_or(0) / 1000;
                    if ts_sec < buy_sec || ts_sec > win_end {
                        continue;
                    }
                    let ev_type = ev["type"].as_str().unwrap_or("");
                    if ev_type == "CHAMPION_KILL" {
                        let killer = ev["killerId"].as_i64() == Some(my_pid);
                        let assister = ev["assistingParticipantIds"]
                            .as_array()
                            .map(|arr| arr.iter().any(|v| v.as_i64() == Some(my_pid)))
                            .unwrap_or(false);
                        if killer || assister {
                            window_takedowns += 1;
                        }
                    } else if ev_type == "ELITE_MONSTER_KILL"
                        && ev["killerTeamId"].as_i64() == Some(my_team_id)
                    {
                        window_objectives += 1;
                    }
                }
            }
        }
    }

    let died_near_level6 = level6_at_sec
        .map(|l6| my_death_secs.iter().any(|d| (*d - l6).abs() <= 45))
        .unwrap_or(false);

    Ok(MatchAuditSummary {
        match_id,
        champion_name: me["championName"].as_str().unwrap_or("Unknown").to_string(),
        enemy_champion_name: enemy_laner
            .and_then(|e| e["championName"].as_str())
            .unwrap_or("Enemy Mid")
            .to_string(),
        lane_position: my_pos,
        win: me["win"].as_bool().unwrap_or(false),
        game_duration_sec: match_json["info"]["gameDuration"].as_i64().unwrap_or(0),
        kills: me["kills"].as_i64().unwrap_or(0),
        deaths: me["deaths"].as_i64().unwrap_or(0),
        assists: me["assists"].as_i64().unwrap_or(0),
        cs_at_10,
        cs_at_14,
        control_wards_bought: me["visionWardsBoughtInGame"].as_i64().unwrap_or(0),
        level6_at_sec,
        enemy_level6_at_sec,
        died_near_level6,
        first_item_id,
        first_item_at_sec,
        enemy_first_item_at_sec,
        first_item_window_takedowns: window_takedowns,
        first_item_window_objectives: window_objectives,
        unspent_gold_deaths,
    })
}

fn queue_id_to_label(queue_id: i64) -> String {
    match queue_id {
        420 => "Ranked Solo/Duo".to_string(),
        440 => "Ranked Flex".to_string(),
        400 => "Normal Draft".to_string(),
        480 => "Swiftplay".to_string(),
        450 => "ARAM".to_string(),
        _ => format!("Queue {queue_id}"),
    }
}

fn extract_patch_version(game_version: &str) -> String {
    let parts: Vec<&str> = game_version.split('.').collect();
    if parts.len() >= 2 {
        format!("{}.{}", parts[0], parts[1])
    } else {
        game_version.to_string()
    }
}

pub async fn fetch_recent_match_ids_impl(
    puuid: String,
    platform: String,
    count: usize,
    app_config_dir: Option<PathBuf>,
) -> Result<Vec<String>, String> {
    let (api_key, _) = resolve_api_key(app_config_dir).ok_or_else(|| {
        "No Riot API key configured. Add VITE_RGKEY or RIOT_API_KEY to .env.".to_string()
    })?;

    let regional = platform_to_regional(&platform);
    let clamped_count = count.clamp(1, 20);
    let ids_url = format!(
        "https://{regional}.api.riotgames.com/lol/match/v5/matches/by-puuid/{}/ids?start=0&count={clamped_count}",
        urlencoding::encode(puuid.trim())
    );

    let client = riot_http_client()?;
    let ids_resp = client
        .get(&ids_url)
        .header("X-Riot-Token", &api_key)
        .send()
        .await
        .map_err(|e| format!("Network error contacting Match-V5 IDs: {e}"))?;

    if !ids_resp.status().is_success() {
        return Err(map_riot_http_error(ids_resp.status(), "Match history lookup"));
    }

    ids_resp
        .json::<Vec<String>>()
        .await
        .map_err(|e| format!("Failed to parse match IDs: {e}"))
}

pub async fn fetch_match_build_timeline_impl(
    puuid: String,
    platform: String,
    match_id_opt: Option<String>,
    app_config_dir: Option<PathBuf>,
) -> Result<MatchBuildTimelinePayload, String> {
    let (api_key, _) = resolve_api_key(app_config_dir.clone()).ok_or_else(|| {
        "No Riot API key configured. Add VITE_RGKEY or RIOT_API_KEY to .env.".to_string()
    })?;

    let match_id = match match_id_opt {
        Some(id) if !id.trim().is_empty() => id.trim().to_string(),
        _ => {
            let ids = fetch_recent_match_ids_impl(puuid.clone(), platform.clone(), 1, app_config_dir).await?;
            ids.into_iter()
                .next()
                .ok_or_else(|| "No recent League matches found for this Riot ID.".to_string())?
        }
    };

    let regional = platform_to_regional(&platform);
    let client = riot_http_client()?;

    let match_url = format!(
        "https://{regional}.api.riotgames.com/lol/match/v5/matches/{match_id}"
    );
    let timeline_url = format!(
        "https://{regional}.api.riotgames.com/lol/match/v5/matches/{match_id}/timeline"
    );

    let (match_json, timeline_json) = tokio::try_join!(
        riot_get_json(&client, &match_url, &api_key, "Match details"),
        riot_get_json(&client, &timeline_url, &api_key, "Match timeline")
    )?;

    parse_match_build_payload(puuid.trim(), match_id, &match_json, &timeline_json)
}

/// Converts raw Match-V5 match + timeline JSON into the build/compare payload centered on `puuid`.
fn parse_match_build_payload(
    puuid: &str,
    match_id: String,
    match_json: &Value,
    timeline_json: &Value,
) -> Result<MatchBuildTimelinePayload, String> {
    let info = &match_json["info"];
    let participants = info["participants"]
        .as_array()
        .ok_or_else(|| "Match details missing participants".to_string())?;

    let me = participants
        .iter()
        .find(|p| p["puuid"].as_str() == Some(puuid.trim()))
        .ok_or_else(|| "Could not locate player in match details".to_string())?;

    let my_pid = me["participantId"].as_i64().unwrap_or(1);
    let my_team_id = me["teamId"].as_i64().unwrap_or(100);
    let my_pos = me["teamPosition"]
        .as_str()
        .filter(|s| !s.is_empty())
        .or_else(|| me["individualPosition"].as_str())
        .unwrap_or("MIDDLE")
        .to_string();

    let mut ally_pids: HashSet<i64> = HashSet::new();
    let mut enemy_pids: HashSet<i64> = HashSet::new();
    let mut brief_participants: Vec<MatchParticipantBrief> = Vec::new();

    for p in participants {
        let pid = p["participantId"].as_i64().unwrap_or(0);
        let team_id = p["teamId"].as_i64().unwrap_or(100);
        if team_id == my_team_id {
            ally_pids.insert(pid);
        } else {
            enemy_pids.insert(pid);
        }
        let r_name = p["riotIdGameName"]
            .as_str()
            .filter(|s| !s.is_empty())
            .or_else(|| p["summonerName"].as_str())
            .unwrap_or("Player");
        brief_participants.push(MatchParticipantBrief {
            riot_id: r_name.to_string(),
            champion_name: p["championName"].as_str().unwrap_or("Unknown").to_string(),
            team_id,
            is_me: pid == my_pid,
        });
    }

    let enemy_laner = participants
        .iter()
        .find(|p| {
            p["teamId"].as_i64() != Some(my_team_id)
                && (p["teamPosition"].as_str() == Some(my_pos.as_str())
                    || p["individualPosition"].as_str() == Some(my_pos.as_str()))
        })
        .or_else(|| participants.iter().find(|p| p["teamId"].as_i64() != Some(my_team_id)));

    let final_items: Vec<i64> = ["item0", "item1", "item2", "item3", "item4", "item5", "item6"]
        .iter()
        .map(|slot| me[*slot].as_i64().unwrap_or(0))
        .collect();

    // Parse runes / perks
    let perks = &me["perks"];
    let styles = perks["styles"].as_array();
    let primary_style = styles.and_then(|s| s.first());
    let sub_style = styles.and_then(|s| s.get(1));

    let extract_perks = |style: Option<&Value>| -> Vec<i64> {
        style
            .and_then(|s| s["selections"].as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|sel| sel["perk"].as_i64())
                    .collect()
            })
            .unwrap_or_default()
    };

    let stat_perks = &perks["statPerks"];
    let runes = MatchRunesSetup {
        primary_style_id: primary_style
            .and_then(|s| s["style"].as_i64())
            .unwrap_or(8000),
        sub_style_id: sub_style.and_then(|s| s["style"].as_i64()).unwrap_or(8100),
        primary_perk_ids: extract_perks(primary_style),
        sub_perk_ids: extract_perks(sub_style),
        stat_shard_ids: vec![
            stat_perks["offense"].as_i64().unwrap_or(5008),
            stat_perks["flex"].as_i64().unwrap_or(5008),
            stat_perks["defense"].as_i64().unwrap_or(5001),
        ],
    };

    // Walk timeline frames to compute cumulative Markovian state + item/skill events
    let raw_frames = timeline_json["info"]["frames"]
        .as_array()
        .cloned()
        .unwrap_or_default();

    let mut frames_out: Vec<TimelineGameState> = Vec::with_capacity(raw_frames.len());
    let mut item_events: Vec<ItemPurchaseEvent> = Vec::new();
    let mut skill_events: Vec<SkillLevelUpEvent> = Vec::new();
    let mut skill_level_counter: i64 = 0;

    let mut kill_diff: i64 = 0;
    let mut turret_diff: i64 = 0;
    let mut inhibitor_diff: i64 = 0;
    let mut dragon_diff: i64 = 0;
    let mut voidgrub_diff: i64 = 0;
    let mut herald_diff: i64 = 0;
    let mut baron_diff: i64 = 0;
    let mut elder_diff: i64 = 0;

    let my_pid_key = my_pid.to_string();
    let mut player_frames: Vec<PlayerFrameStat> = Vec::with_capacity(raw_frames.len());
    let mut objective_events: Vec<ObjectiveEvent> = Vec::new();
    let mut death_events: Vec<i64> = Vec::new();

    for frame in &raw_frames {
        let frame_ts_sec = frame["timestamp"].as_i64().unwrap_or(0) / 1000;

        if let Some(events) = frame["events"].as_array() {
            for ev in events {
                let ev_type = ev["type"].as_str().unwrap_or("");
                let ts_sec = ev["timestamp"].as_i64().unwrap_or(0) / 1000;

                match ev_type {
                    "CHAMPION_KILL" => {
                        let killer_id = ev["killerId"].as_i64().unwrap_or(0);
                        let victim_id = ev["victimId"].as_i64().unwrap_or(0);
                        if victim_id == my_pid {
                            death_events.push(ts_sec);
                        }
                        if ally_pids.contains(&killer_id) {
                            kill_diff += 1;
                        } else if enemy_pids.contains(&killer_id) {
                            kill_diff -= 1;
                        } else if enemy_pids.contains(&victim_id) {
                            kill_diff += 1;
                        } else if ally_pids.contains(&victim_id) {
                            kill_diff -= 1;
                        }
                    }
                    "BUILDING_KILL" => {
                        // teamId in BUILDING_KILL is the team whose building was destroyed
                        let lost_team_id = ev["teamId"].as_i64().unwrap_or(0);
                        let delta = if lost_team_id == my_team_id { -1 } else { 1 };
                        let building_kind = match ev["buildingType"].as_str().unwrap_or("") {
                            "TOWER_BUILDING" => "tower",
                            "INHIBITOR_BUILDING" => "inhibitor",
                            _ => "",
                        };
                        if !building_kind.is_empty() && lost_team_id != 0 {
                            objective_events.push(ObjectiveEvent {
                                timestamp_sec: ts_sec,
                                kind: building_kind.to_string(),
                                by_my_team: lost_team_id != my_team_id,
                            });
                        }
                        match ev["buildingType"].as_str().unwrap_or("") {
                            "TOWER_BUILDING" => turret_diff += delta,
                            "INHIBITOR_BUILDING" => inhibitor_diff += delta,
                            _ => {}
                        }
                    }
                    "ELITE_MONSTER_KILL" => {
                        let killer_team = ev["killerTeamId"].as_i64().unwrap_or(0);
                        let delta = if killer_team == my_team_id {
                            1
                        } else if killer_team != 0 {
                            -1
                        } else {
                            0
                        };
                        let monster_type = ev["monsterType"].as_str().unwrap_or("");
                        let monster_sub = ev["monsterSubType"].as_str().unwrap_or("");
                        let objective_kind = match monster_type {
                            "DRAGON" if monster_sub == "ELDER_DRAGON" => "elder",
                            "DRAGON" => "dragon",
                            "HORDE" => "voidgrub",
                            "RIFTHERALD" => "herald",
                            "BARON_NASHOR" => "baron",
                            "ATAKHAN" => "atakhan",
                            _ => "",
                        };
                        if !objective_kind.is_empty() && killer_team != 0 {
                            objective_events.push(ObjectiveEvent {
                                timestamp_sec: ts_sec,
                                kind: objective_kind.to_string(),
                                by_my_team: killer_team == my_team_id,
                            });
                        }
                        match monster_type {
                            "DRAGON" => {
                                if monster_sub == "ELDER_DRAGON" {
                                    elder_diff += delta;
                                } else {
                                    dragon_diff += delta;
                                }
                            }
                            "HORDE" => voidgrub_diff += delta,
                            "RIFTHERALD" => herald_diff += delta,
                            "BARON_NASHOR" => baron_diff += delta,
                            _ => {}
                        }
                    }
                    "ITEM_PURCHASED" => {
                        if ev["participantId"].as_i64() == Some(my_pid) {
                            let item_id = ev["itemId"].as_i64().unwrap_or(0);
                            if item_id > 0 {
                                item_events.push(ItemPurchaseEvent {
                                    timestamp_sec: ts_sec,
                                    item_id,
                                });
                            }
                        }
                    }
                    "ITEM_UNDO" => {
                        if ev["participantId"].as_i64() == Some(my_pid) {
                            let before_id = ev["beforeId"].as_i64().unwrap_or(0);
                            if before_id > 0 {
                                if let Some(pos) =
                                    item_events.iter().rposition(|e| e.item_id == before_id)
                                {
                                    item_events.remove(pos);
                                }
                            }
                        }
                    }
                    "SKILL_LEVEL_UP" => {
                        if ev["participantId"].as_i64() == Some(my_pid)
                            && ev["levelUpType"].as_str().unwrap_or("NORMAL") == "NORMAL"
                        {
                            let slot = ev["skillSlot"].as_i64().unwrap_or(0);
                            if (1..=4).contains(&slot) {
                                skill_level_counter += 1;
                                skill_events.push(SkillLevelUpEvent {
                                    level: skill_level_counter,
                                    skill_slot: slot,
                                    timestamp_sec: ts_sec,
                                });
                            }
                        }
                    }
                    _ => {}
                }
            }
        }

        let mut ally_gold: i64 = 0;
        let mut enemy_gold: i64 = 0;
        let mut ally_xp: i64 = 0;
        let mut enemy_xp: i64 = 0;
        let mut ally_level: i64 = 0;
        let mut enemy_level: i64 = 0;

        if let Some(p_frames) = frame["participantFrames"].as_object() {
            for (pid_str, pf) in p_frames {
                if let Ok(pid) = pid_str.parse::<i64>() {
                    let g = pf["totalGold"].as_i64().unwrap_or(0);
                    let xp = pf["xp"].as_i64().unwrap_or(0);
                    let lvl = pf["level"].as_i64().unwrap_or(1);
                    if ally_pids.contains(&pid) {
                        ally_gold += g;
                        ally_xp += xp;
                        ally_level += lvl;
                    } else if enemy_pids.contains(&pid) {
                        enemy_gold += g;
                        enemy_xp += xp;
                        enemy_level += lvl;
                    }
                }
            }
        }

        let my_frame = &frame["participantFrames"][&my_pid_key];
        if my_frame.is_object() {
            player_frames.push(PlayerFrameStat {
                timestamp_sec: frame_ts_sec,
                current_gold: my_frame["currentGold"].as_i64().unwrap_or(0),
                total_gold: my_frame["totalGold"].as_i64().unwrap_or(0),
                xp: my_frame["xp"].as_i64().unwrap_or(0),
                level: my_frame["level"].as_i64().unwrap_or(1),
                minions_killed: my_frame["minionsKilled"].as_i64().unwrap_or(0),
                jungle_minions_killed: my_frame["jungleMinionsKilled"].as_i64().unwrap_or(0),
            });
        }

        frames_out.push(TimelineGameState {
            timestamp_sec: frame_ts_sec,
            gold_diff: ally_gold - enemy_gold,
            xp_diff: ally_xp - enemy_xp,
            level_diff: ally_level - enemy_level,
            kill_diff,
            turret_diff,
            inhibitor_diff,
            dragon_diff,
            voidgrub_diff,
            herald_diff,
            baron_diff,
            elder_diff,
        });
    }

    let queue_id = info["queueId"].as_i64().unwrap_or(420);
    let game_version = info["gameVersion"].as_str().unwrap_or("16.23");
    let cs = me["totalMinionsKilled"].as_i64().unwrap_or(0)
        + me["neutralMinionsKilled"].as_i64().unwrap_or(0);

    Ok(MatchBuildTimelinePayload {
        match_id,
        patch: extract_patch_version(game_version),
        queue_id,
        queue_label: queue_id_to_label(queue_id),
        game_creation_ms: info["gameCreation"].as_i64().unwrap_or(0),
        game_duration_sec: info["gameDuration"].as_i64().unwrap_or(0),
        win: me["win"].as_bool().unwrap_or(false),
        champion_name: me["championName"].as_str().unwrap_or("Unknown").to_string(),
        champion_id: me["championId"].as_i64().unwrap_or(0),
        role: my_pos,
        kills: me["kills"].as_i64().unwrap_or(0),
        deaths: me["deaths"].as_i64().unwrap_or(0),
        assists: me["assists"].as_i64().unwrap_or(0),
        cs,
        gold_earned: me["goldEarned"].as_i64().unwrap_or(0),
        summoner1_id: me["summoner1Id"].as_i64().unwrap_or(4),
        summoner2_id: me["summoner2Id"].as_i64().unwrap_or(11),
        final_items,
        enemy_champion_name: enemy_laner
            .and_then(|e| e["championName"].as_str())
            .unwrap_or("Enemy")
            .to_string(),
        participants: brief_participants,
        frames: frames_out,
        item_events,
        skill_events,
        runes,
        player_puuid: puuid.to_string(),
        player_frames,
        objective_events,
        death_events,
    })
}

/// Paged Match-V5 ID listing (up to 100 per page), optionally filtered by queue (420 = Ranked Solo/Duo).
pub async fn fetch_match_ids_page_impl(
    puuid: String,
    platform: String,
    start: usize,
    count: usize,
    queue: Option<i64>,
    app_config_dir: Option<PathBuf>,
) -> Result<Vec<String>, String> {
    let (api_key, _) = resolve_api_key(app_config_dir).ok_or_else(|| {
        "No Riot API key configured. Add VITE_RGKEY or RIOT_API_KEY to .env.".to_string()
    })?;
    let regional = platform_to_regional(&platform);
    let clamped_count = count.clamp(1, 100);
    let queue_param = queue.map(|q| format!("&queue={q}")).unwrap_or_default();
    let url = format!(
        "https://{regional}.api.riotgames.com/lol/match/v5/matches/by-puuid/{}/ids?start={start}&count={clamped_count}{queue_param}",
        urlencoding::encode(puuid.trim())
    );
    let client = riot_http_client()?;
    let json = riot_get_json(&client, &url, &api_key, "Match history lookup").await?;
    serde_json::from_value::<Vec<String>>(json).map_err(|e| format!("Failed to parse match IDs: {e}"))
}

fn normalize_champion_key(name: &str) -> String {
    name.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect::<String>()
        .to_ascii_lowercase()
}

/// Fetches match details first and only downloads the (large) timeline when the tracked player
/// was on `champion_name` (Data Dragon id such as "Graves" or "MonkeyKing"). Returns `None` otherwise.
pub async fn fetch_champion_match_timeline_impl(
    puuid: String,
    platform: String,
    match_id: String,
    champion_name: String,
    app_config_dir: Option<PathBuf>,
) -> Result<Option<MatchBuildTimelinePayload>, String> {
    let (api_key, _) = resolve_api_key(app_config_dir).ok_or_else(|| {
        "No Riot API key configured. Add VITE_RGKEY or RIOT_API_KEY to .env.".to_string()
    })?;
    let regional = platform_to_regional(&platform);
    let client = riot_http_client()?;
    let match_id = match_id.trim().to_string();

    let match_url = format!("https://{regional}.api.riotgames.com/lol/match/v5/matches/{match_id}");
    let match_json = riot_get_json(&client, &match_url, &api_key, "Match details").await?;

    let wanted = normalize_champion_key(&champion_name);
    let player_champ = match_json["info"]["participants"]
        .as_array()
        .and_then(|ps| ps.iter().find(|p| p["puuid"].as_str() == Some(puuid.trim())))
        .and_then(|p| p["championName"].as_str())
        .map(normalize_champion_key);

    if player_champ.as_deref() != Some(wanted.as_str()) {
        return Ok(None);
    }

    let timeline_url =
        format!("https://{regional}.api.riotgames.com/lol/match/v5/matches/{match_id}/timeline");
    let timeline_json = riot_get_json(&client, &timeline_url, &api_key, "Match timeline").await?;

    parse_match_build_payload(puuid.trim(), match_id, &match_json, &timeline_json).map(Some)
}

pub async fn fetch_summoner_ranked_profile_impl(
    puuid: String,
    platform: String,
    app_config_dir: Option<PathBuf>,
) -> Result<SummonerRankedProfile, String> {
    let (api_key, _) = resolve_api_key(app_config_dir).ok_or_else(|| {
        "No Riot API key configured. Add VITE_RGKEY or RIOT_API_KEY to .env.".to_string()
    })?;

    let plat = platform.to_ascii_lowercase();
    let encoded_puuid = urlencoding::encode(puuid.trim());
    let client = riot_http_client()?;

    let summoner_url = format!(
        "https://{plat}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/{encoded_puuid}"
    );
    let s_resp = client
        .get(&summoner_url)
        .header("X-Riot-Token", &api_key)
        .send()
        .await
        .map_err(|e| format!("Network error contacting Summoner-V4: {e}"))?;

    if !s_resp.status().is_success() {
        return Err(map_riot_http_error(s_resp.status(), "Summoner profile lookup"));
    }

    let s_json: Value = s_resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Summoner-V4 response: {e}"))?;

    let profile_icon_id = s_json["profileIconId"].as_i64().unwrap_or(29);
    let summoner_level = s_json["summonerLevel"].as_i64().unwrap_or(1);
    let encrypted_summoner_id = s_json["id"].as_str().map(|s| s.to_string());

    // Prefer League-V4 by-puuid; fall back to by-summoner if needed
    let league_puuid_url = format!(
        "https://{plat}.api.riotgames.com/lol/league/v4/entries/by-puuid/{encoded_puuid}"
    );
    let mut l_resp = client
        .get(&league_puuid_url)
        .header("X-Riot-Token", &api_key)
        .send()
        .await
        .map_err(|e| format!("Network error contacting League-V4: {e}"))?;

    if !l_resp.status().is_success() {
        if let Some(sid) = encrypted_summoner_id {
            let league_sid_url = format!(
                "https://{plat}.api.riotgames.com/lol/league/v4/entries/by-summoner/{}",
                urlencoding::encode(&sid)
            );
            l_resp = client
                .get(&league_sid_url)
                .header("X-Riot-Token", &api_key)
                .send()
                .await
                .map_err(|e| format!("Network error contacting League-V4 fallback: {e}"))?;
        }
    }

    let mut queues: Vec<RankedQueueEntry> = Vec::new();
    if l_resp.status().is_success() {
        if let Ok(arr) = l_resp.json::<Vec<Value>>().await {
            for entry in arr {
                queues.push(RankedQueueEntry {
                    queue_type: entry["queueType"]
                        .as_str()
                        .unwrap_or("RANKED_SOLO_5x5")
                        .to_string(),
                    tier: entry["tier"].as_str().unwrap_or("UNRANKED").to_string(),
                    rank: entry["rank"].as_str().unwrap_or("").to_string(),
                    league_points: entry["leaguePoints"].as_i64().unwrap_or(0),
                    wins: entry["wins"].as_i64().unwrap_or(0),
                    losses: entry["losses"].as_i64().unwrap_or(0),
                });
            }
        }
    }

    Ok(SummonerRankedProfile {
        puuid,
        profile_icon_id,
        summoner_level,
        queues,
    })
}
