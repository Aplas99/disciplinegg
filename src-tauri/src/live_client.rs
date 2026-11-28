use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const LIVE_CLIENT_URL: &str = "https://127.0.0.1:2999/liveclientdata/allgamedata";

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LiveItemInfo {
    pub item_id: i64,
    pub display_name: String,
    pub price: i64,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LivePlayerSummary {
    pub champion_name: String,
    pub riot_id: String,
    pub position: String,
    pub team: String,
    pub level: u32,
    pub items: Vec<LiveItemInfo>,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LiveClientSnapshot {
    pub in_game: bool,
    pub game_time_sec: f64,
    pub game_mode: String,
    pub active_champion_name: String,
    pub active_position: String,
    pub active_level: u32,
    pub current_gold: f64,
    pub active_items: Vec<LiveItemInfo>,
    pub enemy_laner_name: Option<String>,
    pub enemy_laner_items: Vec<LiveItemInfo>,
    pub enemy_team: Vec<LivePlayerSummary>,
    pub ally_team: Vec<LivePlayerSummary>,
    pub level6_just_reached: bool,
    pub first_item_just_bought: Option<LiveItemInfo>,
    pub enemy_item_just_bought: Option<LiveItemInfo>,
    pub unspent_gold_alert: bool,
}

#[derive(Default)]
pub struct LiveClientState {
    pub latest: Mutex<LiveClientSnapshot>,
}

struct PollerTracker {
    was_in_game: bool,
    last_level: u32,
    first_item_triggered: bool,
    unspent_gold_notified: bool,
    seen_enemy_major_items: HashSet<i64>,
}

impl Default for PollerTracker {
    fn default() -> Self {
        Self {
            was_in_game: false,
            last_level: 0,
            first_item_triggered: false,
            unspent_gold_notified: false,
            seen_enemy_major_items: HashSet::new(),
        }
    }
}

fn parse_items(val: &Value) -> Vec<LiveItemInfo> {
    val.as_array()
        .map(|arr| {
            arr.iter()
                .map(|item| LiveItemInfo {
                    item_id: item["itemID"].as_i64().unwrap_or(0),
                    display_name: item["displayName"].as_str().unwrap_or("").to_string(),
                    price: item["price"].as_i64().unwrap_or(0),
                })
                .filter(|i| i.item_id > 0)
                .collect()
        })
        .unwrap_or_default()
}

fn is_major_completed_item(item: &LiveItemInfo) -> bool {
    // Most completed legendary items cost >= 2400g (Rocketbelt 2600g, Malignance 2700g, etc.)
    // Excludes boots (<= 1100g) and components.
    item.price >= 2400
}

fn is_enemy_spike_item(item: &LiveItemInfo) -> bool {
    item.price >= 2400
        || matches!(
            item.display_name.as_str(),
            "Serrated Dirk" | "Lost Chapter" | "Hextech Alternator" | "Fated Ashes"
        )
}

pub fn spawn_live_client_poller(app: AppHandle, shared: Arc<LiveClientState>) {
    tauri::async_runtime::spawn(async move {
        // Strictly scoped to Riot's local game client endpoint on 127.0.0.1:2999
        // which serves Riot's self-signed localhost TLS certificate.
        let client = match reqwest::Client::builder()
            .danger_accept_invalid_certs(true)
            .timeout(Duration::from_secs(2))
            .build()
        {
            Ok(c) => c,
            Err(_) => return,
        };

        let mut tracker = PollerTracker::default();

        loop {
            let poll_result = client.get(LIVE_CLIENT_URL).send().await;

            match poll_result {
                Ok(resp) if resp.status().is_success() => {
                    if let Ok(json) = resp.json::<Value>().await {
                        let snapshot = build_snapshot(&json, &mut tracker);
                        if let Ok(mut guard) = shared.latest.lock() {
                            *guard = snapshot.clone();
                        }
                        let _ = app.emit("live-game-update", &snapshot);
                    }
                    tokio::time::sleep(Duration::from_millis(1500)).await;
                }
                _ => {
                    if tracker.was_in_game {
                        tracker = PollerTracker::default();
                        let empty = LiveClientSnapshot::default();
                        if let Ok(mut guard) = shared.latest.lock() {
                            *guard = empty.clone();
                        }
                        let _ = app.emit("live-game-update", &empty);
                    }
                    tokio::time::sleep(Duration::from_secs(4)).await;
                }
            }
        }
    });
}

fn build_snapshot(json: &Value, tracker: &mut PollerTracker) -> LiveClientSnapshot {
    let active_player = &json["activePlayer"];
    let game_data = &json["gameData"];
    let all_players = json["allPlayers"].as_array().cloned().unwrap_or_default();

    let game_time_sec = game_data["gameTime"].as_f64().unwrap_or(0.0);
    let game_mode = game_data["gameMode"]
        .as_str()
        .unwrap_or("CLASSIC")
        .to_string();

    let active_level = active_player["level"].as_u64().unwrap_or(1) as u32;
    let current_gold = active_player["currentGold"].as_f64().unwrap_or(0.0);
    let active_riot_id = active_player["riotId"]
        .as_str()
        .or_else(|| active_player["summonerName"].as_str())
        .unwrap_or("");

    let mut active_team = "ORDER".to_string();
    let mut active_champ = String::new();
    let mut active_pos = "MIDDLE".to_string();
    let mut active_items: Vec<LiveItemInfo> = Vec::new();
    let mut parsed_players: Vec<LivePlayerSummary> = Vec::new();

    for p in &all_players {
        let riot_id = p["riotId"]
            .as_str()
            .or_else(|| p["summonerName"].as_str())
            .unwrap_or("")
            .to_string();
        let champ = p["championName"].as_str().unwrap_or("").to_string();
        let pos = p["position"].as_str().unwrap_or("").to_string();
        let team = p["team"].as_str().unwrap_or("ORDER").to_string();
        let level = p["level"].as_u64().unwrap_or(1) as u32;
        let items = parse_items(&p["items"]);

        if !active_riot_id.is_empty() && riot_id.eq_ignore_ascii_case(active_riot_id) {
            active_team = team.clone();
            active_champ = champ.clone();
            if !pos.is_empty() {
                active_pos = pos.clone();
            }
            active_items = items.clone();
        }

        parsed_players.push(LivePlayerSummary {
            champion_name: champ,
            riot_id,
            position: pos,
            team,
            level,
            items,
        });
    }

    let ally_team: Vec<LivePlayerSummary> = parsed_players
        .iter()
        .filter(|p| p.team == active_team)
        .cloned()
        .collect();
    let enemy_team: Vec<LivePlayerSummary> = parsed_players
        .iter()
        .filter(|p| p.team != active_team)
        .cloned()
        .collect();

    let enemy_laner = enemy_team
        .iter()
        .find(|p| !p.position.is_empty() && p.position.eq_ignore_ascii_case(&active_pos))
        .or_else(|| enemy_team.first());

    let enemy_laner_name = enemy_laner.map(|p| p.champion_name.clone());
    let enemy_laner_items = enemy_laner.map(|p| p.items.clone()).unwrap_or_default();

    // Detect transitions
    let level6_just_reached =
        tracker.was_in_game && tracker.last_level < 6 && active_level >= 6;

    let mut first_item_just_bought = None;
    if !tracker.first_item_triggered {
        if let Some(item) = active_items.iter().find(|i| is_major_completed_item(i)) {
            tracker.first_item_triggered = true;
            first_item_just_bought = Some(item.clone());
        }
    }

    let mut enemy_item_just_bought = None;
    for item in &enemy_laner_items {
        if is_enemy_spike_item(item) && tracker.seen_enemy_major_items.insert(item.item_id) {
            if tracker.was_in_game {
                enemy_item_just_bought = Some(item.clone());
            }
        }
    }

    // Warn once when sitting on >= 1300g before 1st item is completed (after 4:00)
    let mut unspent_gold_alert = false;
    if !tracker.first_item_triggered && game_time_sec >= 240.0 {
        if current_gold >= 1300.0 && !tracker.unspent_gold_notified {
            tracker.unspent_gold_notified = true;
            unspent_gold_alert = true;
        } else if current_gold < 500.0 {
            tracker.unspent_gold_notified = false;
        }
    }

    tracker.was_in_game = true;
    tracker.last_level = active_level;

    LiveClientSnapshot {
        in_game: true,
        game_time_sec,
        game_mode,
        active_champion_name: active_champ,
        active_position: active_pos,
        active_level,
        current_gold,
        active_items,
        enemy_laner_name,
        enemy_laner_items,
        enemy_team,
        ally_team,
        level6_just_reached,
        first_item_just_bought,
        enemy_item_just_bought,
        unspent_gold_alert,
    }
}
