// headless bot: plays Wobblo levels with the real World physics
import { C } from "../js/config.js";
import { World, makeRng } from "../js/world.js";
import { LV } from "../js/levels.js";
import { newCombo, comboHit } from "../js/combo.js";

const WL = C.WL, WR = C.WR, BAR_Y = C.BAR_Y;
const segHitsCircle = (x1, y1, x2, y2, cx, cy, r) => {
  const ex = x2 - x1, ey = y2 - y1, l2 = ex * ex + ey * ey || 1;
  let u = ((cx - x1) * ex + (cy - y1) * ey) / l2; u = Math.max(0, Math.min(1, u));
  const dx = x1 + ex * u - cx, dy = y1 + ey * u - cy;
  return dx * dx + dy * dy < r * r;
};
const segSeg = (o, x1, y1, x2, y2, pad) => {
  // sample along the throw line
  for (let k = 0; k <= 20; k++) {
    const x = x1 + (x2 - x1) * k / 20, y = y1 + (y2 - y1) * k / 20;
    const ex = o.x2 - o.x1, ey = o.y2 - o.y1;
    let u = o.l2 > 0 ? ((x - o.x1) * ex + (y - o.y1) * ey) / o.l2 : 0; u = Math.max(0, Math.min(1, u));
    const dx = x - (o.x1 + ex * u), dy = y - (o.y1 + ey * u);
    if (dx * dx + dy * dy < (o.r + pad) ** 2) return true;
  }
  return false;
};

function choose(w, d, rnd) {
  const row = w.blobs.filter((b) => b.onBar && Math.abs(b.cy - BAR_Y) < 50 && b.age > 0.3 && !b.morphT);
  if (!row.length) return null;
  const loose = w.blobs.filter((b) => !b.onBar && (b.fresh <= 0 || b.landed));
  const stones = w.blobs.filter((b) => b.stone > 0);
  let best = null;
  for (const r of row) {
    const sx = r.cx, sy = BAR_Y + 20;
    const rad = (r.rr || 20) * 0.8;
    for (const t of loose) {
      if (t.stone || t.ice) continue;
      const tx = t.cx, ty = t.miny + 6;
      let sc;
      if (t.level === r.level) sc = 100 + 12 * t.level;
      else if (t.level === r.level + 1) sc = 30 + 4 * t.level;
      else continue;
      if (t.mark) sc += 70;
      if (t.bomb > 0) sc += 140 + (12 - t.bomb) * 25;
      if (t.gold || r.gold) sc += 70;
      if (r.bomb > 0) sc += 60;
      const bombNear = w.blobs.find((s) => s.bomb > 0 && !s.onBar && s !== t && Math.hypot(s.cx - t.cx, s.cy - t.cy) < s.rr + t.rr + 40);
      if (bombNear) sc += 120 + (12 - bombNear.bomb) * 25;
      if (w.blobs.some((s) => s.ice > 0 && Math.hypot(s.cx - t.cx, s.cy - t.cy) < s.rr + t.rr + 40)) sc += d.kind === "ice" ? 70 : 25;
      if (d.kind === "stones" && stones.some((s) => Math.hypot(s.cx - t.cx, s.cy - t.cy) < s.rr + t.rr + 40)) sc += 60;
      // blocked by others on the way?
      let block = 0;
      for (const o of loose) if (o !== t && segHitsCircle(sx, sy, tx, ty, o.cx, o.cy, (o.maxx - o.minx) / 2 * 0.85 + rad * 0.5)) block++;
      for (const s of stones) if (segHitsCircle(sx, sy, tx, ty, s.cx, s.cy, (s.maxx - s.minx) / 2 * 0.85)) block++;
      for (const o of w.obst) if (segSeg(o, sx, sy, tx, ty, rad * 0.6)) block++;
      sc -= block * 90;
      sc -= Math.abs(r.cx - (WL + WR) / 2) * 0.02;
      if (!best || sc > best.sc) best = { sc, r, tx, ty };
    }
    // row blobs merging with each other on the row are automatic; fallback: drop it somewhere sensible
    for (let k = 0; k < 9; k++) {
      const tx = WL + 40 + k * (WR - WL - 80) / 8;
      // lowest free spot in this column (roughly)
      let top = C.WB;
      let nearSame = 0;
      for (const o of loose) {
        if (Math.abs(o.cx - tx) < (o.maxx - o.minx) / 2 + 10) top = Math.min(top, o.miny);
        if (Math.abs(o.cx - tx) < 90 && Math.abs(o.level - r.level) <= 1) nearSame++;
      }
      let sc = (top - 300) * 0.05 + nearSame * 6 - 20;
      // bombs about to go: pile blobs right next to them so the next match merges there
      for (const s of loose) if (s.bomb > 0 && s.bomb <= 7 && Math.abs(s.cx - tx) < 70) sc += 60 + (8 - s.bomb) * 12;
      for (const o of w.obst) if (segSeg(o, sx, sy, tx, top - 20, rad * 0.6)) sc -= 40;
      if (!best || sc > best.sc) best = { sc, r, tx, ty: top - 20 };
    }
  }
  return best;
}

