// turns the bot results (tune_*.json) into throw / time limits + goal easing -> ../js/levels_tuned.js
// limit = bot's median x a factor that gets tighter every chapter (bosses tighter still, dark / portal / moving levels
// a bit looser because the bot sees through the dark and doesn't mind moving stuff)
import fs from "fs";
import { LV } from "../js/levels.js";
import { limitFor } from "./limitf.mjs";
const all = {};
const files = fs.readdirSync(".").filter((f) => f.startsWith("tune_")).sort((a, b) => a.includes("redo") - b.includes("redo") || a.localeCompare(b));
for (const f of files) Object.assign(all, JSON.parse(fs.readFileSync(f)));
const LIM = {}, EASE = {};
for (let n = 1; n <= LV.COUNT; n++) {
  const r = all[n];
  if (!r) continue;
  if (r.ease) EASE[n] = r.ease;
  LV.uncache(n);
  const d = LV.get(n);
  const { lim, med } = limitFor(n, d, r);
  LIM[n] = lim;
  console.log(n, r.kind, r.lk, "ease", r.ease || 0, "med", med, "->", LIM[n]);
}
fs.writeFileSync("../js/levels_tuned.js", "// throw / second limits + goal easing per level, from a bot playing each level 8 times\n// (median x how geo compares to the bot x a slack that gets tighter through every chapter and the saga). Made by tools/limits.mjs\nexport const LIMITS = " + JSON.stringify(LIM) + ";\nexport const EASE = " + JSON.stringify(EASE) + ";\n");
