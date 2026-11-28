# DisciplineGG — Project Plan & Riot API Roadmap

> **Mission:** Turn League of Legends ranked sessions into a structured, measurable learning loop—prioritizing repeatable fundamentals (**Level 6 power spikes**, **first-item bought fight windows**, **champion identity**, and **matchup-specific discipline**) over short-term LP outcomes.

---

## 1. Current State (v1.0 Baseline)

DisciplineGG currently runs as a **local-first React 19 + TypeScript + Vite PWA** tailored for a second monitor, focused initially on **Mid Lane** fundamentals.

### What Exists Today
- **Core Domain & Seed Data**
  - [`src/types/discipline.ts`](src/types/discipline.ts) & [`src/data/midPoolSeed.ts`](src/data/midPoolSeed.ts): Structured schemas and detailed starter profiles for 6 Mid champions (**Ahri, Orianna, Syndra, Sylas, Zed, Viktor**) and 6 head-to-head matchups (`Ahri vs Zed`, `Ahri vs Sylas`, `Orianna vs Syndra`, `Syndra vs Zed`, `Sylas vs Ahri`, `Viktor vs Orianna`).
  - Each champion encodes a **Level 6 Power Spike** blueprint (wave setup, lethal threshold, combo, respect rule) and a **First Item Fight Window** blueprint (core item, gold cost, component mini-spike, window duration, objective priority, unspent-gold reset rule).
- **Interactive Views**
  - **Command Center** ([`DashboardView.tsx`](src/components/DashboardView.tsx)): Discipline Score (0–100 decoupled from Win/Loss), Level 6 & 1st-item execution rates, disciplined losses, streak tracking, due spaced-repetition matchup drills, and a manual quick-launch bar.
  - **Second-Monitor Live Game HUD** ([`LiveHudView.tsx`](src/components/LiveHudView.tsx)): Manual match clock (`Space`, `-10s/+10s`, `MM:SS` sync), hotkeys (`6` Level 6 hit, `I` 1st Item bought → pulsing fight-window countdown, `F`/`R` manual timers), side-by-side Level 6 / 1st-item / matchup briefing cards, and timed cue alerts.
  - **Champion Profiles Vault** ([`ChampionsView.tsx`](src/components/ChampionsView.tsx)): Search, role filter, detailed inspector, and full Create/Edit/Delete modal.
  - **Matchup Notes Ledger** ([`MatchupsView.tsx`](src/components/MatchupsView.tsx)): Threat-tier filters, spaced-repetition review scheduling (`Clean Recall` / `Needs Drill`), and Create/Edit/Delete modal.
  - **Post-Game Discipline Review** ([`PostGameReviewModal.tsx`](src/components/PostGameReviewModal.tsx)): Native `<dialog>` grading 4 fundamental pillars separately from Win/Loss and optionally appending lessons straight to the matchup note.
- **Notifications, Audio & Persistence**
  - [`src/services/notifications.ts`](src/services/notifications.ts), [`ToastStack.tsx`](src/components/ToastStack.tsx), [`NotificationsView.tsx`](src/components/NotificationsView.tsx): Browser Notifications API, synthesized Web Audio chimes, optional Web Speech voice callouts, native top-layer `popover="manual"` toasts, custom live cues, daily/interval reminders, and notification history.
  - [`src/services/storage.ts`](src/services/storage.ts): `localStorage` persistence + JSON backup export/import.
  - [`src/utils/disciplineEngine.test.ts`](src/utils/disciplineEngine.test.ts): 7 passing Vitest unit tests covering scoring, cue evaluation, fight-window lifecycles, spaced repetition, and reminder scheduling.

### Current Limitations (Why Riot API Integration Matters)
1. **Manual Matchup Entry**: You have to manually pick your champion and type the enemy champion before every game.
2. **Small Static Roster**: Only 6 champions have profiles; facing an unseeded champion (e.g., *LeBlanc*, *Yasuo*, *Hwei*, *Aurora*) gives no automatic ability cooldowns, portraits, or item data.
3. **Manual Clock & Spike Triggers**: You must start/sync the game clock and press `6` / `I` yourself while actively laning.
4. **Subjective Post-Game Grading**: Post-game discipline relies solely on memory instead of actual match timestamps (when you hit 6 vs. enemy, when you bought 1st item, whether you died holding 1,300g unspent).

