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
  let f = 1.3 - 0.3 * (c / last) - p * 0.008;
  if (n <= 2) f = 1.8;
  if (c >= 6 && p === 0) f *= 1.35; // first level of a new chapter: meet the new thing gently
  if (p === 9) f *= 0.92;
  if (d.dark) f *= d.dark >= 2 ? 1.25 : 1.15;
  if (d.portal) f *= 1.05;
  // geo's stats (old version): floor-clearing + clock levels were the ones they dropped stars on, the rest was 3 stars
  if (d.kind === "clear") f *= 1.1;
  if (r.lk === "time") f *= 1.1;
  if (d.mov) f *= 1.05;
  if (r.lk === "time") LIM[n] = Math.ceil((med * f + 6) / 5) * 5;
  else LIM[n] = Math.max(10, Math.ceil(med * f));
  console.log(n, r.kind, r.lk, "ease", r.ease || 0, "med", med, "->", LIM[n]);
}
fs.writeFileSync("../js/levels_tuned.js", "// throw / second limits + goal easing per level, from a bot playing each level 8 times\n// (median x a factor that gets tighter every chapter, bosses tighter still). Made by tools/limits.mjs\nexport const LIMITS = " + JSON.stringify(LIM) + ";\nexport const EASE = " + JSON.stringify(EASE) + ";\n");
