// LEVELS: a saga-style road of levels (web only, not in the Roblox game).
// Each level = a goal + a limit (throws or seconds). Every level the same cup (fixed seed).
// Finish with throws/time to spare for more stars. Every chapter has its OWN thing:
//  1 basics · 2 floor puzzles · 3 weird cups · 4 blob shapes · 5 weather · 6 stones
//  7 bombs · 8 frozen blobs · 9 gold · 10 moving bars · 11 lights out · 12 portals · 13 conveyor floor
//  14+ remixes of all of it, getting meaner every chapter, up to the summit (chapter 30)
// Levels 1-60 are hand made. 61+ are built from each chapter's recipe (same every time, seeded),
// then a bot plays every level and sets the limits (tools/tune.mjs + tools/limits.mjs -> levels_tuned.js).
import { C } from "./config.js";
import { makeRng } from "./world.js";
import { LIMITS, EASE } from "./levels_tuned.js";

export const LV = {};

// feat = which twists the chapter is built on (new chapters only), plan = goal of each of its 10 levels
// (* = played against the clock). The last level of every chapter is a boss.
LV.CHAPTERS = [
  { name: "squishy start", color: "#5cf03a", desc: "learn the ropes" },
  { name: "floor puzzles", color: "#3ec5ff", desc: "clear the blobs already in the cup" },
  { name: "weird cups", color: "#c56cff", desc: "pegs, shelves and walls in the cup" },
  { name: "shape shifters", color: "#ff9a3c", desc: "square, long and triangle blobs" },
  { name: "wild weather", color: "#ff5d8f", desc: "floaty, heavy, windy and icy" },
  { name: "rock bottom", color: "#ffcf40", desc: "stones that crack when you merge next to them" },
  { name: "tick tock", color: "#ff4d5e", desc: "bombs! merge next to them before the fuse runs out", feat: ["bomb"], plan: "bombs make bombs score bombs* makeN bombs merges* bombs bombs" },
  { name: "deep freeze", color: "#8fe3ff", desc: "frozen blobs: merge next to them to thaw them", feat: ["ice"], plan: "ice make ice score ice makeN ice* ice make ice" },
  { name: "gold rush", color: "#ffd84a", desc: "golden blobs show up in the row. merge them!", feat: ["gold"], plan: "gold gold make gold score* gold makeN gold gold gold" },
  { name: "moving parts", color: "#7cff9e", desc: "bars and pegs that spin and slide", feat: ["move"], plan: "make make score makeN merges* make makeN score make make" },
  { name: "lights out", color: "#9b8cff", desc: "the cup is dark. light comes from your throws", feat: ["dark"], plan: "make make score makeN make clear merges* makeN score make" },
  { name: "warp zone", color: "#ff7af5", desc: "throw through a portal, come out the other one", feat: ["portal"], plan: "make make score make makeN merges* make score makeN make" },
  { name: "conveyor", color: "#ff9f4a", desc: "the floor moves and drags your blobs along", feat: ["belt"], plan: "make make score makeN make merges* clear score makeN make" },
  { name: "frozen fuses", color: "#6ad7ff", desc: "bombs and ice, at the same time", feat: ["bomb", "ice"], plan: "bombs ice bombs make ice bombs* makeN ice bombs bombs" },
  { name: "night shift", color: "#b08cff", desc: "moving bars in the dark", feat: ["dark", "move"], plan: "make makeN make score make merges* makeN make score make" },
  { name: "golden storm", color: "#ffc23a", desc: "gold in wind, ice and wild gravity", feat: ["gold", "wx"], plan: "gold gold make gold score gold* makeN gold gold gold" },
  { name: "landslide", color: "#d9a35a", desc: "stones, shapes and floors all at once", feat: ["stone", "shape"], plan: "stones make stones clear stones score stones makeN stones stones" },
  { name: "warp speed", color: "#ff5ce1", desc: "portals, against the clock", feat: ["portal", "time"], plan: "make* merges* make* score* makeN* make* merges* score* make* make*" },
  { name: "haunted cup", color: "#7a6cff", desc: "dark, frozen, and full of portals", feat: ["dark", "ice", "portal"], plan: "ice make ice makeN ice score ice make ice ice" },
  { name: "the factory", color: "#ffb03a", desc: "conveyor floors and moving machines", feat: ["belt", "move"], plan: "make makeN score make clear makeN merges* make score make" },
  { name: "treasure vault", color: "#ffe066", desc: "gold hidden behind stones and walls", feat: ["gold", "stone", "cup"], plan: "gold stones gold make gold score gold stones gold gold" },
  { name: "blizzard", color: "#bfefff", desc: "ice blobs, icy floor and strong wind", feat: ["ice", "wx"], plan: "ice make ice score ice makeN ice merges* ice ice" },
  { name: "demolition", color: "#ff6a3d", desc: "bombs next to stones. stay calm", feat: ["bomb", "stone"], plan: "bombs stones bombs make stones bombs* makeN stones bombs bombs" },
  { name: "party mix", color: "#ff7ad9", desc: "shapes, moving bars and gold", feat: ["shape", "move", "gold"], plan: "gold make gold makeN gold score* make gold makeN gold" },
  { name: "blackout", color: "#6d5cff", desc: "pitch black, with bombs", feat: ["dark", "bomb"], plan: "bombs make bombs makeN bombs score bombs make bombs bombs" },
  { name: "rush hour", color: "#ff3d6e", desc: "everything, and the clock is ticking", feat: ["time", "mix"], plan: "make* merges* score* makeN* make* bombs* gold* ice* score* make*" },
  { name: "the gauntlet", color: "#4dffc3", desc: "two twists every level", feat: ["mix2"], plan: "make bombs ice gold makeN score stones make bombs make" },
  { name: "nightmare", color: "#c03dff", desc: "three twists every level", feat: ["mix3"], plan: "make gold bombs makeN ice score stones bombs makeN make" },
  { name: "the abyss", color: "#3d7bff", desc: "dark, deep and full of everything", feat: ["dark", "mix2"], plan: "make bombs makeN gold ice score make bombs makeN make" },
  { name: "wobblo summit", color: "#ffffff", desc: "the final climb. good luck", feat: ["mix3", "time"], plan: "make* bombs gold* makeN ice* score* bombs make* gold make" },
];
LV.PER = 10;
LV.COUNT = LV.CHAPTERS.length * LV.PER;
LV.VERSION = 6; // bump when the level list / limits change (shows up in "copy my stats")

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
  bridge: { name: "bridge", rows: [[6, 1, 2, 1, 6], [3, 3, 3, 3]] },
  steps: { name: "steps", rows: [[5, 4, 3, 2, 1, 0]] },
  twins: { name: "twins", rows: [[2, 6, 6, 2], [4, 5, 4]] },
  crown: { name: "crown", rows: [[4, 2, 4, 2, 4], [6, 3, 6]] },
  // conveyor floors: every number only once, so the belt can't push two of the same together and merge them on their own
  lineup: { name: "lineup", rows: [[1, 4, 2, 5, 3]] },
  jumble: { name: "jumble", rows: [[5, 1, 3, 0, 4]] },
  pile: { name: "pile", rows: [[6, 2, 4, 1], [3, 5, 0]] },
  heap: { name: "heap", rows: [[5, 0, 3, 6], [2, 4, 1]] },
};
const BELT_FLOORS = ["lineup", "jumble", "steps", "pile", "heap"];
const BIG_FLOORS = ["castle", "towers", "pyramid", "fortress", "sandwich", "bridge", "twins", "crown"];
const FLOOR_KEYS = ["mountain", "checker", "castle", "towers", "walls", "pyramid", "valley", "guards", "fortress", "sandwich", "zigzag", "bridge", "steps", "twins", "crown"];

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
  teeth: { name: "teeth", bars: [[120, 540, 120, 470, 14], [262, 540, 262, 450, 14], [404, 540, 404, 470, 14]] },
  narrow: { name: "narrow cup", bars: [[60, 230, 60, 560, 30], [464, 230, 464, 560, 30]] },
  plinko: { name: "plinko", bars: [[142, 330, 142, 330, 12], [262, 330, 262, 330, 12], [382, 330, 382, 330, 12], [202, 420, 202, 420, 12], [322, 420, 322, 420, 12]] },
};
const CUP_KEYS = ["peg", "shelves", "divider", "funnel", "pins", "hump", "seesaw", "pockets", "zig", "teeth", "narrow", "plinko"];

