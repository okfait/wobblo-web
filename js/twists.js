// Drawing for the level twists (web only): bars/pegs in the cup, wind streaks, icy floor,
// cracked stones and the glowing "clear me" ring on floor-puzzle blobs. Drawn in game units.
import { C } from "./config.js";

const { sin, cos, PI, min, max, abs } = Math;
const WL = C.WL, WR = C.WR, WT = C.WT, WB = C.WB;
const STREAKS = [];
for (let i = 0; i < 26; i++) STREAKS.push({ x: Math.random(), y: 130 + Math.random() * 390, l: 26 + Math.random() * 40, s: 0.6 + Math.random() * 0.8 });

// under the blobs: the cup's own bars, ice tint, wind
export function drawTwistBg(g, world, cup, time) {
  if (world.fric != null) {
    g.save();
    const gr = g.createLinearGradient(0, WB - 160, 0, WB);
    gr.addColorStop(0, "rgba(120,200,255,0)");
    gr.addColorStop(1, "rgba(120,200,255,0.16)");
    g.fillStyle = gr;
    g.fillRect(WL, WB - 160, WR - WL, 160);
    g.strokeStyle = "rgba(170,225,255,0.35)";
    g.lineWidth = 2; g.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const x = WL + 60 + i * 64, y = WB - 10 - (i % 3) * 5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 22, y - 3); g.stroke();
    }
    g.restore();
  }
  if (world.gust) {
    const w = world.wind / world.gust; // -1..1
    const a = abs(w);
    if (a > 0.08) {
      g.save();
      g.beginPath(); g.rect(WL, WT, WR - WL, WB - WT); g.clip();
      g.strokeStyle = "rgba(255,255,255," + (0.16 * a).toFixed(3) + ")";
      g.lineWidth = 2.4; g.lineCap = "round";
      const span = WR - WL + 120;
      for (const s of STREAKS) {
        const x = WL - 60 + ((s.x * span + time * 260 * s.s * w) % span + span) % span;
        const y = s.y + sin(time * 2 + s.x * 9) * 6;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - s.l * w, y); g.stroke();
      }
      g.restore();
    }
  }
  if (world.obst.length) {
    const edge = cup.rim || "#1c1c24", fill = cup.plate || "#2c2c35";
    g.save();
    g.beginPath(); g.rect(WL, WT, WR - WL, WB - WT); g.clip();
    g.lineCap = "round";
    for (const o of world.obst) {
      g.beginPath(); g.moveTo(o.x1, o.y1); g.lineTo(o.x2 + (o.l2 ? 0 : 0.01), o.y2);
      g.strokeStyle = edge; g.lineWidth = 2 * o.r + 6; g.stroke();
      g.strokeStyle = fill; g.lineWidth = 2 * o.r; g.stroke();
      // little highlight on top
      g.strokeStyle = "rgba(255,255,255,0.07)"; g.lineWidth = max(2, o.r * 0.5);
      g.beginPath(); g.moveTo(o.x1, o.y1 - o.r * 0.45); g.lineTo(o.x2 + 0.01, o.y2 - o.r * 0.45); g.stroke();
    }
    g.restore();
  }
}

