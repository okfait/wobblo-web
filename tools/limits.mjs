// turns the bot results (tune_*.json) into throw / time limits + goal easing -> ../js/levels_tuned.js
// limit = bot's median x a factor that gets tighter every chapter (bosses tighter still, dark / portal / moving levels
// a bit looser because the bot sees through the dark and doesn't mind moving stuff)
import fs from "fs";
import { LV } from "../js/levels.js";
const all = {};
const files = fs.readdirSync(".").filter((f) => f.startsWith("tune_")).sort((a, b) => a.includes("redo") - b.includes("redo") || a.localeCompare(b));
for (const f of files) Object.assign(all, JSON.parse(fs.readFileSync(f)));
const LIM = {}, EASE = {};
const last = LV.CHAPTERS.length - 1;
for (let n = 1; n <= LV.COUNT; n++) {
  const r = all[n];
  if (!r) continue;
  if (r.ease) EASE[n] = r.ease;
  LV.uncache(n);
  const d = LV.get(n);
  const c = Math.floor((n - 1) / 10), p = (n - 1) % 10;
  const v = r.vals.map((x) => x < 0 ? 999 : x).sort((a, b) => a - b);
  // short levels swing a lot from run to run: use the 75th percentile there instead of the median
  const p75 = v[Math.floor(v.length * 0.75) - 1];
  const med = v[Math.floor((v.length - 1) / 2)] < 15 && p75 < 999 ? p75 : v[Math.floor((v.length - 1) / 2)];
  // v4 (geo's playtest set 1): geo beats the bot on normal levels (~0.7-0.9 of the bot's throws, big builds even less),
  // is slower than it in the dark / through portals (the bot sees everything) and a bit slower on the clock.
  // limit = bot median x (how geo compares to the bot) x (slack for where the level sits in the chapter) x (later = tighter)
  const big = d.kind === "make" && d.lv >= 9;
  // bomb levels: geo about level with the bot (70: 1.05x, 140: 0.9x); gold 0.9x
  const time = r.lk === "time";
  let g = time ? 1.15 : big ? 0.76 : d.kind === "bombs" ? 1.0 : (d.kind === "gold" || d.kind === "ice") ? 0.9 : 0.84;
  // dark / portals cost geo extra (the bot sees everything). Half as much on the clock, and capped when they stack
  let x = 1;
  if (d.dark) x *= d.dark >= 2 ? 1.45 : 1.25;
  if (d.portal) x *= 1.25;
  x = Math.min(1.6, x);
  g *= time ? 1 + (x - 1) / 2 : x;
  if (d.mov) g *= 1.03;
  const slack = p === 0 ? 1.35 : p <= 3 ? 1.2 : p <= 6 ? 1.1 : p <= 8 ? 1.03 : 0.97;
  const chap = c < 6 ? 1 + 0.25 * (1 - c / 6) : 1 - 0.08 * (c - 6) / (last - 6);
  let f = g * slack * chap;
  if (n <= 2) f = 1.8;
  if (r.lk === "time") LIM[n] = Math.ceil((med * f + 6) / 5) * 5;
  else LIM[n] = Math.max(8, Math.ceil(med * f));
  console.log(n, r.kind, r.lk, "ease", r.ease || 0, "med", med, "->", LIM[n]);
}
fs.writeFileSync("../js/levels_tuned.js", "// throw / second limits + goal easing per level, from a bot playing each level 8 times\n// (median x how geo compares to the bot x a slack that gets tighter through every chapter and the saga). Made by tools/limits.mjs\nexport const LIMITS = " + JSON.stringify(LIM) + ";\nexport const EASE = " + JSON.stringify(EASE) + ";\n");
