// Wobblo quests: daily / weekly / monthly (ported from the Roblox Quests module). Same quests for
// everyone in the same day/week/month. Resets at local midnight (weeks start monday).
import { makeRng } from "./world.js";

export const Q = {};
Q.PERIODS = ["d", "w", "m"];
Q.NAMES = { d: "daily", w: "weekly", m: "monthly" };
Q.COUNT = { d: 4, w: 5, m: 6 };
Q.BONUS = { d: 100, w: 600, m: 3000 };
Q.VER = 2;

Q.POOLS = {
  d: [
    { id: "d_make256", kind: "make", lv: 8, reward: 40 },
    { id: "d_make512", kind: "make", lv: 9, reward: 60 },
    { id: "d_make1024", kind: "make", lv: 10, reward: 100 },
    { id: "d_score3k", kind: "score", n: 3000, reward: 50 },
    { id: "d_score6k", kind: "score", n: 6000, reward: 80 },
    { id: "d_score10k", kind: "score", n: 10000, reward: 110 },
    { id: "d_merge150", kind: "merges", n: 150, reward: 50 },
    { id: "d_merge300", kind: "merges", n: 300, reward: 80 },
    { id: "d_top15", kind: "top", n: 15, reward: 50 },
    { id: "d_top30", kind: "top", n: 30, reward: 80 },
    { id: "d_games2", kind: "games", n: 2, reward: 40 },
    { id: "d_games3", kind: "games", n: 3, reward: 60 },
    { id: "d_n64", kind: "makeN", lv: 6, n: 5, reward: 60 },
    { id: "d_n128", kind: "makeN", lv: 7, n: 3, reward: 70 },
    { id: "d_fast128", kind: "fast", lv: 7, s: 120, reward: 70 },
    { id: "d_fast256", kind: "fast", lv: 8, s: 180, reward: 90 },
    { id: "d_time10", kind: "time", n: 10, reward: 50 },
    { id: "d_time20", kind: "time", n: 20, reward: 90 },
    { id: "d_empty256", kind: "makeE", lv: 8, reward: 70 },
  ],
  w: [
    { id: "w_make2048", kind: "make", lv: 11, reward: 400 },
    { id: "w_make4096", kind: "make", lv: 12, reward: 700 },
    { id: "w_score20k", kind: "score", n: 20000, reward: 400 },
    { id: "w_score30k", kind: "score", n: 30000, reward: 600 },
    { id: "w_merge2000", kind: "merges", n: 2000, reward: 400 },
    { id: "w_merge3500", kind: "merges", n: 3500, reward: 600 },
    { id: "w_top200", kind: "top", n: 200, reward: 450 },
    { id: "w_games15", kind: "games", n: 15, reward: 350 },
    { id: "w_games25", kind: "games", n: 25, reward: 500 },
    { id: "w_n512", kind: "makeN", lv: 9, n: 10, reward: 500 },
    { id: "w_fast1024", kind: "fast", lv: 10, s: 360, reward: 550 },
    { id: "w_time90", kind: "time", n: 90, reward: 450 },
    { id: "w_time150", kind: "time", n: 150, reward: 650 },
    { id: "w_days4", kind: "days", n: 4, reward: 400 },
    { id: "w_empty1024", kind: "makeE", lv: 10, reward: 500 },
  ],
  m: [
    { id: "m_make8192", kind: "make", lv: 13, reward: 2500 },
    { id: "m_score60k", kind: "score", n: 60000, reward: 2000 },
    { id: "m_merge12k", kind: "merges", n: 12000, reward: 1800 },
    { id: "m_merge20k", kind: "merges", n: 20000, reward: 2600 },
    { id: "m_top1000", kind: "top", n: 1000, reward: 1800 },
    { id: "m_games80", kind: "games", n: 80, reward: 1600 },
    { id: "m_n2048", kind: "makeN", lv: 11, n: 10, reward: 2200 },
    { id: "m_fast4096", kind: "fast", lv: 12, s: 780, reward: 2500 },
    { id: "m_time600", kind: "time", n: 600, reward: 2000 },
    { id: "m_time900", kind: "time", n: 900, reward: 2800 },
    { id: "m_days15", kind: "days", n: 15, reward: 2200 },
    { id: "m_days20", kind: "days", n: 20, reward: 2800 },
    { id: "m_empty4096", kind: "makeE", lv: 12, reward: 2400 },
  ],
};

Q.need = (q) => (q.kind === "make" || q.kind === "fast" || q.kind === "makeE") ? 1 : q.kind === "time" ? q.n * 60 : q.n;

const short = (n) => n >= 10000 ? Math.floor(n / 1000) + "k" : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(n);
Q.prog = (kind, have, need) => {
  if (need <= 1) return null;
  if (kind === "time") {
    if (need >= 7200) return (have / 3600).toFixed(1).replace(/\.0$/, "") + "/" + Math.floor(need / 3600) + " h";
    return Math.floor(have / 60) + "/" + Math.floor(need / 60) + " min";
  }
  return short(Math.floor(have)) + "/" + short(need);
};
const num = (lv) => String(2 ** lv);
const a = (lv) => (num(lv)[0] === "8" ? "an " : "a ") + num(lv);
const mmss = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
Q.mmss = mmss;

Q.text = (q) => {
  switch (q.kind) {
    case "make": return "make " + a(q.lv);
    case "fast": return "make " + a(q.lv) + " in under " + (q.s % 60 === 0 ? q.s / 60 + " min" : mmss(q.s));
    case "score": return "get " + q.n + " points in one game";
    case "merges": return "merge " + q.n + " times";
    case "top": return "merge " + q.n + " times in the top row";
    case "games": return "play " + q.n + " games";
    case "makeN": return "make " + q.n + " blobs of " + num(q.lv) + " or bigger";
    case "time": return q.n >= 120 && q.n % 60 === 0 ? "play for " + q.n / 60 + " hours" : "play for " + q.n + " min";
    case "days": return "play on " + q.n + " different days";
    case "makeE": return "make " + a(q.lv) + ", start empty";
  }
  return "?";
};

// period number + seconds left (local time)
Q.period = (p, nowMs = Date.now()) => {
  const d = new Date(nowMs);
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  if (p === "d") return [day, (dayStart.getTime() + 86400000 - nowMs) / 1000];
  if (p === "w") {
    const wk = Math.floor((day + 3) / 7);
    const dow = (d.getDay() + 6) % 7; // monday = 0
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow + 7);
    return [wk, (end.getTime() - nowMs) / 1000];
  }
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return [d.getFullYear() * 12 + d.getMonth(), (end.getTime() - nowMs) / 1000];
};

Q.pick = (p, id) => {
  const pool = Q.POOLS[p], want = Q.COUNT[p];
  const rnd = makeRng(id * 7919 + (p === "d" ? 1 : p === "w" ? 2 : 3) + Q.VER * 104729);
  const idx = pool.map((_, i) => i);
  for (let i = idx.length - 1; i >= 1; i--) { const j = rnd.int(0, i); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  const out = [], kinds = {};
  for (const i of idx) {
    const q = pool[i];
    if (!kinds[q.kind]) { kinds[q.kind] = true; out.push(q); if (out.length >= want) break; }
  }
  return out;
};

Q.left = (s) => {
  s = Math.floor(s);
  if (s >= 86400) return Math.floor(s / 86400) + "d " + Math.floor((s % 86400) / 3600) + "h";
  if (s >= 3600) return Math.floor(s / 3600) + "h " + Math.floor((s % 3600) / 60) + "m";
  return Math.max(1, Math.floor(s / 60)) + "m";
};