// moving bars: obstacles that the world moves every frame. [kind, cx, cy, len, r, sp, amp, ph]
const MOVERS = {
  spinner: { name: "spinner", m: [["spin", 262, 390, 105, 13, 0.85]] },
  twins: { name: "twin spinners", m: [["spin", 150, 410, 62, 12, 1.1], ["spin", 374, 410, 62, 12, -1.1, 0, 1.2]] },
  slider: { name: "sliding peg", m: [["slide", 262, 400, 0, 34, 0.75, 150]] },
  lift: { name: "elevator", m: [["lift", 262, 400, 95, 12, 0.6, 85]] },
  wipers: { name: "wipers", m: [["slide", 262, 330, 0, 22, 0.9, 170], ["slide", 262, 450, 0, 22, 0.9, 170, Math.PI]] },
  windmill: { name: "windmill", m: [["spin", 262, 400, 120, 11, 0.55], ["spin", 262, 400, 120, 11, 0.55, 0, Math.PI / 2]] },
  sweeper: { name: "sweeper", m: [["slide", 262, 470, 60, 12, 0.5, 120, 0, 0]] },
};
const MOVER_KEYS = ["spinner", "slider", "lift", "twins", "wipers", "windmill", "sweeper"];

// portal pairs: [ax, ay, bx, by, r]
const PORTALS = {
  swap: { name: "side portals", p: [[96, 330, 428, 330, 42]] },
  drop: { name: "drop portal", p: [[262, 250, 110, 470, 42]] },
  cross: { name: "cross portals", p: [[100, 260, 424, 470, 40], [424, 260, 100, 470, 40]] },
  corners: { name: "corner portal", p: [[90, 470, 434, 250, 40]] },
  middle: { name: "middle portal", p: [[262, 300, 262, 480, 40]] },
};
const PORTAL_KEYS = ["swap", "drop", "corners", "cross", "middle"];

