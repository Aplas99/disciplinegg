import type { LaneRole } from '../types/discipline';

/**
 * General, champion-agnostic insights per role, distilled from high-elo / Challenger
 * coaching fundamentals. These apply to ANY champion played in the role, so players
 * get useful guidance without needing a hand-built ChampionProfile.
 */

export interface RoleInsightPhase {
  label: string;
  tips: string[];
}

export interface RoleTiming {
  atSec: number;
  label: string;
}

export interface RoleInsight {
  role: LaneRole;
  tagline: string;
  identity: string;
  phases: RoleInsightPhase[];
  awareness: string[];
  commonMistakes: string[];
  timings: RoleTiming[];
  /** Short, glanceable reminders surfaced in the Live HUD. */
  hudReminders: string[];
}

export const ROLE_INSIGHTS: Record<LaneRole, RoleInsight> = {
  Top: {
    role: 'Top',
    tagline: 'Island lane · wave control · Teleport and side-lane pressure',
    identity:
      'Top is the most isolated lane and the one where wave management decides the most. Challenger top laners treat every wave as a choice: freeze, slow push, or crash. They also spend Teleport on map plays, not just on getting back to lane.',
    phases: [
      {
        label: 'Levels 1–5',
        tips: [
          'Know your level 1–3 strength vs. the matchup before minions arrive. Fight for level 2 only when you win it, otherwise let the enemy push the wave toward you.',
          'Slow push waves 2–3 into a crash on wave 3 or 4 so you can recall or ward without losing CS ("cheater recall").',
          'When the matchup is losing, freeze just outside your tower. The enemy has to overstep for CS, and that sets up your jungler.',
          'Ward your tri-brush / river around 2:45–3:15 when the enemy jungler may have started near you.',
        ],
      },
      {
        label: 'Level 6 & first item',
        tips: [
          'Track whether the enemy jungler is top side before you push past river. Most top-lane deaths before 10:00 are ganks, not solo kills.',
          'Recall on a crashed wave with item gold. Never walk back into a frozen or bouncing wave on the wrong side.',
          'Hold Teleport for a bot-side Dragon or a counter-gank when your lane is safe (wave pushing in, enemy just backed).',
        ],
      },
      {
        label: 'Mid game',
        tips: [
          'Side-lane pressure is your win condition. Push the wave as an objective spawns so the enemy top has to answer you or give up the tower.',
          'Before splitting, know where the enemy top, jungler and mid are. If two are missing, back off or move toward your team.',
          'Join objective fights with Teleport, or by walking in early. Don\'t arrive late through a choke point.',
        ],
      },
      {
        label: 'Late game',
        tips: [
          'Pick a job (split-pusher, front-liner, or flank) and stick to it for the whole fight.',
          'Never get caught in a side lane right before Baron or Elder spawns. Be grouped about 60s before.',
        ],
      },
    ],
    awareness: [
      'Enemy jungler position: first clear side, Scuttle timing, top-side camps missing',
      'Your Teleport and the enemy Teleport cooldown',
      'Wave state at every recall: crash before you base',
      'Voidgrubs and Herald timers: top side is where you have priority',
      'Enemy top missing from the map means a TP or a roam is coming. Ping it.',
    ],
    commonMistakes: [
      'Pushing a wave into the enemy tower with no vision and the enemy jungler not shown',
      'Using Teleport only to return to lane while bot lane fights over Dragon',
      'Splitting with no plan while the team fights 4v5',
      'Taking extended trades without knowing whose minion wave is bigger',
    ],
    timings: [
      { atSec: 165, label: 'Ward river/tri for the enemy jungler\'s first gank window' },
      { atSec: 480, label: 'Voidgrubs: crash the wave and help your jungler with priority' },
      { atSec: 840, label: 'Mid-game: Teleport off cooldown? Look for bot-side plays' },
    ],
    hudReminders: [
      'Crash before you recall',
      'Where is the enemy jungler?',
      'Teleport for map plays, not only lane',
      'Enemy top missing? Ping it',
    ],
  },

  Jungle: {
    role: 'Jungle',
    tagline: 'Tempo · tracking · lane priority → objectives',
    identity:
      'The jungler controls the game\'s tempo. Challenger junglers plan their path around lane priority, not their camps. They track the enemy jungler from the first leash onward and only commit to fights where their lanes can move first.',
    phases: [
      {
        label: 'First clear (to ~3:30)',
        tips: [
          'Plan your path from the loading screen: which lanes have priority, which enemy laners are hard to gank, and where your first Scuttle goes.',
          'Track the enemy jungler\'s start from the leashes. Missing laners at 1:30 and their CS at 3:00 tell you which side they started on.',
          'Full clear unless a lane is set up for a level 3 gank (enemy overextended, your laner has CC, and the wave is good).',
        ],
      },
      {
        label: 'Ganking & level 6',
        tips: [
          'Gank lanes where the wave is pushing toward your ally. That gives you a longer chase path and no tower at the end.',
          'Hit a camp on the way. A failed gank with no camp lost is still tempo, and one with a camp lost is a deficit.',
          'Counter-gank or invade the side opposite to where the enemy jungler just showed.',
        ],
      },
      {
        label: 'Objectives',
        tips: [
          'Set up objectives about 60s early: reset, buy a Control Ward, and have adjacent lanes push first.',
          'Don\'t start Dragon or Grubs if the enemy mid or jungler has priority and you can\'t see them.',
          'Trade objectives across the map when you can\'t contest. Take Grubs/Herald while they take Dragon, or invade.',
        ],
      },
      {
        label: 'Late game',
        tips: [
          'Keep Smite ready for Baron, Elder and Soul. Don\'t spend it on camps right before an objective spawns.',
          'Keep vision near the next objective and hunt picks there. Don\'t face-check.',
        ],
      },
    ],
    awareness: [
      'Enemy jungler last seen: where they are likely now and which camps they have taken',
      'Lane priority before every move (who can rotate first?)',
      'Your Smite charges and the enemy Smite',
      'Respawn timers for Dragon, Grubs, Herald, Baron and Elder',
      'Allied laners\' summoner spells and ult cooldowns before ganking',
    ],
    commonMistakes: [
      'Forcing a gank into a pushed wave under the enemy tower',
      'Starting an objective with no lane priority and no vision',
      'Farming camps while a fight breaks out at your own objective',
      'Not tracking: being surprised by the enemy jungler at the same time as your laners',
    ],
    timings: [
      { atSec: 90, label: 'Note the enemy leashes and missing laners to infer their start' },
      { atSec: 195, label: 'Scuttle crabs are contested: check lane priority first' },
      { atSec: 300, label: 'First Dragon / Voidgrubs: reset and set up vision about 60s early' },
    ],
    hudReminders: [
      'Track the enemy jungler',
      'Lane priority before objectives',
      'Gank waves pushing toward allies',
      'Keep Smite for objectives',
    ],
  },

  Mid: {
    role: 'Mid',
    tagline: 'Priority · roams · river control',
    identity:
      'Mid connects both sides of the map. Challenger mid laners gain priority (push first) and spend it: helping the jungler at Scuttle, roaming at the right wave timings, and arriving first to river fights.',
    phases: [
      {
        label: 'Levels 1–5',
        tips: [
          'Fight for priority on waves 1–3. Being able to leave lane first is worth more than a small CS lead.',
          'Ward before the enemy jungler can arrive: around 2:45 for a level 3 gank, sooner against fast clearers.',
          'Shove and follow your jungler into river for the first Scuttle fight when they are on your side.',
        ],
      },
      {
        label: 'Level 6 & first item',
        tips: [
          'Roam only after crashing the wave, and announce it. A roam with no setup costs you a wave and plates.',
          'If the enemy mid roams, ping it immediately and take plates or the wave. Don\'t chase them through fog.',
          'Recall on spike gold and walk back with tempo. Your first item usually flips trades and clears.',
        ],
      },
      {
        label: 'Mid game',
        tips: [
          'Push mid first before every objective. Whoever has mid priority gets river control.',
          'Bot-side Dragon fights depend on whether mid moves first. Shove and rotate 20–30s early.',
          'Move to a side lane to catch waves when mid tower is gone, but stay within a short walk of fights.',
        ],
      },
      {
        label: 'Late game',
        tips: [
          'Your position in fights decides them. Fight from fog or behind your front line, never in front.',
          'Clear the mid wave before grouping. A big wave pushing into your base wins the enemy time.',
        ],
      },
    ],
    awareness: [
      'Enemy jungler side: watch both rivers',
      'Enemy mid missing: ping it at once and say which lane is in danger',
      'Your wave state before any roam (crashed = good, bouncing back = bad)',
      'Enemy Flash and ultimate timers for kill windows',
      'Objective spawn timers: mid priority 30–60s before',
    ],
    commonMistakes: [
      'Roaming with the wave pushing into you: losing CS and a tower plate for nothing',
      'Walking up to ward with no priority, where the enemy jungler can cut you off',
      'Not following when the enemy mid roams (they are always ahead in tempo)',
      'Trading HP for small CS leads instead of keeping priority',
    ],
    timings: [
      { atSec: 165, label: 'Ward river: level 3 gank windows start around now' },
      { atSec: 325, label: 'Level 6 on wave 6: kill threat and roam windows open' },
      { atSec: 600, label: 'First item complete: push mid first and take river control' },
    ],
    hudReminders: [
      'Push first, then move',
      'Enemy mid missing? Ping it',
      'Ward river before 3:00',
      'Crash the wave before roaming',
    ],
  },

  ADC: {
    role: 'ADC',
    tagline: 'Farm · spacing · damage on whatever is in range',
    identity:
      'The ADC turns gold into sustained damage, so staying alive and farming come before everything else. Challenger ADCs know their 2-item spike, play around their support\'s threat, and space in fights by always attacking the closest safe target.',
    phases: [
      {
        label: 'Levels 1–5',
        tips: [
          'Level 2 is the biggest early fight. Hit level 2 first (first wave + 3 melee minions of wave 2) and fight or back off around it.',
          'Track four champions: you, your support, and both enemies. Most early bot deaths come from their support\'s engage.',
          'Save mana for an all-in instead of spending it on poke you can\'t follow up.',
          'Keep the wave close to your tower when you\'re weaker. Push it when your support wants to roam or ward.',
        ],
      },
      {
        label: 'First item & laning',
        tips: [
          'Your first item makes your trades and clears much stronger. Recall as soon as you have the gold, after crashing the wave.',
          'When you\'re losing, farm under tower: last-hit melee minions with 2 autos and finish casters with tower + 1 auto.',
          'Watch both rivers. A 2v2 can turn into a 3v2 within seconds of the enemy jungler showing bot side.',
        ],
      },
      {
        label: 'Mid game',
        tips: [
          'After bot tower falls, move toward mid with your support or jungler. Never farm a side lane alone without vision.',
          'Your 2-item spike is when you start fighting objectives. Before that, farm safe waves near your team.',
        ],
      },
      {
        label: 'Late game',
        tips: [
          'In fights, hit the closest target you can attack safely. Diving for the carry is how ADCs die.',
          'Never face-check, and never walk through fog before Baron or Elder. One death can lose the game.',
        ],
      },
    ],
    awareness: [
      'Enemy support\'s engage cooldowns (hook, charge, stun) and Flash',
      'Enemy jungler\'s position: fights in bot lane often turn 3v2',
      'Your support\'s summoners and engage cooldowns',
      'Your 2-item and 3-item power spikes vs. the enemy ADC\'s',
      'Dragon timer: set up lane priority before it spawns',
    ],
    commonMistakes: [
      'Walking into fog alone in the mid game to farm',
      'Using Flash aggressively when it should be saved to survive',
      'Diving to hit the enemy carry instead of hitting what is in range',
      'Fighting before your 2-item spike against an ahead enemy ADC',
    ],
    timings: [
      { atSec: 85, label: 'Level 2 race: watch the 3rd melee of wave 2' },
      { atSec: 300, label: 'First Dragon: set up lane priority before it spawns' },
      { atSec: 900, label: 'Bot tower down? Move toward mid with your team' },
    ],
    hudReminders: [
      'Win or respect level 2',
      'Hit what\'s in range',
      'Watch their support\'s engage',
      'No fog walking alone',
    ],
  },

  Support: {
    role: 'Support',
    tagline: 'Vision · engage/peel · roams',
    identity:
      'The support has the most map impact for the least gold. Challenger supports manage vision around objectives, set up or deny level 2, and roam when bot lane is stable. They decide the timing of bot-side fights.',
    phases: [
      {
        label: 'Levels 1–5',
        tips: [
          'Fight around level 2 with your ADC. Engage supports win it by attacking first, and enchanter supports protect against it.',
          'Ward lane brushes and the tri/river brush for the enemy jungler\'s first gank (around 2:45–3:15).',
          'Zone the enemy ADC from last-hits by threatening your engage. You don\'t need to use it to make them back off.',
        ],
      },
      {
        label: 'Roams & level 6',
        tips: [
          'Roam when the wave is crashing into the enemy tower or your ADC has just recalled, never when your ADC is alone with the wave pushing in.',
          'Ward the enemy jungle as you move toward mid or a river fight.',
          'Follow up your jungler\'s objective plays: arrive with a Control Ward before the objective spawns.',
        ],
      },
      {
        label: 'Mid game',
        tips: [
          'Your main job is vision. Place deep wards around the next objective about 60s early with your jungler.',
          'Sweep and place Control Wards in fog where the enemy will approach from.',
          'Look for picks on enemies walking into fog, but never face-check alone.',
        ],
      },
      {
        label: 'Late game',
        tips: [
          'Decide fights by engaging or peeling. Pick one based on your carries\' position and the enemy divers.',
          'Use your support item and shields, and protect the carry with summoner spells.',
        ],
      },
    ],
    awareness: [
      'Enemy jungler position: your wards decide bot lane\'s safety',
      'Your engage/peel cooldowns vs. theirs',
      'Your ADC\'s HP, summoners and power spikes',
      'Objective timers: vision setup 60s before',
      'Ward stock and Control Ward in your inventory',
    ],
    commonMistakes: [
      'Roaming while your ADC is alone in a pushed wave',
      'Engaging with no follow-up from your ADC (bad positioning or mana)',
      'Face-checking brushes alone to ward',
      'Not having a Control Ward in your inventory',
    ],
    timings: [
      { atSec: 85, label: 'Level 2 race: engage or protect' },
      { atSec: 165, label: 'Ward tri/river for the enemy jungler\'s first gank' },
      { atSec: 240, label: 'Dragon vision setup: about 60s before spawn' },
    ],
    hudReminders: [
      'Vision before objectives',
      'Roam only on a safe wave',
      'Control Ward in inventory',
      'Track their jungler',
    ],
  },
};

