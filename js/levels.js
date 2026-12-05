// LEVELS: a saga-style road of levels (web only, not in the Roblox game).
// Each level = a goal + a limit (throws or seconds). Every level the same cup (fixed seed).
// Finish with throws/time to spare for more stars. Every chapter has its OWN mechanic:
//  1 basics · 2 floor puzzles (clear the starting blobs) · 3 weird cups (pegs, shelves, walls)
//  4 blob shapes (squares, pills, triangles) · 5 weather (floaty, heavy, wind, ice) · 6 stones to crack
import { C } from "./config.js";
import { makeRng } from "./world.js";
import { LIMITS } from "./levels_tuned.js";

export const LV = {};

LV.CHAPTERS = [
  { name: "squishy start", color: "#5cf03a", desc: "learn the ropes" },
  { name: "floor puzzles", color: "#3ec5ff", desc: "clear the blobs already in the cup" },
  { name: "weird cups", color: "#c56cff", desc: "pegs, shelves and walls in the cup" },
  { name: "shape shifters", color: "#ff9a3c", desc: "square, long and triangle blobs" },
  { name: "wild weather", color: "#ff5d8f", desc: "floaty, heavy, windy and icy" },
  { name: "rock bottom", color: "#ffcf40", desc: "stones that crack when you merge next to them" },
];
LV.PER = 10;
LV.VERSION = 1; // bump when the level list / limits change (shows up in "copy my stats")
LV.COUNT = LV.CHAPTERS.length * LV.PER;

// floor layouts (rows of blob levels, 0 = a "1"; a second row sits on top of the first)
const FLOORS = {
  mirror: { name: "mirror", rows: [[4, 1, 0, 1, 4]] },
  stairs: { name: "stairs", rows: [[1, 2, 3, 4, 5]] },
  mountain: { name: "mountain", rows: [[1, 3, 5, 3, 1]] },
  checker: { name: "checker", rows: [[1, 4, 1, 4, 1]] },
  castle: { name: "castle", rows: [[5, 2, 5], [3, 4]] },
  towers: { name: "towers", rows: [[2, 5, 2, 5], [3, 4, 3]] },
  walls: { name: "walls", rows: [[6, 0, 1, 0, 6]] },
  pyramid: { name: "pyramid", rows: [[3, 2, 3, 2], [4, 4, 4], [5, 5]] },
  valley: { name: "valley", rows: [[5, 3, 1, 3, 5]] },
  guards: { name: "guards", rows: [[3, 0, 5, 0, 3]] },
  fortress: { name: "fortress", rows: [[6, 2, 3, 2, 6], [4, 5, 4]] },
  sandwich: { name: "sandwich", rows: [[2, 2, 2, 2, 2], [5, 6, 5]] },
  zigzag: { name: "zigzag", rows: [[1, 5, 2, 6, 3]] },
};

// cup shapes: bars/pegs inside the cup, [x1, y1, x2, y2, radius]. Cup inside = x 22..502, y 24..540
const CUPS = {
  peg: { name: "big peg", bars: [[262, 400, 262, 400, 40]] },
  shelves: { name: "shelves", bars: [[22, 330, 150, 344, 13], [502, 410, 374, 424, 13]] },
  divider: { name: "wall in the middle", bars: [[262, 350, 262, 560, 13]] },
  funnel: { name: "funnel", bars: [[22, 360, 178, 470, 13], [502, 360, 346, 470, 13]] },
  pins: { name: "pins", bars: [[150, 370, 150, 370, 17], [374, 370, 374, 370, 17], [262, 460, 262, 460, 17]] },
  hump: { name: "hump", bars: [[262, 650, 262, 650, 150]] },
  seesaw: { name: "tilted bar", bars: [[150, 400, 374, 350, 13]] },
  pockets: { name: "pockets", bars: [[180, 430, 180, 560, 12], [344, 430, 344, 560, 12]] },
  zig: { name: "zigzag shelves", bars: [[22, 300, 140, 320, 12], [502, 380, 384, 400, 12], [22, 450, 120, 466, 12]] },
};

const SHAPE_NAMES = { square: "square blobs", pill: "long blobs", tri: "triangle blobs", mix: "every number its own shape" };
const MIX = ["square", null, "tri", "pill"];
const WEATHER = {
  floaty: "low gravity", heavy: "heavy gravity", wind: "gusts of wind", ice: "slippery ice", big: "bigger blobs, no 1s",
};