const SHAPE_NAMES = { square: "square blobs", pill: "long blobs", tri: "triangle blobs", mix: "every number its own shape" };
const SHAPE_KEYS = ["square", "pill", "tri", "mix"];
const MIX = ["square", null, "tri", "pill"];
const WEATHER = {
  floaty: "low gravity", heavy: "heavy gravity", wind: "gusts of wind", ice: "slippery ice", big: "bigger blobs, no 1s",
};
const WX_SETS = [["wind"], ["ice"], ["floaty"], ["heavy"], ["wind", "ice"], ["floaty", "wind"], ["heavy", "ice"], ["wind", "heavy"]];

// the 60 hand made levels. k = goal kind (make, makeN, score, merges, clear, stones), v = goal value,
// t = "time" for a timer instead of throws, start = empty | blobs | a FLOORS key,
// cup = CUPS key, shape, wx = list of weather, st = stones [[x, level, hits], ...]
const L = [
  // 1 squishy start: the basics
  { k: "make", v: 4, start: "empty" },
  { k: "make", v: 5, start: "empty" },
  { k: "score", v: 300, start: "blobs" },
  { k: "make", v: 6, start: "blobs" },
  { k: "merges", v: 15, t: 1, start: "blobs" },
  { k: "makeN", v: 4, n: 5, start: "empty" },
  { k: "clear", start: "mirror" },
  { k: "make", v: 7, start: "empty" },
  { k: "score", v: 900, start: "blobs" },
  { k: "make", v: 8, start: "blobs" },
  // 2 floor puzzles: the cup starts with a layout, merge every starting blob away
  { k: "clear", start: "stairs" },
  { k: "make", v: 7, start: "mountain" },
  { k: "clear", start: "checker" },
  { k: "clear", start: "castle" },
  { k: "score", v: 1500, start: "towers" },
  { k: "clear", start: "walls" },
  { k: "clear", start: "zigzag" },
  { k: "makeN", v: 5, n: 4, t: 1, start: "valley" },
  { k: "clear", start: "pyramid" },
  { k: "clear", start: "fortress" },
  // 3 weird cups: things in the way
  { k: "make", v: 7, start: "empty", cup: "peg" },
  { k: "make", v: 7, start: "empty", cup: "shelves" },
  { k: "score", v: 1500, start: "empty", cup: "divider" },
  { k: "make", v: 7, start: "empty", cup: "funnel" },
  { k: "merges", v: 22, t: 1, start: "empty", cup: "pins" },
  { k: "makeN", v: 6, n: 3, start: "empty", cup: "hump" },
  { k: "make", v: 8, start: "empty", cup: "seesaw" },
  { k: "makeN", v: 6, n: 3, start: "empty", cup: "pockets" },
  { k: "score", v: 2500, start: "empty", cup: "zig" },
  { k: "make", v: 9, start: "empty", cup: "pins" },
  // 4 shape shifters: blobs that aren't round
  { k: "make", v: 6, start: "empty", shape: "square" },
  { k: "make", v: 7, start: "empty", shape: "square" },
  { k: "score", v: 1200, start: "empty", shape: "pill" },
  { k: "make", v: 7, start: "empty", shape: "pill" },
  { k: "merges", v: 22, t: 1, start: "empty", shape: "tri" },
  { k: "make", v: 7, start: "empty", shape: "tri" },
  { k: "makeN", v: 6, n: 3, start: "empty", shape: "mix" },
  { k: "clear", start: "guards", shape: "square" },
  { k: "score", v: 3000, start: "empty", shape: "mix" },
  { k: "make", v: 9, start: "empty", shape: "mix" },
  // 5 wild weather
  { k: "make", v: 7, start: "empty", wx: ["floaty"] },
  { k: "make", v: 8, start: "blobs", wx: ["heavy"] },
  { k: "make", v: 7, start: "empty", wx: ["wind"] },
  { k: "score", v: 2500, start: "blobs", wx: ["ice"] },
  { k: "merges", v: 26, t: 1, start: "empty", wx: ["ice"] },
  { k: "makeN", v: 6, n: 3, start: "empty", wx: ["floaty", "wind"] },
  { k: "make", v: 8, start: "blobs", wx: ["heavy", "ice"] },
  { k: "clear", start: "sandwich", wx: ["wind"] },
  { k: "score", v: 3500, start: "empty", wx: ["floaty", "ice"] },
  { k: "make", v: 9, start: "empty", wx: ["wind", "heavy"] },
  // 6 rock bottom: stones only crack when a merge happens right next to them
  { k: "stones", start: "empty", st: [[160, 3, 2], [364, 3, 2]] },
  { k: "make", v: 7, start: "empty", st: [[130, 4, 2], [262, 3, 2], [394, 4, 2]] },
  { k: "stones", start: "empty", st: [[150, 4, 3], [374, 4, 3]] },
  { k: "stones", start: "empty", cup: "peg", st: [[110, 3, 3], [414, 3, 3]] },
  { k: "stones", start: "empty", shape: "square", st: [[140, 4, 2], [262, 5, 3], [384, 4, 2]] },
  { k: "score", v: 3500, start: "blobs", st: [[262, 5, 4]] },
  { k: "stones", start: "empty", wx: ["wind"], st: [[120, 4, 3], [262, 4, 3], [404, 4, 3]] },
  { k: "stones", start: "valley", st: [[190, 4, 4], [334, 4, 4]] },
  { k: "make", v: 9, start: "empty", wx: ["big"], st: [[262, 4, 3]] },
  { k: "stones", start: "empty", cup: "funnel", wx: ["heavy"], st: [[90, 4, 4], [200, 4, 4], [324, 4, 4], [434, 4, 4]] },
];

