// Session bookkeeping that has to survive a reload, kept free of the DOM so it can be tested.

const isoTime = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value));

/**
 * Cleans the completion baseline saved when a session starts. Saves hold completions either as ISO timestamps
 * or, in older versions, as `true`; both mean "already done before the session", so both are kept.
 */
export function cleanBaseline(raw) {
  const baseline = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return baseline;
  for (const [id, value] of Object.entries(raw)) {
    if (value === true || isoTime(value)) baseline[id] = value;
  }
  return baseline;
}

/**
 * Achievements finished during a session. An item counts when it is checked off now and was not in the baseline.
 * A checkmark stamped before the session began is not new either, which also repairs sessions whose baseline an
 * older version dropped on reload (it kept only `true` and so lost every timestamp).
 */
export function newlyCompleted(items, completed, baseline, startedAt) {
  const started = Date.parse(startedAt);
  return items.filter((a) => {
    const done = completed[a.id];
    if (!done || baseline?.[a.id]) return false;
    return !(isoTime(done) && Number.isFinite(started) && Date.parse(done) < started);
  });
}

/** The history record for a finished session. */
export function historyEntry(items, completed, session, now = new Date()) {
  const finished = newlyCompleted(items, completed, session.initialCompleted, session.startedAt);
  return {
    endedAt: now.toISOString(),
    minutes: Math.max(1, Math.round((now.getTime() - Date.parse(session.startedAt)) / 60000)),
    completed: finished.length,
    heists: [...new Set(finished.map((a) => a.heist))],
  };
}

/**
 * Where focus should go after the checklist is rebuilt. Keeps the same checkbox when it is still listed;
 * otherwise the one that took its place in the list, then the one before it, then the dialog's own button.
 */
export function nextFocus(order, id, remaining) {
  const left = new Set(remaining);
  if (left.has(id)) return { kind: 'check', id };
  const at = order.indexOf(id);
  const after = order.slice(at + 1).find((x) => left.has(x));
  if (at >= 0 && after) return { kind: 'check', id: after };
  const before = order.slice(0, Math.max(at, 0)).reverse().find((x) => left.has(x));
  if (before) return { kind: 'check', id: before };
  return { kind: 'finish' };
}
