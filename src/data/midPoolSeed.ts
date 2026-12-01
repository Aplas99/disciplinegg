import type {
  ChampionProfile,
  DisciplineState,
  GameReviewEntry,
  LiveCueRule,
  MatchupNote,
  ScheduledReminder,
} from '../types/discipline';

const nowIso = new Date().toISOString();
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const daysFromNow = (d: number) => new Date(Date.now() + d * 86400_000).toISOString();

export const SEED_CHAMPIONS: ChampionProfile[] = [
  {
    id: 'ahri',
    name: 'Ahri',
    title: 'The Nine-Tailed Fox',
    role: 'Mid',
    archetype: 'Pick / Roam Mage',
    accentColor: '#38bdf8',
    masteryLevel: 4,
    winCondition:
      'Generate mid priority post-Lost Chapter, abuse Spirit Rush skirmish tempo with jungler, and create numbers advantages at 1-item Voidgrubs/Dragon.',
    levels1to5Plan:
      'Contest Wave 1 with Q through wave + enemy. Slow push Wave 2–3 into crash, drop ward on enemy Raptors/river at 2:45, then recall on Wave 5 cannon for Dark Seal / Tome / Boots.',
    keyCooldowns: ['E Charm: 12s (never waste casually)', 'R Spirit Rush: 130s Rank 1'],
    level6Spike: {
      archetype: 'Roam Unlock',
      powerRating: 5,
      typicalTimingSec: 325,
      waveCondition:
        'Hit Level 6 on the 1st melee minion of Wave 6. Keep Charm held until you force their mobility or dash into melee range.',
      lethalThreshold: '60% HP with Ignite + Electrocute (Q + W + R1 + point-blank E + R2).',
      executionCombo: 'R1 angle past minions -> W + Auto -> Hold E for their juke -> Q return true damage -> R2 chase / R3 exit.',
      respectRule:
        'Without Spirit Rush you are immobile and squishy. Never walk past mid river line while R is on cooldown without vision of enemy jungler.',
    },
    firstItemWindow: {
      itemName: 'Malignance',
      goldCost: 2700,
      componentSpike: 'Lost Chapter (1200g) — unlocks instant caster clear with Q + auto',
      targetTimingSec: 600,
      windowDurationSec: 150,
      fightCondition:
        'Malignance drops Spirit Rush cooldown dramatically and shreds MR on R damage. Immediately shove Mid and force a 2v2 / 3v3 skirmish with your jungler.',
      objectivePriority: '2nd Voidgrubs or 2nd Dragon setup — flank from fog with R1->E pick.',
      resetDisciplineRule:
        'When sitting on 1100g+ near Malignance completion, hard shove a cannon wave and recall immediately. Never attend a river fight with unspent gold.',
    },
    disciplineRules: [
      'Hold E (Charm) until enemy commits dash or walks into choke.',
      'Track enemy Flash timer — Flashless mid/ADC is a guaranteed R-angle kill.',
      'Never greed for plates if R is down and enemy jungler is fogged.',
    ],
    updatedAt: nowIso,
  },
  {
    id: 'orianna',
    name: 'Orianna',
    title: 'The Lady of Clockwork',
    role: 'Mid',
    archetype: 'Control Mage',
    accentColor: '#c89b3c',
    masteryLevel: 4,
    winCondition:
      'Suffocate lane via Ball zoning and CS lead, secure river control at 1-item spike, and dictate objective chokepoints with Shockwave.',
    levels1to5Plan:
      'Punish every enemy last-hit with Q+W+Auto (Phase Rush or Aery). Keep Ball positioned forward behind enemy casters so enemy must choose between CS or eating damage.',
    keyCooldowns: ['W Dissonance: 7s', 'E Command: Protect: 9s', 'R Shockwave: 110s Rank 1'],
    level6Spike: {
      archetype: 'Teamfight Control',
      powerRating: 4,
      typicalTimingSec: 330,
      waveCondition:
        'Freeze or thin wave just outside your tower at Level 5->6 to force enemy to step up into Q->R->W->E kill zone or jungle gank setup.',
      lethalThreshold: '55% HP solo (Q -> R -> W -> Ignite + 2 passive autos); 80% HP with jungler.',
      executionCombo: 'Pre-position Ball near wave -> Q through target -> immediate R->W -> E self to speed out and mitigate trade.',
      respectRule:
        'Orianna has zero dashes. Respect Flash+R burst assassins at Level 6 if your E is down or wave is stuck near enemy turret.',
    },
    firstItemWindow: {
      itemName: 'Blackfire Torch',
      goldCost: 2800,
      componentSpike: 'Lost Chapter (1200g) + Fated Ashes (900g)',
      targetTimingSec: 630,
      windowDurationSec: 165,
      fightCondition:
        'At 1 item you have sustained burn + AoE AP amp in multi-champ fights. Arrive 25 seconds early to Dragon/Grubs to claim river brush control with Ball.',
      objectivePriority: 'River choke control around Dragon pit — force enemy to walk into Ball.',
      resetDisciplineRule:
        'Base 45 seconds before Dragon spawns to finish Blackfire Torch + Control Ward. Late Orianna loses 70% of her zoning power.',
    },
    disciplineRules: [
      'Leave Ball in the lane zone between trades instead of snapping it back to yourself.',
      'Arrive to objectives 20–30s early with a Control Ward.',
      'Keep Phase Rush available before walking up to clear vision.',
    ],
    updatedAt: nowIso,
  },
  {
    id: 'syndra',
    name: 'Syndra',
    title: 'The Dark Sovereign',
    role: 'Mid',
    archetype: 'Burst / Control Mage',
    accentColor: '#a855f7',
    masteryLevel: 3,
    winCondition:
      'Stack 40 Splinters quickly for Q2 charge, punish immobile carries with long-range Q->E picks, and snowball 1-item burst windows.',
    levels1to5Plan:
      'Farm cleanly and land Q every time enemy steps for melee/cannon CS to farm Splinters. Hold E defensively against jungle ganks and gap-closers.',
    keyCooldowns: ['E Scatter the Weak: 17s (your ONLY peel — sacred!)', 'R Unleashed Power: 120s'],
    level6Spike: {
      archetype: 'Kill Threat',
      powerRating: 5,
      typicalTimingSec: 325,
      waveCondition:
        'Keep 1–2 spheres on the ground as you hit Level 6 on Wave 6 so your R fires 5–6 spheres immediately.',
      lethalThreshold: '65% HP on squishies with 5-sphere Q -> E -> W -> Q -> R.',
      executionCombo: 'Prep 1 sphere -> Q+E stun -> W grab old sphere & slam -> Q -> R (buffer R during W slow).',
      respectRule:
        'NEVER throw E off-cooldown just for poke if enemy jungler is unaccounted for. 17s without E is a free death.',
    },
    firstItemWindow: {
      itemName: "Luden's Companion",
      goldCost: 2850,
      componentSpike: 'Lost Chapter (1200g) + Hextech Alternator (1100g)',
      targetTimingSec: 645,
      windowDurationSec: 150,
      fightCondition:
        'With 40 Splinters (double Q) + Luden’s Companion, any landed Q->E stun on a squishy is a 100-0 or forces Flash immediately.',
      objectivePriority: 'Fog-of-war choke picks before objectives; punish face-checking supports/junglers.',
      resetDisciplineRule:
        'Do not force solo kills at 35 Splinters if you can base, complete Luden’s + Sorc Shoes, and return at 40 Splinters.',
    },
    disciplineRules: [
      'Never waste E (17s CD) without confirmed vision on enemy jungler.',
      'Hit 40 Splinters by 9–10 minutes by hitting champions with Q+W.',
      'Hold R if target has Zhonyas/Invulnerability — bait it with Q->E first.',
    ],
    updatedAt: nowIso,
  },
  {
    id: 'sylas',
    name: 'Sylas',
    title: 'The Unshackled',
    role: 'Mid',
    archetype: 'AP Skirmisher / Playmaker',
    accentColor: '#0ac8b9',
    masteryLevel: 3,
    winCondition:
      'Survive Levels 1–2 with high HP, dominate 2v2 river skirmishes from Level 3–6, and snowball 1-item Rocketbelt/Lich Bane mid-game brawls.',
    levels1to5Plan:
      'Give up 2–3 unsafe caster CS on Wave 1–2 to preserve 85%+ HP! Level 3 is your first all-in/skirmish spike — trade when enemy wastes a key waveclear spell.',
    keyCooldowns: ['W Kingslayer: 12s Rank 1 (max first for duel sustain)', 'E Abscond/Abduct: 13s'],
    level6Spike: {
      archetype: 'Skirmish Turn',
      powerRating: 5,
      typicalTimingSec: 325,
      waveCondition:
        'Steal high-value enemy ult (Ahri R, Orianna R, Malphite R, Alistar R) BEFORE the river skirmish starts so you can chain it cleanly.',
      lethalThreshold: '70% HP in extended all-in when below 40% HP yourself (W heal swing).',
      executionCombo: 'E1 gap-close -> Stolen R / Q -> Passive Auto -> E2 -> Auto -> Hold W until below 40% HP for max heal.',
      respectRule:
        'Do NOT eat free poke at Levels 1–2. A 40% HP Sylas cannot contest Level 3 Scuttle or Level 6 all-ins.',
    },
    firstItemWindow: {
      itemName: 'Hextech Rocketbelt',
      goldCost: 2600,
      componentSpike: 'Hextech Alternator (1100g) + Kindlegem (800g)',
      targetTimingSec: 590,
      windowDurationSec: 180,
      fightCondition:
        'Rocketbelt is cheap (2600g) — you finish 1st item 1–2 waves BEFORE most mages! Immediately look for river fight, dive, or force mid all-in with active gap-close.',
      objectivePriority: 'Force Voidgrubs / Rift Herald brawls while holding a 200–300g item completion lead.',
      resetDisciplineRule:
        'Buy early! Because Rocketbelt is 2600g, recall as soon as you can complete it and abuse the 90-second tempo gap before enemy finishes a 2800–3000g mage item.',
    },
    disciplineRules: [
      'Preserve HP on Waves 1–2 — missing 2 CS is fine, losing 40% HP loses the lane.',
      'Hold W until low HP in duels unless you need it to gap-close lethal.',
      'Pre-check enemy team ults in loading screen to plan your Level 6–11 steals.',
    ],
    updatedAt: nowIso,
  },
  {
    id: 'zed',
    name: 'Zed',
    title: 'The Master of Shadows',
    role: 'Mid',
    archetype: 'AD Assassin',
    accentColor: '#f43f5e',
    masteryLevel: 3,
    winCondition:
      'Stay healthy until Level 3, chunk with disciplined W-E-Q combos, punish overextended mages at Level 6, and dominate side-lane 1v1s at 1-item.',
    levels1to5Plan:
      'Farm safely with Q on Waves 1–2; avoid taking free autos. At Level 3–4, only use W-E-Q when enemy steps to CS and you have energy >140. Never burn W randomly.',
    keyCooldowns: ['W Living Shadow: 20s Rank 1 (vulnerable window!)', 'R Death Mark: 120s'],
    level6Spike: {
      archetype: 'Kill Threat',
      powerRating: 5,
      typicalTimingSec: 325,
      waveCondition:
        'Chunk enemy to 65–70% HP on Wave 5, hit Level 6 on Wave 6 melee, and use R to dodge their key CC (Ahri E, Syndra E, Orianna R).',
      lethalThreshold: '65% HP without Seeker’s Armguard (R -> W behind -> E -> Triple/Double Q -> Auto passive -> Ignite).',
      executionCombo: 'Wait for enemy CC cast -> R to dodge it -> W angled escape/damage -> E slow -> Double/Triple Q -> Auto -> R2 snap back.',
      respectRule:
        'When W is on its 20s cooldown, play back like a melee cannon minion — do NOT step up for 1 caster and lose 50% HP.',
    },
    firstItemWindow: {
      itemName: 'Hubris / Profane Hydra',
      goldCost: 3000,
      componentSpike: 'Serrated Dirk (1000g) — huge Level 5–6 lethality jump',
      targetTimingSec: 650,
      windowDurationSec: 150,
      fightCondition:
        'First completed lethality item + Dirk spike lets you one-shot waves and vanish into fog. Play out of vision on river flanks to trap rotating squishies.',
      objectivePriority: 'Vision denial (Sweeper) + flank picks on rotating bot/support before Dragon.',
      resetDisciplineRule:
        'Recall at 1000g for Serrated Dirk before Level 6 whenever possible. Dirk + Level 6 is your deadliest early spike.',
    },
    disciplineRules: [
      'Always use R reactively to dodge enemy primary CC when possible.',
      'Respect your own 20s W cooldown — back off immediately after W fades.',
      'Swap to Oracle Lens (Sweeper) on 1st item completion and play from fog.',
    ],
    updatedAt: nowIso,
  },
  {
    id: 'viktor',
    name: 'Viktor',
    title: 'The Machine Herald',
    role: 'Mid',
    archetype: 'Scaling Control Mage',
    accentColor: '#f59e0b',
    masteryLevel: 3,
    winCondition:
      'Dominate short Q+E trades in lane, rush E Evolution (100 Hex Fragments), lock down wave prio, and melt mid-game river teamfights.',
    levels1to5Plan:
      'Use Q shield + empowered auto to win level 1 trades; poke with E while hitting casters. Prioritize flawless CS (every cannon = 5 Hex Fragments, takedown = 20).',
    keyCooldowns: ['W Gravity Field: 17s (place on top of yourself vs divers)', 'R Chaos Storm: 120s'],
    level6Spike: {
      archetype: 'Safe Neutralize',
      powerRating: 4,
      typicalTimingSec: 330,
      waveCondition:
        'Use R both to interrupt channels and turn enemy all-ins on your side of the lane. Keep W ready directly on yourself when enemy engages.',
      lethalThreshold: '55% HP after 2 E pokes (Q -> E -> W zone -> R ticks).',
      executionCombo: 'E laser poke -> Q speed boost -> drop W on enemy escape path -> R immediately so storm follows through stun.',
      respectRule:
        'Immobile until Q augment — never cross mid line without Flash or W up against jungle+mid CC chains.',
    },
    firstItemWindow: {
      itemName: 'Blackfire Torch + E Augment',
      goldCost: 2800,
      componentSpike: '100 Hex Fragments (E Evolution) + Lost Chapter (1200g)',
      targetTimingSec: 640,
      windowDurationSec: 180,
      fightCondition:
        'The moment E Augment + 1st item align, you one-shot every wave in 1 second and become a monster in narrow river skirmishes.',
      objectivePriority: 'Shove mid first every single wave -> move first to Voidgrubs/Dragon choke.',
      resetDisciplineRule:
        'Track Hex Fragments! If at 85–95 fragments before Dragon, take a clean skirmish assist or cannon wave first — E Augment doubles your fight impact.',
    },
    disciplineRules: [
      'Never miss cannon minions (5 Hex Fragments each!).',
      'Drop W on top of yourself when melee assassins dive you.',
      'Once E is evolved, shove wave before every roam or vision sweep.',
    ],
    updatedAt: nowIso,
  },
  {
    id: 'akali',
    name: 'Akali',
    title: 'The Rogue Assassin',
    role: 'Mid',
    archetype: 'AP Assassin / Backline Diver',
    accentColor: '#10b981',
    masteryLevel: 3,
    winCondition:
      'Snowball early with Electrocute + Ignite into Hextech Gunblade + Sorc Shoes, abuse solo-AP flat pen (Shadowflame) to delete immobile squishy backlines (Jhin, Ashe, Jinx, MF), and protect your bounty instead of overforcing.',
    levels1to5Plan:
      'Run Electrocute + Sudden Impact + Grizzly Mementos + Ultimate Hunter with Resolve secondary (Bone Plating vs melee / Unflinching vs CC / Overgrowth; double adaptive + flat HP). Start Doran’s Ring (or Doran’s Shield vs heavy poke like Orianna/Syndra/Trist) — D-Ring lets you 2-Q casters at Level 5 and heals energy users. Play patient Level 1, weave Level 2–3 Q + outward passive auto trades (W drops minion aggro & refills energy), and vs ranged mages E1 backward onto a melee creep -> Q + W + Passive Auto -> E2 out.',
    keyCooldowns: [
      'W Twilight Shroud: 20s Rank 1 (costly CD — restores energy, breaks creep aggro, zones backline)',
      'E Shuriken Flip: 16s Rank 1 (1.1 AP ratio — hold patiently; can tag W shroud or creeps to engage/juke)',
      'R Perfect Execution: 100s Rank 1 (2.5s lockout before R2 execute — take Ultimate Hunter)',
    ],
    level6Spike: {
      archetype: 'Kill Threat',
      powerRating: 5,
      typicalTimingSec: 325,
      waveCondition:
        'Hit Level 6 on Wave 6 first melee (~5:25) with Ignite ready. Freeze/thin to force enemy forward or crash to roam bot/skirmish, and swap to Oracle Lens (Sweeper) post-6.',
      lethalThreshold:
        '70–80% HP solo with Electrocute + Ignite (near 100-0 if max-range R1->E1 lands). Instant surprise burst: Q-Flash + Gunblade + Ignite immediately procs Electrocute.',
      executionCombo:
        'Max-range: R1 -> E1 mid-dash -> step out for passive -> E2 -> Q -> Passive Auto -> W (stall 2.5s) -> Q + Auto -> R2 execute. Reliable (close/strafing): R1+Q -> W -> Gunblade + Passive Auto -> hold E patiently -> R2.',
      respectRule:
        'Never force R1->E1 at mid-range or against perpendicular strafing (missing E wastes your burst and strands you far away). Respect true-sight reveals (Lulu E, TF R, Karma W, Kai’Sa W, Morgana R) and heavy shroud AoE (Lillia, Karthus, Swain, Vlad).',
    },
    firstItemWindow: {
      itemName: 'Hextech Gunblade',
      goldCost: 3000,
      componentSpike:
        'Hextech Alternator (1100g) + Amp Tome first (Vamp Scepter secondary); rush Sorc Shoes early in high-roam games (only Mercs vs extreme double AP + heavy CC like Syndra + Lillia)',
      targetTimingSec: 645,
      windowDurationSec: 165,
      fightCondition:
        'Hextech Gunblade + Sorc Shoes (plus Dark Seal if ahead) unlocks huge early burst, sustain, and guaranteed chase/Electrocute burst. Dive immobile carries, drop W shroud to stall the 2.5s R2 timer and zone their backline, then pivot into Shadowflame -> Zhonya’s / Void Staff.',
      objectivePriority:
        'Swap to Sweeper post-6, mirror enemy side/roam pressure, and flank fog-of-war chokes around 2nd Dragon / Voidgrubs before enemies stack MR.',
      resetDisciplineRule:
        'Build on curve — never walk out of base sitting on 1,000g unspent (buy Alternator/Sorc Shoes, or flex Stormsurge 2nd if short of Rod for Shadowflame; never sell D-Ring early just to force Gunblade). Protect your bounty when ahead.',
    },
    disciplineRules: [
      'Step OUTWARD away from the target to cross your passive ring faster, then dart back in with the 40% MS empowered auto.',
      'Be patient with E (Shuriken Flip) — Akali has enough damage without forcing low-percentage E1s; open R1->Q->W and hold E for a clean punish or finisher.',
      'Use W shroud to drop minion aggro in lane or stall the 2.5s R2 lockout while threatening the entire backline.',
      'Use Q-Flash (never Flash-Q) + Gunblade + Ignite for instant undodgeable Electrocute burst.',
      'When snowballing with a bounty, never coinflip into a 5-man collapse — play disciplined and let desperate enemies walk into you.',
    ],
    updatedAt: nowIso,
  },
];