// ------------------------------------------------------------------ chapters 7+: built from the recipe
// x spots along the floor for stones / bombs / ice
const SPOTS = [[262], [150, 374], [110, 262, 414], [90, 200, 324, 434], [80, 175, 262, 349, 444]];
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const ALL_TWISTS = ["bomb", "ice", "gold", "move", "portal", "belt", "stone", "shape", "wx", "cup", "dark"];

function recipe(n) {
  const c = Math.floor((n - 1) / LV.PER), p = (n - 1) % LV.PER;
  const ch = LV.CHAPTERS[c];
  const rg = makeRng(n * 1013 + 7);
  const r = () => rg.next();
  const T = c + p / 10;                     // how far along the saga (6..29.9)
  const boss = p === LV.PER - 1;
  const late = p >= 5;
  let tok = ch.plan.split(" ")[p];
  const time = tok.endsWith("*");
  tok = tok.replace("*", "");
  const s = { k: tok, start: "empty", t: time ? 1 : 0 };

  // which twists this level gets: the chapter's own + (later on) some from before
  let feats = ch.feat.filter((f) => !["mix", "mix2", "mix3", "time"].includes(f));
  const want = ch.feat.includes("mix3") ? 3 : ch.feat.includes("mix2") ? 2 : ch.feat.includes("mix") ? 2 : 0;
  // the goal itself can need a twist (a "bombs" goal needs bombs ...)
  const need = { bombs: "bomb", ice: "ice", gold: "gold", stones: "stone" }[tok];
  if (need && !feats.includes(need)) feats.unshift(need);
  if (want) {
    const pool = ALL_TWISTS.filter((f) => !feats.includes(f) && !(f === "dark" && T < 25 && !ch.feat.includes("dark")));
    while (feats.length < want + (feats.length && need ? 0 : 0) && pool.length) feats.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  } else if (c >= 13 && (p === 4 || p === 7)) {
    // a pinch of an older twist mid-chapter
    const pool = ALL_TWISTS.filter((f) => !feats.includes(f) && f !== "dark");
    feats.push(pick(r, pool));
  }
  // stones + floor layouts don't mix with every goal: floors for clear, stones on floor otherwise
  const belt = feats.includes("belt");
  // later clear levels get the bigger 2-row floors
  if (tok === "clear") s.start = belt ? pick(r, BELT_FLOORS) : pick(r, T >= 12 ? BIG_FLOORS : FLOOR_KEYS);
  else if (r() < 0.3 && !feats.includes("stone") && !feats.includes("bomb") && !feats.includes("ice")) s.start = belt ? pick(r, BELT_FLOORS) : "blobs";

  // goal size grows with the chapter
  const up = (T >= 12 ? 1 : 0) + (T >= 22 ? 1 : 0);
  if (tok === "make") s.v = Math.min(10, 7 + up + (late ? 1 : 0) + (boss ? 1 : 0) - (feats.includes("dark") ? 1 : 0) - (time ? 1 : 0));
  else if (tok === "makeN") { s.v = 5 + (T >= 14 ? 1 : 0) + (late ? 1 : 0); s.n = 3 + (T >= 10 && !late ? 1 : 0) + (T >= 22 ? 1 : 0); }
  else if (tok === "score") s.v = Math.round((1600 + T * 140 + p * 140 + (boss ? 900 : 0)) * (time ? 0.7 : 1) / 100) * 100;
  else if (tok === "merges") s.v = Math.round(20 + T * 0.55 + p * 0.5);

  const st = (x) => x;
  for (const f of feats) {
    if (f === "bomb") {
      const k = Math.min(5, 1 + (p >= 3 ? 1 : 0) + (boss ? 1 : 0) + (T >= 12 ? 1 : 0) + (T >= 22 ? 1 : 0));
      const fuse = Math.max(5, Math.round(11 - T * 0.17 - p * 0.3)) + (tok === "bombs" ? 0 : 3);
      const b0 = 3 + Math.floor(r() * 2) + (T >= 15 ? 1 : 0);
      // every starting bomb is a different number: two the same next to each other used to merge on their own
      s.bombs = SPOTS[k - 1].map((x, i) => [x, b0 + [0, 2, 1, 3, 4][i], fuse + Math.floor(r() * 3)]);
      // bombs in the row (every ~10th new blob is a bomb): bosses of bomb levels, and the later half of bomb levels from chapter 13
      if (tok === "bombs" && (boss || (T >= 12 && p >= 4))) {
        s.bombRow = [Math.max(7, 13 - Math.floor(T / 6) - (boss ? 0 : 1)), Math.max(9, fuse + 1)];
        s.bombRowN = boss ? (T >= 12 ? 4 : 3) : 2;
      }
    } else if (f === "ice") {
      const k = Math.min(5, 2 + (late ? 1 : 0) + (T >= 10 ? 1 : 0) + (T >= 18 ? 1 : 0));
      const hp = 1 + (p >= 2 ? 1 : 0) + (T >= 14 ? 1 : 0) + (boss ? 1 : 0);
      s.ice = SPOTS[k - 1].map((x) => [x, 2 + Math.floor(r() * 4), hp]);
    } else if (f === "gold") {
      s.goldP = 0.2;
      if (tok === "gold") s.v = Math.round(4 + T / 4 + p * 0.5 + (boss ? 2 : 0));
    } else if (f === "stone") {
      const k = Math.min(4, 2 + (late ? 1 : 0));
      const hp = Math.min(5, 2 + Math.floor(T / 10) + (boss ? 1 : 0));
      s.st = SPOTS[k - 1].map((x) => [x, 3 + Math.floor(r() * 2), hp]);
    } else if (f === "move") s.mov = MOVER_KEYS[(c * 3 + p) % MOVER_KEYS.length];
    else if (f === "portal") s.portal = PORTAL_KEYS[(c + p) % PORTAL_KEYS.length];
    // belt speed in px/s (the cup is 480 wide): 32 = a blob takes ~15s to ride across, 60 = ~8s. calm on purpose
    else if (f === "belt") { s.belt = Math.min(60, Math.round(32 + (T - 12) * 1.2 + p * 1.5)) * (r() < 0.5 ? -1 : 1); if (late) s.beltFlip = 9 - Math.min(4, Math.floor(T / 7)); }
    else if (f === "shape") s.shape = SHAPE_KEYS[(c + p) % SHAPE_KEYS.length];
    else if (f === "wx") s.wx = WX_SETS[(c * 2 + p) % WX_SETS.length];
    else if (f === "cup") s.cup = CUP_KEYS[(c * 5 + p) % CUP_KEYS.length];
    else if (f === "dark") s.dark = T >= 20 || late ? 2 : 1;
  }
  // a bar cup + a moving bar would fight, a floor layout + stones / ice / bombs is too crowded
  if (s.cup && s.mov) delete s.cup;
  if (s.st && s.cup === "hump") s.cup = "teeth";
  if (s.start !== "empty" && s.start !== "blobs" && (s.st || s.ice || s.bombs) && tok !== "clear") s.start = "empty";
  if (tok === "clear") { delete s.st; delete s.ice; delete s.bombs; }
  // giant levels: make a 2048 / 4096 / 8192. Building one from 1s and 2s would take 300-800 throws, so they start
  // with a head start (big blobs already in the cup) and the row drops bigger blobs. No stones / ice / bombs on top
  const g = GIANT[n];
  if (g) {
    s.k = "make"; s.v = g.v; s.t = 0; s.head = g.head; s.drops = g.drops; s.start = "empty";
    delete s.st; delete s.ice; delete s.bombs; delete s.bombRow;
    if (s.cup && (g.v >= 12 || (s.cup !== "pockets" && s.cup !== "funnel"))) delete s.cup;
    if (g.v >= 12) delete s.shape; // giant triangles / long blobs jam the cup
    if (g.v >= 13) delete s.mov;   // so does a moving bar next to a 4096
  }
  return s;
}
// n -> goal level (11 = 2048, 12 = 4096, 13 = 8192), head start blobs (floor rows), drops (1 = no 1s + one size up, 2 = two)
const GIANT = {
  150: { v: 11, head: [[9]], drops: 1 }, 200: { v: 11, head: [[9]], drops: 1 }, 232: { v: 11, head: [[9]], drops: 1 },
  268: { v: 11, head: [[9]], drops: 1 }, 271: { v: 11, head: [[9]], drops: 1 }, 287: { v: 11, head: [[9]], drops: 1 },
  237: { v: 12, head: [[10, 8]], drops: 1 }, 270: { v: 12, head: [[10, 8]], drops: 1 }, 280: { v: 12, head: [[10, 8]], drops: 1 },
  290: { v: 13, head: [[12, 11]], drops: 2 }, 300: { v: 13, head: [[12, 11]], drops: 2 },
};
LV.GIANT = GIANT;