// the 60 levels. k = goal kind (make, makeN, score, merges, clear, stones), v = goal value,
// t = "time" for a timer instead of throws, start = empty | blobs | a FLOORS key,
// cup = CUPS key, shape, wx = list of weather, st = stones [[x, level, hits], ...]
const L = [
  // 1 squishy start: the basics
  { k: "make", v: 4, start: "empty" },
  { k: "make", v: 5, start: "empty" },
  { k: "score", v: 150, start: "blobs" },
  { k: "make", v: 6, start: "blobs" },
  { k: "merges", v: 12, t: 1, start: "blobs" },
  { k: "makeN", v: 4, n: 4, start: "empty" },
  { k: "clear", start: "mirror" },
  { k: "make", v: 6, start: "empty" },
  { k: "score", v: 500, start: "blobs" },
  { k: "make", v: 7, start: "blobs" },
  // 2 floor puzzles: the cup starts with a layout, merge every starting blob away
  { k: "clear", start: "stairs" },
  { k: "make", v: 6, start: "mountain" },
  { k: "clear", start: "checker" },
  { k: "clear", start: "castle" },
  { k: "score", v: 1000, start: "towers" },
  { k: "clear", start: "walls" },
  { k: "clear", start: "zigzag" },
  { k: "makeN", v: 5, n: 3, t: 1, start: "valley" },
  { k: "clear", start: "pyramid" },
  { k: "clear", start: "fortress" },
  // 3 weird cups: things in the way
  { k: "make", v: 6, start: "empty", cup: "peg" },
  { k: "make", v: 6, start: "empty", cup: "shelves" },
  { k: "score", v: 900, start: "empty", cup: "divider" },
  { k: "make", v: 6, start: "empty", cup: "funnel" },
  { k: "merges", v: 18, t: 1, start: "empty", cup: "pins" },
  { k: "makeN", v: 5, n: 3, start: "empty", cup: "hump" },
  { k: "make", v: 7, start: "empty", cup: "seesaw" },
  { k: "makeN", v: 6, n: 2, start: "empty", cup: "pockets" },
  { k: "score", v: 1500, start: "empty", cup: "zig" },
  { k: "make", v: 8, start: "empty", cup: "pins" },
  // 4 shape shifters: blobs that aren't round
  { k: "make", v: 5, start: "empty", shape: "square" },
  { k: "make", v: 6, start: "empty", shape: "square" },
  { k: "score", v: 800, start: "empty", shape: "pill" },
  { k: "make", v: 6, start: "empty", shape: "pill" },
  { k: "merges", v: 18, t: 1, start: "empty", shape: "tri" },
  { k: "make", v: 6, start: "empty", shape: "tri" },
  { k: "makeN", v: 5, n: 3, start: "empty", shape: "mix" },
  { k: "clear", start: "guards", shape: "square" },
  { k: "score", v: 2000, start: "empty", shape: "mix" },
  { k: "make", v: 8, start: "empty", shape: "mix" },
  // 5 wild weather
  { k: "make", v: 6, start: "empty", wx: ["floaty"] },
  { k: "make", v: 7, start: "blobs", wx: ["heavy"] },
  { k: "make", v: 6, start: "empty", wx: ["wind"] },
  { k: "score", v: 1500, start: "blobs", wx: ["ice"] },
  { k: "merges", v: 22, t: 1, start: "empty", wx: ["ice"] },
  { k: "makeN", v: 5, n: 3, start: "empty", wx: ["floaty", "wind"] },
  { k: "make", v: 7, start: "blobs", wx: ["heavy", "ice"] },
  { k: "clear", start: "sandwich", wx: ["wind"] },
  { k: "score", v: 2000, start: "empty", wx: ["floaty", "ice"] },
  { k: "make", v: 8, start: "empty", wx: ["wind", "heavy"] },
  // 6 rock bottom: stones only crack when a merge happens right next to them
  { k: "stones", start: "empty", st: [[160, 3, 1], [364, 3, 1]] },
  { k: "make", v: 6, start: "empty", st: [[130, 4, 1], [262, 3, 1], [394, 4, 1]] },
  { k: "stones", start: "empty", st: [[150, 4, 2], [374, 4, 2]] },
  { k: "stones", start: "empty", cup: "peg", st: [[110, 3, 2], [414, 3, 2]] },
  { k: "stones", start: "empty", shape: "square", st: [[140, 4, 1], [262, 5, 2], [384, 4, 1]] },
  { k: "score", v: 2500, start: "blobs", st: [[262, 5, 3]] },
  { k: "stones", start: "empty", wx: ["wind"], st: [[120, 4, 2], [262, 4, 2], [404, 4, 2]] },
  { k: "stones", start: "valley", st: [[190, 4, 3], [334, 4, 3]] },
  { k: "make", v: 9, start: "empty", wx: ["big"], st: [[262, 4, 2]] },
  { k: "stones", start: "empty", cup: "funnel", wx: ["heavy"], st: [[90, 4, 3], [200, 4, 3], [324, 4, 3], [434, 4, 3]] },
];

