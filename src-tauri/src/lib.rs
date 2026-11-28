mod live_client;
mod riot;

use live_client::{spawn_live_client_poller, LiveClientSnapshot, LiveClientState};
use riot::{
    fetch_latest_match_audit_impl, fetch_live_spectator_impl, load_dotenv_files,
    lookup_account_impl, resolve_api_key, MatchAuditSummary, RiotAccount, RiotStatus,
    SpectatorMatch,
};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};

fn app_cfg_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok()
}

#[tauri::command]
fn get_riot_status(app: AppHandle, live_state: State<'_, Arc<LiveClientState>>) -> RiotStatus {
    let key_info = resolve_api_key(app_cfg_dir(&app));
    let live_connected = live_state
        .latest
        .lock()
        .map(|s| s.in_game)
        .unwrap_or(false);

    RiotStatus {
        api_key_configured: key_info.is_some(),
        key_source: key_info.map(|(_, src)| src.to_string()).unwrap_or_default(),
        live_client_connected: live_connected,
        platform_os: std::env::consts::OS.to_string(),
    }
}

#[tauri::command]
fn get_live_client_snapshot(live_state: State<'_, Arc<LiveClientState>>) -> LiveClientSnapshot {
    live_state
        .latest
        .lock()
        .map(|s| s.clone())
        .unwrap_or_default()
}

#[tauri::command]
async fn lookup_riot_account(
    app: AppHandle,
    game_name: String,
    tag_line: String,
    platform: String,
) -> Result<RiotAccount, String> {
    lookup_account_impl(game_name, tag_line, platform, app_cfg_dir(&app)).await
}

#[tauri::command]
async fn fetch_live_spectator(
    app: AppHandle,
    puuid: String,
    platform: String,
) -> Result<Option<SpectatorMatch>, String> {
    fetch_live_spectator_impl(puuid, platform, app_cfg_dir(&app)).await
}

#[tauri::command]
async fn fetch_latest_match_audit(
    app: AppHandle,
    puuid: String,
    platform: String,
) -> Result<MatchAuditSummary, String> {
    fetch_latest_match_audit_impl(puuid, platform, app_cfg_dir(&app)).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let live_state = Arc::new(LiveClientState::default());
    let live_state_for_poller = Arc::clone(&live_state);

    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .manage(live_state)
        .setup(move |app| {
            load_dotenv_files(app.path().app_config_dir().ok());
            spawn_live_client_poller(app.handle().clone(), live_state_for_poller);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_riot_status,
            get_live_client_snapshot,
            lookup_riot_account,
            fetch_live_spectator,
            fetch_latest_match_audit,
        ])
        .run(tauri::generate_context!())
        .expect("error while running DisciplineGG desktop app");
}
