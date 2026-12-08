// the limit formula, shared by limits.mjs (all levels) and patch_limits.mjs (just the re-tuned ones)
// limit = bot median x (how geo compares to the bot) x (slack for where the level sits in the chapter) x (later = tighter)
import { LV } from "../js/levels.js";
const last = LV.CHAPTERS.length - 1;
// v5 (geo's playtest set 2): single levels that felt off and aren't explained by their kind
// (265 mix: 29/42 = "too easy", 151: 16/21 too easy for a chapter opener, 158: failed 5x + 1 kaboom, needs room for the bombs)
export const GEO_ADJ = { 265: 0.85, 151: 0.8, 158: 1.25, 80: 0.85 };
export function limitFor(n, d, r) {
  const c = Math.floor((n - 1) / 10), p = (n - 1) % 10;
  const v = r.vals.map((x) => x < 0 ? 999 : x).sort((a, b) => a - b);
  // short levels swing a lot from run to run: use the 75th percentile there instead of the median
  const p75 = v[Math.floor(v.length * 0.75) - 1];
  const med = v[Math.floor((v.length - 1) / 2)] < 15 && p75 < 999 ? p75 : v[Math.floor((v.length - 1) / 2)];
  // v4 (geo's playtest set 1): geo beats the bot on normal levels (~0.7-0.9 of the bot's throws, big builds even less),
  // is slower than it in the dark / through portals (the bot sees everything) and a bit slower on the clock.
  const big = d.kind === "make" && d.lv >= 9;
  const time = r.lk === "time";
  // bombs: geo about level with the bot. gold 0.9 (v5: gold comes on a beat now, less luck).
  // ice 0.7 (v5: 80 boss thawed in 12 of 22 = geo ~0.5x the bot there)
  let g = time ? 1.15 : big ? 0.76 : d.kind === "bombs" ? 1.0 : d.kind === "gold" ? 0.9 : d.kind === "ice" ? 0.7 : 0.84;
  // dark / portals cost geo extra (the bot sees everything). Half as much on the clock, and capped when they stack
  let x = 1;
  if (d.dark) x *= d.dark >= 2 ? 1.45 : 1.25;
  if (d.portal) x *= 1.25;
  x = Math.min(1.6, x);
  g *= time ? 1 + (x - 1) / 2 : x;
  if (d.mov) g *= 1.03;
  g *= GEO_ADJ[n] || 1;
  const slack = p === 0 ? 1.35 : p <= 3 ? 1.2 : p <= 6 ? 1.1 : p <= 8 ? 1.03 : 0.97;
  const chap = c < 6 ? 1 + 0.25 * (1 - c / 6) : 1 - 0.08 * (c - 6) / (last - 6);
  let f = g * slack * chap;
  if (n <= 2) f = 1.8;
  const lim = time ? Math.ceil((med * f + 6) / 5) * 5 : Math.max(8, Math.ceil(med * f));
  return { lim, med };
}
