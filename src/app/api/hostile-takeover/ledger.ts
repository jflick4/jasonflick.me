// Hostile Takeover: what each player has won, and their stock options (pretend money: never bought, never cashed in).
//   ht:p:<id>  hash, one player: bal options, w l matches, rw rounds, st streak (negative when losing), best,
//              ce cw tournaments entered and won, bail when they were last bailed out, o:<ref> options riding on <ref>
//   ht:h:<id>  hash, record against each rival: <their id> -> "wins:losses:name"
// A stake leaves the balance when a match or tournament starts and sits under o:<ref> until it is paid. If that match
// vanishes unfinished (they last a day), whoever looks at their balance next gets their stake back.
import "../../../../public/hostile-takeover/units.js";
import { hash, one, pipe } from "../midnight-lot/store";

const { OPTIONS } = (globalThis as unknown as { DATA: { OPTIONS: { start: number; stakes: number[]; bail: number; low: number } } }).DATA;
export const STAKES = OPTIONS.stakes;
const P = (id: string) => "ht:p:" + id, H = (id: string) => "ht:h:" + id, YEAR = 400 * 86400, DAY = 20 * 3600_000;

export async function open(id: string) { const [, , p] = await pipe([["HSETNX", P(id), "bal", OPTIONS.start], ["EXPIRE", P(id), YEAR], ["HGETALL", P(id)]]); return hash(p); }
export const tag = (p: Record<string, string>) => [p.w ?? 0, p.l ?? 0, p.st ?? 0].join(":");

// All or nothing: either everybody can cover the stake and it is taken from all of them, or nobody pays and the pot is 0.
const TAKE = `if redis.call('HEXISTS',KEYS[1],'pot')==1 then return -1 end local s=tonumber(ARGV[2])
for i=2,#KEYS do if tonumber(redis.call('HGET',KEYS[i],'bal') or '0')<s then redis.call('HSET',KEYS[1],'pot',0) return 0 end end
for i=2,#KEYS do redis.call('HINCRBY',KEYS[i],'bal',-s) redis.call('HSET',KEYS[i],'o:'..ARGV[1],s) end
local pot=s*(#KEYS-1) redis.call('HSET',KEYS[1],'pot',pot) return pot`;
export const take = (key: string, ref: string, stake: number, ids: string[]) => one("EVAL", TAKE, 1 + ids.length, key, ...ids.map(P), ref, stake);

// One player joins or leaves a running pot (tournaments fill up one at a time).
const STAKE = `if redis.call('HEXISTS',KEYS[2],'o:'..ARGV[1])==1 then return 1 end local s=tonumber(ARGV[2]) if tonumber(redis.call('HGET',KEYS[2],'bal') or '0')<s then return 0 end
redis.call('HINCRBY',KEYS[2],'bal',-s) redis.call('HSET',KEYS[2],'o:'..ARGV[1],s) redis.call('HINCRBY',KEYS[1],'pot',s) return 1`;
export const stakeOne = async (key: string, ref: string, stake: number, id: string) => !stake || Number(await one("EVAL", STAKE, 2, key, P(id), ref, stake)) === 1;

const UNSTAKE = `local o='o:'..ARGV[1] local s=tonumber(redis.call('HGET',KEYS[2],o) or '0') redis.call('HDEL',KEYS[2],o) redis.call('HINCRBY',KEYS[2],'bal',s) redis.call('HINCRBY',KEYS[1],'pot',-s) return s`;
export const unstake = (key: string, ref: string, id: string) => one("EVAL", UNSTAKE, 2, key, P(id), ref);

