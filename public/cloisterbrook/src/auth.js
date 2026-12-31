// Guest identity (localStorage + cookie) with a clean hook for Clerk Google sign-in later.
const STORAGE_KEY = "cloisterbrook.identity";
const COOKIE_PID = "cb_pid";
const COOKIE_NAME = "cb_name";

let externalAuthProvider = null;

/**
 * Future Clerk integration hook.
 * Example later:
 *   registerAuthProvider({
 *     getUser: () => clerk.user ? { pid: "clerk_" + clerk.user.id, name: clerk.user.firstName || clerk.user.fullName, provider: "clerk" } : null
 *   });
 */
export function registerAuthProvider(provider) {
  externalAuthProvider = provider || null;
}

function readCookie(name) {
  try {
    const parts = document.cookie.split(";").map((s) => s.trim());
    for (const p of parts) {
      if (p.startsWith(name + "=")) return decodeURIComponent(p.slice(name.length + 1));
    }
  } catch {}
  return "";
}

function writeCookie(name, value) {
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {}
}

function randomPid() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return "cb_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function getIdentity() {
  if (externalAuthProvider && typeof externalAuthProvider.getUser === "function") {
    try {
      const ext = externalAuthProvider.getUser();
      if (ext && ext.pid) {
        return { pid: ext.pid, name: ext.name || "Player", provider: ext.provider || "external" };
      }
    } catch {}
  }

  let stored = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) stored = JSON.parse(raw);
  } catch {}

  const cookiePid = readCookie(COOKIE_PID);
  const cookieName = readCookie(COOKIE_NAME);

  let pid = (stored && stored.pid) || cookiePid;
  if (!pid || !/^[a-zA-Z0-9_-]{8,48}$/.test(pid)) {
    pid = randomPid();
  }
  const name = (stored && stored.name) || cookieName || "";

  const id = { pid, name, provider: "guest" };
  persistIdentity(id);
  return id;
}

export function setDisplayName(name) {
  const clean = String(name || "").trim().slice(0, 20);
  const cur = getIdentity();
  const next = { ...cur, name: clean };
  persistIdentity(next);
  return next;
}

function persistIdentity(id) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ pid: id.pid, name: id.name }));
  } catch {}
  writeCookie(COOKIE_PID, id.pid);
  if (id.name) writeCookie(COOKIE_NAME, id.name);
}
