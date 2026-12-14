import { createHash } from "node:crypto";
import { createClient } from "redis";

// One unlisted board. The invitation is a high-entropy bearer token in the URL
// fragment; only its SHA-256 digest is in this public repository.
const HASH = "a4b7066e78a73e68a7b691c15de638c1fc704fd8ae2e23cd43de869b94794728";
const KEY = "retreat:v1:" + HASH;
const TTL = 365 * 86400;
const BASE = new Set(["wakefield","montebello","chelsea","cartier","perth","strathmere","brookstreet","lac-leamy","calabogie","calumet"]);
type Store = { kind: "rest"; url: string; token: string } | { kind: "tcp"; url: string };
type Dict = Record<string, unknown>;
const isObj = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);
function store(): Store | null {
  const e = process.env;
  const keys = Object.keys(e);
  for (const k of ["KV_REST_API_URL","UPSTASH_REDIS_REST_URL",...keys.filter(k => /(?:KV_REST_API|REDIS_REST)_URL$/.test(k)),...keys.filter(k => /_URL$/.test(k) && /^https:\/\/[a-z0-9.-]+\.upstash\.io\/?$/i.test(e[k] || ""))]) {
    const url = e[k], token = e[k.replace(/URL$/, "TOKEN")];
    if (url && token && /^https:\/\//.test(url)) return {kind:"rest",url,token};
  }
  for (const k of ["REDIS_URL","KV_URL",...keys.filter(k => /REDIS_URL$/.test(k)),...keys]) {
    const url = e[k]; if (url && /^rediss?:\/\//.test(url)) return {kind:"tcp",url};
  }
  return null;
}
type Tcp = { sendCommand(args: string[]): Promise<unknown> };
let tcp: Promise<Tcp> | null = null;
function client(url: string): Promise<Tcp> {
  if (!tcp) {
    const c = createClient({url, RESP:2, socket:{connectTimeout:5000,reconnectStrategy:false}});
    c.on("error", () => {tcp=null; try {c.destroy();} catch {}});
    tcp = c.connect().then(() => c as unknown as Tcp).catch(e => {tcp=null;throw e;});
  }
  return tcp;
}
async function cmd(r: Store, a: string[]): Promise<unknown> {
  if (r.kind === "tcp") return (await client(r.url)).sendCommand(a);
  const res = await fetch(r.url.replace(/\/$/, "") + "/pipeline", {
    method:"POST",headers:{Authorization:"Bearer "+r.token,"Content-Type":"application/json"},
    body:JSON.stringify([a]),cache:"no-store",signal:AbortSignal.timeout(7000)
  });
  if (!res.ok) throw new Error("store");
  const result = (await res.json())[0];
  if (!result || result.error) throw new Error("store");
  return result.result;
}
const reply = (code: number, body: unknown) => Response.json(body,{status:code,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
function clean(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,max) : "";
}
function number(v: unknown, max: number): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : null;
}
function ratings(v: unknown): (number|null)[] {
  return Array.from({length:4},(_,i)=>Array.isArray(v)?number(v[i],5):null);
}
function safeUrl(v: unknown): string {
  const s=clean(v,300);
  if (!s) return "";
  try {const u=new URL(s);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.href:"";} catch {return "";}
}
const idOK = (v: string) => /^[a-f0-9]{24}$/.test(v);
// Atomic per-field updates: simultaneous votes/comments never overwrite one another.
// Cap total entries and edits; refresh expiry only after a successful edit.
const MUTATE = [
  "local k=KEYS[1]",
  "local site=ARGV[1]",
  "if site~='' and redis.call('HEXISTS',k,'site:'+site)==0 then return -2 end",
  "local field=ARGV[2]",
  "if ARGV[3]=='create' and redis.call('HEXISTS',k,field)==1 then return -3 end",
  "local n=redis.call('INCR',KEYS[2])",
  "if n==1 then redis.call('EXPIRE',KEYS[2],60) end",
  "if n>100 then return -1 end",
  "if ARGV[3]=='delete' then redis.call('HDEL',k,field) else",
  " if redis.call('HEXISTS',k,field)==0 and redis.call('HLEN',k)>=700 then return -4 end",
  " redis.call('HSET',k,field,ARGV[4])",
  "end",
  "redis.call('EXPIRE',k,tonumber(ARGV[5]))",
  "return 1"
].join("\n").replace("'site:'+site","'site:'..site");
async function read(r: Store) {
  const raw = await cmd(r,["HGETALL",KEY]);
  const records: unknown[] = [];
  if (Array.isArray(raw)) {
    for (let i=1;i<raw.length;i+=2) { try {records.push(JSON.parse(String(raw[i])));} catch {} }
  } else if (isObj(raw)) {
    for (const v of Object.values(raw)) { try {records.push(typeof v==="string"?JSON.parse(v):v);} catch {} }
  }
  return records;
}
export async function POST(request: Request) {
  let b: unknown;
  try {
    if (Number(request.headers.get("content-length")||0)>8192) return reply(413,{error:"Request too large."});
    const raw=await request.text(); if(raw.length>8192)return reply(413,{error:"Request too large."});
    b=JSON.parse(raw);
  } catch {return reply(400,{error:"Invalid request."});}
  if (!isObj(b) || typeof b.key!=="string" || !/^[a-f0-9]{48}$/.test(b.key) ||
      createHash("sha256").update(b.key).digest("hex")!==HASH) return reply(403,{error:"This invitation is invalid."});
  const r=store();
  if (!r) return reply(503,{error:"Shared storage is not configured."});
  try {
    if (b.op==="read") return reply(200,{records:await read(r)});
    const name=clean(b.name,32), member=encodeURIComponent(name.normalize("NFKC").toLowerCase());
    if (!name || !member) return reply(400,{error:"Choose a nickname first."});
    const site=clean(b.site,48), now=Date.now();
    let field="", mode="set", data: Dict={}, required="";
    if (b.op==="add" || b.op==="edit") {
      if (!idOK(site) || !isObj(b.details)) return reply(400,{error:"Invalid resort."});
      const d=b.details, title=clean(d.title,90), link=safeUrl(d.link);
      if (!title || (clean(d.link,300)&&!link)) return reply(400,{error:"Enter a resort name and a valid http(s) website, or leave website blank."});
      const km=number(d.km,2000), minutes=number(d.minutes,1440);
      field="site:"+site; mode=b.op==="add"?"create":"set"; required=b.op==="edit"?site:"";
      data={type:"site",site,name,member,title,link,location:clean(d.location,90),description:clean(d.description,600),
        km,minutes,scores:ratings(d.scores),at:now};
    } else {
      if (!BASE.has(site) && !idOK(site)) return reply(400,{error:"Unknown resort."});
      required=BASE.has(site)?"":site;
      if (b.op==="vote" || b.op==="visited") {
        if (typeof b.on!=="boolean") return reply(400,{error:"Invalid selection."});
        field=b.op+":"+site+":"+member;mode=b.on?"set":"delete";data={type:b.op,site,name,member,at:now};
      } else if (b.op==="comment") {
        const comment=clean(b.comment,800), commentId=clean(b.id,24);
        if (!comment || !idOK(commentId)) return reply(400,{error:"Write a comment first."});
        field="comment:"+site+":"+commentId;mode="create";data={type:"comment",site,name,member,comment,at:now};
      } else if (b.op==="rating") {
        const scores=ratings(b.scores);
        field="rating:"+site+":"+member;mode=scores.every(x=>x===null)?"delete":"set";
        data={type:"rating",site,name,member,scores,at:now};
      } else return reply(400,{error:"Unknown action."});
    }
    const result=Number(await cmd(r,["EVAL",MUTATE,"2",KEY,KEY+":rate",required,field,mode,JSON.stringify(data),String(TTL)]));
    if (result===-1) return reply(429,{error:"Too many edits. Try again in a minute."});
    if (result===-2) return reply(404,{error:"That resort has not been added."});
    if (result===-3) return reply(409,{error:"This item already exists. Refresh the board."});
    if (result===-4) return reply(409,{error:"This board has reached its entry limit."});
    if (result!==1) return reply(502,{error:"The edit was not confirmed."});
    return reply(200,{records:await read(r)});
  } catch {return reply(502,{error:"Shared storage unavailable. No new save is confirmed; refresh to check."});}
}