// a blob's ring path at a distance d (1 = skin) from its centre
function ringAt(g, b, d, off) {
  g.beginPath();
  for (let i = 0; i < b.n; i++) {
    const dx = b.x[i] - b.cx, dy = b.y[i] - b.cy, l = Math.hypot(dx, dy) || 1;
    const k = (l * d + off) / l;
    const x = b.cx + dx * k, y = b.cy + dy * k;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
}

// stones: grey rock with cracks (more cracks = fewer hits left). Returns true when drawn.
export const STONE = { col: "#77778a", fill: "#4c4c5a", edge: "#000000" };
export function drawStoneMarks(g, b) {
  const hits = b.stoneMax - b.stone;
  g.save();
  g.translate(b.cx, b.cy);
  g.rotate(b.ang || 0);
  const r = b.rr * 0.8;
  g.strokeStyle = "#22222a"; g.lineWidth = 3.2; g.lineCap = "round"; g.lineJoin = "round";
  // speckles
  g.fillStyle = "rgba(255,255,255,0.10)";
  for (const [a, d, s] of [[0.3, 0.5, 3], [2.1, 0.62, 2.4], [4.2, 0.4, 2.8], [5.3, 0.7, 2]]) { g.beginPath(); g.arc(cos(a) * r * d, sin(a) * r * d, s, 0, 2 * PI); g.fill(); }
  const CR = [[[-0.1, -0.9], [0.05, -0.35], [-0.2, 0.05], [0.1, 0.5]], [[0.9, 0.1], [0.35, 0.05], [0.15, 0.4], [-0.3, 0.8]], [[-0.85, -0.3], [-0.35, -0.1], [-0.4, 0.4]]];
  for (let k = 0; k < min(hits, CR.length); k++) {
    g.beginPath();
    CR[k].forEach(([x, y], i) => (i ? g.lineTo(x * r, y * r) : g.moveTo(x * r, y * r)));
    g.stroke();
  }
  // hits left as pips
  g.rotate(-(b.ang || 0));
  g.fillStyle = "#e6e6ee";
  const n = b.stone, w = 11;
  for (let i = 0; i < n; i++) { g.beginPath(); g.arc((i - (n - 1) / 2) * w, 0, 3.6, 0, 2 * PI); g.fill(); }
  g.restore();
}

// floor-puzzle blobs: soft pulsing white ring so you know which ones to clear
export function drawMark(g, b, time) {
  const p = 0.5 + 0.5 * sin(time * 4 + b.id);
  g.save();
  ringAt(g, b, 1, 7 + p * 2);
  g.setLineDash([7, 7]);
  g.lineDashOffset = -time * 18;
  g.lineWidth = 2.6;
  g.strokeStyle = "rgba(255,255,255," + (0.45 + 0.4 * p).toFixed(3) + ")";
  g.stroke();
  g.restore();
}

// ------------------------------------------------------------------ story mode extras (chapter 7+)
const PCOL = ["#ff7af5", "#5fd8ff"];
// portals (under the blobs): two glowing swirly rings per pair, same colour = same pair
export function drawPortals(g, world, time) {
  if (!world.portals) return;
  g.save();
  world.portals.forEach((p, k) => {
    const col = PCOL[k % PCOL.length];
    for (const [x, y, dir] of [[p.ax, p.ay, 1], [p.bx, p.by, -1]]) {
      const gr = g.createRadialGradient(x, y, 0, x, y, p.r * 1.5);
      gr.addColorStop(0, col + "55"); gr.addColorStop(0.55, col + "22"); gr.addColorStop(1, col + "00");
      g.fillStyle = gr;
      g.beginPath(); g.arc(x, y, p.r * 1.5, 0, 2 * PI); g.fill();
      g.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const a0 = time * 2.2 * dir + i * 2.094;
        g.strokeStyle = col; g.globalAlpha = 0.85 - i * 0.18; g.lineWidth = 4 - i;
        g.beginPath(); g.arc(x, y, p.r - i * 9, a0, a0 + 1.7); g.stroke();
      }
      g.globalAlpha = 1;
      g.strokeStyle = col + "aa"; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, p.r, 0, 2 * PI); g.stroke();
    }
  });
  g.restore();
}
// conveyor floor: moving chevrons along the bottom
export function drawBelt(g, world, time) {
  if (!world.belt) return;
  const dir = Math.sign(world.belt) * (world.beltDir || 1);
  const y = WB - 9;
  g.save();
  g.beginPath(); g.rect(WL + 70, y - 8, WR - WL - 140, 16); g.clip();
  g.fillStyle = "rgba(255,170,80,0.10)"; g.fillRect(WL, y - 8, WR - WL, 16);
  g.strokeStyle = "rgba(255,170,80,0.55)"; g.lineWidth = 3; g.lineCap = "round"; g.lineJoin = "round";
  const sp = Math.abs(world.belt) * 0.6, off = ((time * sp * dir) % 30 + 30) % 30;
  for (let x = WL - 30 + off; x < WR + 30; x += 30) {
    g.beginPath(); g.moveTo(x - 4 * dir, y - 5); g.lineTo(x + 4 * dir, y); g.lineTo(x - 4 * dir, y + 5); g.stroke();
  }
  g.restore();
}
// spinning bars get a hub so you can see they turn
export function drawHubs(g, world) {
  if (!world.movers) return;
  g.save();
  for (const m of world.movers) {
    if (m.kind !== "spin") continue;
    g.fillStyle = "#121217"; g.beginPath(); g.arc(m.cx, m.cy, 9, 0, 2 * PI); g.fill();
    g.fillStyle = "#7cff9e"; g.beginPath(); g.arc(m.cx, m.cy, 4, 0, 2 * PI); g.fill();
  }
  g.restore();
}

