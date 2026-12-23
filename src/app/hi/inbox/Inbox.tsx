"use client";

import { useCallback, useEffect, useState } from "react";
import { Container } from "@/components/ui";

type Entry = { id: string; at: number; name: string; reach: string; offer: string; met: string; flag: string; rain: string; news: string; talk: string; files: { name: string; type: string; url: string }[] };
const SLOT = "hi-inbox-key";

/** Jason's private view. Opened once by its secret link (#key), after which this browser remembers the key. */
export function Inbox() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  const [sure, setSure] = useState("");

  const call = useCallback(async (body: object) => {
    let key = "";
    try { key = localStorage.getItem(SLOT) ?? ""; } catch { /* storage is off */ }
    const r = await fetch("/api/hi", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` }, body: JSON.stringify(body) });
    const out = await r.json();
    if (!r.ok) throw new Error(r.status === 403 ? "This page needs its private link. Open the full link once on this device." : out.error);
    return out;
  }, []);

  useEffect(() => {
    const key = location.hash.slice(1);
    if (/^[a-f0-9]{48}$/.test(key)) {
      try { localStorage.setItem(SLOT, key); } catch { /* storage is off */ }
      history.replaceState(history.state, "", location.pathname);
    }
    call({ op: "inbox" }).then((o) => setEntries(o.entries), (e) => setError(e.message));
  }, [call]);

  async function remove(id: string) {
    if (sure !== id) return setSure(id);
    try { await call({ op: "delete", id }); setEntries((p) => p?.filter((e) => e.id !== id) ?? null); setError(""); }
    catch (e) { setError((e as Error).message); }
    setSure("");
  }

  return (
    <Container className="flex flex-col gap-8 pb-20 pt-8 md:pt-12">
      <h1 className="font-display text-[40px] font-light leading-[1.08] tracking-[-0.02em] md:text-[56px]">Term sheets</h1>
      {error ? <p role="alert" className="font-medium text-accent-deep">{error}</p> : null}
      {!entries && !error ? <p className="text-muted">Opening…</p> : null}
      {entries && !entries.length ? <p className="text-lg text-muted">Nobody has signed yet. Hand out the link.</p> : null}
      {entries?.map((e) => {
        const reach = e.reach.includes("@") && !/\s/.test(e.reach) ? `mailto:${e.reach}` : /^[+\d][\d\s().-]{6,}$/.test(e.reach) ? `sms:${e.reach.replace(/[^\d+]/g, "")}` : "";
        const rows = [["In for", e.offer], ["Found this", e.met], ["Red flag", e.flag], ["In the rain", e.rain], ["Good news goes to", e.news], ["Twenty minutes on", e.talk]].filter(([, v]) => v);
        return (
          <article key={e.id} className="flex flex-col gap-6 border border-rule bg-[#fffdf9] p-6 md:p-10">
            <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 className="font-display text-[32px] font-light [overflow-wrap:anywhere]">{e.name}</h2>
              <time className="text-sm text-muted" dateTime={new Date(e.at).toISOString()}>{new Date(e.at).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })}</time>
            </header>
            <p className="text-lg [overflow-wrap:anywhere]">{reach ? <a href={reach} className="text-accent underline underline-offset-4">{e.reach}</a> : e.reach}</p>
            <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-[180px_1fr]">
              {rows.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted">{k}</dt>
                  <dd className="mb-2 [overflow-wrap:anywhere] sm:mb-0">{v}</dd>
                </div>
              ))}
            </dl>
            {e.files.length ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {e.files.map((f) => f.type.startsWith("video/") ? (
                  <video key={f.url} src={f.url} controls playsInline preload="metadata" className="aspect-square w-full bg-ink object-contain" />
                ) : f.type.startsWith("audio/") ? (
                  <audio key={f.url} src={f.url} controls className="col-span-2 w-full" />
                ) : (
                  <a key={f.url} href={f.url} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private signed link, must not pass through the image cache */}
                    <img src={f.url} alt={f.name} className="aspect-square w-full bg-card object-cover" />
                  </a>
                ))}
              </div>
            ) : null}
            <button type="button" onClick={() => remove(e.id)} className="min-h-11 cursor-pointer self-start text-sm text-muted underline hover:text-accent">
              {sure === e.id ? "Tap again to delete this and its files for good" : "Delete"}
            </button>
          </article>
        );
      })}
    </Container>
  );
}
