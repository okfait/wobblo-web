// DAILY CUP: same cup for everyone that day (only uses the date). One try a day.
// Every day is ONE of two kinds: a pattern floor or a twist. (ported from the Roblox Daily module;
// the dice are different from Roblox's, so the web daily cup is its own thing)
import { C } from "./config.js";
import { makeRng } from "./world.js";

export const D = {};
D.EPOCH = 20785;
D.MAX_W = 400;
D.RUSH = 180;

D.PATTERNS = [
  { name: "stairs", rows: [[1, 2, 3, 4, 5]] },
  { name: "mirror", rows: [[4, 1, 0, 1, 4]] },
  { name: "mountain", rows: [[1, 3, 5, 3, 1]] },
  { name: "valley", rows: [[5, 3, 1, 3, 5]] },
  { name: "checker", rows: [[1, 4, 1, 4, 1]] },
  { name: "walls", rows: [[6, 0, 1, 0, 6]] },
  { name: "big boss", rows: [[0, 7, 0]] },
  { name: "every other", rows: [[0, 2, 4, 6]] },
  { name: "castle", rows: [[5, 2, 5], [3, 4]] },
  { name: "towers", rows: [[2, 5, 2, 5], [3, 4, 3]] },
  { name: "guards", rows: [[3, 0, 5, 0, 3]] },
];
D.TWISTS = [
  { id: "big", name: "big blobs", desc: "no 1s, the row gives bigger blobs" },
  { id: "tiny", name: "tiny blobs", desc: "the row only gives 1s and 2s" },
  { id: "floaty", name: "floaty", desc: "low gravity, everything floats" },
  { id: "heavy", name: "heavy", desc: "everything falls faster" },
  { id: "rush", name: "3 minute rush", desc: "best score in 3 minutes" },
];

// local day (resets at midnight where the player is)
D.today = () => {
  const d = new Date();
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
};

const width = (row) => row.reduce((w, l) => w + 2 * C.RAD[l] + 6, 0);
function perm(count, round, salt) {
  const p = [];
  for (let i = 0; i < count; i++) p[i] = i;
  const r = makeRng(round * 9973 + salt);
  for (let i = count - 1; i >= 1; i--) {
    const j = r.int(0, i);
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}
function pick(count, idx, salt) {
  const round = Math.floor(idx / count);
  const p = perm(count, round, salt);
  if (round > 0 && count > 1 && p[0] === perm(count, round - 1, salt)[count - 1]) [p[0], p[1]] = [p[1], p[0]];
  return p[idx % count];
}

D.info = (day) => {
  const k = Math.max(0, day - D.EPOCH);
  const pattern = k % 2 === 0;
  const i = pattern ? pick(D.PATTERNS.length, Math.floor(k / 2), 17) : pick(D.TWISTS.length, Math.floor((k - 1) / 2), 29);
  const r = makeRng(day * 7907 + 13);
  const info = { day, n: day - D.EPOCH, seed: day * 7919 + 4243 };
  if (pattern) {
    const p = D.PATTERNS[i];
    const shift = r.int(-1, 1);
    const flip = r.next() < 0.5;
    const make = (s) => {
      const rows = [];
      for (const row of p.rows) {
        const out = [];
        for (let q = 0; q < row.length; q++) {
          const l = row[flip ? row.length - 1 - q : q] + s;
          if (l < 0 || l > 7) return null;
          out.push(l);
        }
        rows.push(out);
      }
      if (width(rows[0]) > D.MAX_W) return null;
      return rows;
    };
    info.kind = "pattern";
    info.id = p.name;
    info.name = p.name;
    info.rows = make(shift) || make(0);
    info.desc = "the cup starts with " + info.rows.map((row, ri) => row.map((l) => C.NUMS[l]).join(", ") + (ri > 0 ? " on top" : "")).join(" + ");
  } else {
    const t = D.TWISTS[i];
    info.kind = "twist";
    info.id = t.id;
    info.name = t.name;
    info.desc = t.desc;
  }
  return info;
};

D.setup = (world, info) => {
  if (info.kind === "pattern") { world.placePattern(info.rows); return; }
  const t = info.id;
  if (t === "big") { world.spawnLo = 1; world.spawnPlus = 1; }
  else if (t === "tiny") world.spawnHi = 1;
  else if (t === "floaty") world.grav = 0.5;
  else if (t === "heavy") world.grav = 1.7;
  world.fillStack();
};