// on top of a blob: frozen shell, golden shine, bomb fuse
export function drawBlobExtra(g, b, time) {
  if (b.ice > 0) {
    g.save();
    ringAt(g, b, 1, 4);
    g.fillStyle = "rgba(185,235,255,0.52)"; g.fill();
    g.lineWidth = 3.2; g.strokeStyle = "rgba(235,252,255,0.95)"; g.stroke();
    g.translate(b.cx, b.cy);
    const r = b.rr;
    // shine
    g.strokeStyle = "rgba(255,255,255,0.8)"; g.lineWidth = 3; g.lineCap = "round";
    g.beginPath(); g.arc(0, 0, r * 0.72, -2.5, -1.7); g.stroke();
    // cracks: more hits taken = more cracks
    const hits = b.iceMax - b.ice;
    g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = 2;
    const CR = [[[0.1, -0.85], [-0.05, -0.3], [0.25, 0.1]], [[-0.8, 0.3], [-0.3, 0.2], [-0.1, 0.65]], [[0.75, 0.45], [0.35, 0.3], [0.45, -0.2]]];
    for (let k = 0; k < min(hits, CR.length); k++) {
      g.beginPath(); CR[k].forEach(([x, y], i) => (i ? g.lineTo(x * r, y * r) : g.moveTo(x * r, y * r))); g.stroke();
    }
    // hits left
    g.fillStyle = "#ffffff";
    const n = b.ice, w = 11;
    for (let i = 0; i < n; i++) { g.beginPath(); g.arc((i - (n - 1) / 2) * w, r * 0.55, 3.4, 0, 2 * PI); g.fill(); }
    g.restore();
  }
  if (b.gold) {
    g.save();
    const p = 0.5 + 0.5 * sin(time * 5 + b.id);
    ringAt(g, b, 1, 5 + p * 2);
    g.lineWidth = 4.5; g.strokeStyle = "rgba(255,215,64," + (0.65 + 0.35 * p).toFixed(3) + ")"; g.stroke();
    // two sparkles going round
    for (let k = 0; k < 2; k++) {
      const a = time * 1.8 + k * PI + b.id;
      const rr = b.rr + 8;
      const x = b.cx + cos(a) * rr, y = b.cy + sin(a) * rr, s = 5 + 2 * sin(time * 9 + k);
      g.fillStyle = "#fff6c0";
      g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.3, y - s * 0.3); g.lineTo(x + s, y); g.lineTo(x + s * 0.3, y + s * 0.3);
      g.lineTo(x, y + s); g.lineTo(x - s * 0.3, y + s * 0.3); g.lineTo(x - s, y); g.lineTo(x - s * 0.3, y - s * 0.3); g.closePath(); g.fill();
    }
    g.restore();
  }
  if (b.bomb > 0) drawBomb(g, b, time);
}

