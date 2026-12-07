// THROW TRAILS (shop, looks only): what a blob leaves behind while it flies after a throw.
// Ribbon styles draw a tapered line through the last positions; particle styles drop little things into the
// renderer's own particle list (same system as the merge effects). Drawn in cup space, under the blobs.
import { C } from "./config.js";

const { min, max, sin, cos, random, PI, hypot } = Math;
const KEEP = 0.32;       // how long a ribbon point stays (s)
const RAINBOW = ["#ff5d8f", "#ff9a3c", "#ffd23f", "#2ef0a0", "#3ec5ff", "#9b6bff"];

// one trail per flying blob: { pts: [{x, y, a}], drop: time to next particle, last: [x, y] }
export function stepTrails(R, world, dt) {
  const st = R.trailStyle;
  if (!st || st === "none" || R.fxOff) { R.trails = null; return; }
  const T = (R.trails ||= new Map());
  const live = new Set();
  for (const b of world.blobs) {
    let tr = T.get(b.id);
    if (b.air && !b.onBar) {
      if (!tr) { tr = { pts: [], drop: 0, col: R.palette[min(b.level, C.MAXL)] || "#ffffff", r: b.rr || C.RAD[b.level] || 20 }; T.set(b.id, tr); }
      const p = tr.pts[tr.pts.length - 1];
      if (!p || hypot(b.cx - p.x, b.cy - p.y) > 3) tr.pts.push({ x: b.cx, y: b.cy, a: 0 });
      tr.on = true;
      tr.drop -= dt;
      if (tr.drop <= 0 && p) { dropParticle(R, st, b, tr, p); tr.drop = st === "comet" ? 0.02 : st === "dust" ? 0.03 : 0.06; }
    } else if (tr) tr.on = false;
    if (tr) live.add(b.id);
  }
  for (const [id, tr] of T) {
    for (const p of tr.pts) p.a += dt;
    while (tr.pts.length && tr.pts[0].a > KEEP) tr.pts.shift();
    if (!tr.pts.length && (!tr.on || !live.has(id))) T.delete(id);
  }
}

function dropParticle(R, st, b, tr, p) {
  const r = tr.r, dx = b.cx - p.x, dy = b.cy - p.y, d = hypot(dx, dy) || 1;
  const bx = b.cx - dx / d * r * 0.6, by = b.cy - dy / d * r * 0.6; // just behind the blob
  const j = () => (random() - 0.5) * r * 0.9;
  if (st === "dust") R.addP({ x: bx + j(), y: by + j(), vx: (random() - 0.5) * 30, vy: 20 + random() * 30, s: 3 + random() * 3.5, col: random() < 0.5 ? "#ffffff" : "#fff3a8", decay: 2.2 });
  else if (st === "bubbles") R.addP({ x: bx + j(), y: by + j(), vx: (random() - 0.5) * 20, vy: -30 - random() * 25, s: 0, s0: 5 + random() * 6, grow: 0.6, ring: true, st: 1.6, col: "rgba(190,240,255,0.95)", decay: 1.6 });
  else if (st === "stars") R.addP({ type: "text", txt: "★", x: bx + j(), y: by + j(), vx: (random() - 0.5) * 40, vy: 10 + random() * 30, s: 9 + random() * 7, col: random() < 0.5 ? "#ffd23f" : "#ffffff", spin: (random() - 0.5) * 300, decay: 1.7 });
  else if (st === "hearts") R.addP({ type: "text", txt: "♥", x: bx + j(), y: by + j(), vx: (random() - 0.5) * 30, vy: -20 - random() * 30, s: 10 + random() * 6, col: random() < 0.5 ? "#ff5d8f" : "#ff9ad5", spin: (random() - 0.5) * 120, decay: 1.6 });
  else if (st === "comet") R.addP({ x: bx + j() * 0.6, y: by + j() * 0.6, vx: (random() - 0.5) * 50 - dx / d * 40, vy: (random() - 0.5) * 50 - dy / d * 40 - 20, s: 2.5 + random() * 3.5, col: random() < 0.4 ? "#fff06a" : random() < 0.6 ? "#ff9a3c" : "#ff5a1f", decay: 2.8 });
  else if (st === "goo") R.addP({ x: bx + j() * 0.5, y: by + j() * 0.5, vx: (random() - 0.5) * 20, vy: 30 + random() * 40, g: 500, s: 4 + random() * 5, col: tr.col, decay: 1.4 });
}