function makeDef(n) {
  const s = n <= L.length ? L[n - 1] : recipe(n);
  const c = Math.floor((n - 1) / LV.PER), p = (n - 1) % LV.PER;
  const d = {
    n, chapter: c, boss: p === LV.PER - 1, kind: s.k, seed: n * 7717 + 11, limitKind: s.t ? "time" : "throws", start: s.start,
    cup: s.cup || null, shape: s.shape || null, wx: s.wx || [], st: s.st ? s.st.map((a) => a.slice()) : null,
    bombs: s.bombs ? s.bombs.map((a) => a.slice()) : null, bombRow: s.bombRow || null, bombRowN: s.bombRowN || 3, ice: s.ice ? s.ice.map((a) => a.slice()) : null,
    head: s.head ? s.head.map((r) => r.slice()) : null, drops: s.drops || 0,
    goldP: s.goldP || 0, mov: s.mov || null, portal: s.portal || null, belt: s.belt || 0, beltFlip: s.beltFlip || 0, dark: s.dark || 0,
  };
  if (s.k === "make") d.lv = s.v;
  else if (s.k === "makeN") { d.lv = s.v; d.count = s.n; }
  else if (s.k === "score") d.score = s.v;
  else if (s.k === "merges") d.merges = s.v;
  else if (s.k === "gold") d.gold = s.v;
  // the bot couldn't do it often enough: make the goal a bit easier (set by tools/limits.mjs)
  const e = EASE[n] || 0;
  for (let i = 0; i < e; i++) {
    // giant levels keep their goal: bigger drops first, then a bigger head start
    if (d.head) { if (d.drops < 3) d.drops++; else { const r = d.head[0]; r[r.length - 1] = Math.min(d.lv - 2, r[r.length - 1] + 1); } continue; }
    if (d.kind === "make") d.lv = Math.max(4, d.lv - 1);
    else if (d.kind === "makeN") { if (d.count > 2) d.count--; else d.lv = Math.max(3, d.lv - 1); }
    else if (d.kind === "score") d.score = Math.round(d.score * 0.8 / 50) * 50;
    else if (d.kind === "merges") d.merges = Math.round(d.merges * 0.85);
    else if (d.kind === "gold") d.gold = Math.max(2, d.gold - 2);
    if (d.st) for (const a of d.st) a[2] = Math.max(1, a[2] - 1);
    if (d.ice) for (const a of d.ice) a[2] = Math.max(1, a[2] - 1);
    // bombs: longer fuses, and one bomb fewer from the row (the row bombs stay, they're what makes bomb levels tense)
    if (d.bombs) for (const a of d.bombs) a[2] += 2;
    if (d.bombRow) { d.bombRowN--; d.bombRow = [d.bombRow[0] + 1, d.bombRow[1] + 2]; if (d.bombRowN < 1) d.bombRow = null; }
  }
  // combos (js/combo.js) give x2..x5 points: on average ~1.3-1.4x more score, so score goals go up to match
  if (d.kind === "score") d.score = Math.round(d.score * LV.COMBO_SCORE / 50) * 50;
  if (FLOORS[s.start]) { d.floor = FLOORS[s.start]; d.marks = d.floor.rows.flat().length; }
  if (d.st) d.stones = d.st.length;
  if (d.kind === "bombs") d.bombsN = d.bombs.length + (d.bombRow ? d.bombRowN : 0); // bosses: the row keeps sending more
  if (d.kind === "ice") d.iceN = d.ice.length;
  d.limit = LIMITS[n] || (d.limitKind === "time" ? 120 : 40);
  // row bombs come on a beat that fits the limit: all of them show up by ~70% of your throws
  // (before, the last one could arrive after you'd run out = the goal was luck)
  if (d.bombRow) d.bombEvery = Math.max(4, Math.min(d.bombRow[0], Math.floor(d.limit * 0.7 / d.bombRowN)));
  d.reward = 30 + Math.min(n, 120) * 6 + Math.max(0, n - 120) * 2 + (d.boss ? 100 + c * 10 : 0);
  return d;
}
const CACHE = [];
LV.get = (n) => (CACHE[n] ||= makeDef(n));
LV.uncache = (n) => { CACHE[n] = undefined; };
LV.FLOORS = FLOORS; LV.CUPS = CUPS; LV.MOVERS = MOVERS; LV.PORTALS = PORTALS;
// what a chapter's map area looks like (first twist it's about)
LV.theme = (c) => {
  if (c < 6) return ["basic", "floor", "cup", "shape", "weather", "stone"][c];
  const f = LV.CHAPTERS[c].feat;
  if (c === LV.CHAPTERS.length - 1) return "summit";
  if (f.includes("dark")) return "dark";
  return { bomb: "bomb", ice: "ice", gold: "gold", move: "move", portal: "portal", belt: "belt", stone: "stone", shape: "shape", wx: "weather", mix: "mix", mix2: "mix", mix3: "mix", time: "mix" }[f[0]] || "mix";
};