// a real cartoon bomb: iron body (drawn in render.js), metal cap on top, a rope fuse that burns
// shorter every throw, a fizzing spark at its end and the throws-left count by the spark
function drawBomb(g, b, time) {
  const low = b.bomb <= 3;
  const frac = Math.max(0, Math.min(1, b.bomb / (b.bombMax || b.bomb)));
  const r = b.rr;
  g.save();
  // danger: red glow round the skin, faster + stronger when nearly out
  if (low) {
    const p = 0.5 + 0.5 * sin(time * 12);
    ringAt(g, b, 1, 5);
    g.lineWidth = 3 + p * 3; g.strokeStyle = "rgba(255,60,80," + (0.45 + 0.5 * p).toFixed(3) + ")"; g.stroke();
  }
  // where the cap sits: the skin point up and a bit to the right (stays upright while the blob rolls)
  const A0 = -PI / 2 + 0.42;
  let best = 0, bd = 9;
  for (let i = 0; i < b.n; i++) {
    const a = Math.atan2(b.y[i] - b.cy, b.x[i] - b.cx);
    let d = abs(a - A0); if (d > PI) d = 2 * PI - d;
    if (d < bd) { bd = d; best = i; }
  }
  const ux = cos(A0), uy = sin(A0), px = b.cx + (b.x[best] - b.cx) * 0.93, py = b.cy + (b.y[best] - b.cy) * 0.93;
  const cw = Math.max(15, Math.min(28, r * 0.5)), ch = Math.max(9, Math.min(15, r * 0.27));
  // cap (metal collar)
  g.save();
  g.translate(px + ux * ch * 0.35, py + uy * ch * 0.35);
  g.rotate(A0 + PI / 2);
  const cg = g.createLinearGradient(-cw / 2, 0, cw / 2, 0);
  cg.addColorStop(0, "#5b5f70"); cg.addColorStop(0.35, "#c9ccd8"); cg.addColorStop(1, "#3c3f4c");
  g.beginPath(); g.roundRect(-cw / 2, -ch / 2, cw, ch, 3.5);
  g.lineWidth = 4.5; g.strokeStyle = "#000000"; g.stroke();
  g.fillStyle = cg; g.fill();
  g.restore();
  // fuse rope: curls out of the cap, shorter every throw
  const sx = px + ux * ch * 0.85, sy = py + uy * ch * 0.85;
  const L = (10 + (24 + r * 0.25) * frac);
  const nx = -uy, ny = ux; // sideways
  const pts = [];
  const SEG = 12;
  for (let k = 0; k <= SEG; k++) {
    const t = k / SEG;
    const curl = sin(t * PI * 1.15) * L * 0.32;
    pts.push([sx + ux * t * L + nx * curl, sy + uy * t * L + ny * curl]);
  }
  const rope = () => { g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); };
  g.lineCap = "round"; g.lineJoin = "round";
  rope(); g.lineWidth = 7; g.strokeStyle = "#000000"; g.stroke();
  rope(); g.lineWidth = 3.6; g.strokeStyle = "#d9b27a"; g.stroke();
  // little twists on the rope
  g.strokeStyle = "#8a6a3e"; g.lineWidth = 1.4;
  for (let k = 1; k < SEG; k += 2) {
    const [x, y] = pts[k];
    g.beginPath(); g.moveTo(x - nx * 1.6 - ux * 1.2, y - ny * 1.6 - uy * 1.2); g.lineTo(x + nx * 1.6 + ux * 1.2, y + ny * 1.6 + uy * 1.2); g.stroke();
  }
  // spark: glow, flickering rays, hot white core
  const [ex, ey] = pts[SEG];
  const fl = 0.5 + 0.5 * sin(time * (low ? 31 : 19)) * sin(time * 7.3 + b.id);
  const R0 = (low ? 15 : 11) + fl * 4;
  const gl = g.createRadialGradient(ex, ey, 0, ex, ey, R0 * 1.6);
  gl.addColorStop(0, low ? "rgba(255,120,90,0.85)" : "rgba(255,200,90,0.8)");
  gl.addColorStop(1, "rgba(255,120,40,0)");
  g.fillStyle = gl; g.beginPath(); g.arc(ex, ey, R0 * 1.6, 0, 2 * PI); g.fill();
  g.strokeStyle = low ? "#ff8a6a" : "#ffd84a"; g.lineWidth = 2;
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * 2 * PI + time * 3 + (k % 2) * 0.3;
    const l = R0 * (0.55 + 0.45 * abs(sin(time * 17 + k * 2.1)));
    g.beginPath(); g.moveTo(ex + cos(a) * 3, ey + sin(a) * 3); g.lineTo(ex + cos(a) * l, ey + sin(a) * l); g.stroke();
  }
  g.fillStyle = "#ffffff"; g.beginPath(); g.arc(ex, ey, 3.4 + fl * 1.2, 0, 2 * PI); g.fill();
  // throws left: next to the spark
  const tx = ex + 15, ty = ey - 4;
  g.font = "900 17px " + '"Montserrat", system-ui, sans-serif';
  g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 5; g.strokeStyle = "#000000"; g.strokeText(String(b.bomb), tx, ty + 1);
  g.fillStyle = low ? "#ff6b7d" : "#ffffff";
  g.fillText(String(b.bomb), tx, ty + 1);
  g.restore();
}

