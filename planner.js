import { guideHints } from './guides.js';

// Neutral defaults: the visitor fills in their own identity on first visit or in preferences.
export const DEFAULT_PREFS = {
  player: '',
  steam: '',
  infamy: null,
  playstyle: 'solo',
  difficulty: 'OVERKILL',
  maxDifficulty: 'any',
  minutes: 60,
  batchSize: 10,
  strategy: 'balanced',
  modePref: 'any',
  focusHeist: '',
  skipHeists: [],
  dlc: '',
  mods: '',
  density: 'comfortable',
  textScale: 'normal',
  heistMinutes: {},
  variety: true,
  infamyBreaks: true,
};

export const MINUTES_RANGE = { min: 15, max: 480 };
export const BATCH_RANGE = { min: 1, max: 30 };

/**
 * How the planner ranks heist runs. Each weight multiplies one factor of a run:
 *   size       targets that share the run
 *   perTarget  minutes per target (negative: cheaper is better)
 *   finish     1 when the run clears the heist, falling off with every target it would leave behind
 *   stretch    skulls above the comfortable difficulty (negative)
 *   common     average global unlock % / 10, when the list carries it (commonly unlocked = easier)
 *   crew       targets with crew wording while playing solo (negative)
 *   mode       +1 when the run matches the stealth/loud preference, -1 when it clashes
 */
export const STRATEGIES = {
  balanced: {
    label: 'Balanced',
    summary: 'Weighs shared runs, heists you are close to clearing, your comfortable difficulty and how commonly each target is unlocked.',
    challenge: true,
    weights: { size: 8, perTarget: -0.5, finish: 16, stretch: -7, common: 1.5, crew: -6, mode: 10 },
  },
  easy: {
    label: 'Easy wins',
    summary: 'Short runs at or below your comfortable difficulty, favouring the most commonly unlocked targets. Leaves the hard challenge out.',
    challenge: false,
    weights: { size: 3, perTarget: -1.2, finish: 8, stretch: -14, common: 3, crew: -10, mode: 10 },
  },
  clusters: {
    label: 'Biggest clusters',
    summary: 'Heists with the most targets that can share one run come first, whatever the difficulty.',
    challenge: true,
    weights: { size: 18, perTarget: -0.1, finish: 4, stretch: -1, common: 0, crew: -3, mode: 10 },
  },
};

export const MODE_PREFS = {
  any: 'Stealth or loud, whatever fits',
  stealth: 'Prefer stealth',
  loud: 'Prefer loud',
  'stealth-only': 'Stealth only',
  'loud-only': 'Loud only',
};

export const DIFFICULTIES = ['Normal', 'Hard', 'Very Hard', 'OVERKILL', 'Mayhem', 'Death Wish', 'Death Sentence'];
// PAYDAY 2 shows risk as skulls: none on Normal, up to six on Death Sentence.
export const SKULLS = { Normal: 0, Hard: 1, 'Very Hard': 2, OVERKILL: 3, Mayhem: 4, 'Death Wish': 5, 'Death Sentence': 6 };
export const GENERAL = 'General challenges';
export const NO_DIFFICULTY = 'No difficulty specified';

/** Steam community URL for a vanity ID or 17-digit SteamID64; null when nothing usable is set. */
export function steamProfileUrl(steam) {
  const id = String(steam || '').trim();
  if (!id) return null;
  return /^\d{17}$/.test(id) ? `https://steamcommunity.com/profiles/${id}/` : `https://steamcommunity.com/id/${encodeURIComponent(id)}/`;
}

export const KIND_LABELS = {
  heist: 'Heist objective',
  challenge: 'Hard challenge',
  setup: 'Setup',
  weapon: 'Weapon',
  collectible: 'Collectible',
  infamy: 'Infamy',
};

export const MODE_LABELS = { stealth: 'Stealth', loud: 'Loud', any: '' };

export function achievementId(name) {
  let h = 2166136261;
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 65);
  return `${slug}-${(h >>> 0).toString(36)}`;
}

