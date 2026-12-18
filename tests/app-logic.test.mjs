import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createLookupGuard, fetchSteam, isCancelled, refreshLookup } from '../steam.js';
import { cleanBaseline, historyEntry, newlyCompleted, nextFocus } from '../session.js';
import { GUIDES, SOURCES, guideFor, guideHints, sourceFor } from '../guides.js';

const abortError = () => Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' });
const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};
// A request that honours the abort signal, like the real fetch.
const hanging = () => (url, { signal }) => new Promise((resolve, reject) => {
  if (signal.aborted) reject(abortError());
  signal.addEventListener('abort', () => reject(abortError()), { once: true });
});

test('signing out cancels the lookup silently and frees the guard for an immediate new one', async () => {
  const guard = createLookupGuard();
  let ended = 0;
  let applied = 0;
  const first = refreshLookup(guard, 'https://proxy/?steam=old', { fetchImpl: hanging(), onEnd: () => { ended++; }, apply: () => { applied++; } });
  assert.equal(guard.busy, true);
  assert.equal(guard.cancel(), true);
  assert.equal(guard.busy, false);

  const second = await refreshLookup(guard, 'https://proxy/?steam=new', { fetchImpl: async () => reply({ id: 'new' }), apply: (data) => data.id });
  assert.deepEqual(second, { status: 'applied', value: 'new' });
  assert.deepEqual(await first, { status: 'stale' });
  assert.equal(applied, 0);
  assert.equal(ended, 1, 'the cancelled lookup resets its button exactly once');
  assert.equal(guard.cancel(), false);
});

test('a reply that arrives after sign-out is dropped even when the request ignores the abort', async () => {
  const guard = createLookupGuard();
  const late = deferred();
  const applied = [];
  const lookup = refreshLookup(guard, 'https://proxy/?steam=old', { fetchImpl: () => late.promise, apply: (data) => applied.push(data) });
  guard.cancel();
  late.resolve(reply({ steamid: 'previous account', achievements: ['old list'] }));
  assert.deepEqual(await lookup, { status: 'stale' });
  assert.deepEqual(applied, []);
});

test('an old reply cannot land after a newer lookup has started', async () => {
  const guard = createLookupGuard();
  const slow = deferred();
  const fast = deferred();
  const applied = [];
  const old = refreshLookup(guard, 'https://proxy/?steam=old', { fetchImpl: () => slow.promise, apply: (data) => applied.push(data.id) });
  guard.cancel();
  const fresh = refreshLookup(guard, 'https://proxy/?steam=new', { fetchImpl: () => fast.promise, apply: (data) => applied.push(data.id) });
  assert.equal(guard.busy, true);

  slow.resolve(reply({ id: 'old' }));
  assert.deepEqual(await old, { status: 'stale' });
  assert.equal(guard.busy, true, 'the old reply must not release the newer lookup');
  fast.resolve(reply({ id: 'new' }));
  assert.equal((await fresh).status, 'applied');
  assert.deepEqual(applied, ['new']);
  assert.equal(guard.busy, false);
});

test('a lookup that is still running refuses a second one, and failures are reported, not hidden', async () => {
  const guard = createLookupGuard();
  const wait = deferred();
  const running = refreshLookup(guard, 'u', { fetchImpl: () => wait.promise, apply: () => 'ok' });
  assert.deepEqual(await refreshLookup(guard, 'u', { fetchImpl: async () => reply({}), apply: () => 'no' }), { status: 'busy' });
  wait.resolve(reply({}));
  assert.equal((await running).status, 'applied');

  const proxyError = await refreshLookup(guard, 'u', { fetchImpl: async () => reply({ error: 'This profile is private.' }, 403), apply: () => {} });
  assert.equal(proxyError.status, 'error');
  assert.equal(proxyError.error.message, 'This profile is private.');
  const offline = await refreshLookup(guard, 'u', { fetchImpl: async () => { throw new TypeError('Failed to fetch'); }, apply: () => {} });
  assert.match(offline.error.message, /Could not reach the Steam proxy/);
  assert.equal(guard.busy, false);
});

test('cancelling is marked as intentional and a timeout is not', async () => {
  const controller = new AbortController();
  const cancelled = fetchSteam('u', { signal: controller.signal, fetchImpl: hanging() });
  controller.abort();
  await assert.rejects(cancelled, (error) => isCancelled(error));

  const already = new AbortController();
  already.abort();
  await assert.rejects(fetchSteam('u', { signal: already.signal, fetchImpl: hanging() }), (error) => isCancelled(error));

  await assert.rejects(fetchSteam('u', { timeoutMs: 5, fetchImpl: hanging() }), (error) => !isCancelled(error) && /took too long/.test(error.message));
  assert.equal(isCancelled(new TypeError('x')), false);
});

const items = [
  { id: 'a', heist: 'Alpha' },
  { id: 'b', heist: 'Bravo' },
  { id: 'c', heist: 'Alpha' },
];
const started = '2026-03-01T12:00:00.000Z';
const before = '2026-02-20T08:00:00.000Z';
const during = '2026-03-01T12:20:00.000Z';
const roundTrip = (value) => JSON.parse(JSON.stringify(value));
const finish = (completed, session) => historyEntry(items, completed, session, new Date('2026-03-01T12:40:00.000Z'));

test('an achievement checked off before the session counts as zero after a reload, with either baseline format', () => {
  for (const mark of [before, true]) {
    const completed = { a: before };
    const baseline = { a: mark };
    const session = roundTrip({ startedAt: started, initialCompleted: baseline });
    const reloaded = { ...session, initialCompleted: cleanBaseline(session.initialCompleted) };
    assert.deepEqual(reloaded.initialCompleted, baseline);
    const entry = finish(completed, reloaded);
    assert.equal(entry.completed, 0);
    assert.deepEqual(entry.heists, []);
    assert.equal(entry.minutes, 40);
  }
});