LV.goalText = (d) => {
  if (d.kind === "make") return "make a " + C.NUMS[d.lv];
  if (d.kind === "makeN") return "make " + d.count + " blobs of " + C.NUMS[d.lv];
  if (d.kind === "score") return "get " + d.score.toLocaleString("en-US") + " points";
  if (d.kind === "clear") return "clear all starting blobs";
  if (d.kind === "stones") return "break every stone";
  if (d.kind === "bombs") return "defuse every bomb";
  if (d.kind === "ice") return "thaw every frozen blob";
  if (d.kind === "gold") return "merge " + d.gold + " golden blobs";
  return "do " + d.merges + " merges";
};
// short word under the goal number (hud + cards)
LV.goalWord = (d) => ({ make: "make", makeN: "make " + d.count, score: "points", merges: "merges", clear: "clear", stones: "stones", bombs: "bombs", ice: "frozen", gold: "gold" })[d.kind];
LV.limitText = (d) => d.limitKind === "time" ? "in " + Math.floor(d.limit / 60) + ":" + String(d.limit % 60).padStart(2, "0") : "in " + d.limit + " throws";
// the chips on the level card: what's special here
LV.twistText = (d) => {
  const out = [];
  if (d.head) out.push("head start: " + d.head.flat().map((l) => C.NUMS[l]).join(" + "));
  else if (d.floor) out.push(d.kind === "clear" ? "floor: " + d.floor.name : "starts with " + d.floor.name);
  else if (d.start === "empty") out.push("empty cup");
  else out.push("starts with blobs");
  if (d.cup) out.push("cup: " + CUPS[d.cup].name);
  if (d.mov) out.push(MOVERS[d.mov].name);
  if (d.portal) out.push(PORTALS[d.portal].name);
  if (d.belt) out.push(d.beltFlip ? "conveyor that flips" : "conveyor floor");
  if (d.dark) out.push(d.dark >= 2 ? "pitch black" : "lights out");
  if (d.shape) out.push(SHAPE_NAMES[d.shape]);
  for (const w of d.wx) out.push(WEATHER[w]);
  if (d.drops) out.push(d.drops >= 2 ? "huge drops, no 1s 2s or 4s" : "bigger drops, no 1s");
  if (d.st) out.push(d.st.length + (d.st.length === 1 ? " stone" : " stones"));
  if (d.ice) out.push(d.ice.length + " frozen");
  if (d.bombs) out.push(d.bombs.length + (d.bombs.length === 1 ? " bomb" : " bombs"));
  if (d.bombRow) out.push("+" + d.bombRowN + " row bombs, 1 every " + d.bombEvery + " throws");
  if (d.goldP && d.kind !== "gold") out.push("golden blobs");
  if (d.kind === "clear") out.push("merge every glowing blob");
  if (d.kind === "stones") out.push("merge next to stones to crack them");
  if (d.kind === "ice") out.push("merge next to ice to thaw it");
  if (d.bombs) out.push("merge next to bombs before they blow");
  if (d.kind === "gold") out.push("1 in ~" + LV.GOLD_EVERY + " new blobs is gold");
  return out.join("  ·  ");
};