export function play(n, opt = {}) {
  const d = LV.get(n);
  const seedR = makeRng(opt.seed || 1);
  const realRandom = Math.random;
  Math.random = seedR.next;
  const w = new World();
  LV.setup(w, d);
  const run = { merges: 0, maxL: 0, madeAt: 0 };
  let score = 0, t = 0, throws = 0, next = 0.6;
  const combo = newCombo();
  const pace = opt.pace || (d.limitKind === "time" ? 1.15 : 1.6), maxT = opt.maxThrows || 200, cap = opt.cap || 600;
  let res = null;
  while (!res) {
    w.update(1 / 60);
    t += 1 / 60;
    for (const ev of w.events) {
      score += (ev.max ? C.NUMS[C.MAXL] * 2 : C.NUMS[ev.level]) * comboHit(combo, w.time);
      if (!ev.max) { run.merges++; run.maxL = Math.max(run.maxL, ev.level); if (d.lv != null && (opt.oldCount ? ev.level >= d.lv : ev.level === d.lv)) run.madeAt++; }
    }
    w.events.length = 0; w.hits.length = 0; w.breaks.length = 0; w.pops.length = 0; w.warps.length = 0;
    const [h, need] = LV.progress(d, run, score);
    if (h >= need) res = { win: true, throws, t };
    else if (w.over) res = { win: false, why: "full", throws, t, h, need };
    else if (w.boom) res = { win: false, why: "boom", throws, t, h, need };
    else if (t > cap || (throws >= maxT && t > next + 4)) res = { win: false, why: "limit", throws, t, h, need };
    else if (t >= next && throws < maxT) {
      const c = choose(w, d, seedR);
      if (c) {
        const ang = Math.atan2(c.ty - c.r.cy, c.tx - c.r.cx) + (seedR.next() - 0.5) * (opt.noise ?? 0.06);
        w.throw(c.r, Math.cos(ang), Math.sin(ang), 560 + seedR.next() * 120);
        throws++;
        next = t + pace;
      } else next = t + 0.2;
    }
  }
  Math.random = realRandom;
  res.maxL = run.maxL; res.score = score;
  return res;
}

if (process.argv[1].endsWith("bot.mjs")) {
  const levels = process.argv[2] ? process.argv[2].split(",").map(Number) : [1];
  const runs = +(process.argv[3] || 4);
  for (const n of levels) {
    const t0 = Date.now();
    const out = [];
    for (let s = 1; s <= runs; s++) out.push(play(n, { seed: s * 101 + n }));
    const d = LV.get(n);
    console.log(n, d.kind, d.limitKind, out.map((r) => (r.win ? "W" : "L" + r.why[0]) + (d.limitKind === "time" ? Math.round(r.t) : r.throws)).join(" "), ((Date.now() - t0) / 1000).toFixed(1) + "s");
  }
}