export const SEED_MATCHUPS: MatchupNote[] = [
  {
    id: 'ahri-vs-zed',
    myChampionId: 'ahri',
    enemyChampionName: 'Zed',
    enemyRole: 'Mid',
    threatTier: 'Volatile',
    confidence: 3,
    runeAndSummonerSetup: 'Electrocute / Bone Plating secondary + Exhaust or Ignite + Seeker’s component if behind.',
    levels1to5Script:
      'Abuse ranged autos Levels 1–2! Slow push Waves 1–3 and harass every melee last-hit. Respect his Level 3 W-E-Q range; stand slightly off-wave so he cannot both shove and poke you.',
    level6Comparison:
      'CRITICAL RULE: Zed always lands BEHIND you when he exits R (Death Mark). Hold E (Charm) until he ults, immediately throw E BEHIND your champion, then R1 away so he misses double Q.',
    firstItemComparison:
      'Ahri Malignance (2700g) completes ~300g earlier than Zed’s 3000g lethality item. Use that 2-minute window to shove & roam with your jungler — do NOT 1v1 him in dark river fog.',
    keyPunishWindow: 'Zed W (Living Shadow) has a 20s cooldown Rank 1. The instant his shadow expires, step past the wave and zone him off CS for 14 full seconds.',
    personalLessons: [
      'Stopped panic-throwing Charm before he ulted — holding E for the behind-back exit won the Level 6 duel cleanly.',
    ],
    lastReviewedAt: hoursAgo(50),
    nextReviewAt: hoursAgo(2), // Due now so spaced repetition shows immediately!
  },
  {
    id: 'ahri-vs-sylas',
    myChampionId: 'ahri',
    enemyChampionName: 'Sylas',
    enemyRole: 'Mid',
    threatTier: 'Skill',
    confidence: 4,
    runeAndSummonerSetup: 'Electrocute + Ignite (anti-heal helps vs W). Consider Oblivion Orb only after Malignance if team has heavy healing.',
    levels1to5Script:
      'Punish Levels 1–2 hard while keeping minions between you and him so he cannot land E2 chains. Never walk into melee range when his W is up and yours are on cooldown.',
    level6Comparison:
      'Sylas loves stealing Spirit Rush — with your R he becomes super mobile! Keep wave pushed safely and interrupt his E2 dash cleanly with E (Charm) mid-flight.',
    firstItemComparison:
      'Watch his cheap Rocketbelt spike (2600g) around 9:30! Respect his extra dash until you finish Malignance, then match his skirmish tempo with your jungler.',
    keyPunishWindow: 'Sylas E (13s CD) and W (12s Rank 1). If he misses E2 chains, immediately punish with full Q+W+Auto trade.',
    personalLessons: [
      'Standing behind casters completely neutralizes his E2 threat in lane.',
    ],
    lastReviewedAt: hoursAgo(18),
    nextReviewAt: daysFromNow(2),
  },
  {
    id: 'orianna-vs-syndra',
    myChampionId: 'orianna',
    enemyChampionName: 'Syndra',
    enemyRole: 'Mid',
    threatTier: 'Skill',
    confidence: 3,
    runeAndSummonerSetup: 'Phase Rush + Merc Treads or Swiftness Boots early + Barrier/TP.',
    levels1to5Script:
      'Pure spacing matchup. Bait Syndra Q with tether movement (walk in & out of 800 range), shield her Q with E, and trade back while her Q is down.',
    level6Comparison:
      'Syndra has higher single-target burst at Level 6. Do NOT stay in lane below 60% HP with no Barrier. Take a clean Wave 5 reset so you enter Level 6 at full HP.',
    firstItemComparison:
      'Syndra wins single picks with Luden’s + 40 Splinters; Orianna wins 3v3/4v4 Dragon fights with Blackfire Torch. Avoid walking alone through unwarded mid river.',
    keyPunishWindow: 'Syndra E (Scatter the Weak) is 17s CD. If she misses stun, run her down with Q->W + Phase Rush autos.',
    personalLessons: [
      'Early Tier 2 boots make dodging Syndra Q+E dramatically easier.',
    ],
    lastReviewedAt: hoursAgo(80),
    nextReviewAt: hoursAgo(6), // Due now
  },
  {
    id: 'syndra-vs-zed',
    myChampionId: 'syndra',
    enemyChampionName: 'Zed',
    enemyRole: 'Mid',
    threatTier: 'Respect',
    confidence: 2,
    runeAndSummonerSetup: 'First Strike or Aery + Bone Plating + Barrier/Exhaust. Early Cloth Armor / Seeker’s if behind.',
    levels1to5Script:
      'Harass hard Levels 1–2 with Q+Auto whenever he walks for melee CS. Freeze Wave 4 near your tower so he cannot run you down the long lane.',
    level6Comparison:
      'NEVER press E before Zed presses R! Wait for Zed’s Death Mark X animation, place Q behind yourself, and press E the exact moment he materializes behind you.',
    firstItemComparison:
      'Respect his Serrated Dirk (1000g) spike before your Luden’s. Once you hit 40 Splinters + Luden’s + Zhonya component, group with team and deny flank vision.',
    keyPunishWindow: '15-second window after Zed wastes W shadow. Also punish him every time he walks up for cannon with Q+W.',
    personalLessons: [
      'Greedy E poke at 5:20 got me solo killed immediately by R. Discipline rule: E stays locked until Zed R.',
    ],
    lastReviewedAt: hoursAgo(96),
    nextReviewAt: hoursAgo(12), // Due now
  },
  {
    id: 'sylas-vs-ahri',
    myChampionId: 'sylas',
    enemyChampionName: 'Ahri',
    enemyRole: 'Mid',
    threatTier: 'Favored',
    confidence: 4,
    runeAndSummonerSetup: 'Electrocute or Conqueror + Second Wind + Doran’s Shield + Ignite/TP.',
    levels1to5Script:
      'Concede 2–3 caster minions Waves 1–2 to keep HP >85%. Wait for Level 3 bounce wave, dodge Q return with E1 sideways, then all-in if she wastes Charm.',
    level6Comparison:
      'HUGE Sylas spike — Ahri’s Spirit Rush is an S-tier ult steal! Steal R at Level 6, use R1 to dodge her Charm, and win every extended all-in.',
    firstItemComparison:
      'Rocketbelt (2600g) lets you match and punish her before Malignance. Force river 2v2s with stolen Spirit Rush.',
    keyPunishWindow: 'Ahri E (12s CD). If she throws Charm and misses, immediately E1->W->Q->E2 all-in.',
    personalLessons: [
      'Doran’s Shield + Second Wind made Levels 1–3 effortless; preserved HP won the Level 6 steal kill.',
    ],
    lastReviewedAt: hoursAgo(10),
    nextReviewAt: daysFromNow(3),
  },
  {
    id: 'viktor-vs-orianna',
    myChampionId: 'viktor',
    enemyChampionName: 'Orianna',
    enemyRole: 'Mid',
    threatTier: 'Skill',
    confidence: 3,
    runeAndSummonerSetup: 'Aery + Scorch + Teleport. Prioritize clean CS for 100 Hex Fragments.',
    levels1to5Script:
      'Trade Q1+Q2 shield directly into Orianna Q+W to come out even or ahead. Stand away from your casters so she cannot hit both you and the wave with one Q.',
    level6Comparison:
      'Even neutral lane at 6; whoever gets jungle setup wins. Keep Flash/W ready for Orianna Flash+R gank setup.',
    firstItemComparison:
      'Viktor with E Augment + Blackfire Torch out-pushes and out-DPSes Orianna in extended river fights. Do not drop cannon waves — rush E evolution!',
    keyPunishWindow: 'When Orianna uses Q+W to clear minions, step up and chunk her with Q+E while her Ball is repositioned.',
    personalLessons: [
      'Standing beside the minion wave instead of inside it cut Orianna’s poke in half.',
    ],
    lastReviewedAt: hoursAgo(24),
    nextReviewAt: daysFromNow(1),
  },
  {
    id: 'akali-vs-orianna',
    myChampionId: 'akali',
    enemyChampionName: 'Orianna',
    enemyRole: 'Mid',
    threatTier: 'Favored',
    confidence: 3,
    runeAndSummonerSetup:
      'Electrocute + Sudden Impact + Ultimate Hunter + Resolve (Overgrowth/Second Wind — she pokes Bone Plating off easily) + Ignite. Start Doran’s Shield for safe lane or Doran’s Ring to 2-Q casters at Level 5 and snowball.',
    levels1to5Script:
      'Play patient Level 1 and avoid eating free Q+Auto poke. From Level 3–5, bridge her range gap by casting E1 backward onto a melee minion -> Q + W shroud + Passive Auto -> E2 back to the creep.',
    level6Comparison:
      'Huge Akali kill angle into an immobile mage. Open reliably with R1+Q -> W shroud (dodge Ball/Shockwave timing while stalling 2.5s) -> weave outward passive autos -> hold E1 patiently -> R2 execute.',
    firstItemComparison:
      'Hextech Gunblade + Sorc Shoes (flat pen) lets you one-shot Orianna on any side-lane or river flank before she finishes Zhonya’s/MR. Only consider Merc Treads if paired with an AP CC jungler like Lillia.',
    keyPunishWindow:
      'Whenever Orianna uses Q+W to clear the wave or steps forward without Ball on herself, immediately punish with creep-E trade or Level 6 R1 all-in.',
    personalLessons: [
      'Using E1 backward onto a melee minion solves the spacing gap against disciplined Orianna players.',
    ],
    lastReviewedAt: hoursAgo(48),
    nextReviewAt: hoursAgo(1), // Due now for spaced repetition
  },
  {
    id: 'akali-vs-syndra',
    myChampionId: 'akali',
    enemyChampionName: 'Syndra',
    enemyRole: 'Mid',
    threatTier: 'Skill',
    confidence: 3,
    runeAndSummonerSetup:
      'Electrocute + Sudden Impact + Ultimate Hunter + Resolve (Unflinching vs stun / Overgrowth — avoid Bone Plating since she pops it easily) + Ignite. Doran’s Shield is safe; Doran’s Ring unlocks 2-Q caster clear at Level 5.',
    levels1to5Script:
      'Respect her Level 1–2 Q harass and preserve HP. Bait Scatter the Weak (E, 17s CD) with shroud movement speed or E1 creep-gap-close trades, then step outward for fast passive autos.',
    level6Comparison:
      'Do NOT blindly R1->E1 straight into Syndra E knockback. Open R1+Q into W shroud to force or dodge Scatter the Weak, stall the 2.5s R2 lockout inside stealth, then run her down with Gunblade/Ignite + R2.',
    firstItemComparison:
      'Stick to Sorc Shoes + Hextech Gunblade + Shadowflame unless facing extreme double AP + CC (e.g., Syndra + Lillia) where Merc Treads become justifiable. Use Sweeper to ambush her immobile rotations.',
    keyPunishWindow:
      'Syndra E (17s CD) is her only peel. The second she whiffs E, she has zero dashes to survive Akali R1->Q->W->E->R2.',
    personalLessons: [
      'Sorc Shoes beat Merc Treads in solo Q unless enemy mid+jungle is double AP heavy CC — early flat pen secures the snowball.',
    ],
    lastReviewedAt: hoursAgo(12),
    nextReviewAt: daysFromNow(2),
  },
];