function titleCase(text) {
  return text.replace(/(^|[\s\-(/])([a-z])/g, (m, before, letter) => before + letter.toUpperCase());
}

// Turns the loosely captured "X" in "...the X job/heist" into a heist name, or null for generic wording
// such as "any job", "a single day of a heist" or "the first day of the Biker heist".
function cleanHeist(raw) {
  let h = raw.replace(/^the /i, '').trim();
  const after = h.match(/^(?:.*\bday of|while .*? (?:on|in)) the (.+)$/i);
  if (after) h = after[1];
  h = h.replace(/^(?:any|an|a)\s+/i, '');
  h = h.replace(/^(?:(?:first|second|third|single|a single|any single)\s+)?day\s+(?:of|in)\s+(?:any\s+|a\s+|the\s+)?/i, '');
  if (!h || /^(?:a|an|any|single|day \d)$/i.test(h) || /^(?:in|on|complete|during|while)\b/i.test(h)) return null;
  return h;
}

/**
 * Pulls the conditions the planner can reason about out of a description:
 * stealth or loud, which day of a multi-day heist, a time limit, equipment restrictions,
 * and a rough effort estimate in minutes.
 */
export function readConditions(description, { kind, hard, difficulty }) {
  const d = description;
  const stealth = /\bstealth\b|without (?:the )?alarm|without (?:being |getting )?detected|undetected|without (?:raising|triggering|sounding) the alarm|without (?:any )?guards? (?:being )?alerted|without killing any(?:one|body| guards?| civilians?)|answer(?:ing)? (?:every|all) pagers?/i.test(d);
  const loud = !stealth && /\bkill(?:ing)? (?:at least )?\d+|\bassault\b|while the alarm|after the alarm|during (?:an|the) assault|police assault/i.test(d);
  const mode = stealth ? 'stealth' : loud ? 'loud' : 'any';

  const dayMatch = d.match(/\bday (\d)\b/i);
  const day = dayMatch ? Number(dayMatch[1]) : null;

  let timeLimit = null;
  const tm = d.match(/(?:within|in under|in less than) (\d+) (minutes?|seconds?)/i) || d.match(/(\d+) (seconds?|minutes?) of (?:the|starting)/i);
  if (tm) {
    const n = Number(tm[1]);
    timeLimit = /second/i.test(tm[2]) ? Math.max(1, Math.round(n / 60)) : n;
  }

  const restrictions = [];
  const restrictionRe = /\b(without (?:using|equipping|wearing|firing|deploying)[^.,;]*|using only[^.,;]*|only (?:using|with) [^.,;]*|while (?:wearing|using|equipped with) [^.,;]*|with no [^.,;]*(?:skills?|weapons?|armou?r|perk)[^.,;]*)/gi;
  const difficultyTail = /\s+on (?:the )?(?:normal|hard|very hard|overkill|mayhem|death wish|death sentence)\b.*$/i;
  let m;
  while ((m = restrictionRe.exec(d)) !== null) restrictions.push(m[1].replace(difficultyTail, '').trim().replace(/\s+/g, ' ').slice(0, 70));

  const countMatch = d.match(/\b(\d{2,4})\b(?=\s+(?:enemies|kills|bags|civilians|cops|guards|shields|dozers|cloakers|tasers|snipers|hostages|headshots|rounds))/i);
  const count = countMatch ? Number(countMatch[1]) : null;

  let effort;
  if (kind === 'setup') effort = 5;
  else if (kind === 'collectible') effort = 15;
  else if (kind === 'weapon') effort = count >= 500 ? 45 : count >= 100 ? 25 : 15;
  else if (kind === 'infamy') effort = 0;
  else {
    effort = hard ? 40 : 25;
    if (SKULLS[difficulty] >= 5) effort += 10;
    if (timeLimit !== null) effort += 5;
    if (restrictions.length) effort += 5;
    if (mode === 'stealth') effort += 5;
    if (count >= 100) effort += 10;
  }

  return { mode, day, timeLimit, restrictions, count, effort };
}

export function classify(a) {
  const d = a.description;
  let heist = GENERAL;
  const match = d.match(/(?:in|complete|on) (?:day \d (?:of|in) )?(?:the )?(.+?) (?:job|heist)\b/i);
  const captured = match ? cleanHeist(match[1]) : null;
  if (captured) heist = captured;
  else if (/in the (cafe|park|street|garage|overpass) escape/i.test(d)) heist = `${d.match(/in the (.+?) escape/i)[1]} escape`;
  else if (/infamy/i.test(d)) heist = 'Infamy';
  else if (/holdout/i.test(d)) heist = 'Holdout';
  else if (/crime spree/i.test(d)) heist = 'Crime Spree';
  else if (/lost tapes/i.test(d)) heist = 'Lost Tapes';
  if (heist !== GENERAL) heist = titleCase(heist);

  const difficulty = DIFFICULTIES.slice().reverse().find((v) => d.toLowerCase().includes(v.toLowerCase())) || NO_DIFFICULTY;
  const orAbove = /or above|or higher|or harder/i.test(d);
  const hard = /death sentence|death wish|one down|without (?:using|equipping).*skills|no (?:equipped )?skills|within \d+ minutes/i.test(d);
  const crew = /each (?:crew|team)|all (?:crew|team)|four players|4 players|crew of|full crew|four crew|you and your crew|everyone|all four/i.test(d);
  const kind = heist === 'Infamy' ? 'infamy'
    : hard ? 'challenge'
    : /^(equip|wear|purchase|buy|own)\b/i.test(d) ? 'setup'
    : /kill \d+|headshot|melee|rifle|pistol|shotgun|sniper|revolver/i.test(d) && heist === GENERAL ? 'weapon'
    : /find|collect|hidden|tape|horseshoe/i.test(d) ? 'collectible'
    : 'heist';
  const rarity = typeof a.global_unlock_percentage === 'string' ? parseFloat(a.global_unlock_percentage) : NaN;
  const conditions = readConditions(d, { kind, hard, difficulty });

  return {
    ...a,
    id: a.id || achievementId(a.name),
    heist,
    difficulty,
    orAbove,
    hard,
    crew,
    kind,
    rarity: Number.isFinite(rarity) ? rarity : null,
    ...conditions,
  };
}

function boundedInt(v, min, max, fallback) {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

// A saved list with nothing left to unlock: the totals must say so, otherwise an empty array is just a broken file.
function isFinishedSnapshot(counts) {
  const whole = (v) => typeof v === 'number' && Number.isInteger(v);
  return Boolean(counts) && whole(counts.total) && whole(counts.unlocked) && whole(counts.locked)
    && counts.total >= 1 && counts.total <= 100000 && counts.locked === 0 && counts.unlocked === counts.total;
}

export function cleanPrefs(p = {}) {
  return {
    player: String(p.player ?? DEFAULT_PREFS.player).trim().slice(0, 60),
    steam: String(p.steam ?? '').trim().replace(/^https?:\/\/steamcommunity\.com\/(?:id|profiles)\//i, '').replace(/\/.*$/, '').replace(/[^\w.-]/g, '').slice(0, 64),
    infamy: p.infamy === null || p.infamy === '' || p.infamy === undefined ? null : boundedInt(p.infamy, 0, 500, null),
    playstyle: ['solo', 'solo-mod', 'duo', 'crew'].includes(p.playstyle) ? p.playstyle : 'solo',
    difficulty: DIFFICULTIES.includes(p.difficulty) ? p.difficulty : 'OVERKILL',
    maxDifficulty: p.maxDifficulty === 'any' || DIFFICULTIES.includes(p.maxDifficulty) ? p.maxDifficulty : 'any',
    minutes: boundedInt(p.minutes, MINUTES_RANGE.min, MINUTES_RANGE.max, DEFAULT_PREFS.minutes),
    batchSize: boundedInt(p.batchSize, BATCH_RANGE.min, BATCH_RANGE.max, DEFAULT_PREFS.batchSize),
    strategy: Object.hasOwn(STRATEGIES, p.strategy) ? p.strategy : DEFAULT_PREFS.strategy,
    modePref: Object.hasOwn(MODE_PREFS, p.modePref) ? p.modePref : DEFAULT_PREFS.modePref,
    focusHeist: String(p.focusHeist ?? '').trim().slice(0, 80),
    skipHeists: [...new Set((Array.isArray(p.skipHeists) ? p.skipHeists : []).filter((h) => typeof h === 'string').map((h) => h.trim().slice(0, 80)).filter(Boolean))].slice(0, 60),
    dlc: String(p.dlc ?? DEFAULT_PREFS.dlc).slice(0, 300),
    mods: String(p.mods ?? DEFAULT_PREFS.mods).slice(0, 1500),
    density: p.density === 'compact' ? 'compact' : 'comfortable',
    textScale: p.textScale === 'large' ? 'large' : 'normal',
    heistMinutes: Object.fromEntries(Object.entries(p.heistMinutes && typeof p.heistMinutes === 'object' ? p.heistMinutes : {})
      .filter(([heist, minutes]) => typeof heist === 'string' && Number.isInteger(minutes) && minutes >= 5 && minutes <= 240)
      .slice(0, 80)),
    variety: p.variety !== false,
    infamyBreaks: p.infamyBreaks !== false,
  };
}

export function normalizeDataset(input) {
  const source = input.achievements || input.playerstats?.achievements;
  const reported = input.counts || input.snapshot_counts;
  if (!Array.isArray(source) || source.length > 5000) throw Error('Include an achievements array with 1–5,000 entries.');
  // Only locked rows are stored, so a finished list is saved as an empty array plus totals that say everything is unlocked.
  if (!source.length && !isFinishedSnapshot(reported)) throw Error('Include an achievements array with 1–5,000 entries.');

  const all = source.map((a) => {
    const name = a.displayName || a.name;
    if (typeof name !== 'string' || !name.trim() || name.length > 300) {
      throw Error('Every achievement needs a name. A Steam Web API export only includes names and descriptions when the request has a language, so add l=english to the address and save it again.');
    }
    // Steam leaves the description empty on hidden achievements. Keep the record; the planner files it under General challenges.
    const description = typeof a.description === 'string' && a.description.trim() ? a.description.trim().slice(0, 6000) : 'Steam did not provide a description for this achievement.';
    const status = a.status ?? (a.achieved === 0 ? 'locked' : a.achieved === 1 ? 'unlocked' : null);
    if (!['locked', 'unlocked'].includes(status)) throw Error('Every achievement must have status locked/unlocked or achieved 0/1.');
    const apiName = a.apiname ?? a.apiName;
    return {
      name: name.trim(),
      description,
      status,
      global_unlock_percentage: typeof a.global_unlock_percentage === 'string' ? a.global_unlock_percentage.slice(0, 12) : null,
      // Kept beside the id, never part of it, so checkmarks and notes saved without it still match.
      apiName: typeof apiName === 'string' && /^[\w.-]{1,100}$/.test(apiName) ? apiName : null,
    };
  });

  if (new Set(all.map((a) => a.name)).size !== all.length) throw Error('The imported list contains duplicate names.');

  const locked = all.filter((a) => a.status === 'locked');
  if (reported?.locked !== undefined && Number(reported.locked) !== locked.length) {
    throw Error(`Incomplete list: the file reports ${reported.locked} locked achievements but contains ${locked.length}.`);
  }
  const total = boundedInt(reported?.total, all.length, 100000, all.length);
  const unlocked = boundedInt(reported?.unlocked, 0, total, all.filter((a) => a.status === 'unlocked').length);
  if (total !== unlocked + locked.length) throw Error('The reported total must equal unlocked plus locked achievements.');

  return {
    source: typeof input.source === 'string' ? input.source.slice(0, 300) : (input.playerstats ? 'Imported from a Steam Web API export' : 'Imported checklist'),
    importedAt: typeof input.importedAt === 'string' ? input.importedAt : new Date().toISOString(),
    counts: { total, unlocked, locked: locked.length },
    achievements: locked.map(classify),
  };
}

/**
 * Compares a fresh import against the list already loaded, using the progress recorded here.
 * Targets that have left the locked list were unlocked on Steam; the rest keep their checkmarks and notes.
 */
export function compareDatasets(previous, next, state) {
  const nextIds = new Set(next.achievements.map((a) => a.id));
  const prevIds = new Set(previous.achievements.map((a) => a.id));
  const unlocked = previous.achievements.filter((a) => !nextIds.has(a.id));
  const keys = (obj) => Object.keys(obj || {}).filter((id) => nextIds.has(id));
  return {
    unlocked,
    confirmed: unlocked.filter((a) => state.completed?.[a.id]),
    unexpected: unlocked.filter((a) => !state.completed?.[a.id]),
    stillLocked: next.achievements.filter((a) => state.completed?.[a.id]),
    added: next.achievements.filter((a) => !prevIds.has(a.id)),
    kept: { completed: keys(state.completed).length, later: keys(state.later).length, notes: keys(state.notes).length },
  };
}

export const isDone = (state, id) => Boolean(state.completed[id]);
export const isActive = (state, a) => !state.completed[a.id] && !state.later[a.id];

const rotate = (list, rotation) => (list.length ? list.slice(rotation % list.length).concat(list.slice(0, rotation % list.length)) : list);

const range = (a) => {
  const level = SKULLS[a.difficulty];
  return level === undefined ? null : { min: level, max: a.orAbove ? Infinity : level };
};

/**
 * Whether the targets can be played on one difficulty. An exact difficulty ("on the Normal difficulty") is fixed;
 * "or above" only sets a minimum. Targets that name no difficulty fit anywhere.
 */
export function difficultiesCompatible(targets) {
  let min = -Infinity;
  let max = Infinity;
  for (const a of targets) {
    const r = range(a);
    if (!r) continue;
    min = Math.max(min, r.min);
    max = Math.min(max, r.max);
  }
  return min <= max;
}

// Splits targets that share a heist, day and approach into the fewest groups that can each be played on one difficulty.
// Exact difficulties anchor a group; minimums join the largest anchor that is high enough, or share a group of their own.
function splitByDifficulty(group) {
  if (difficultiesCompatible(group)) return [group];
  const fixed = group.filter((a) => range(a) && !a.orAbove);
  const minimums = group.filter((a) => range(a) && a.orAbove);
  const anywhere = group.filter((a) => !range(a));
  const anchors = new Map();
  for (const a of fixed) {
    if (!anchors.has(a.difficulty)) anchors.set(a.difficulty, []);
    anchors.get(a.difficulty).push(a);
  }
  const groups = [...anchors.entries()]
    .sort(([a, as], [b, bs]) => bs.length - as.length || SKULLS[a] - SKULLS[b])
    .map(([level, targets]) => ({ level: SKULLS[level], targets }));
  const spare = [];
  for (const a of minimums.sort((x, y) => SKULLS[y.difficulty] - SKULLS[x.difficulty])) {
    const open = groups.filter((g) => g.level >= SKULLS[a.difficulty]);
    const home = open.reduce((best, g) => (!best || g.targets.length > best.targets.length ? g : best), null);
    if (home) home.targets.push(a); else spare.push(a);
  }
  const result = groups.map((g) => g.targets);
  if (spare.length) result.push(spare);
  const largest = result.reduce((best, g) => (g.length > best.length ? g : best), result[0]);
  largest.push(...anywhere);
  return result;
}

/**
 * Splits one heist's targets into groups that can plausibly share a run:
 * same day, not mixing stealth with loud, and a difficulty they can all be played on.
 * "Any" targets join the larger side.
 */
export function splitIntoRuns(targets) {
  const byDay = new Map();
  for (const a of targets) {
    const key = a.day === null ? 'all' : String(a.day);
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(a);
  }
  const runs = [];
  for (const group of byDay.values()) {
    const stealth = group.filter((a) => a.mode === 'stealth');
    const loud = group.filter((a) => a.mode === 'loud');
    const any = group.filter((a) => a.mode === 'any');
    if (stealth.length && loud.length) {
      (stealth.length >= loud.length ? stealth : loud).push(...any);
      runs.push(...splitByDifficulty(stealth), ...splitByDifficulty(loud));
    } else {
      runs.push(...splitByDifficulty([...stealth, ...loud, ...any]));
    }
  }
  return runs.filter((r) => r.length).sort((a, b) => b.length - a.length);
}

/** Minutes for a set of targets played together: the first pays full price, the rest ride along. */
export function runMinutes(targets, prefs) {
  if (!targets.length) return 0;
  const heist = targets[0].heist;
  const override = prefs?.heistMinutes?.[heist];
  if (Number.isInteger(override) && targets.every((a) => a.heist === heist)) return override;
  const sorted = [...targets].sort((a, b) => b.effort - a.effort);
  return sorted[0].effort + sorted.slice(1).reduce((n, a) => n + Math.min(a.effort, 10), 0);
}

/**
 * The difficulty to play a group on: the one that covers the most named targets, the highest when tied.
 * `covers` is true only when that difficulty satisfies every target; `conflicts` names the ones it does not.
 */
export function requiredDifficulty(targets) {
  const named = targets.filter((a) => range(a));
  if (!named.length) return null;
  const meets = (level) => named.filter((a) => (a.orAbove ? SKULLS[a.difficulty] <= level : SKULLS[a.difficulty] === level));
  const levels = [...new Set(named.map((a) => SKULLS[a.difficulty]))].sort((a, b) => b - a);
  const best = levels.map((level) => ({ level, met: meets(level) })).reduce((top, c) => (c.met.length > top.met.length ? c : top));
  const unmet = named.filter((a) => !best.met.includes(a));
  return {
    difficulty: DIFFICULTIES[best.level],
    covers: !unmet.length,
    exact: best.met.some((a) => !a.orAbove),
    conflicts: unmet.map((a) => a.name),
    unmet,
  };
}

const needs = (a) => `${a.name} (${a.difficulty}${a.orAbove ? ' or above' : ' only'})`;

/** Plain-language briefing for a run, built only from what the descriptions say. */
export function describeRun(targets, prefs) {
  const lines = [];
  const req = requiredDifficulty(targets);
  if (req) {
    if (req.covers) lines.push(targets.length > 1 ? `Play on ${req.difficulty} to cover every target here.` : `Needs ${req.difficulty}${targets[0].orAbove ? ' or above' : ''}.`);
    else lines.push(`No single difficulty covers every target here. Play on ${req.difficulty} for the rest; ${req.unmet.map(needs).join(' and ')} need${req.unmet.length === 1 ? 's' : ''} a different difficulty, so ${req.unmet.length === 1 ? 'it needs' : 'they need'} a separate run.`);
    if (SKULLS[req.difficulty] > SKULLS[prefs.difficulty]) lines.push(`That is above your comfortable ${prefs.difficulty}.`);
  }
  const modes = new Set(targets.map((a) => a.mode).filter((m) => m !== 'any'));
  if (modes.has('stealth')) lines.push('Stealth run.');
  else if (modes.has('loud')) lines.push('Go loud.');
  const days = [...new Set(targets.map((a) => a.day).filter((d) => d !== null))].sort();
  if (days.length) lines.push(days.length === 1 ? `Day ${days[0]} only.` : `Covers days ${days.join(', ')}; play them in order.`);
  const limits = targets.filter((a) => a.timeLimit !== null);
  if (limits.length) lines.push(`Time limit: ${limits.map((a) => `${a.timeLimit} min for ${a.name}`).join('; ')}.`);
  const restrictions = targets.flatMap((a) => a.restrictions.map((r) => ({ name: a.name, r })));
  if (restrictions.length === 1) lines.push(`Loadout: ${restrictions[0].r}.`);
  else if (restrictions.length > 1) lines.push(`Loadout conditions: ${restrictions.map((x) => `${x.r} (${x.name})`).join('; ')}. Check they can be combined.`);
  const crew = targets.filter((a) => a.crew);
  if (crew.length) {
    const names = crew.map((a) => a.name).join(' and ');
    if (prefs.playstyle === 'solo') lines.push(`${names} mention${crew.length === 1 ? 's' : ''} a crew; check your solo mod or find teammates.`);
    else if (prefs.playstyle === 'solo-mod') lines.push(`${names} mention${crew.length === 1 ? 's' : ''} a crew; verify your solo mod supports them.`);
    else if (prefs.playstyle === 'duo') lines.push(`${names} mention${crew.length === 1 ? 's' : ''} a crew; confirm two players can meet the condition.`);
  }
  const dlcTerms = String(prefs.dlc || '').split(',').map((term) => term.trim()).filter(Boolean);
  const mentionedDlc = dlcTerms.filter((term) => targets.some((a) => a.description.toLowerCase().includes(term.toLowerCase())));
  if (mentionedDlc.length) lines.push(`Check DLC availability: ${mentionedDlc.join(', ')}.`);
  lines.push(...guideHints(targets, prefs));
  return lines;
}

/** Targets the planner may use: active, not Infamy, not on a skipped heist, and not ruled out by a stealth-only / loud-only preference. */
export function plannable(items, state, prefs) {
  const skipped = new Set(prefs.skipHeists || []);
  const excludedMode = prefs.modePref === 'stealth-only' ? 'loud' : prefs.modePref === 'loud-only' ? 'stealth' : null;
  const maxSkulls = !prefs.maxDifficulty || prefs.maxDifficulty === 'any' ? Infinity : SKULLS[prefs.maxDifficulty];
  return items.filter((a) => isActive(state, a) && a.kind !== 'infamy' && !skipped.has(a.heist) && a.mode !== excludedMode
    && (SKULLS[a.difficulty] === undefined || SKULLS[a.difficulty] <= maxSkulls));
}

const runMode = (group) => (group.some((a) => a.mode === 'stealth') ? 'stealth' : group.some((a) => a.mode === 'loud') ? 'loud' : 'any');
const preferredMode = (modePref) => (modePref.startsWith('stealth') ? 'stealth' : modePref.startsWith('loud') ? 'loud' : null);

/**
 * Scores every heist run under the chosen strategy and says why each one ranks where it does.
 * `remainingByHeist` counts every active target on the heist, hard ones included, so "clears" means exactly that.
 */
export function rankClusters(clusters, { prefs, remainingByHeist }) {
  const strategy = STRATEGIES[prefs.strategy] || STRATEGIES.balanced;
  const w = strategy.weights;
  const comfortable = SKULLS[prefs.difficulty];
  const wanted = preferredMode(prefs.modePref || 'any');

  const ranked = clusters.map(({ heist, group }) => {
    const n = group.length;
    const perTarget = runMinutes(group, prefs) / n;
    const leftAfter = Math.max(0, (remainingByHeist.get(heist) ?? n) - n);
    const finish = 1 / (1 + leftAfter);
    const req = requiredDifficulty(group);
    const stretch = req ? Math.max(0, SKULLS[req.difficulty] - comfortable) : 0;
    const known = group.filter((a) => a.rarity !== null);
    const avgRarity = known.length ? known.reduce((s, a) => s + a.rarity, 0) / known.length : null;
    const common = avgRarity === null ? 0 : avgRarity / 10;
    const crew = ['solo', 'solo-mod'].includes(prefs.playstyle) ? group.filter((a) => a.crew).length : 0;
    const mode = runMode(group);
    const modeFit = !wanted || mode === 'any' ? 0 : mode === wanted ? 1 : -1;

    const score = w.size * n + w.perTarget * perTarget + w.finish * finish + w.stretch * stretch + w.common * common + w.crew * crew + w.mode * modeFit;

    const reasons = [];
    if (n > 1) reasons.push(`${n} targets can share one run`);
    if (leftAfter === 0) reasons.push(`clears ${heist}`);
    else if (leftAfter <= 2) reasons.push(`leaves only ${leftAfter} on ${heist}`);
    if (req && stretch === 0) reasons.push(`${req.difficulty} is within your comfort zone`);
    else if (req) reasons.push(`needs ${req.difficulty}, ${stretch} skull${stretch === 1 ? '' : 's'} above your ${prefs.difficulty}`);
    if (avgRarity !== null && avgRarity >= 10) reasons.push(`commonly unlocked (${avgRarity.toFixed(0)}% of players)`);
    else if (avgRarity !== null && avgRarity <= 3) reasons.push(`rare: ${avgRarity.toFixed(1)}% of players have it`);
    if (modeFit === 1) reasons.push(`a ${mode} run, as you prefer`);
    else if (modeFit === -1) reasons.push(`a ${mode} run, though you prefer ${wanted}`);
    if (crew) reasons.push(`${crew === 1 ? 'one target mentions' : `${crew} targets mention`} a crew`);
    if (perTarget <= 15) reasons.push('quick');

    return { heist, group, score, reasons, mode };
  });

  return ranked.sort((a, b) => b.score - a.score || b.group.length - a.group.length || a.heist.localeCompare(b.heist));
}

const sentence = (reasons) => (reasons.length ? `${reasons[0][0].toUpperCase()}${reasons[0].slice(1)}${reasons.length > 1 ? `; ${reasons.slice(1).join('; ')}` : ''}.` : '');

export function buildPlan(items, state, prefs, rotation = 0, lockedRuns = []) {
  const strategy = STRATEGIES[prefs.strategy] || STRATEGIES.balanced;
  const active = items.filter((a) => isActive(state, a) && a.kind !== 'infamy');
  const remaining = plannable(items, state, prefs);
  const comfortable = SKULLS[prefs.difficulty];
  const stretch = (a) => (SKULLS[a.difficulty] > comfortable ? 5 : 0) + (['solo', 'solo-mod'].includes(prefs.playstyle) && a.crew ? 12 : 0);
  const spin = (list) => rotate(list, rotation);

  const picked = new Set();
  const runs = [];
  let count = prefs.batchSize;
  let minutes = prefs.minutes;
  const byId = new Map(items.map((a) => [a.id, a]));
  const eligible = new Set(remaining.map((a) => a.id));
  for (const locked of lockedRuns) {
    if (!locked?.locked || !Array.isArray(locked.achievementIds)) continue;
    const targets = [...new Set(locked.achievementIds)]
      .filter((id) => eligible.has(id) && !picked.has(id))
      .map((id) => byId.get(id))
      .filter(Boolean);
    if (!targets.length) continue;
    targets.forEach((a) => picked.add(a.id));
    const run = {
      ...locked,
      achievementIds: targets.map((a) => a.id),
      minutes: runMinutes(targets, prefs),
      briefing: describeRun(targets, prefs),
    };
    runs.push(run);
    count -= targets.length;
    minutes -= run.minutes;
  }

  // Loose objectives: comfortable ones first; "Easy wins" also puts short, commonly unlocked ones ahead.
  const pool = [...remaining].filter((a) => !picked.has(a.id)).sort((a, b) => stretch(a) - stretch(b)
    || (prefs.strategy === 'easy' ? a.effort - b.effort || (b.rarity ?? 0) - (a.rarity ?? 0) : 0));

  // Takes as many of `choices` as fit the remaining time and count. The first run always gets at least one target;
  // later runs only open when their first target still fits (loose objectives keep a quarter of slack).
  // `shared` is false for loose objectives that each need their own run or a menu visit.
  const add = (title, category, choices, why, { cap = Infinity, shared = true } = {}) => {
    const fresh = choices.filter((a) => !picked.has(a.id));
    if (!fresh.length || count <= 0) return null;
    const cost = (list) => (shared ? runMinutes(list, prefs) : list.reduce((n, a) => n + a.effort, 0));
    const first = cost([fresh[0]]);
    if (runs.length && minutes < (shared ? first : fresh[0].effort * 0.75)) return null;
    // A lone first run may exceed the session; further targets then join only while they add no time.
    const room = runs.length ? minutes : Math.max(minutes, first);
    const targets = [];
    for (const a of fresh) {
      if (targets.length >= cap || targets.length >= count) break;
      const next = cost([...targets, a]);
      if (targets.length && next > room) break;
      targets.push(a);
    }
    if (!targets.length) return null;
    targets.forEach((a) => picked.add(a.id));
    count -= targets.length;
    const spent = cost(targets);
    minutes -= spent;
    const run = { title, category, achievementIds: targets.map((a) => a.id), minutes: spent, why, briefing: describeRun(targets, prefs) };
    runs.push(run);
    return run;
  };

  // The longest start of a group that its run estimate (per-heist overrides included) lets fit what is left.
  const fitting = (group) => {
    const targets = [];
    for (const a of group) {
      if (targets.length >= count || runMinutes([...targets, a], prefs) > minutes) break;
      targets.push(a);
    }
    return targets;
  };

  // Selection order gives the heist run first claim on the time budget; display order (below) still opens with the warm-up.
  const byHeist = new Map();
  for (const a of pool.filter((a) => !a.hard && a.heist !== GENERAL)) {
    if (!byHeist.has(a.heist)) byHeist.set(a.heist, []);
    byHeist.get(a.heist).push(a);
  }
  const remainingByHeist = new Map();
  for (const a of active) remainingByHeist.set(a.heist, (remainingByHeist.get(a.heist) || 0) + 1);
  const ranked = rankClusters(
    [...byHeist.entries()].flatMap(([heist, targets]) => splitIntoRuns(targets).map((group) => ({ heist, group }))),
    { prefs, remainingByHeist },
  );

  // A pinned heist leads outright. Otherwise "New batch" cycles through the shortlist of best-ranked runs,
  // so pressing it a few times shows the strong options rather than working down to the weakest.
  const pinned = ranked.filter((c) => prefs.focusHeist && c.heist === prefs.focusHeist);
  const others = ranked.filter((c) => !pinned.includes(c));
  const shortlist = Math.min(others.length, Math.max(4, Math.ceil(others.length / 3)));
  const offset = shortlist ? rotation % shortlist : 0;
  const ordered = [...rotate(others.slice(0, shortlist), offset), ...others.slice(shortlist)];
  const candidates = [...pinned, ...ordered];
  const pick = candidates.length ? { index: offset + 1, of: shortlist, pinned: pinned.length > 0 } : null;

  // The best-ranked run that fits the time left leads. When none does and no kept run has used the session,
  // the run that needs the least extra time is offered instead, and says how much more it needs.
  const available = minutes;
  const leadPool = pinned.length ? pinned : candidates;
  const top = leadPool[0];
  const topFits = top ? fitting(top.group).length > 0 : false;
  const startCost = (c) => runMinutes(c.group.slice(0, 1), prefs);
  const focus = leadPool.find((c) => fitting(c.group).length > 0)
    || (runs.length ? null : leadPool.reduce((best, c) => (!best || startCost(c) < startCost(best) ? c : best), null));
  const rest = candidates.filter((c) => c !== focus);
  const fits = focus ? fitting(focus.group).length > 0 : false;

  if (focus) {
    const why = sentence(pinned.length ? ['your pinned heist', ...focus.reasons] : focus.reasons) || 'A remaining target on this heist.';
    const run = add(focus.heist, 'Heist focus', focus.group, why);
    if (run) {
      const reasons = focus.reasons.filter((reason) => !reason.startsWith('clears ') && !reason.startsWith('leaves only '));
      if (!fits) {
        const extra = run.minutes - available;
        run.why = `${pinned.length ? `Your pinned heist: ${focus.heist} takes` : 'Nothing on your list fits this session, so this is the closest run. It takes'} about ${run.minutes} min, ${extra} more than the ${available}-minute session.${reasons.length ? ` ${sentence(reasons)}` : ''}`;
      } else if (run.achievementIds.length < focus.group.length) {
        run.why = `${pinned.length ? 'Your pinned heist: ' : ''}${run.achievementIds.length} of ${focus.group.length} compatible targets fit this session.${reasons.length ? ` ${sentence(reasons)}` : ''}`;
      }
      if (fits && focus !== top && !topFits) run.why += ` The higher-ranked ${top.heist} run needs at least ${startCost(top)} min, more than the ${available}-minute session, so this one leads.`;
    }
  }

  if (prefs.variety) {
    // Warm-up: cheap objectives only. Collectibles tied to a heist with other targets stay with that heist.
    const light = spin(pool.filter((a) => !a.hard && a.effort <= 15 && !picked.has(a.id) && (a.kind === 'setup' || a.kind === 'weapon' || (a.kind === 'collectible' && a.heist === GENERAL))));
    add(
      light[0]?.kind === 'setup' ? 'A little preparation' : 'A change of pace',
      'Quick start',
      light,
      'Short objectives to warm up with. Each is its own small job or a visit to the menu.',
      { cap: Math.max(1, Math.floor(prefs.batchSize / 3)), shared: false },
    );
    const challenge = spin(pool.filter((a) => a.hard && !picked.has(a.id)));
    if (strategy.challenge) add(challenge[0]?.heist || 'The stretch goal', 'One challenge', challenge, 'A stretch goal for this session. Keep attempts short and come back when you feel ready.', { cap: 1 });
  }

  for (const { heist, group, reasons } of rest) {
    if (count <= 0 || minutes <= 0) break;
    add(heist, 'Another job', group, sentence(reasons) || 'A single remaining target on this heist.');
  }

  add('Equipment and other objectives', 'Cleanup', spin(pool.filter((a) => !a.hard)), 'Loose ends. Use these as individual objectives or add them to a compatible heist.', { shared: false });

  if (!runs.length && pool.length) {
    add(pool[0].heist, 'Specialist job', [pool[0]], 'Only specialist challenges remain. Plan a focused attempt.', { cap: 1 });
  }

  const order = ['Heist focus', 'My pick', 'Quick start', 'One challenge', 'Another job', 'Cleanup', 'Specialist job'];
  runs.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));

  const infamy = items.filter((a) => a.kind === 'infamy' && !state.completed[a.id]);
  if (prefs.infamyBreaks && infamy.length) {
    runs.push({
      title: 'Make room for Infamy',
      category: 'The long game',
      achievementIds: [],
      minutes: 0,
      why: prefs.infamy === null
        ? 'Set your current Infamy rank in preferences. Between batches, take a small XP break toward your next locked milestone.'
        : `You are at Infamy ${prefs.infamy}. Between batches, work toward 1–2 more ranks without abandoning your other goals.`,
      briefing: [],
    });
  }

  // `hidden` counts targets kept out of this plan by skipped heists or a stealth-only / loud-only preference.
  return {
    source: 'local',
    runs,
    minutes: runs.reduce((n, r) => n + r.minutes, 0),
    budget: prefs.minutes,
    pick,
    hidden: active.length - remaining.length,
    alternatives: [...new Map(ranked.filter((candidate) => candidate.heist !== focus?.heist)
      .map((candidate) => [candidate.heist, {
        heist: candidate.heist,
        mode: candidate.mode,
        targets: candidate.group.length,
        minutes: runMinutes(candidate.group, prefs),
        // Minutes beyond the session the first target would need if this run were chosen to lead; 0 when it fits.
        over: Math.max(0, startCost(candidate) - available),
        why: sentence(candidate.reasons),
      }])).values()].slice(0, 3),
  };
}

/** Minutes each run adds beyond the session budget, in display order. Runs that finish inside the budget are 0. */
export function runOverages(plan) {
  let used = 0;
  return plan.runs.map((run) => {
    const before = Math.max(0, used - plan.budget);
    used += run.minutes;
    return Math.max(0, used - plan.budget) - before;
  });
}

/** One sentence naming how far a plan runs past the session and why, or '' when it fits. */
export function describeOverage(plan) {
  const over = Math.max(0, plan.minutes - plan.budget);
  if (!over) return '';
  const locked = plan.runs.some((r) => r.locked);
  const cause = locked
    ? 'Kept runs and targets you added are never trimmed.'
    : plan.runs.some((r) => r.category === 'Heist focus')
      ? 'No run fits the session, so the closest one is shown.'
      : 'The smallest remaining objective is longer than the session.';
  return `This plan uses ${plan.minutes} minutes, ${over} over the ${plan.budget}-minute session. ${cause} ${locked ? 'Unlock a run, remove a target' : 'Remove a target'} or choose more time.`;
}

/**
 * Replace one target in a plan with another unplanned, still-active achievement.
 * Keeps the same hardness, prefers the same heist and a compatible mode, then the same kind,
 * and avoids crew wording when it can. Skipped heists and ruled-out modes stay out. Removes the target when nothing fits.
 */
export function swapCandidates(plan, runIndex, id, items, state, prefs = DEFAULT_PREFS) {
  const run = plan.runs[runIndex];
  if (!run || !run.achievementIds.includes(id)) return [];
  const current = items.find((a) => a.id === id);
  if (!current) return [];
  const planned = new Set(plan.runs.flatMap((r) => r.achievementIds));
  const peers = run.achievementIds.filter((targetId) => targetId !== id).map((targetId) => items.find((a) => a.id === targetId)).filter(Boolean);
  const looseRun = run.category === 'Quick start' || run.category === 'Cleanup' || run.category === 'My pick';
  return plannable(items, state, prefs)
    .filter((a) => !planned.has(a.id) && a.hard === current.hard)
    .filter((a) => (looseRun || a.heist === current.heist)
      && [current, ...peers].every((peer) => (a.mode === 'any' || peer.mode === 'any' || a.mode === peer.mode)
        && (a.day === null || peer.day === null || a.day === peer.day)))
    // The replacement joins the targets that stay, so it must share a difficulty with those on its own heist.
    .filter((a) => difficultiesCompatible([a, ...peers.filter((peer) => peer.heist === a.heist)]))
    .sort((a, b) => Number(a.crew) - Number(b.crew)
      || Number(b.heist === current.heist) - Number(a.heist === current.heist)
      || Number(b.kind === current.kind) - Number(a.kind === current.kind)
      || Math.abs(a.effort - current.effort) - Math.abs(b.effort - current.effort));
}

export function swapTarget(plan, runIndex, id, items, state, prefs = DEFAULT_PREFS, replacementId) {
  const run = plan.runs[runIndex];
  if (!run || !run.achievementIds.includes(id)) return { plan, replacement: null };
  const candidates = swapCandidates(plan, runIndex, id, items, state, prefs);
  const replacement = replacementId === undefined
    ? candidates[0] || null
    : candidates.find((candidate) => candidate.id === replacementId) || null;
  const byId = new Map(items.map((a) => [a.id, a]));
  const runs = plan.runs.map((r, i) => {
    if (i !== runIndex) return r;
    const achievementIds = replacement
      ? r.achievementIds.map((x) => (x === id ? replacement.id : x))
      : r.achievementIds.filter((x) => x !== id);
    const targets = achievementIds.map((x) => byId.get(x)).filter(Boolean);
    return {
      ...r,
      title: r.category === 'My pick' && targets.length === 1 ? targets[0].heist : r.title,
      achievementIds,
      minutes: runMinutes(targets, prefs),
      briefing: describeRun(targets, prefs),
      locked: true,
    };
  }).filter((r) => r.achievementIds.length || r.category === 'The long game');
  return { plan: { ...plan, runs, minutes: runs.reduce((n, r) => n + r.minutes, 0) }, replacement };
}

export function heistBreakdown(items, state) {
  const map = new Map();
  for (const a of items) {
    if (!map.has(a.heist)) map.set(a.heist, { heist: a.heist, total: 0, done: 0, later: 0, remaining: 0 });
    const row = map.get(a.heist);
    row.total += 1;
    if (state.completed[a.id]) row.done += 1;
    else if (state.later[a.id]) row.later += 1;
    else row.remaining += 1;
  }
  return [...map.values()].sort((a, b) => b.remaining - a.remaining || b.total - a.total || a.heist.localeCompare(b.heist));
}

/** One line saying how a plan was chosen, for the board and the text export. */
export function describePick(plan, prefs) {
  const parts = [`Strategy: ${(STRATEGIES[prefs.strategy] || STRATEGIES.balanced).label}`];
  if (prefs.modePref && prefs.modePref !== 'any') parts.push(MODE_PREFS[prefs.modePref].toLowerCase());
  if (plan.pick?.pinned) parts.push(`pinned to ${prefs.focusHeist}`);
  else if (plan.pick?.of > 1) parts.push(`option ${plan.pick.index} of ${plan.pick.of}`);
  if (prefs.skipHeists?.length) parts.push(`skipping ${prefs.skipHeists.length === 1 ? prefs.skipHeists[0] : `${prefs.skipHeists.length} heists`}`);
  return parts.join(' · ');
}

export function planToText(plan, items, state, prefs) {
  const byId = new Map(items.map((a) => [a.id, a]));
  const over = runOverages(plan);
  const lines = [
    `The Completion Job: next session${prefs.player ? ` for ${prefs.player}` : ''}`,
    `About ${plan.minutes} minutes planned for a ${plan.budget}-minute session.`,
    ...(describeOverage(plan) ? [describeOverage(plan)] : []),
    describePick(plan, prefs),
    '',
  ];
  plan.runs.forEach((run, i) => {
    lines.push(`${i + 1}. ${run.title} (${run.category}${run.minutes ? `, ~${run.minutes} min` : ''}${over[i] ? `, ${over[i]} min over the session` : ''})`);
    for (const id of run.achievementIds) {
      const a = byId.get(id);
      if (!a) continue;
      lines.push(`   [${state.completed[id] ? 'x' : ' '}] ${a.name}: ${a.description}`);
    }
    for (const line of run.briefing || []) lines.push(`   ${line}`);
    if (run.why) lines.push(`   ${run.why}`);
    lines.push('');
  });
  lines.push('Checkmarks are website progress, not Steam-confirmed unlocks. Time estimates are rough.');
  return lines.join('\n');
}
