// bot plays levels [from..to] `runs` times each. If it wins fewer than 50%, the goal gets eased a step
// (up to 3) and it tries again. Writes tune_<from>_<to>.json; then `node limits.mjs` turns them into limits.
// re-tune: cd tools && node tune.mjs 10 1 300 (or split in ranges over several processes)
import { play } from "./bot.mjs";
import { LV } from "../js/levels.js";
import { EASE } from "../js/levels_tuned.js";
import fs from "fs";
const runs = +(process.argv[2] || 10);
// node tune.mjs 8 1 300  |  node tune.mjs 8 list 61,62,70 redo   (redo files win over the range files in limits.mjs)
const isList = process.argv[3] === "list";
const list = isList ? process.argv[4].split(",").map(Number) : null;
const from = isList ? list[0] : +(process.argv[3] || 1), to = isList ? list[list.length - 1] : +(process.argv[4] || LV.COUNT);
const tag = isList ? "redo_" + (process.argv[5] || from) : from + "_" + to;
const out = {};
for (const n of list || Array.from({ length: to - from + 1 }, (_, i) => from + i)) {
  let e = +(process.env.START_EASE || 0), rs, d;
  for (;;) {
    EASE[n] = e; LV.uncache(n);
    d = LV.get(n);
    rs = [];
    for (let s = 1; s <= runs; s++) rs.push(play(n, { seed: s * 977 + n * 13 }));
    const wins = rs.filter((r) => r.win).length;
    if (wins >= runs * 0.5 || e >= 3 || d.kind === "clear") break;
    e++;
  }
  const vals = rs.map((r) => r.win ? (d.limitKind === "time" ? r.t : r.throws) : Infinity).sort((a, b) => a - b);
  out[n] = { kind: d.kind, lk: d.limitKind, ease: e, vals: vals.map((v) => v === Infinity ? -1 : Math.round(v)), fails: rs.filter((r) => !r.win).map((r) => r.why) };
  console.log(n, JSON.stringify(out[n]));
  fs.writeFileSync(`./tune_${tag}.json`, JSON.stringify(out));
}
