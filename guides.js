// Curated solo guide notes, kept apart from the description parser.
//
// To add an entry, append to GUIDES and key it by the Steam achievement API name (`apiname` in a
// GetPlayerAchievements reply, `api_name` on https://steamcommunity.com/stats/218620/achievements).
// Only record what a source in SOURCES says. Leave a field null or empty when it is not verified:
// the achievement panel then says it is unknown rather than guessing.
//
//   apiName   Steam API name. `name` is only the fallback for saves and files that predate API names.
//   setup     practical setup notes: { text, source }
//   crew      { players, note, source }, or null when nothing is verified. `players` is the crew size
//             the unmodified achievement needs; null when the source does not give a number.
//   soloMod   { mod, version, note, sources }, or null when no mod is verified. The mod and version
//             are the ones its author documents; none of this is tested against a game build here.
//   pairs     achievements confirmed to be earnable in the same run: { apiName, name, note, source }

export const GUIDE_CHECKED = '2026-12-18';

export const SOURCES = {
  steamList: {
    label: 'Steam: PAYDAY 2 achievement list',
    url: 'https://steamcommunity.com/stats/218620/achievements',
  },
  soloReadme: {
    label: 'Solo Achievements README (author)',
    url: 'https://github.com/Cigaras/Payday-2-Solo-Achievements/blob/master/README.md',
  },
  soloManifest: {
    label: 'Solo Achievements mod.txt (version 1.0.3)',
    url: 'https://github.com/Cigaras/Payday-2-Solo-Achievements/blob/master/Solo%20Achievements/mod.txt',
  },
  shadowRaidVideo: {
    label: 'Steam video: All Shadow Raid achievements in one heist',
    url: 'https://steamcommunity.com/sharedfiles/filedetails/?id=1692700354',
  },
  firestarterWalkthrough: {
    label: 'Port Forward: Firestarter day 1 walkthrough',
    url: 'https://portforward.com/games/walkthroughs/Payday-2/Firestarter-Day-1.htm',
  },
};

const SOLO_MOD = { mod: 'Solo Achievements', version: '1.0.3' };

