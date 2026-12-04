// LEVELS: a candy-crush style path of levels (web only, not in the Roblox game).
// Each level = a goal + a limit (throws or seconds). Every level the same cup (fixed seed).
// Finish with throws/time to spare for more stars. Each chapter adds a new twist.
import { C } from "./config.js";
import { makeRng } from "./world.js";
import { D } from "./daily.js";
import { LIMITS } from "./levels_tuned.js";

export const LV = {};

LV.CHAPTERS = [
  { name: "squishy start", color: "#5cf03a", desc: "the cup starts with a few blobs" },
  { name: "pattern pile", color: "#3ec5ff", desc: "the cup starts with a pattern" },
  { name: "floaty town", color: "#c56cff", desc: "low gravity, things float around" },
  { name: "heavy rain", color: "#ff9a3c", desc: "heavy gravity, everything slams down" },
  { name: "big league", color: "#ff5d8f", desc: "no 1s, the row gives bigger blobs" },
  { name: "the gauntlet", color: "#ffcf40", desc: "everything mixed, tight limits" },
];
LV.PER = 10;
LV.COUNT = LV.CHAPTERS.length * LV.PER;

// goal kinds, by spot in the chapter (spot 9 = boss level)
const ROT = ["make", "make", "score", "make", "merges", "make", "makeN", "make", "score", "make"];
const TWISTS_MIX = [null, "floaty", "heavy", "big", null, "floaty", "heavy", "big", null, "heavy"];
// per chapter: blob to make at each "make" spot, the two score goals, merges goal, [blob, count] for makeN
const GOALS = [
  { make: [4, 5, 0, 6, 0, 6, 0, 6, 0, 7], score: [150, 500], merges: 12, makeN: [4, 3] },
  { make: [6, 6, 0, 7, 0, 7, 0, 7, 0, 8], score: [600, 1500], merges: 18, makeN: [5, 3] },
  { make: [6, 7, 0, 7, 0, 7, 0, 8, 0, 9], score: [900, 2500], merges: 22, makeN: [6, 2] },
  { make: [7, 7, 0, 8, 0, 8, 0, 8, 0, 9], score: [1500, 4000], merges: 26, makeN: [6, 3] },
  { make: [9, 9, 0, 9, 0, 10, 0, 10, 0, 11], score: [4000, 8000], merges: 30, makeN: [8, 3] },
  { make: [8, 8, 0, 9, 0, 9, 0, 9, 0, 10], score: [5000, 7000], merges: 35, makeN: [8, 3] },
];

function makeDef(n) {
  const c = Math.floor((n - 1) / LV.PER), p = (n - 1) % LV.PER;
  const boss = p === LV.PER - 1;
  const kind = ROT[p], G = GOALS[c];
  const d = { n, chapter: c, boss, kind, seed: n * 7717 + 11, start: "blobs", twist: null, limitKind: "throws" };
  if (kind === "make") d.lv = G.make[p];
  else if (kind === "makeN") { d.lv = G.makeN[0]; d.count = G.makeN[1]; }
  else if (kind === "score") d.score = G.score[p === 2 ? 0 : 1];
  else if (kind === "merges") { d.merges = G.merges; d.limitKind = "time"; }

  // chapter twist
  if (c === 0) d.start = p < 2 ? "empty" : "blobs";
  if (c === 1) { d.start = "pattern"; d.pattern = (n * 3) % D.PATTERNS.length; }
  if (c === 2) { d.twist = p % 3 === 2 ? null : "floaty"; d.start = p % 2 ? "empty" : "blobs"; }
  if (c === 3) { d.twist = "heavy"; d.start = p % 3 === 0 ? "pattern" : "blobs"; d.pattern = (n * 5) % D.PATTERNS.length; }
  if (c === 4) { d.twist = "big"; d.start = p % 2 ? "pattern" : "empty"; d.pattern = (n * 7) % D.PATTERNS.length; }
  if (c === 5) { d.twist = TWISTS_MIX[p]; d.start = ["blobs", "pattern", "empty"][p % 3]; d.pattern = (n * 11) % D.PATTERNS.length; }
  if (p === 7 && c >= 1) d.limitKind = "time";
  d.limit = LIMITS[n] || (d.limitKind === "time" ? 120 : 40);
  d.reward = 30 + n * 6 + (boss ? 100 : 0);
  return d;
}
const CACHE = [];
LV.get = (n) => (CACHE[n] ||= makeDef(n));

LV.goalText = (d) => {
  if (d.kind === "make") return "make a " + C.NUMS[d.lv];
  if (d.kind === "makeN") return "make " + d.count + " blobs of " + C.NUMS[d.lv];
  if (d.kind === "score") return "get " + d.score.toLocaleString("en-US") + " points";
  return "do " + d.merges + " merges";
};
LV.limitText = (d) => d.limitKind === "time" ? "in " + Math.floor(d.limit / 60) + ":" + String(d.limit % 60).padStart(2, "0") : "in " + d.limit + " throws";
LV.twistText = (d) => {
  const t = { floaty: "low gravity", heavy: "heavy gravity", big: "bigger blobs, no 1s" }[d.twist];
  const s = d.start === "pattern" ? "starts with " + D.PATTERNS[d.pattern].name : d.start === "empty" ? "empty cup" : "starts with blobs";
  return t ? s + "  ·  " + t : s;
};

// set up the cup for a level
LV.setup = (world, d) => {
  world.rng = makeRng(d.seed);
  if (d.twist === "floaty") world.grav = 0.5;
  else if (d.twist === "heavy") world.grav = 1.7;
  else if (d.twist === "big") { world.spawnLo = 1; world.spawnPlus = 1; }
  if (d.start === "pattern") world.placePattern(D.PATTERNS[d.pattern].rows);
  else if (d.start === "blobs") world.fillStack();
};

// progress toward the goal: [have, need]
LV.progress = (d, run, score) => {
  if (d.kind === "make") return [run.maxL >= d.lv ? 1 : 0, 1];
  if (d.kind === "makeN") return [Math.min(d.count, run.madeAt), d.count];
  if (d.kind === "score") return [Math.min(score, d.score), d.score];
  return [Math.min(d.merges, run.merges), d.merges];
};

// stars from what's left over: 3 = lots to spare
LV.stars = (d, left) => {
  const f = left / d.limit;
  return f >= 0.35 ? 3 : f >= 0.15 ? 2 : 1;
};

// extra throws / time when you run out (coins, price doubles)
LV.EXTRA = { throws: 5, time: 30 };
LV.EXTRA_COST = [150, 300, 600];
