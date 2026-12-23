"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { uploadPresigned } from "@vercel/blob/client";
import { Container } from "@/components/ui";
import { Glasses } from "@/components/Glasses";

const OFFERS = [
  { label: "One coffee", said: "one coffee" },
  { label: "A walk by the river", said: "a walk by the river" },
  { label: "Somewhere we’ll need a map", said: "somewhere we’ll need a map" },
  { label: "Dinner. I’m decisive.", said: "dinner, decisively" },
];
const RAINS = ["Keep going, we’re wet anyway", "Already have a plan B", "Find a bar with a window", "Say “I told you so”"];
const PITCH = [
  ["Traction", "Sixteen years on the same board. I can commit."],
  ["Unfair advantage", "I built an app for the board game I play with my mom. She still beats me."],
  ["Known risks", "I own a telescope and will use it mid-conversation. I once called a fifteen-hour hike “a good day out.” I have a theory about whether we live in a simulation."],
  ["Use of funds", "One coffee, possibly a pastry. Anything after that needs your approval."],
];
const MAX_FILES = 10, MB = 1024 * 1024;
const MEDIA = /^(video\/(mp4|quicktime|webm)|audio\/(mpeg|mp4|x-m4a|aac|wav|x-wav|ogg|webm)|image\/gif)$/;

type Exhibit = { key: string; name: string; blob: Blob; url: string };
type View = "form" | "signed" | "passed" | "undone";