// Pay once. KEYS: the match, then every player. ARGV: ref, winner's place among the players (0: nobody, stakes go back), kind, what the pot is multiplied by (the house adds the extra).
const PAY = `if redis.call('HSETNX',KEYS[1],'paid:'..ARGV[1],1)==0 then return 0 end local w,pot=tonumber(ARGV[2]),0
for i=2,#KEYS do local k,o=KEYS[i],'o:'..ARGV[1] local s=tonumber(redis.call('HGET',k,o) or '0') redis.call('HDEL',k,o) if w==0 then redis.call('HINCRBY',k,'bal',s) else pot=pot+s end
 if ARGV[3]=='cup' then redis.call('HINCRBY',k,'ce',1) if i-1==w then redis.call('HINCRBY',k,'cw',1) end
 elseif w>0 then local st=tonumber(redis.call('HGET',k,'st') or '0')
  if i-1==w then redis.call('HINCRBY',k,'w',1) st=math.max(st,0)+1 if st>tonumber(redis.call('HGET',k,'best') or '0') then redis.call('HSET',k,'best',st) end
  else redis.call('HINCRBY',k,'l',1) st=math.min(st,0)-1 end redis.call('HSET',k,'st',st) end end
if w>0 then redis.call('HINCRBY',KEYS[w+1],'bal',math.floor(pot*tonumber(ARGV[4])+0.5)) end return 1`;
export async function pay(key: string, ref: string, ids: string[], names: string[], winner: number, kind: "match" | "cup", bonus = 1) {
  if (!Number(await one("EVAL", PAY, 1 + ids.length, key, ...ids.map(P), ref, winner + 1, kind, bonus)) || kind === "cup" || winner < 0) return;
  const w = ids[winner];
  for (const [i, l] of ids.entries()) if (i !== winner) {
    const [a, b] = await pipe([["HGET", H(w), l], ["HGET", H(l), w]]), x = String(a ?? "0:0:").split(":"), y = String(b ?? "0:0:").split(":");
    await pipe([["HSET", H(w), l, `${Number(x[0]) + 1}:${x[1]}:${names[i]}`], ["HSET", H(l), w, `${y[0]}:${Number(y[1]) + 1}:${names[winner]}`], ["EXPIRE", H(w), YEAR], ["EXPIRE", H(l), YEAR]]);
  }
}

const BACK = `local s=tonumber(redis.call('HGET',KEYS[1],ARGV[1]) or '0') redis.call('HDEL',KEYS[1],ARGV[1]) redis.call('HINCRBY',KEYS[1],'bal',s) return s`;
const BAIL = `if tonumber(redis.call('HGET',KEYS[1],'bal') or '0')>=tonumber(ARGV[1]) or tonumber(ARGV[2])-tonumber(redis.call('HGET',KEYS[1],'bail') or '0')<tonumber(ARGV[3]) then return 0 end redis.call('HSET',KEYS[1],'bail',ARGV[2]) redis.call('HINCRBY',KEYS[1],'bal',ARGV[4]) return 1`;
const riding = (p: Record<string, string>) => Object.keys(p).filter((k) => k.startsWith("o:"));

export async function profile(id: string, now: number, bail: boolean) {
  let p = await open(id), changed = false;
  for (const k of riding(p)) { // k is o:m:<code>:<game> or o:t:<code>
    const [, kind, code] = k.split(":"); if (Number(await one("EXISTS", `ht:${kind === "t" ? "t" : "r"}:${code}`))) continue;
    await one("EVAL", BACK, 1, P(id), k); changed = true;
  }
  if (changed) p = await open(id);
  if (bail && !riding(p).length && Number(await one("EVAL", BAIL, 1, P(id), OPTIONS.low, now, DAY, OPTIONS.bail))) p = await open(id);
  const n = (k: string) => Number(p[k] ?? 0), rivals = Object.values(hash(await one("HGETALL", H(id)))).map((v) => { const [w, l, ...name] = v.split(":"); return { name: name.join(":"), w: Number(w), l: Number(l) }; }).sort((a, b) => b.w + b.l - a.w - a.l).slice(0, 12);
  return { bal: n("bal"), riding: riding(p).reduce((s, k) => s + Number(p[k]), 0), w: n("w"), l: n("l"), streak: n("st"), best: n("best"), cups: n("ce"), cupsWon: n("cw"), rivals, bail: n("bal") < OPTIONS.low && !riding(p).length && now - n("bail") >= DAY };
}