// set up the cup for a level
LV.setup = (world, d) => {
  LV.world = world;
  world.rng = makeRng(d.seed);
  const bars = d.cup ? CUPS[d.cup].bars.slice() : [];
  if (d.mov) {
    world.movers = [];
    for (const [kind, cx, cy, len, r, sp, amp, ph] of MOVERS[d.mov].m) {
      world.movers.push({ q: bars.length, kind, cx, cy, len, sp, amp: amp || 0, ph: ph || 0 });
      bars.push([cx - len, cy, cx + len, cy, r]);
    }
  }
  if (bars.length) world.setObstacles(bars);
  if (world.movers) world.moveObst();
  if (d.portal) world.portals = PORTALS[d.portal].p.map(([ax, ay, bx, by, r]) => ({ ax, ay, bx, by, r }));
  if (d.belt) { world.belt = d.belt; world.beltFlip = d.beltFlip; }
  if (d.goldP) world.goldP = d.goldP;
  if (d.kind === "gold") { world.goldEvery = LV.GOLD_EVERY; world.goldWait = 2; }
  if (d.bombRow) { world.bombEvery = d.bombEvery; world.bombFuse = d.bombRow[1]; world.bombLeft = d.bombRowN; world.nextBomb = d.bombEvery; }
  if (d.dark) world.dark = d.dark;
  if (d.shape) world.shapes = d.shape === "mix" ? (l) => MIX[l % MIX.length] : () => d.shape;
  for (const w of d.wx) {
    if (w === "floaty") world.grav = 0.5;
    else if (w === "heavy") world.grav = 1.7;
    else if (w === "wind") world.gust = 70;
    else if (w === "ice") world.fric = 0.08;
    else if (w === "big") { world.spawnLo = 1; world.spawnPlus = 1; }
  }
  // stones / frozen blobs / bombs sit on the floor, or get dropped on top of a floor layout
  const floorY = (lv) => d.floor ? 250 : C.WB - C.RAD[lv] - 4;
  const things = () => {
    // stones sit on the floor; frozen blobs + bombs sit between them (dropped from higher up if there are stones)
    for (const [x, lv, hp] of d.st || []) world.makeStone(x, floorY(lv), lv, hp);
    const lift = d.st ? 140 : 0;
    const shift = (x, k) => (d.st ? (k ? 56 : -56) : 0) + x;
    const clampX = (x, lv) => Math.max(C.WL + C.RAD[lv] + 8, Math.min(C.WR - C.RAD[lv] - 8, x));
    (d.ice || []).forEach(([x, lv, hp], i) => world.makeIce(clampX(shift(x, i % 2), lv), floorY(lv) - lift, lv, hp));
    (d.bombs || []).forEach(([x, lv, f], i) => {
      const b = world.makeBomb(clampX(shift(x + (d.ice ? 40 : 0), (i + 1) % 2), lv), floorY(lv) - lift - (d.ice ? 150 : 0), lv, f);
      b.bombStart = true;
      b.cool = 1e9; // no merging while everything settles in
    });
  };
  const has = d.st || d.ice || d.bombs;
  if (d.drops) { world.spawnLo = d.drops >= 2 ? 3 : 1; world.spawnPlus = d.drops; }
  if (d.head) {
    world.placePattern(d.head); world.best = Math.max(world.best, 7);
    for (const b of world.blobs) if (!b.onBar) b.head = true; // glow a little in the dark (twists.js drawDark)
  }
  if (has && !d.floor) things();
  if (d.floor) {
    world.placePattern(d.floor.rows);
    for (const b of world.blobs) if (!b.stone) b.mark = true;
    world.cleared = 0;
    if (has) { things(); settle(world); }
  } else if (d.start === "blobs") { world.fillStack(); }
  else if (has) settle(world);
  world.stones = world.blobs.filter((b) => b.stone).length;
  for (const b of world.blobs) if (b.bombStart) b.cool = 0;
  world.defused = 0; world.thawed = 0; world.goldGot = 0; world.boom = null;
};
function settle(world) {
  for (let i = 0; i < 240; i++) world.step(1 / 60);
  world.events.length = 0; world.hits.length = 0; world.breaks.length = 0; world.warps.length = 0;
}