/** Tips by Data Dragon class tag; layered on top of role insights. */
export const CLASS_TIPS: Record<string, { label: string; tips: string[] }> = {
  Assassin: {
    label: 'Assassin',
    tips: [
      'Your burst depends on level and item spikes. Know your kill threshold before you commit.',
      'Fight from fog and flank. Engaging from the front wastes your burst on the front line.',
      'Keep your escape cooldown until after you have committed your damage.',
    ],
  },
  Mage: {
    label: 'Mage',
    tips: [
      'Your range is your safety. Count the enemy\'s gap-closers before stepping up.',
      'Don\'t spend your key CC spell on poke. Keep it for engages or peel.',
      'Use your waveclear to keep priority before objectives.',
    ],
  },
  Fighter: {
    label: 'Fighter',
    tips: [
      'Win trades by timing them when the enemy\'s main cooldowns are down.',
      'Side-lane pressure is where you\'re strongest. Join fights from the flank.',
      'Know whether your champion is stronger early or later, and play to that.',
    ],
  },
  Tank: {
    label: 'Tank',
    tips: [
      'Your job is to start and absorb fights. Engage when your carries are close enough to follow.',
      'Don\'t take long, low-value trades. Your damage falls off, while your CC stays useful.',
      'Protect carries by blocking the path of divers and placing CC on them.',
    ],
  },
  Marksman: {
    label: 'Marksman',
    tips: [
      'Hit the closest target you can attack safely. Spacing keeps you alive.',
      'Farming is your main source of power. Don\'t skip waves to chase kills.',
      'Your item spikes (1, 2, and 3 items) decide when you can start fights.',
    ],
  },
  Support: {
    label: 'Support',
    tips: [
      'Your cooldowns decide fights. Use them on purpose, not as soon as they\'re ready.',
      'Vision and positioning matter more than your damage.',
    ],
  },
};