/** Redraws a photo at a sensible size. The copy carries none of the original's hidden details, such as where it was taken. */
async function photo(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("empty"))), "image/jpeg", 0.86));
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function post<T>(body: unknown): Promise<T> {
  const r = await fetch("/api/hi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error || "That didn’t go through. Try once more.");
  return out as T;
}

const h2 = "font-display text-[36px] font-light leading-[1.1] tracking-[-0.01em] md:text-[40px]";
const focus = "outline-accent focus-visible:outline-3 focus-visible:outline-offset-3";
const textButton = `min-h-12 cursor-pointer self-start text-left underline underline-offset-4 hover:text-accent ${focus}`;

function Field({ id, label, hint, ...input }: { id: string; label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold">
        {label} {hint ? <span className="font-normal text-muted">{hint}</span> : null}
      </label>
      <input id={id} name={id} maxLength={300} className={`min-h-12 w-full border-b-2 border-ink bg-transparent py-2.5 text-[17px] placeholder:text-muted ${focus}`} {...input} />
    </div>
  );
}

function Chips({ legend, options, value, onPick }: { legend: string; options: string[]; value: number; onPick: (i: number) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2.5">
        {options.map((o, i) => (
          <button key={o} type="button" aria-pressed={value === i} onClick={() => onPick(i)}
            className={`min-h-[46px] cursor-pointer rounded-full border-[1.5px] px-[18px] py-2 text-left text-base ${focus} ${value === i ? "border-ink bg-ink text-white" : "border-[#8a8375] hover:border-ink"}`}>
            {o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Outcome({ stamp, title, children }: { stamp?: string; title: string; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <div className="flex min-h-[420px] flex-col items-start justify-center gap-6">
      {stamp ? <div className="-rotate-[5deg] border-4 border-accent px-5 py-1.5 text-2xl font-semibold text-accent">{stamp}</div> : null}
      <h2 ref={ref} tabIndex={-1} className="font-display text-[38px] font-light leading-[1.08] tracking-[-0.01em] outline-none [overflow-wrap:anywhere] md:text-[52px]">{title}</h2>
      {children}
    </div>
  );
}

export function HiPage() {
  const [view, setView] = useState<View>("form");
  const [f, setF] = useState({ name: "", reach: "", met: "", flag: "", news: "", talk: "", website: "" });
  const [offer, setOffer] = useState(0);
  const [rain, setRain] = useState(-1);
  const [files, setFiles] = useState<Exhibit[]>([]);
  const [error, setError] = useState("");
  const [fileNote, setFileNote] = useState("");
  const [busy, setBusy] = useState("");
  const [sentId, setSentId] = useState("");
  const [tally, setTally] = useState({ ok: 0, lost: 0 });
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => { const v = e.target.value; setF((p) => ({ ...p, [k]: v })); setError(""); } });

  async function add(list: File[]) {
    const room = MAX_FILES - files.length, bad: string[] = [], good: Exhibit[] = [];
    setFileNote("Getting them ready…");
    for (const file of list.slice(0, room)) {
      try {
        const isMedia = MEDIA.test(file.type);
        if (!isMedia && !/^image\//.test(file.type) && !/\.hei[cf]$/i.test(file.name)) throw new Error("kind");
        const limit = file.type === "image/gif" ? 10 : file.type.startsWith("audio/") ? 30 : 100;
        if (isMedia && file.size > limit * MB) throw new Error("size");
        const blob = isMedia ? file : await photo(file);
        good.push({ key: crypto.randomUUID(), name: file.name, blob, url: URL.createObjectURL(blob) });
      } catch { bad.push(file.name); }
    }
    setFiles((p) => [...p, ...good].slice(0, MAX_FILES));
    setFileNote([bad.length ? `Couldn’t take ${bad.join(", ")}. JPG, MP4 and MP3 always work, up to 100 MB for video.` : "", list.length > room ? "Ten is the limit. Save some for the second date." : ""].filter(Boolean).join(" "));
  }

  async function sign(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!f.name.trim()) return setError("I’ll need a name. “Mystery investor” counts.");
    if (f.reach.trim().length < 4) return setError("Lovely, but I have no way to reach you.");
    setError("");
    setBusy("Signing…");
    try {
      const { id, paths } = await post<{ id: string; paths: string[] }>({
        op: "start", ...f, offer: OFFERS[offer].label, rain: RAINS[rain] ?? "",
        files: files.map((x) => ({ name: x.name, type: x.blob.type, size: x.blob.size })),
      });
      const sent: string[] = [];
      for (const [i, path] of paths.entries()) {
        const step = `Sending exhibit ${i + 1} of ${paths.length}`;
        setBusy(`${step}…`);
        try {
          await uploadPresigned(path, files[i].blob, {
            access: "private", handleUploadUrl: "/api/hi", clientPayload: id, contentType: files[i].blob.type,
            onUploadProgress: (p) => setBusy(`${step}, ${Math.round(p.percentage)}%`),
          });
          sent.push(path);
        } catch (err) { console.warn("exhibit failed", err); }
      }
      let ok = sent.length;
      if (sent.length) await post({ op: "done", id, sent }).catch(() => { ok = 0; });
      setTally({ ok, lost: paths.length - ok });
      setSentId(id);
      setView("signed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn’t go through. Try once more.");
    } finally { setBusy(""); }
  }

  async function takeBack() {
    setBusy("Shredding…");
    try { await post({ op: "undo", id: sentId }); setError(""); setView("undone"); }
    catch (err) { setError(err instanceof Error ? err.message : "That didn’t go through. Try once more."); }
    finally { setBusy(""); }
  }

  const card = "border border-rule bg-[#fffdf9] p-6 md:p-12";
  const form = view === "form";
  return (
    <div className="text-[17px] leading-relaxed">
      <section className="bg-accent text-white">
        <Container className="flex flex-wrap items-center gap-x-16 gap-y-12 py-14 md:py-20">
          <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
            <h1 className="font-display text-[clamp(52px,8vw,104px)] font-light leading-[0.98] tracking-[-0.03em]">I’m raising one coffee.</h1>
            <p className="max-w-[480px] text-[19px]">
              I’ve pitched investors for thirty years and this is the one that makes me nervous. It’s a small round with one investor. You’d be leading it.
            </p>
          </div>
          <Glasses wink={view === "signed"} stroke={9} className="h-auto w-full max-w-[480px] flex-[1_1_280px] text-paper" />
        </Container>
      </section>

      <Container className="flex flex-col gap-12 py-14 md:gap-16 md:py-[72px]">
        <div className="grid items-start gap-12 lg:grid-cols-[2fr_3fr] lg:gap-16">
          <div className="flex flex-col gap-8">
            <h2 className={h2}>The pitch</h2>
            {PITCH.map(([t, d]) => (
              <div key={t}>
                <h3 className="mb-1 font-semibold">{t}</h3>
                <p className="text-[#4e493f]">{d}</p>
              </div>
            ))}
          </div>

          <div className={card}>
            {form ? (
              <form id="terms" onSubmit={sign} noValidate className="flex flex-col gap-[30px]">
                <div className="flex flex-col gap-2">
                  <h2 className={h2}>Term sheet</h2>
                  <p className="text-[#4e493f]">All I really need is a name and a way to reach you. The rest is for fun.</p>
                </div>
                <Field id="lead" label="Lead investor" placeholder="Your first name" autoComplete="given-name" {...bind("name")} />
                <Chips legend="I’m prepared to invest" options={OFFERS.map((o) => o.label)} value={offer} onPick={setOffer} />
                <Field id="met" label="How did you find this?" placeholder="We met at… / a friend dared me" {...bind("met")} />
                <Field id="flag" label="A red flag you’d like to disclose" hint="(I showed you mine)" placeholder="I clap when the plane lands" {...bind("flag")} />
                <Field id="reach" label="Where do I send the paperwork?" placeholder="Email or number, your call" autoComplete="email" {...bind("reach")} />
                <input type="text" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px]" {...bind("website")} name="website" />
              </form>
            ) : view === "signed" ? (
              <Outcome stamp="Round closed" title={`Pleasure doing business, ${f.name.trim()}.`}>
                <p className="max-w-[440px]">
                  You’re in for {OFFERS[offer].said}. I’ll write back myself. If I’m slow, I’m on a mountain, not playing it cool.
                  {tally.ok ? ` ${tally.ok === 1 ? "One exhibit" : `${tally.ok} exhibits`} entered into evidence.` : ""}
                </p>
                {tally.lost ? <p className="max-w-[440px] font-medium text-accent-deep">{tally.lost === 1 ? "One file" : `${tally.lost} files`} didn’t make it through, but I got everything else.</p> : null}
                <button type="button" disabled={!!busy} onClick={takeBack} className={textButton}>{busy || "Second thoughts? Take it back and delete everything"}</button>
                <div role="alert" className="font-medium text-accent-deep">{error}</div>
              </Outcome>
            ) : view === "undone" ? (
              <Outcome title="Gone. It never happened.">
                <p className="max-w-[440px]">Your answers and pictures are deleted. The coffee offer stands.</p>
                <button type="button" onClick={() => setView("form")} className={textButton}>Back to the term sheet</button>
              </Outcome>
            ) : (
              <Outcome title="Fastest no I’ve ever had.">
                <p className="max-w-[440px]">Most investors just stop replying, so thank you. If you have a friend with a higher risk tolerance, you know where the link is.</p>
                <button type="button" onClick={() => setView("form")} className={textButton}>Wait, let me see that again</button>
              </Outcome>
            )}
          </div>
        </div>

        {form ? (
          <div className={`${card} flex flex-col gap-11`}>
            <div className="grid items-start gap-12 lg:grid-cols-2 lg:gap-16">
              <div className="flex min-w-0 flex-col gap-[30px]">
                <div className="flex flex-col gap-2">
                  <h2 className={h2}>Due diligence</h2>
                  <p className="text-[#4e493f]">Three easy ones. No wrong answers, mostly.</p>
                </div>
                <Chips legend="We’re halfway there and it starts to pour. You:" options={RAINS} value={rain} onPick={(i) => setRain(i === rain ? -1 : i)} />
                <Field id="news" form="terms" label="Great news just landed. Who hears it first?" placeholder="My sister. Then the dog." {...bind("news")} />
                <Field id="talk" form="terms" label="What could you talk about for twenty minutes, no prep?" placeholder="Octopuses. Try me." {...bind("talk")} />
              </div>
              <div className="flex min-w-0 flex-col gap-6">
                <div className="flex flex-col gap-2">
                  <h2 className={h2}>Exhibits</h2>
                  <p className="text-[#4e493f]">A few pictures would be lovely. You, your dog, a mountain, a song you can’t stop playing. Brunch-appropriate, please.</p>
                </div>
                <label className="relative flex min-h-[168px] cursor-pointer flex-col items-center justify-center gap-1 border-2 border-dashed border-[#8a8375] p-6 text-center outline-accent focus-within:outline-3 focus-within:outline-offset-3 hover:border-ink">
                  <span className="font-semibold">Add photos, video or audio</span>
                  <span className="text-[15px] text-muted">Tap to choose, or drop them here. Up to ten.</span>
                  <input id="exhibits" type="file" multiple disabled={!!busy} accept="image/*,video/*,audio/*" className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    onChange={(e) => { const list = Array.from(e.target.files ?? []); e.target.value = ""; if (list.length) void add(list); }} />
                </label>
                <p role="status" className="text-[15px] text-accent-deep empty:hidden">{fileNote}</p>
                {files.length ? (
                  <ul className="grid grid-cols-3 gap-3">
                    {files.map((x) => (
                      <li key={x.key} className="flex min-w-0 flex-col">
                        <div className="flex aspect-square items-center justify-center overflow-hidden bg-card">
                          {x.blob.type.startsWith("image/") ? (
                            // eslint-disable-next-line @next/next/no-img-element -- a local preview, never served
                            <img src={x.url} alt={x.name} className="h-full w-full object-cover" />
                          ) : x.blob.type.startsWith("video/") ? (
                            <video src={x.url} muted playsInline controls className="h-full w-full object-cover" />
                          ) : (
                            <span className="p-2 text-sm leading-snug [overflow-wrap:anywhere]">{x.name}</span>
                          )}
                        </div>
                        <button type="button" disabled={!!busy} aria-label={`Remove ${x.name}`} className={`min-h-11 cursor-pointer text-left text-sm underline ${focus}`}
                          onClick={() => { URL.revokeObjectURL(x.url); setFiles((p) => p.filter((y) => y.key !== x.key)); setFileNote(""); }}>
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
            <div className="flex flex-col gap-4 border-t border-rule pt-8">
              <div role="alert" className="font-medium text-accent-deep empty:hidden">{error}</div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <button type="submit" form="terms" disabled={!!busy} className={`min-h-[54px] cursor-pointer rounded-full bg-accent px-7 py-3 font-semibold text-white hover:bg-accent-deep disabled:cursor-wait ${focus}`}>
                  {busy || "Sign the term sheet"}
                </button>
                {busy ? null : <button type="button" onClick={() => { setError(""); setView("passed"); }} className={textButton}>I’ll pass, but good luck</button>}
              </div>
              <p className="max-w-[640px] text-[15px] text-muted">
                This comes to me and nobody else. Location details are stripped from photos; videos arrive as you send them. You can delete it all on the next screen. Non-binding, obviously.
              </p>
            </div>
          </div>
        ) : null}
      </Container>
    </div>
  );
}