function makeDef(n) {
  const s = L[n - 1];
  const c = Math.floor((n - 1) / LV.PER), p = (n - 1) % LV.PER;
  const d = { n, chapter: c, boss: p === LV.PER - 1, kind: s.k, seed: n * 7717 + 11, limitKind: s.t ? "time" : "throws", start: s.start, cup: s.cup || null, shape: s.shape || null, wx: s.wx || [], st: s.st || null };
  if (s.k === "make") d.lv = s.v;
  else if (s.k === "makeN") { d.lv = s.v; d.count = s.n; }
  else if (s.k === "score") d.score = s.v;
  else if (s.k === "merges") d.merges = s.v;
  if (FLOORS[s.start]) { d.floor = FLOORS[s.start]; d.marks = d.floor.rows.flat().length; }
  if (d.st) d.stones = d.st.length;
  d.limit = LIMITS[n] || (d.limitKind === "time" ? 120 : 40);
  d.reward = 30 + n * 6 + (d.boss ? 100 : 0);
  return d;
}
const CACHE = [];
LV.get = (n) => (CACHE[n] ||= makeDef(n));
LV.FLOORS = FLOORS; LV.CUPS = CUPS;

LV.goalText = (d) => {
  if (d.kind === "make") return "make a " + C.NUMS[d.lv];
  if (d.kind === "makeN") return "make " + d.count + " blobs of " + C.NUMS[d.lv];
  if (d.kind === "score") return "get " + d.score.toLocaleString("en-US") + " points";
  if (d.kind === "clear") return "clear all starting blobs";
  if (d.kind === "stones") return "break every stone";
  return "do " + d.merges + " merges";
};
// short word under the goal number (hud + cards)
LV.goalWord = (d) => ({ make: "make", makeN: "make " + d.count, score: "points", merges: "merges", clear: "clear", stones: "stones" })[d.kind];
LV.limitText = (d) => d.limitKind === "time" ? "in " + Math.floor(d.limit / 60) + ":" + String(d.limit % 60).padStart(2, "0") : "in " + d.limit + " throws";
// the chips on the level card: what's special here
LV.twistText = (d) => {
  const out = [];
  if (d.floor) out.push(d.kind === "clear" ? "floor: " + d.floor.name : "starts with " + d.floor.name);
  else if (d.start === "empty") out.push("empty cup");
  else out.push("starts with blobs");
  if (d.cup) out.push("cup: " + CUPS[d.cup].name);
  if (d.shape) out.push(SHAPE_NAMES[d.shape]);
  for (const w of d.wx) out.push(WEATHER[w]);
  if (d.st) out.push(d.st.length + (d.st.length === 1 ? " stone" : " stones"));
  if (d.kind === "clear") out.push("merge every glowing blob");
  if (d.kind === "stones") out.push("merge next to stones to crack them");
  return out.join("  ·  ");
};

// set up the cup for a level
LV.setup = (world, d) => {
  LV.world = world;
  world.rng = makeRng(d.seed);
  if (d.cup) world.setObstacles(CUPS[d.cup].bars);
  if (d.shape) world.shapes = d.shape === "mix" ? (l) => MIX[l % MIX.length] : () => d.shape;
  for (const w of d.wx) {
    if (w === "floaty") world.grav = 0.5;
    else if (w === "heavy") world.grav = 1.7;
    else if (w === "wind") world.gust = 70;
    else if (w === "ice") world.fric = 0.08;
    else if (w === "big") { world.spawnLo = 1; world.spawnPlus = 1; }
  }
  // stones sit on the floor, or get dropped on top of a floor layout
  const stones = () => { for (const [x, lv, hp] of d.st) world.makeStone(x, d.floor ? 250 : C.WB - C.RAD[lv] - 4, lv, hp); };
  if (d.st && !d.floor) stones();
  if (d.floor) {
    world.placePattern(d.floor.rows);
    for (const b of world.blobs) if (!b.stone) b.mark = true;
    world.cleared = 0;
    if (d.st) { stones(); settle(world); }
  } else if (d.start === "blobs") world.fillStack();
  else if (d.st) settle(world);
  world.stones = world.blobs.filter((b) => b.stone).length;
};
function settle(world) {
  for (let i = 0; i < 240; i++) world.step(1 / 60);
  world.events.length = 0; world.hits.length = 0; world.breaks.length = 0;
}

// progress toward the goal: [have, need]
LV.progress = (d, run, score) => {
  const w = LV.world;
  if (d.kind === "make") return [run.maxL >= d.lv ? 1 : 0, 1];
  if (d.kind === "makeN") return [Math.min(d.count, run.madeAt), d.count];
  if (d.kind === "score") return [Math.min(score, d.score), d.score];
  if (d.kind === "clear") return [w ? Math.min(d.marks, w.cleared) : 0, d.marks || 1];
  if (d.kind === "stones") {
    const total = d.stones;
    const left = w ? w.blobs.filter((b) => b.stone > 0).length : total;
    return [total - left, total];
  }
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