export const SEED_LIVE_CUES: LiveCueRule[] = [
  {
    id: 'cue-wave-1',
    label: 'Wave 1 Plan & Level 1 Discipline',
    triggerAtSec: 90, // 01:30
    category: 'wave',
    roles: ['Mid'],
    message: 'Minions arriving! Execute your Level 1–3 wave script and preserve HP.',
    voiceText: 'Minions spawning. Execute your level one wave plan.',
    enabled: true,
  },
  {
    id: 'cue-jg-first-clear',
    label: 'First Clear & Pathing Direction',
    triggerAtSec: 90, // 01:30
    category: 'wave',
    roles: ['Jungle'],
    message: 'Camps spawning! Track enemy jungler start, kite camps efficiently, and commit to your first-clear path.',
    voiceText: 'Camps spawning. Track enemy jungler start and execute your first clear cleanly.',
    enabled: true,
  },
  {
    id: 'cue-gank-window',
    label: 'Jungle Gank & Scuttle Check',
    triggerAtSec: 195, // 03:15
    category: 'objective',
    roles: ['Mid'],
    message: '3:15 Jungle clear finishes! Drop river/raptor ward and lean toward your warded side.',
    voiceText: 'Three fifteen. Track enemy jungler and lean to your warded side.',
    enabled: true,
  },
  {
    id: 'cue-jg-scuttle',
    label: 'Scuttle Crab & Lane Prio Check',
    triggerAtSec: 195, // 03:15
    category: 'objective',
    roles: ['Jungle'],
    message: '3:15 Scuttle spawns at 3:30! Check adjacent lane wave states before contesting — trade opposite Scuttle or invade if lanes lack prio.',
    voiceText: 'Three fifteen. Check lane priority before contesting Scuttle.',
    enabled: true,
  },
  {
    id: 'cue-lvl6-prep',
    label: 'Level 6 Spike Imminent (Wave 5 → 6)',
    triggerAtSec: 295, // 04:55
    category: 'level6',
    roles: ['Mid'],
    message: 'Level 6 hits on Wave 6 first melee (~5:25)! Check XP bar, prep lethal or respect enemy Flash+R.',
    voiceText: 'Level six power spike incoming on next wave. Check wave state and respect lethal range.',
    enabled: true,
  },
  {
    id: 'cue-lvl6-live',
    label: 'Level 6 Power Spike Window Live',
    triggerAtSec: 330, // 05:30
    category: 'level6',
    roles: ['Mid'],
    message: 'Level 6 window is LIVE. Press [6] to log your spike and execute your matchup Level 6 rule.',
    voiceText: 'Level six window live. Follow your matchup ultimate rule.',
    enabled: true,
  },
  {
    id: 'cue-jg-lvl6-tempo',
    label: '2nd Clear Respawn & Level 6 Tempo',
    triggerAtSec: 330, // 05:30
    category: 'level6',
    roles: ['Jungle'],
    message: '2nd-cycle camps are up! Clear on spawn to hit Level 6 cleanly before forcing Voidgrubs or Dragon skirmishes.',
    voiceText: 'Second cycle camps up. Secure level six cleanly before forcing an objective fight.',
    enabled: true,
  },
  {
    id: 'cue-first-item-check',
    label: 'First Item Gold & Reset Discipline',
    triggerAtSec: 570, // 09:30
    category: 'first-item',
    message: 'Approaching 1st item completion (~2600–3000g). Do NOT fight on unspent gold — clear/shove cleanly, recall, buy, then press [I]!',
    voiceText: 'First item check. Do not take a fight sitting on unspent gold. Find a clean recall and press I when bought.',
    enabled: true,
  },
  {
    id: 'cue-second-objective',
    label: '1-Item Objective Setup (Dragon / Grubs)',
    triggerAtSec: 690, // 11:30
    category: 'objective',
    message: 'Check Tab for item leads! Arrive 25 seconds early with Sweeper/Control Ward if your 1st item is complete.',
    voiceText: 'Check tab for first item advantage and set up river vision early.',
    enabled: true,
  },
];