// ribbons: streak (blob colour), rainbow, comet (fire), goo (thick drippy blob-coloured line)
export function drawTrails(R, g) {
  const T = R.trails, st = R.trailStyle;
  if (!T || !T.size) return;
  g.save();
  g.lineCap = "round"; g.lineJoin = "round";
  for (const tr of T.values()) {
    const P = tr.pts, n = P.length;
    if (n < 2) continue;
    const w0 = tr.r * (st === "goo" ? 1.1 : st === "comet" ? 1.25 : st === "rainbow" ? 0.95 : 0.8);
    if (st === "rainbow") {
      // six thin stripes side by side, following the path
      for (let k = 0; k < RAINBOW.length; k++) {
        const off = (k - 2.5) / 6 * w0;
        g.strokeStyle = RAINBOW[k];
        for (let i = 1; i < n; i++) {
          const a = P[i - 1], b = P[i];
          const dx = b.x - a.x, dy = b.y - a.y, d = hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
          const life = 1 - b.a / KEEP, f = i / n;
          g.globalAlpha = max(0, life) * 0.85;
          g.lineWidth = w0 / 6 * (0.4 + 0.8 * f) + 0.6;
          g.beginPath(); g.moveTo(a.x + nx * off * f, a.y + ny * off * f); g.lineTo(b.x + nx * off * f, b.y + ny * off * f); g.stroke();
        }
      }
      continue;
    }
    if (st === "streak" || st === "comet" || st === "goo") {
      for (let i = 1; i < n; i++) {
        const a = P[i - 1], b = P[i];
        const life = max(0, 1 - b.a / KEEP), f = i / n;
        g.globalAlpha = life * (st === "goo" ? 0.9 : 0.55);
        g.lineWidth = w0 * (0.15 + 0.85 * f) * (st === "goo" ? 0.6 + 0.4 * life : 1);
        g.strokeStyle = st === "comet" ? (f > 0.7 ? "#fff06a" : f > 0.4 ? "#ff9a3c" : "#ff5a1f") : tr.col;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      if (st === "comet") {
        // hot glow right behind the blob
        const b = P[n - 1], gr = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, w0 * 1.3);
        gr.addColorStop(0, "rgba(255,220,120,0.55)"); gr.addColorStop(1, "rgba(255,90,31,0)");
        g.globalAlpha = 1; g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, w0 * 1.3, 0, 2 * PI); g.fill();
      }
    }
  }
  g.restore();
}

// shop preview: a blob flies in a loop across the little canvas, leaving its trail
export function trailPreview(canvas, look, style, Renderer, drawPreview) {
  const rr = new Renderer(canvas);
  rr.palette = (look.colors && look.colors.palette) || C.COLORS;
  rr.skin = look.skin || {};
  rr.trailStyle = style;
  const blobCv = document.createElement("canvas");
  blobCv.width = 64; blobCv.height = 56;
  try { drawPreview(blobCv, look, 3, 1.15, 0); } catch (e) { /* decoration */ }
  const W = canvas.width, H = canvas.height;
  const k = 1.6, ww = W / k, wh = H / k, RR = 15; // preview world: ~115 x 68 units
  const fake = { blobs: [{ id: 1, level: 3, air: 1, onBar: false, cx: 0, cy: 0, rr: RR }] };
  let t = Math.random() * 2, last = performance.now();
  const loop = (now) => {
    if (!canvas.isConnected) return;
    const dt = min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    const g = rr.g;
    // a throw arc from left to right, then a short pause off screen
    const u = (t % 1.45) / 1.2;
    const b = fake.blobs[0];
    const flying = u <= 1;
    b.air = flying ? 1 : null;
    b.cx = -RR + u * (ww + 2 * RR);
    b.cy = wh * 0.86 - wh * 0.72 * 4 * u * (1 - u);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#0e0e0e"; g.fillRect(0, 0, W, H);
    g.setTransform(k, 0, 0, k, 0, 0);
    stepTrails(rr, fake, dt);
    rr.stepFx(dt);
    drawTrails(rr, g);
    rr.drawFx();
    if (flying) { g.save(); g.translate(b.cx, b.cy); g.rotate(u * 4); g.drawImage(blobCv, -RR * 1.15, -RR, RR * 2.3, RR * 2); g.restore(); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
