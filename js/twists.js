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
