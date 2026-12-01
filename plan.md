# DisciplineGG — Project Plan & Tauri + Riot API Roadmap

> **Mission:** Turn League of Legends ranked sessions into a fast, lightweight, desktop-first accountability system—prioritizing repeatable fundamentals (**Level 6 power spikes**, **first-item bought fight windows**, **champion identity**, and **matchup-specific discipline**) over short-term LP outcomes.

---

## 1. Core Tenets & Architecture Strategy

### Core Tenet: Strict macOS & Windows Parity
Every feature in DisciplineGG must work identically on **macOS** (Apple Silicon & Intel, `WKWebView`) and **Windows** (`Windows 10/11`, `WebView2`) from day one—never treated as an afterthought:
- **Zero OS-Specific Code Paths Without Parity**: All file paths use Rust `PathBuf` + Tauri `app_config_dir()` (`~/Library/Application Support/com.disciplinegg.app/` on macOS, `%APPDATA%\com.disciplinegg.app\` on Windows); Riot local telemetry binds strictly to IPv4 `127.0.0.1:2999` (avoiding Windows `localhost` IPv6 `::1` fallback delays).
- **WebView Engine Parity (`WKWebView` ↔ `WebView2`)**: Every modern web feature (native `<dialog closedby="any">`, `popover="manual"`, `light-dark()`, `scrollbar-color`, `:user-invalid`) ships with Safari/WKWebView-safe fallbacks so macOS and Windows render and behave identically.
- **Native Packaging & Notifications Parity**: Ships both macOS (`.app`/`.dmg`) and Windows (`.msi`/`.exe` NSIS + multi-size `icon.ico`) bundles with native OS notifications via `tauri-plugin-notification` and OS-neutral shortcut bindings.
- **Dual-OS CI Gate**: GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs `npm test`, `npm run build`, and `cargo check` on both `macos-latest` and `windows-latest` on every push.

### Desktop-First Architecture (Tauri v2 + Rust)

DisciplineGG is built as a **desktop-first Tauri v2 + Rust application**, with the static web build as a secondary fallback:

- **Native Rust Core (`src-tauri/`)**:
  - Polls Riot's official local **Live Client Data API (`https://127.0.0.1:2999/liveclientdata/allgamedata`)** directly on a background `tokio` task (handling Riot's self-signed localhost TLS cert natively—no separate Node/WebSocket bridge server required).
  - Proxies Riot Developer REST APIs (**Account-V1**, **Spectator-V5**, **Match-V5 + Timeline**) directly in Rust, reading the API key from `.env` (`RIOT_API_KEY` or `VITE_RGKEY`) so the key is **never exposed to or bundled inside the frontend webview**.
  - Dispatches **native OS notifications** (`tauri-plugin-notification`) and runs at ~30–60 MB RAM with near-zero CPU overhead while League is running.
- **Shared React 19 + TypeScript + Vite Frontend (`src/`)**:
  - Powers the Tauri desktop window *and* remains buildable as a standard web PWA (`npm run build`).
  - Integrates **Riot Data Dragon (`ddragon.leagueoflegends.com`)** directly for full ~170-champion portraits, exact rank-by-rank Q/W/E/R cooldowns, and current-patch item costs.

```
┌──────────────────────────────────────────────────────────────────────────┐
│                 DisciplineGG Desktop App (Tauri v2 + Rust)               │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │  React 19 + TypeScript UI (WKWebView / WebView2, also builds Web)  │  │
│  │  • Command Center · Live Game HUD · Champion Vault · Matchups      │  │
│  │  • Direct Riot Data Dragon CDN (portraits, cooldowns, items)       │  │
│  └──────────────────────────┬───────────────────────────▲─────────────┘  │
│                             │ Tauri IPC invoke()        │ Tauri Events   │
│  ┌──────────────────────────▼───────────────────────────┴─────────────┐  │
│  │  Rust Native Backend (src-tauri/src/)                              │  │
│  │  • Native OS Notifications (tauri-plugin-notification)             │  │
│  │  • riot.rs: Account-V1 · Spectator-V5 · Match-V5 Timeline Auditor  │  │
│  │  • live_client.rs: Background 127.0.0.1:2999 Poller (1.5s active)  │  │
│  │  • Secret key loaded from .env (VITE_RGKEY / RIOT_API_KEY)         │  │
│  └──────────────┬───────────────────────────────────┬─────────────────┘  │
└─────────────────┼───────────────────────────────────┼────────────────────┘
                  ▼                                   ▼
   ┌─────────────────────────────┐     ┌────────────────────────────────┐
   │ Local League Client (2999)  │     │ Riot Games Cloud APIs          │
   │ 127.0.0.1:2999/liveclient   │     │ api.riotgames.com (v1 / v5)    │
   └─────────────────────────────┘     └────────────────────────────────┘
```

---

## 2. Current State (v1.0 → v1.5 Transition)

### Completed in v1.0
- Core Mid-lane domain model ([`src/types/discipline.ts`](src/types/discipline.ts)) and 6 detailed starter champion profiles + 6 matchup sheets ([`src/data/midPoolSeed.ts`](src/data/midPoolSeed.ts)).
- Five full views: Command Center, Second-Monitor Live HUD, Champion Profiles Vault, Matchup Notes Ledger, and Notifications Center.
- Post-Game Discipline Review `<dialog>` grading 4 fundamental pillars independently of Win/Loss and auto-appending lessons to Matchup Notes.
- Synthesized Web Audio chimes, optional Web Speech voice callouts, top-layer `popover="manual"` toasts, spaced-repetition matchup review scheduler, and 7 passing Vitest unit tests.

### Completed in v1.5 (Desktop + Riot API Core + Champion Guide Profiles)
- **Tauri v2 + Rust Desktop Shell (`src-tauri/`)** with native OS notifications and macOS/Windows parity CI.
- **Data Dragon Integration (`src/services/ddragon.ts`)**: All ~170 champions, official portraits, exact Q/W/E/R cooldowns, and live patch item gold costs + icons.
- **Rust Riot API Commands (`src-tauri/src/riot.rs`)**:
  - `Account-V1` Riot ID linking (`GameName#TAG` → `puuid`).
  - `Spectator-V5` 1-click live match detection (your champ + enemy team + inferred lane opponent).
  - `Match-V5 + Timeline` post-game discipline auditor (exact Level 6 race timestamp, 1st-item completion + 2:30 fight window conversion, and unspent-gold death detection).
- **Rust Local Live Client Poller (`src-tauri/src/live_client.rs`)**:
  - Streams live `gameTime`, `level`, `currentGold`, `items`, and `allPlayers` from `https://127.0.0.1:2999/liveclientdata/allgamedata` directly into `LiveHudView`.
- **Akali Champion Profile & Matchup Sheets (Pobelter Season 16 Guide)**:
  - Added full **Akali** (`The Rogue Assassin`) champion profile to [`src/data/midPoolSeed.ts`](src/data/midPoolSeed.ts) covering Electrocute + Ignite runes, Doran's Ring vs Doran's Shield starts (2-Q caster clear at Level 5), outward passive ring mechanics, W shroud energy/aggro/zoning, E creep-flip trades, max-range `R1->E1` vs reliable `R1+Q->W` combos, `Q-Flash` burst, **Hextech Gunblade (3000g) + Sorc Shoes** 1st-item fight window, on-curve Shadowflame/Stormsurge/Zhonya's/Void transitions, and bounty-protection discipline rules.
  - Added **Akali vs Orianna** and **Akali vs Syndra** matchup sheets to [`src/data/midPoolSeed.ts`](src/data/midPoolSeed.ts) (pool expanded to 7 Mid champion profiles and 8 matchup sheets).
  - Added one-time seed migration (`mergeNewSeedEntities` + `disciplinegg.seedSync.v1`) in [`src/services/storage.ts`](src/services/storage.ts) with unit tests in [`src/services/storage.test.ts`](src/services/storage.test.ts) so newly seeded champion profiles and matchups automatically merge into existing saved `localStorage` states (and upgrade untouched Data Dragon stubs) without resurrecting user-deleted champions.

---

## 3. End Goal (DisciplineGG v2.0)

An **automatic, zero-friction desktop coaching & accountability loop** where every ranked session runs itself:

1. **Zero-Click Matchup Briefing**: Loading into a game automatically opens your exact `My Champ vs Enemy Champ` sheet with official portraits, patch-accurate enemy Q/W/E/R cooldowns, and your personal lessons—even for enemies you've never faced before.
2. **Hands-Free In-Game Discipline Cues**:
   - Exact game clock synced to Riot's live client.
   - Automatic **Level 6 Spike** warning (at Level 5 / ~04:50) and live spike notification on Level 5 → 6 transition.
   - **Unspent Gold Guardrail**: Alerts when holding ≥1,200g (or enough to finish your 1st core item) so you recall cleanly instead of taking an unspent-gold fight.
   - **Automatic First Item Fight Window**: Detects the exact second you buy your 1st item and launches the pulsing 2:30 fight-window countdown + voice/audio callout.
   - **Enemy Spike Callouts**: Warns when your lane opponent buys a major component (*Serrated Dirk*, *Lost Chapter*) or completes their 1st item.
3. **Objective Post-Game Timeline Audit**:
   - Auto-imports the finished match from Match-V5 Timeline with exact Level 6 race delta, 1st-item buy timing & fight-window participation, CS@10/14, and unspent-gold deaths.
   - Pre-fills Post-Game Review so you only record one concrete takeaway that permanently updates your matchup ledger and spaced-repetition drill queue.
4. **Native Desktop Ergonomics**:
   - Global shortcuts while League is focused, menu-bar / tray residency, optional always-on-top mini-HUD, and local SQLite persistence.

---

## 4. Phased Roadmap

- **Phase 1 — Tauri v2 Shell + Data Dragon Full Roster** *(Current Sprint)*
  - Initialize `src-tauri/` with Rust `reqwest`/`tokio` + `tauri-plugin-notification`.
  - Add `src/services/ddragon.ts` for live patch version, ~170 champions, portraits, exact spell cooldowns, and item costs.
  - Auto-render enemy Q/W/E/R cooldown cards for *any* champion in Live HUD and Matchup Ledger.
- **Phase 2 — Riot Account-V1, Spectator-V5 & Live Client `127.0.0.1:2999` Bridge** *(Current Sprint)*
  - Rust backend commands reading `VITE_RGKEY` / `RIOT_API_KEY` from `.env` (server-side only).
  - Link `RiotID#TAG` + platform/region in UI; 1-click "Detect Live Match" via Spectator-V5.
  - Background `127.0.0.1:2999` poller streaming live game clock, Level 6 transitions, unspent gold warnings, and automatic 1st-item fight window activation into `LiveHudView`.
- **Phase 3 — Match-V5 Timeline Post-Game Auditor** *(Current Sprint → Next)*
  - Fetch recent matches + timeline in Rust, compute Level 6 XP race delta, 1st-item window conversion, and unspent-gold deaths (≥1,200g), and pre-populate `PostGameReviewModal`.
- **Phase 4 — Desktop Ergonomics & Global Shortcuts**
  - Add `tauri-plugin-global-shortcut`, system tray / menu-bar mode, and compact Always-on-Top Mini-HUD window for single-monitor or borderless setups.
- **Phase 5 — Multi-Role Expansion, SQLite & Riot Portal Registration**
  - Add Top/Jungle/ADC/Support fundamental templates, migrate storage to local SQLite (`rusqlite`), and register on Riot Developer Portal for a non-expiring Personal/Production key.

---

## 5. Riot Games Policy & Security Guardrails

1. **Key Protection**: Even if `.env` uses `VITE_RGKEY`, frontend code **never** references `import.meta.env.VITE_RGKEY` so Vite never bundles the key into client JS. Only the native Rust process reads `.env`. (For any future public binary release, move cloud Riot REST calls behind a hosted proxy.)
2. **Fair-Play Compliance**:
   - Only use official Data Dragon, Live Client Data (`127.0.0.1:2999`), Spectator-V5, and Match-V5 APIs.
   - Never automate enemy summoner spell or ultimate cooldown timers from live API telemetry; keep any enemy timers strictly manual scratchpad controls.
   - Focus all live alerts on **self-discipline & learning** (your own Level 6 plan, unspent-gold resets, 1st-item fight windows, and personal matchup notes).
3. **Attribution**: Include Riot's standard legal disclaimer in the app footer for any shared build.
