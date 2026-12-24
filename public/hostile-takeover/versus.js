// Hostile Takeover: talking to the versus server. Knows nothing about the screen; main.js listens through Versus.on.
(function () {
  const url = '/api/hostile-takeover', get = k => { try { return localStorage.getItem('ht-' + k); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem('ht-' + k, v); } catch (e) { } };
  let pid = get('pid'); if (!/^[a-z0-9]{20,40}$/.test(pid || '')) { pid = Array.from(crypto.getRandomValues(new Uint8Array(28)), b => (b % 36).toString(36)).join(''); put('pid', pid); }
  const V = window.Versus = {
    st: null, on: () => { }, fail: () => { }, timer: 0, busy: false,
    get name() { return get('name') || ''; }, set name(v) { put('name', v); }, get lastCode() { return get('match') || ''; },
    async call(op, more) {
      const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pid, op, v: DATA.VERSUS.v, code: V.st && V.st.code, name: V.name, ...more }) });
      const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || 'Something went wrong.'); e.status = r.status; throw e; } return j;
    },
    // Send something, then hand the new state to the game. Replies that arrive after leaving the match are dropped.
    // Replies can also overtake each other on a slow phone, so one that is older than what we already know is ignored.
    seq: 0, seen: 0,
    async send(op, more) { const code = V.st && V.st.code, n = ++V.seq, st = await V.call(op, more); if (n < V.seen && op === 'get') return V.st; V.seen = Math.max(V.seen, n); if (op !== 'host' && op !== 'join' && (!V.st || V.st.code !== code)) return null; V.st = st; put('match', st.code); V.poll(); V.on(st); return st; },
    fast: false, poll(ms = V.fast ? 900 : 1800) { clearTimeout(V.timer); V.timer = setTimeout(async () => { if (!V.st) return; if (document.hidden || V.busy) return V.poll(); V.busy = true; try { await V.send('get'); } catch (e) { V.fail(e); if (V.st && e.status !== 404) V.poll(4000); } finally { V.busy = false; } }, ms); },
    leave() { V.st = null; clearTimeout(V.timer); },
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && V.st) V.poll(50); });
})();