export const SEED_REMINDERS: ScheduledReminder[] = [
  {
    id: 'rem-pre-session',
    title: 'Pre-Queue Matchup & Tilt Check',
    message: 'Review 2 due Mid/Jungle matchups and commit to your 3-game discipline block before queuing ranked.',
    kind: 'daily-time',
    timeOfDay: '19:00',
    category: 'warmup',
    enabled: true,
  },
  {
    id: 'rem-matchup-drill',
    title: 'Spaced-Repetition Matchup Drill',
    message: '5-minute recall quiz: visualize Level 6 and First Item windows for your weakest Mid & Jungle matchups.',
    kind: 'daily-time',
    timeOfDay: '13:00',
    category: 'matchup-drill',
    enabled: true,
  },
  {
    id: 'rem-tilt-reset',
    title: 'Between-Game Discipline Reset',
    message: 'Breathe, drink water, log your post-game discipline grade, and write 1 matchup lesson before hitting Play Again.',
    kind: 'interval-minutes',
    intervalMinutes: 40,
    category: 'tilt-check',
    enabled: false,
  },
];

export const SEED_REVIEWS: GameReviewEntry[] = [
  {
    id: 'rev-1',
    createdAt: hoursAgo(26),
    myChampionId: 'ahri',
    enemyChampionName: 'Zed',
    matchupId: 'ahri-vs-zed',
    outcome: 'Win',
    gameDurationSec: 1680,
    hitLevel6AtSec: 322,
    boughtFirstItemAtSec: 605,
    focusGoals: ['Hold E until Zed exits R', 'Recall for Malignance before 2nd Dragon'],
    ratings: {
      level6Discipline: 'executed',
      firstItemWindow: 'executed',
      matchupScript: 'executed',
      resetAndComposure: 'partial',
    },
    disciplineScore: 92,
    keyLesson: 'Holding Charm for Zed’s behind-back R exit turned his all-in into a solo kill and forced his TP.',
    appendedToMatchup: true,
  },
  {
    id: 'rev-2',
    createdAt: hoursAgo(24),
    myChampionId: 'orianna',
    enemyChampionName: 'Syndra',
    matchupId: 'orianna-vs-syndra',
    outcome: 'Loss',
    gameDurationSec: 1940,
    hitLevel6AtSec: 338,
    boughtFirstItemAtSec: 675,
    focusGoals: ['Arrive 25s early to 2nd Dragon', 'Respect Syndra 6 burst above 65% HP'],
    ratings: {
      level6Discipline: 'executed',
      firstItemWindow: 'partial',
      matchupScript: 'executed',
      resetAndComposure: 'executed',
    },
    disciplineScore: 85,
    keyLesson: 'Even though bot lane fell behind, keeping 8.4 CS/min and staying disciplined at 6 kept the game winnable.',
    appendedToMatchup: false,
  },
  {
    id: 'rev-3',
    createdAt: hoursAgo(4),
    myChampionId: 'syndra',
    enemyChampionName: 'Zed',
    matchupId: 'syndra-vs-zed',
    outcome: 'Loss',
    gameDurationSec: 1520,
    hitLevel6AtSec: 340,
    boughtFirstItemAtSec: 710,
    focusGoals: ['Never burn E aggressively before Zed R', 'Reset before 1st item fight'],
    ratings: {
      level6Discipline: 'missed',
      firstItemWindow: 'missed',
      matchupScript: 'partial',
      resetAndComposure: 'partial',
    },
    disciplineScore: 42,
    keyLesson: 'Threw E for poke at 5:20 right before his Level 6 and got punished immediately. Also fought Grubs sitting on 1,450g.',
    appendedToMatchup: true,
  },
];

export const INITIAL_DISCIPLINE_STATE: DisciplineState = {
  champions: SEED_CHAMPIONS,
  matchups: SEED_MATCHUPS,
  liveCues: SEED_LIVE_CUES,
  reminders: SEED_REMINDERS,
  reviews: SEED_REVIEWS,
  notificationLog: [
    {
      id: 'notif-welcome',
      createdAt: hoursAgo(1),
      title: 'DisciplineGG Ready — Mid & Jungle Fundamentals Loaded',
      body: 'Dual-role Mid + Jungle accountability is active with champion profiles, matchup sheets, and role-aware live match cues.',
      severity: 'info',
      read: false,
      source: 'system',
    },
  ],
  settings: {
    browserEnabled: false,
    soundEnabled: true,
    voiceEnabled: false,
    volume: 0.65,
    themePreference: 'dark',
  },
  rolePreferences: {
    primary: 'Mid',
    secondary: 'Jungle',
  },
  dailyGoalGames: 3,
};