---

## 2. The End Goal (Vision for DisciplineGG v2.0)

An **automatic, zero-friction second-monitor coaching & accountability loop** powered by official Riot data:

1. **Pre-Game / Loading Screen (Zero-Click Context)**
   - The moment you load into a match, DisciplineGG detects **Your Champion** and **Your Lane Opponent**, pulls official Data Dragon portraits, exact rank-by-rank cooldowns, and current-patch item costs, and immediately renders your **Matchup Sheet** (or auto-generates a smart tactical starter card if it's your first time facing that champion).
2. **In-Game Live Telemetry (Hands-Free Discipline Cues)**
   - The match clock syncs automatically to Riot's live clock.
   - As you approach **Level 6** (Level 5 + wave timing), your Level 6 spike/respect rule surfaces with a subtle audio/voice cue.
   - When your **unspent gold** crosses your 1st-item or key-component threshold (e.g., `1,200g` Lost Chapter / `2,700g` Malignance), DisciplineGG reminds you to find a clean recall wave instead of taking an unspent-gold river fight.
   - The instant you **buy your 1st core item**, the **First Item Fight Window** countdown activates automatically—no hotkey needed.
   - Alerts you when your **lane opponent** completes a major component/1st item (e.g., enemy Zed buys *Serrated Dirk* or Sylas completes *Rocketbelt*).
3. **Post-Game Objective Audit (Evidence-Backed Reflection)**
   - After the Nexus explodes, DisciplineGG fetches the **Match-V5 Timeline** automatically and scores objective fundamentals alongside your self-reflection:
     - **Level 6 Race**: Hit Level 6 at `05:21` vs. enemy `05:34` (`+13s advantage`).
     - **1st Item Fight Window**: Completed *Malignance* at `10:08`; participated in 2 takedowns + Voidgrubs within the 2:30 window.
     - **Unspent Gold Discipline**: Flagged 1 death at `09:42` while holding `1,450g` unspent.
   - You write **one concrete lesson**, which permanently attaches to that `My Champ vs Enemy Champ` sheet and schedules spaced-repetition drills for matchups where discipline dropped.

---

## 3. Riot Games API & Data Architecture

Riot's ecosystem has **three distinct data layers**. Combining all three cleanly gives full coverage without fighting rate limits or violating policy:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    DisciplineGG Web App (PWA / Browser)                 │
│  Command Center · Live HUD · Champion Vault · Matchups · Post-Game      │
└───────────────┬───────────────────────────────────┬─────────────────────┘
                │ Direct HTTPS (Public CDN)         │ Local HTTP + WebSocket
                ▼                                   ▼
┌───────────────────────────────┐   ┌─────────────────────────────────────┐
│  1. Riot Data Dragon (CDN)    │   │  DisciplineGG Local Companion API   │
│  ddragon.leagueoflegends.com  │   │  (Node/Bun server on localhost:3001)│
│  • No API key required        │   ├──────────────────┬──────────────────┤
│  • Current patch version      │   │                  │                  │
│  • All ~170 champions + icons │   ▼                  ▼                  │
│  • Exact Q/W/E/R cooldowns    │  ┌────────────────┐ ┌────────────────┐  │
│  • All items + gold costs     │  │ 2. Live Client │ │ 3. Riot REST   │  │
└───────────────────────────────┘  │    Data API    │ │    APIs (v1/v5)│  │
                                   │ 127.0.0.1:2999 │ │ api.riotgames  │  │
                                   │ • No API key   │ │ • Server key   │  │
                                   │ • Self-signed  │ │ • Account-V1   │  │
                                   │   TLS cert     │ │ • Spectator-V5 │  │
                                   │ • Live clock,  │ │ • Match-V5 +   │  │
                                   │   level, gold, │ │   Timeline     │  │
                                   │   items, teams │ │ • Rate-limited │  │
                                   └────────────────┘ └────────────────┘  │
                                   (Active LoL Game)   (Riot Cloud)
```

### Why a Local Companion Server (`localhost:3001`) Is Required
1. **Live Client Data API (`https://127.0.0.1:2999/liveclientdata/allgamedata`)** uses Riot's self-signed localhost TLS certificate (`riotgames.pem`) and does not serve browser CORS headers. A browser tab cannot call port `2999` directly; a lightweight local Node/Bun bridge trusts Riot's cert and streams clean JSON events over WebSocket to the PWA.
2. **Riot Developer API Key Security**: Riot forbids embedding `RGAPI-*` keys in client-side JavaScript. Proxying Account-V1, Spectator-V5, and Match-V5 through the local companion (or a future hosted backend) keeps the key in `.env`, enforces Riot rate-limit headers (`X-App-Rate-Limit`), and caches immutable responses (match timelines, account PUUIDs).

---

## 4. Phased Implementation Roadmap

### Phase 1 — Riot Data Dragon Integration (Zero API Key, Immediate Value)
**Goal:** Pull live patch data for every League champion and item directly into DisciplineGG so any champion you pick or face has real icons, exact ability cooldowns, and accurate item gold costs.

- **Deliverables**
  - [`src/services/ddragon.ts`](src/services/ddragon.ts) *(new)*:
    - Fetch latest patch from `https://ddragon.leagueoflegends.com/api/versions.json` (cached in `localStorage` per patch).
    - Fetch full champion index (`champion.json`), lazy-fetch detailed champion ability/cooldown data (`champion/{ChampKey}.json`), and fetch item catalog (`item.json`).
  - **Champion & Opponent Auto-Enrichment**:
    - Autocomplete dropdowns for *all* ~170 champions (with official square portraits) in Command Center, Live HUD, Champion Vault, and Matchup Ledger.
    - **Auto-Generated Enemy Cheat Sheet**: Even if you have never written a matchup note against an enemy (e.g., *Hwei* or *Aurora*), selecting them in Live HUD immediately displays their **official Q/W/E/R icons, exact Rank 1–5 cooldowns, and ultimate cooldown** alongside a 1-click "Save as Matchup Sheet" button.
    - **Patch-Accurate Item Costs**: Sync `firstItemWindow.goldCost` and component costs (*Lost Chapter*, *Serrated Dirk*, *Fated Ashes*, *Hextech Alternator*) with the active patch and show official item icons.
- **Verification**
  - Unit tests mocking Data Dragon payloads for cooldown extraction & item gold lookup.
  - Visual check: selecting any non-seeded enemy Mid laner in Live HUD renders portrait + exact Q/W/E/R cooldown table.

---

### Phase 2 — Local Proxy Server, Riot ID Linking & Spectator-V5 Auto-Matchup
**Goal:** Link your `RiotID#TAG` + Region and pull your active match composition with one click (works even before installing/running a live game bridge, or from a second device on your LAN).

- **Deliverables**
  - `server/` workspace (lightweight Node/Bun HTTP + WebSocket server, e.g. `server/index.ts`, `server/riotClient.ts`, `.env.example` with `RIOT_API_KEY` and `RIOT_REGION`).
  - **Riot Account-V1**: Resolve `GameName#TagLine` → `puuid` and persist linked profile in Settings.
  - **Spectator-V5 Integration** (`/api/riot/live-game?puuid=...`):
    - Detect if the linked player is currently in an active match.
    - Identify your champion, enemy team champions, runes, and summoner spells.
    - Infer your lane opponent (matching role/champion pool heuristics with a 1-click swap button if the enemy team flexes/lane-swaps).
  - **UI Integration**:
    - "Link Riot ID" card in Settings / Command Center.
    - **"Detect Live Match"** button in Command Center & Live HUD that instantly loads `My Champ vs Enemy Champ`, pre-fills enemy runes/summoners, and jumps into Live HUD.
- **Verification**
  - Rate-limit & error handling tests (`404` not in game, `401/403` expired dev key, `429` retry-after backoff).

---

### Phase 3 — Live Client Data Bridge (`127.0.0.1:2999`) for Hands-Free Live HUD
**Goal:** Eliminate manual clock syncing and manual `6` / `I` hotkeys by streaming real-time local game state directly from the League client during active games.

- **Deliverables**
  - `server/liveClientBridge.ts` *(new)*:
    - Polls `https://127.0.0.1:2999/liveclientdata/allgamedata` every `1.5s` while a game is running (idle backoff every `5s` when out of game).
    - Uses Riot's official root certificate (`riotgames.pem`) to validate localhost TLS cleanly.
    - Broadcasts normalized state diffs over WebSocket (`ws://localhost:3001/ws/live`) to the DisciplineGG PWA.
  - **Automated Live HUD Triggers** (in [`useDisciplineStore.ts`](src/hooks/useDisciplineStore.ts) & [`LiveHudView.tsx`](src/components/LiveHudView.tsx)):
    - **Auto-Load Matchup**: Detects game start/loading screen → switches Live HUD to `activePlayer` vs. inferred lane opponent automatically.
    - **Exact Game Clock Sync**: Locks HUD clock to `gameData.gameTime`.
    - **Level 6 Spike Detection**:
      - At `Level 5` + game time ≥ `04:45` → fires **Level 6 Imminent** briefing with matchup ult rule.
      - On `level: 5 → 6` transition → automatically logs `level6ReachedAtSec` and fires the **Level 6 Live** spike alert.
    - **Unspent Gold Reset Guardrail**:
      - Monitors `activePlayer.currentGold` vs. your champion's `firstItemWindow.goldCost` (and component spike). When unspent gold ≥ `1,200g` (or enough to finish 1st item) near an upcoming objective, fires a gentle reset cue: *"Sitting on 1,350g — crash wave and recall before fighting."*
    - **Automatic First Item Fight Window**:
      - Watches `allPlayers` inventory for your champion's `firstItemWindow.itemName` (or any completed legendary item ≥ `2,500g`). The moment you purchase it, automatically triggers the pulsing **2:30 First Item Fight Window** countdown + voice/chime callout!
    - **Enemy Spike Callout**:
      - Detects when your visible lane opponent completes a key component (*Serrated Dirk*, *Lost Chapter*) or their 1st legendary item and surfaces a tactical alert.
- **Verification**
  - **Replay Mode Testing**: Works seamlessly inside League's built-in Replay/Practice Tool (which also hosts `127.0.0.1:2999`) + mock replay fixture runner (`npm run dev:mock-live`) to simulate a full 15-minute Mid game in 30 seconds for deterministic testing.

---

### Phase 4 — Match-V5 Timeline Post-Game Discipline Auditor
**Goal:** Replace pure self-reporting with objective post-game telemetry so DisciplineGG proves whether you actually executed your fundamentals.

- **Deliverables**
  - `server/matchAudit.ts` *(new)*:
    - Fetches recent match IDs (`lol/match/v5/matches/by-puuid/{puuid}/ids`) and full match timeline (`/matches/{matchId}/timeline`).
    - Computes **Objective Discipline Telemetry** for the player vs. lane opponent:
      - `level6AtSec` vs. `enemyLevel6AtSec` (Level 6 XP Race Delta) + whether you died within ±45s of hitting Level 6.
      - `firstItemName`, `firstItemAtSec` vs. `enemyFirstItemAtSec`, and **Fight Window Conversion** (kills, assists, Dragon/Voidgrub/Herald participation within `[buyTime, buyTime + windowDurationSec]`).
      - **Unspent Gold Deaths**: Count & timestamps of deaths where `currentGold >= 1200` right before dying.
      - Lane fundamentals snapshot: `CS@10`, `CS@14`, `GoldDiff@14`, `ControlWardsBought`.
  - **Auto-Prefilled Post-Game Review**:
    - When a live match ends (or when clicking **"Sync Latest Match"**), automatically opens/queues a Post-Game Review pre-populated with exact timings, Win/Loss, objective suggested pillar ratings, and a one-line prompt for your personal matchup lesson.
  - **Smart Spaced-Repetition Loop**:
    - Matchups where you died at Level 6, missed your 1st-item window, or scored `< 70` discipline automatically jump to the top of your **Due Matchup Drills** queue and trigger a study reminder before your next session.
- **Verification**
  - Unit tests against anonymized Match-V5 timeline JSON fixtures covering Level 6 deltas, 1st-item window conversion, and unspent-gold death detection.

---

### Phase 5 — Multi-Role Expansion, Sync & Packaging
**Goal:** Scale DisciplineGG from a Mid-lane prototype into a durable daily climbing companion.

- **Deliverables**
  - **All-Role Fundamental Templates**: Role-specific fundamental structures beyond Mid (e.g., Top Wave 3–4 bounce & Level 6 freeze, Jungle 3:30 full-clear & 1st-item objective setup, ADC Level 2/6 all-in & 1st-item mid-lane swap, Support Level 2 rush & roam timers).
  - **Persistent Database & Optional Cloud Sync**: Upgrade local storage to SQLite (inside the companion server) with optional cloud sync so matchup notes are readable on phone/tablet between games.
  - **One-Click Packaging**: Bundle the Vite frontend + local `127.0.0.1:2999` companion bridge into a single launch command (`npm start`) or lightweight macOS/Windows Tauri menu-bar app so there are no terminal windows to juggle before queuing.
  - **Riot Developer Portal Registration**: Register DisciplineGG for a Personal/Production Riot API key (eliminating 24-hour development key expiry) once ready for daily or multi-user use.

---

## 5. Riot Games Policy & Fair-Play Compliance Guardrails

To stay 100% compliant with Riot Games' General & League of Legends Developer Policies (and eligible for Riot Developer Portal approval):

1. **No Unfair Live Advantage / Hidden Info**:
   - Only consume officially exposed Data Dragon, Live Client Data (`127.0.0.1:2999`), Spectator-V5, and Match-V5 endpoints.
   - **Never** automate enemy summoner spell or enemy ultimate cooldown timers from live API telemetry or game memory. Keep enemy `F`/`R` buttons strictly manual player-operated scratchpad timers (or remove them in production builds if targeting strict Riot overlay review).
2. **Coaching & Education, Not Automation**:
   - Focus live cues strictly on **self-discipline & learning** (your own Level 6 plan, your own unspent gold recall discipline, your own 1st-item fight window, and your own pre-written matchup notes).
3. **Key Security & Rate Limits**:
   - Never expose `RIOT_API_KEY` in browser bundles or git commits. Always proxy REST calls through the server with `429` backoff and local caching.
4. **Required Legal Attribution** *(for any public release)*:
   - Include Riot's standard disclaimer in the app footer: *"DisciplineGG isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties."*

---

## 6. End-Goal Definition of Done

DisciplineGG reaches its v2.0 end goal when a player can execute an entire ranked block with **zero manual data entry**:

- [ ] **Phase 1**: Every League champion and item is searchable with official portraits, patch-accurate cooldowns, and gold costs via Data Dragon; unseeded matchups auto-generate an enemy cooldown briefing card.
- [ ] **Phase 2**: Linking a `RiotID#TAG` pulls active games from Spectator-V5 and auto-loads your champion vs. lane opponent in one click.
- [ ] **Phase 3**: Starting a League match automatically connects to `127.0.0.1:2999`, syncs the HUD clock, fires Level 6 & unspent-gold recall alerts, and triggers the pulsing First Item Fight Window the exact second you buy your 1st item.
- [ ] **Phase 4**: Finishing a game automatically pulls the Match-V5 timeline, audits Level 6 timing, 1st-item window conversion, and unspent-gold deaths, and pre-fills your Post-Game Review so you only write 1 matchup lesson.
- [ ] **Phase 5**: Multi-role templates, reliable persistence, and one-click local launch make DisciplineGG effortless to run on a second monitor every session.
