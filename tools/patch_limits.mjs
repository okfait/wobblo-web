// re-tune only some levels: reads tune_redo_*.json (from `node tune.mjs 8 list 81,82 tag`) and patches just
// those levels' LIMITS + EASE in ../js/levels_tuned.js, everything else stays as it is.
// `node patch_limits.mjs scale ice` = re-apply the formula's kind factor change to ice levels without re-running the bot
import fs from "fs";
import { LV } from "../js/levels.js";
import { LIMITS, EASE } from "../js/levels_tuned.js";
import { limitFor, GEO_ADJ } from "./limitf.mjs";
const all = {};
for (const f of fs.readdirSync(".").filter((f) => f.startsWith("tune_redo_")).sort()) Object.assign(all, JSON.parse(fs.readFileSync(f)));
for (const n in all) {
  const r = all[n];
  if (r.ease) EASE[n] = r.ease; else delete EASE[n];
  LV.uncache(+n);
  const d = LV.get(+n);
  const { lim, med } = limitFor(+n, d, r);
  console.log(n, r.kind, "ease", r.ease || 0, "med", med, LIMITS[n], "->", lim);
  LIMITS[n] = lim;
}
if (process.argv[2] === "scale") {
  // v4 -> v5 kind factors (see limitf.mjs)
  const k = { ice: 0.7 / 0.9 }[process.argv[3]];
  for (let n = 1; n <= LV.COUNT; n++) {
    const d = LV.get(n);
    if (d.kind !== process.argv[3] || all[n] || !LIMITS[n]) continue;
    const v = Math.max(8, Math.round(LIMITS[n] * k * (GEO_ADJ[n] || 1)));
    console.log(n, d.kind, LIMITS[n], "->", v);
    LIMITS[n] = v;
  }
}
const src = fs.readFileSync("../js/levels_tuned.js", "utf8").split("\n");
const head = src.filter((l) => l.startsWith("//")).join("\n");
fs.writeFileSync("../js/levels_tuned.js", head + "\nexport const LIMITS = " + JSON.stringify(LIMITS) + ";\nexport const EASE = " + JSON.stringify(EASE) + ";\n");