// progress toward the goal: [have, need]
LV.progress = (d, run, score) => {
  const w = LV.world;
  if (d.kind === "make") return [run.madeAt > 0 ? 1 : 0, 1];
  if (d.kind === "makeN") return [Math.min(d.count, run.madeAt), d.count];
  if (d.kind === "score") return [Math.min(score, d.score), d.score];
  if (d.kind === "clear") return [w ? Math.min(d.marks, w.cleared) : 0, d.marks || 1];
  if (d.kind === "stones") {
    const total = d.stones;
    const left = w ? w.blobs.filter((b) => b.stone > 0).length : total;
    return [total - left, total];
  }
  if (d.kind === "bombs") return [w ? Math.min(d.bombsN, w.defused) : 0, d.bombsN];
  if (d.kind === "ice") return [w ? Math.min(d.iceN, w.thawed) : 0, d.iceN];
  if (d.kind === "gold") return [w ? Math.min(d.gold, w.goldGot) : 0, d.gold];
  return [Math.min(d.merges, run.merges), d.merges];
};

// stars from what's left over: 3 = lots to spare
LV.stars = (d, left) => {
  const f = left / d.limit;
  return f >= 0.35 ? 3 : f >= 0.15 ? 2 : 1;
};

// extra throws / time when you run out (coins, price doubles)
LV.EXTRA = { throws: 5, time: 30 };
LV.COMBO_SCORE = 1.3;
LV.GOLD_EVERY = 3; // gold-goal levels: a golden row blob every 2-4 new blobs
LV.EXTRA_COST = [150, 300, 600];
