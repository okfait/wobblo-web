import { play } from "./bot.mjs";
import { LV } from "../js/levels.js";
import fs from "fs";
const runs = +(process.argv[2] || 8);
const from = +(process.argv[3] || 1), to = +(process.argv[4] || 60);
const out = {};
for (let n = from; n <= to; n++) {
  const d = LV.get(n);
  const rs = [];
  for (let s = 1; s <= runs; s++) rs.push(play(n, { seed: s * 977 + n * 13 }));
  const vals = rs.map((r) => r.win ? (d.limitKind === "time" ? r.t : r.throws) : Infinity).sort((a, b) => a - b);
  out[n] = { kind: d.kind, lk: d.limitKind, vals: vals.map((v) => v === Infinity ? -1 : Math.round(v)), fails: rs.filter((r) => !r.win).map((r) => r.why) };
  console.log(n, JSON.stringify(out[n]));
}
fs.writeFileSync(`./tune_${from}_${to}.json`, JSON.stringify(out));
