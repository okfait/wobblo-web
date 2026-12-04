// re-tune level limits: cd tools && node tune.mjs 8 1 60 && node limits.mjs  (node 22+, no install needed)
import fs from "fs";
const all = {};
for (const f of fs.readdirSync(".").filter((f) => f.startsWith("tune_"))) Object.assign(all, JSON.parse(fs.readFileSync(f)));
const F = [1.9, 1.7, 1.6, 1.55, 1.5, 1.45];
const out = {};
for (let n = 1; n <= 60; n++) {
  const r = all[n], c = Math.floor((n - 1) / 10), p = (n - 1) % 10;
  const v = r.vals.map((x) => x < 0 ? 999 : x).sort((a, b) => a - b);
  const p75 = v[Math.floor(v.length * 0.75) - 1];
  let f = F[c] - p * 0.012;
  if (p === 9) f *= 0.92;
  if (r.lk === "time") out[n] = Math.ceil((p75 * f + 8) / 5) * 5;
  else out[n] = Math.max(10, Math.ceil(p75 * f));
  console.log(n, r.kind, r.lk, "p75", p75, "->", out[n]);
}
fs.writeFileSync("../js/levels_tuned.js", "// throw / second limits per level, from a bot playing each level 8 times (75th percentile x a factor\n// that gets tighter every chapter, bosses tighter still). See README\nexport const LIMITS = " + JSON.stringify(out) + ";\n");