// lights out: the cup is dark, only lit by the row, flying blobs, merges, gold + bombs (+ a few fireflies)
let darkCv = null;
const FLIES = [0, 1, 2].map((i) => ({ ph: i * 2.1, sp: 0.21 + i * 0.07 }));
// the inside of the cup: square top, rounded bottom corners (same as render.js trayPath(WL, WT, .., CORNER_R, 0))
export function cupInside(g, top = WT) {
  const r = C.CORNER_R;
  g.beginPath();
  g.moveTo(WL, top); g.lineTo(WR, top);
  g.lineTo(WR, WB - r); g.arcTo(WR, WB, WR - r, WB, r);
  g.lineTo(WL + r, WB); g.arcTo(WL, WB, WL, WB - r, r);
  g.closePath();
}
export function drawDark(g, world, R, time) {
  const W = g.canvas.width, H = g.canvas.height;
  if (!darkCv) darkCv = document.createElement("canvas");
  if (darkCv.width !== W || darkCv.height !== H) { darkCv.width = W; darkCv.height = H; }
  const d = darkCv.getContext("2d");
  d.setTransform(1, 0, 0, 1, 0, 0);
  d.clearRect(0, 0, W, H);
  d.setTransform(g.getTransform());
  const deep = world.dark >= 2;
  d.fillStyle = deep ? "rgba(3,2,10,0.975)" : "rgba(4,3,14,0.9)";
  // the cup's own inside shape (rounded bottom corners), so the dark never pokes out past the rim
  cupInside(d); d.fill();
  d.globalCompositeOperation = "destination-out";
  // the row up top is always lit
  const lg = d.createLinearGradient(0, WT, 0, 215);
  lg.addColorStop(0, "rgba(0,0,0,1)"); lg.addColorStop(0.62, "rgba(0,0,0,1)"); lg.addColorStop(1, "rgba(0,0,0,0)");
  d.fillStyle = lg; d.fillRect(WL, WT, WR - WL, 215 - WT);
  const k = deep ? 0.8 : 1;
  const hole = (x, y, r, a = 1) => {
    const gr = d.createRadialGradient(x, y, r * 0.2, x, y, r);
    gr.addColorStop(0, "rgba(0,0,0," + a + ")"); gr.addColorStop(1, "rgba(0,0,0,0)");
    d.fillStyle = gr; d.beginPath(); d.arc(x, y, r, 0, 2 * PI); d.fill();
  };
  for (const b of world.blobs) {
    if (b.onBar) continue;
    if (b.fresh > 0) hole(b.cx, b.cy, (90 + b.rr * 1.3) * k, min(1, b.fresh / 0.8));
    else if (b.gold) hole(b.cx, b.cy, b.rr + 34, 0.7);
    else if (b.bomb > 0) hole(b.cx, b.cy, b.rr + 26, 0.6);
    else if (b.head) hole(b.cx, b.cy, b.rr + 30, deep ? 0.55 : 0.7);
  }
  for (const l of R.lights) hole(l.x, l.y, l.r * k * (0.6 + 0.4 * min(1, l.t / l.life * 3)), min(1, l.t / l.life * 1.6));
  if (!deep) for (const f of FLIES) {
    const x = (WL + WR) / 2 + sin(time * f.sp + f.ph) * 190, y = 360 + sin(time * f.sp * 1.7 + f.ph * 2) * 140;
    hole(x, y, 58, 0.75);
  }
  d.globalCompositeOperation = "source-over";
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(darkCv, 0, 0);
  g.restore();
  // warm glow where the light is (adds colour, not just holes)
  g.save();
  g.globalCompositeOperation = "lighter";
  for (const l of R.lights) {
    const a = 0.22 * min(1, l.t / l.life * 1.6);
    const gr = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r * 0.8);
    gr.addColorStop(0, l.col + Math.round(a * 255).toString(16).padStart(2, "0")); gr.addColorStop(1, l.col + "00");
    g.fillStyle = gr; g.beginPath(); g.arc(l.x, l.y, l.r * 0.8, 0, 2 * PI); g.fill();
  }
  if (!deep) for (const f of FLIES) {
    const x = (WL + WR) / 2 + sin(time * f.sp + f.ph) * 190, y = 360 + sin(time * f.sp * 1.7 + f.ph * 2) * 140;
    const gr = g.createRadialGradient(x, y, 0, x, y, 14);
    gr.addColorStop(0, "rgba(220,255,170,0.9)"); gr.addColorStop(1, "rgba(220,255,170,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, 14, 0, 2 * PI); g.fill();
  }
  g.restore();
}