test('a damaged baseline is repaired by the timestamps the checkmarks carry', () => {
  assert.equal(newlyCompleted(items, { a: before }, {}, started).length, 0);
  assert.equal(newlyCompleted(items, { a: before }, undefined, started).length, 0);
  assert.deepEqual(cleanBaseline({ a: 'not a date', b: 1, c: false, d: true, e: before }), { d: true, e: before });
  assert.deepEqual(cleanBaseline(null), {});
  assert.deepEqual(cleanBaseline(['a']), {});
});

test('achievements completed during the session still count after a reload', () => {
  const session = roundTrip({ startedAt: started, initialCompleted: { a: before } });
  const reloaded = { ...session, initialCompleted: cleanBaseline(session.initialCompleted) };
  const entry = finish({ a: before, b: during, c: true }, reloaded);
  assert.equal(entry.completed, 2);
  assert.deepEqual(entry.heists.sort(), ['Alpha', 'Bravo']);
  assert.equal(finish({}, reloaded).completed, 0);
  assert.equal(finish({ b: during }, { startedAt: started, initialCompleted: {} }).completed, 1);
});

test('after a checkbox is toggled in the session checklist, focus stays or moves to the next control', () => {
  const order = ['a', 'b', 'c'];
  assert.deepEqual(nextFocus(order, 'b', ['a', 'b', 'c']), { kind: 'check', id: 'b' });
  assert.deepEqual(nextFocus(order, 'b', ['a', 'c']), { kind: 'check', id: 'c' });
  assert.deepEqual(nextFocus(order, 'c', ['a', 'b']), { kind: 'check', id: 'b' });
  assert.deepEqual(nextFocus(order, 'a', ['b', 'c']), { kind: 'check', id: 'b' });
  assert.deepEqual(nextFocus(order, 'b', []), { kind: 'finish' });
  assert.deepEqual(nextFocus(order, 'gone', []), { kind: 'finish' });
});

test('guides are found by Steam API name, with the display name only as a fallback', () => {
  assert.equal(guideFor({ apiName: 'ovk_1', name: 'Anything' }).name, 'Cooking With Style');
  assert.equal(guideFor({ apiName: null, name: 'cooking with style' }).apiName, 'ovk_1');
  assert.equal(guideFor({ apiName: 'other_1', name: 'Cooking With Style' }), null);
  assert.equal(guideFor({ apiName: null, name: 'Unknown achievement' }), null);
  assert.equal(guideFor(null), null);
});

test('guide entries are sourced, reciprocal and leave unverified details unknown', () => {
  assert.equal(new Set(GUIDES.map((g) => g.apiName)).size, GUIDES.length);
  for (const guide of GUIDES) {
    const cited = [...guide.setup.map((s) => s.source), guide.crew?.source, ...(guide.soloMod?.sources || []), ...guide.pairs.map((p) => p.source)].filter(Boolean);
    assert.ok(cited.length, `${guide.apiName} cites nothing`);
    for (const id of cited) assert.ok(sourceFor(id)?.url.startsWith('https://'), `${guide.apiName} cites unknown source ${id}`);
    if (guide.soloMod) assert.ok(guide.soloMod.mod && guide.soloMod.version && guide.soloMod.sources.length);
    for (const pair of guide.pairs) {
      const other = GUIDES.find((g) => g.apiName === pair.apiName);
      assert.ok(other?.pairs.some((p) => p.apiName === guide.apiName), `${guide.apiName} pairing is not reciprocal`);
    }
  }
  assert.equal(guideFor({ apiName: 'kosugi_1' }).soloMod, null);
  assert.ok(Object.keys(SOURCES).length >= 1);
});

test('run briefings mention the solo mod only for solo players and name confirmed pairings', () => {
  const ameno = { apiName: 'ameno_4', name: 'Here Comes the Pain Train', crew: true };
  const kosugi = [{ apiName: 'kosugi_1', name: 'I Will Fade to Dark', crew: false }, { apiName: 'kosugi_2', name: 'I Will Pass Through Walls', crew: false }];
  assert.match(guideHints([ameno], { playstyle: 'solo' }).join(' '), /Solo Achievements 1\.0\.3/);
  assert.match(guideHints([ameno], { playstyle: 'solo-mod' }).join(' '), /per the mod’s author/);
  assert.deepEqual(guideHints([ameno], { playstyle: 'crew' }), []);
  assert.deepEqual(guideHints([{ apiName: 'unknown_1', name: 'Nothing', crew: true }], { playstyle: 'solo' }), []);
  const pair = guideHints(kosugi, { playstyle: 'solo' });
  assert.equal(pair.length, 1);
  assert.match(pair[0], /confirmed to share one run/);
  assert.deepEqual(guideHints([kosugi[0]], { playstyle: 'solo' }), []);
});

test('every module the app imports is cached by the service worker and copied by the Pages workflow', async () => {
  const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
  const [worker, workflow, ...sources] = await Promise.all(['../sw.js', '../.github/workflows/pages.yml', '../app.js', '../planner.js', '../guides.js', '../session.js', '../steam.js'].map(read));
  const modules = new Set(sources.flatMap((text) => [...text.matchAll(/from '\.\/([\w-]+\.js)'/g)].map((m) => m[1])));
  assert.ok(modules.has('guides.js') && modules.has('session.js') && modules.has('steam.js'));
  for (const name of modules) {
    assert.ok(worker.includes(`./${name}`), `sw.js does not cache ${name}`);
    assert.ok(workflow.includes(name), `pages.yml does not publish ${name}`);
  }
});