export function getRoleInsight(role: LaneRole): RoleInsight {
  return ROLE_INSIGHTS[role];
}

export function getClassTips(tags: string[]): Array<{ label: string; tips: string[] }> {
  return tags.map((t) => CLASS_TIPS[t]).filter((x): x is { label: string; tips: string[] } => Boolean(x));
}

/**
 * Common Summoner's Rift positions per champion, keyed by Data Dragon id.
 * First entry is the most common. Champions not listed fall back to tag-based inference.
 */
export const CHAMPION_ROLES: Record<string, LaneRole[]> = {
  Aatrox: ['Top'],
  Ahri: ['Mid'],
  Akali: ['Mid', 'Top'],
  Akshan: ['Mid', 'Top'],
  Alistar: ['Support'],
  Ambessa: ['Top', 'Jungle'],
  Amumu: ['Jungle', 'Support'],
  Anivia: ['Mid'],
  Annie: ['Mid', 'Support'],
  Aphelios: ['ADC'],
  Ashe: ['ADC', 'Support'],
  AurelionSol: ['Mid'],
  Aurora: ['Mid', 'Top'],
  Azir: ['Mid'],
  Bard: ['Support'],
  Belveth: ['Jungle'],
  Blitzcrank: ['Support'],
  Brand: ['Support', 'Mid', 'Jungle'],
  Braum: ['Support'],
  Briar: ['Jungle'],
  Caitlyn: ['ADC'],
  Camille: ['Top'],
  Cassiopeia: ['Mid', 'Top'],
  Chogath: ['Top', 'Mid'],
  Corki: ['Mid', 'ADC'],
  Darius: ['Top'],
  Diana: ['Jungle', 'Mid'],
  Draven: ['ADC'],
  DrMundo: ['Top', 'Jungle'],
  Ekko: ['Jungle', 'Mid'],
  Elise: ['Jungle'],
  Evelynn: ['Jungle'],
  Ezreal: ['ADC'],
  Fiddlesticks: ['Jungle'],
  Fiora: ['Top'],
  Fizz: ['Mid'],
  Galio: ['Mid', 'Support'],
  Gangplank: ['Top'],
  Garen: ['Top'],
  Gnar: ['Top'],
  Gragas: ['Jungle', 'Top', 'Mid'],
  Graves: ['Jungle'],
  Gwen: ['Top', 'Jungle'],
  Hecarim: ['Jungle'],
  Heimerdinger: ['Mid', 'Top', 'Support'],
  Hwei: ['Mid', 'Support'],
  Illaoi: ['Top'],
  Irelia: ['Top', 'Mid'],
  Ivern: ['Jungle'],
  Janna: ['Support'],
  JarvanIV: ['Jungle'],
  Jax: ['Top', 'Jungle'],
  Jayce: ['Top', 'Mid'],
  Jhin: ['ADC'],
  Jinx: ['ADC'],
  Kaisa: ['ADC'],
  Kalista: ['ADC'],
  Karma: ['Support', 'Mid'],
  Karthus: ['Jungle', 'Mid'],
  Kassadin: ['Mid'],
  Katarina: ['Mid'],
  Kayle: ['Top', 'Mid'],
  Kayn: ['Jungle'],
  Kennen: ['Top'],
  Khazix: ['Jungle'],
  Kindred: ['Jungle'],
  Kled: ['Top'],
  KogMaw: ['ADC'],
  KSante: ['Top'],
  Leblanc: ['Mid'],
  LeeSin: ['Jungle'],
  Leona: ['Support'],
  Lillia: ['Jungle'],
  Lissandra: ['Mid'],
  Lucian: ['ADC', 'Mid'],
  Lulu: ['Support'],
  Lux: ['Support', 'Mid'],
  Malphite: ['Top', 'Support'],
  Malzahar: ['Mid'],
  Maokai: ['Support', 'Jungle', 'Top'],
  MasterYi: ['Jungle'],
  Mel: ['Mid', 'Support'],
  Milio: ['Support'],
  MissFortune: ['ADC'],
  MonkeyKing: ['Top', 'Jungle'],
  Mordekaiser: ['Top'],
  Morgana: ['Support'],
  Naafiri: ['Mid'],
  Nami: ['Support'],
  Nasus: ['Top'],
  Nautilus: ['Support'],
  Neeko: ['Mid', 'Support'],
  Nidalee: ['Jungle'],
  Nilah: ['ADC'],
  Nocturne: ['Jungle'],
  Nunu: ['Jungle'],
  Olaf: ['Top', 'Jungle'],
  Orianna: ['Mid'],
  Ornn: ['Top'],
  Pantheon: ['Top', 'Support', 'Mid'],
  Poppy: ['Jungle', 'Top', 'Support'],
  Pyke: ['Support'],
  Qiyana: ['Mid', 'Jungle'],
  Quinn: ['Top'],
  Rakan: ['Support'],
  Rammus: ['Jungle'],
  RekSai: ['Jungle'],
  Rell: ['Support'],
  Renata: ['Support'],
  Renekton: ['Top'],
  Rengar: ['Jungle', 'Top'],
  Riven: ['Top'],
  Rumble: ['Top', 'Mid'],
  Ryze: ['Mid', 'Top'],
  Samira: ['ADC'],
  Sejuani: ['Jungle'],
  Senna: ['Support', 'ADC'],
  Seraphine: ['Support', 'ADC', 'Mid'],
  Sett: ['Top', 'Support'],
  Shaco: ['Jungle', 'Support'],
  Shen: ['Top', 'Support'],
  Shyvana: ['Jungle'],
  Singed: ['Top'],
  Sion: ['Top'],
  Sivir: ['ADC'],
  Skarner: ['Jungle', 'Top'],
  Smolder: ['ADC', 'Mid'],
  Sona: ['Support'],
  Soraka: ['Support'],
  Swain: ['Support', 'Mid', 'ADC'],
  Sylas: ['Mid', 'Jungle'],
  Syndra: ['Mid'],
  TahmKench: ['Top', 'Support'],
  Taliyah: ['Jungle', 'Mid'],
  Talon: ['Mid', 'Jungle'],
  Taric: ['Support'],
  Teemo: ['Top'],
  Thresh: ['Support'],
  Tristana: ['ADC', 'Mid'],
  Trundle: ['Top', 'Jungle'],
  Tryndamere: ['Top'],
  TwistedFate: ['Mid'],
  Twitch: ['ADC'],
  Udyr: ['Jungle', 'Top'],
  Urgot: ['Top'],
  Varus: ['ADC'],
  Vayne: ['ADC', 'Top'],
  Veigar: ['Mid'],
  Velkoz: ['Support', 'Mid'],
  Vex: ['Mid'],
  Vi: ['Jungle'],
  Viego: ['Jungle'],
  Viktor: ['Mid'],
  Vladimir: ['Mid', 'Top'],
  Volibear: ['Top', 'Jungle'],
  Warwick: ['Jungle', 'Top'],
  Xayah: ['ADC'],
  Xerath: ['Support', 'Mid'],
  XinZhao: ['Jungle'],
  Yasuo: ['Mid', 'Top'],
  Yone: ['Mid', 'Top'],
  Yorick: ['Top'],
  Yunara: ['ADC'],
  Yuumi: ['Support'],
  Zac: ['Jungle'],
  Zed: ['Mid'],
  Zeri: ['ADC'],
  Ziggs: ['ADC', 'Mid'],
  Zilean: ['Support'],
  Zoe: ['Mid'],
  Zyra: ['Support', 'Jungle'],
};

/** Tag-based fallback for champions released after this map was written. */
function inferRolesFromTags(tags: string[]): LaneRole[] {
  const primary = tags[0];
  switch (primary) {
    case 'Marksman':
      return ['ADC'];
    case 'Support':
      return ['Support'];
    case 'Mage':
    case 'Assassin':
      return ['Mid'];
    case 'Tank':
    case 'Fighter':
      return ['Top'];
    default:
      return ['Mid'];
  }
}

export function getChampionRoles(ddragonId: string, tags: string[] = []): LaneRole[] {
  return CHAMPION_ROLES[ddragonId] ?? inferRolesFromTags(tags);
}
