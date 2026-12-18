/**
 * Steam lookups that can be cancelled and cannot land late.
 *
 * A lookup is a ticket. Signing out or clearing data cancels it, and a ticket that has been cancelled
 * (or replaced by a newer lookup) is never current again, so a slow reply cannot be applied even when
 * the request ignores the abort signal.
 */
export function createLookupGuard() {
  let active = null;

  return {
    get busy() {
      return Boolean(active);
    },

    /** Starts a lookup, or returns null while one is already running. `onEnd` runs once when it is cancelled or finished. */
    begin(onEnd = () => {}) {
      if (active) return null;
      const controller = new AbortController();
      const ticket = {
        signal: controller.signal,
        ended: false,
        isCurrent: () => active === ticket && !ticket.ended,
        end() {
          if (ticket.ended) return false;
          ticket.ended = true;
          if (active === ticket) active = null;
          onEnd();
          return true;
        },
        controller,
      };
      active = ticket;
      return ticket;
    },

    /** Finishes a ticket after its work is done. A ticket that was cancelled already has nothing left to do. */
    finish(ticket) {
      return ticket.end();
    },

    /** Aborts the running lookup, if any, and frees the guard straight away so a new lookup can start. */
    cancel() {
      if (!active) return false;
      const ticket = active;
      ticket.controller.abort();
      ticket.end();
      return true;
    },
  };
}

export const isCancelled = (error) => Boolean(error?.cancelled);

/**
 * Runs one lookup against `guard`. `apply` receives the reply and only runs while the lookup is still current,
 * so signing out (or starting over) can never be undone by a slow answer. Returns
 * `{ status: 'applied', value }`, `{ status: 'error', error }`, `{ status: 'busy' }` or `{ status: 'stale' }`;
 * a cancelled or replaced lookup is `stale` and silent.
 */
export async function refreshLookup(guard, url, { apply, onEnd, fetchImpl, timeoutMs } = {}) {
  const ticket = guard.begin(onEnd);
  if (!ticket) return { status: 'busy' };
  try {
    const data = await fetchSteam(url, { signal: ticket.signal, fetchImpl, timeoutMs });
    if (!ticket.isCurrent()) return { status: 'stale' };
    return { status: 'applied', value: apply(data) };
  } catch (error) {
    if (isCancelled(error) || !ticket.isCurrent()) return { status: 'stale' };
    return { status: 'error', error };
  } finally {
    guard.finish(ticket);
  }
}

/**
 * Fetches the Steam proxy reply as JSON. A user cancel through `signal` throws an error marked `cancelled`
 * so callers can stay silent; running out of time throws a readable message instead.
 */
export async function fetchSteam(url, { signal, timeoutMs = 20000, fetchImpl = (...args) => fetch(...args) } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  try {
    const res = await fetchImpl(url, { headers: { accept: 'application/json' }, cache: 'no-store', signal: controller.signal });
    const body = await res.json().catch((error) => {
      if (error?.name === 'AbortError') throw error;
      return null;
    });
    if (!res.ok) throw Error(body?.error || `The Steam proxy answered ${res.status}.`);
    return body;
  } catch (error) {
    if (error?.name === 'AbortError') {
      if (signal?.aborted) throw Object.assign(Error('Steam lookup cancelled.'), { cancelled: true });
      if (timedOut) throw Error('Steam took too long to answer. Try again in a minute.');
    }
    if (error instanceof TypeError) throw Error('Could not reach the Steam proxy. Check your connection and try again.');
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
