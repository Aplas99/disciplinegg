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