export const GUIDES = [
  {
    apiName: 'kosugi_1',
    name: 'I Will Fade to Dark',
    setup: [{ text: 'In the Shadow Raid job, secure 4 bags of loot.', source: 'steamList' }],
    crew: { players: null, note: 'The Steam description names no crew requirement.', source: 'steamList' },
    soloMod: null,
    pairs: [{ apiName: 'kosugi_2', name: 'I Will Pass Through Walls', note: 'A player video shows every Shadow Raid achievement earned in one heist.', source: 'shadowRaidVideo' }],
  },
  {
    apiName: 'kosugi_2',
    name: 'I Will Pass Through Walls',
    setup: [{ text: 'In the Shadow Raid job, secure at least 6 bags of loot and escape without killing anyone.', source: 'steamList' }],
    crew: { players: null, note: 'The Steam description names no crew requirement.', source: 'steamList' },
    soloMod: null,
    pairs: [{ apiName: 'kosugi_1', name: 'I Will Fade to Dark', note: 'A player video shows every Shadow Raid achievement earned in one heist.', source: 'shadowRaidVideo' }],
  },
  {
    apiName: 'ameno_4',
    name: 'Here Comes the Pain Train',
    setup: [
      { text: 'Firestarter on OVERKILL or above, all days loud, using unmodified AK Rifle and PARA weapons.', source: 'steamList' },
      { text: 'On day 1 the weapons can be destroyed in the fuel tank instead of carried out; escape opens once enough are gone.', source: 'firestarterWalkthrough' },
    ],
    crew: { players: 4, note: 'The Steam description asks for a crew of 4 players.', source: 'steamList' },
    soloMod: { ...SOLO_MOD, note: 'Listed by the author among the achievements whose player requirement is reduced to 1. Other requirements still apply to every human player.', sources: ['soloReadme', 'soloManifest'] },
    pairs: [],
  },
  {
    apiName: 'ovk_1',
    name: 'Cooking With Style',
    setup: [{ text: 'Rats on OVERKILL or above with Combined Tactical Vests, Vulcan Miniguns, HRL-7 Rocket Launchers and General OVERKILL masks equipped.', source: 'steamList' }],
    crew: { players: 4, note: 'The Steam description counts you and a four man crew.', source: 'steamList' },
    soloMod: { ...SOLO_MOD, note: 'Listed by the author among the achievements whose player requirement is reduced to 1. Other requirements still apply to every human player.', sources: ['soloReadme', 'soloManifest'] },
    pairs: [],
  },
  {
    apiName: 'pig_5',
    name: 'Sounds of Animals Fighting',
    setup: [{ text: 'Hotline Miami on Hard or above with each player wearing a different Hotline Miami mask.', source: 'steamList' }],
    crew: { players: 4, note: 'The Steam description counts you and a four man crew, one different mask each.', source: 'steamList' },
    soloMod: { ...SOLO_MOD, note: 'The author documents that one mask is required for solo play. Bots do not count.', sources: ['soloReadme', 'soloManifest'] },
    pairs: [],
  },
  {
    apiName: 'spa_6',
    name: 'Pass the Ammo',
    setup: [{ text: 'Complete the Brooklyn 10-10 job from the start, after deploying 8 ammo bags in the ammo cage, on OVERKILL or above.', source: 'steamList' }],
    crew: { players: null, note: 'The Steam description names no crew requirement.', source: 'steamList' },
    soloMod: { ...SOLO_MOD, note: 'The author documents the ammo bags required as reduced to 2 for one player, 4 for two and 6 for three.', sources: ['soloReadme', 'soloManifest'] },
    pairs: [],
  },
];

const byApiName = new Map(GUIDES.map((guide) => [guide.apiName, guide]));
const byName = new Map(GUIDES.map((guide) => [guide.name.toLowerCase(), guide]));

/**
 * The guide for an achievement, or null. The API name decides when the achievement has one;
 * the display name only covers saves and files made before API names were kept.
 */
export function guideFor(achievement) {
  if (!achievement) return null;
  if (achievement.apiName) return byApiName.get(achievement.apiName) || null;
  return byName.get(String(achievement.name || '').toLowerCase()) || null;
}

export const sourceFor = (id) => SOURCES[id] || null;

/**
 * Short hints for a run's briefing: a verified solo mod where the player plays solo and the target
 * needs a crew, and confirmed pairings that sit in the same run. Empty when the guide has nothing to add.
 */
export function guideHints(targets, prefs) {
  const lines = [];
  const solo = ['solo', 'solo-mod'].includes(prefs?.playstyle);
  const supported = targets.filter((a) => {
    const guide = guideFor(a);
    return guide?.soloMod && (a.crew || guide.crew?.players > 1);
  });
  if (solo && supported.length) {
    const mods = [...new Set(supported.map((a) => `${guideFor(a).soloMod.mod} ${guideFor(a).soloMod.version}`))];
    lines.push(`Solo guide: ${supported.map((a) => a.name).join(' and ')} ${supported.length === 1 ? 'is' : 'are'} documented as supported by ${mods.join(' / ')}, per the mod’s author. Open the details for setup and sources.`);
  }
  const ids = new Set(targets.map((a) => guideFor(a)?.apiName).filter(Boolean));
  const seen = new Set();
  for (const a of targets) {
    const guide = guideFor(a);
    for (const pair of guide?.pairs || []) {
      const key = [guide.apiName, pair.apiName].sort().join('+');
      if (seen.has(key) || !ids.has(pair.apiName)) continue;
      seen.add(key);
      lines.push(`Solo guide: ${a.name} and ${pair.name} are confirmed to share one run.`);
    }
  }
  return lines;
}
