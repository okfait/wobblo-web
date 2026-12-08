// Draws the Wobblo world on a canvas (ported from the Roblox Renderer: same cup, same blob look,
// skins, merge effects + the glass shockwave). Everything is drawn in game units.
import { C } from "./config.js";
import { drawTwistBg, drawStoneMarks, drawMark, STONE, drawPortals, drawBelt, drawHubs, drawBlobExtra, drawDark, cupInside } from "./twists.js";
import { stepTrails, drawTrails } from "./trails.js";

const CW = C.CW, CH = C.CH, BEAD = C.BEAD;
const WL = C.WL, WR = C.WR, WT = C.WT, WB = C.WB;
const { sqrt, atan2, min, max, abs, floor, cos, sin, PI, random } = Math;
const BUMP_COL = "#5e5e70";
const GOLD = "#ffcf40", GOLD_EDGE = "#c98500";
const RAINBOW = ["#ff5d8f", "#ffd23f", "#3ec5ff", "#2ef0a0", "#9b6bff", "#ff9a3c", "#ff3b4e"];
export const FONT = "'Montserrat', 'Arial Rounded MT Bold', system-ui, sans-serif";

// ---------------- colour helpers
const rgbCache = new Map();
export function hexRgb(h) {
  let v = rgbCache.get(h);
  if (!v) {
    const n = parseInt(h.slice(1), 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(h, v);
  }
  return v;
}
export function lerpHex(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return "rgb(" + floor(A[0] + (B[0] - A[0]) * t) + "," + floor(A[1] + (B[1] - A[1]) * t) + "," + floor(A[2] + (B[2] - A[2]) * t) + ")";
}
function lerpRgbStr(a, b, t) { return lerpHex(a, b, t); }
function toHex(c) {
  if (c[0] === "#") return c;
  const m = c.match(/\d+/g).map(Number);
  return "#" + m.slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join("");
}

const SPOTS = [[0.05, 0.68, 0.26], [0.3, 0.7, 0.2], [0.55, 0.7, 0.18], [0.8, 0.66, 0.15]];
const STARS = [[0.0, 0.5, 0.09], [0.17, 0.7, 0.07], [0.33, 0.35, 0.08], [0.5, 0.65, 0.1], [0.68, 0.45, 0.07], [0.85, 0.72, 0.08], [0.92, 0.15, 0.07]];
const FACETS = [0.1, 0.43, 0.76];

// glass shockwave sizes per level: R, dur, amp, wid, fk
const WAVES = [];
for (let L = 1; L <= C.MAXL; L++) WAVES[L] = [C.RAD[L] * (1.6 + 0.33 * L), 0.2 + 0.0065 * L * L, 3 + 1.5 * L, 12 + 4 * L, 0.7 + 0.06 * L];

// round rect with different corner sizes (soft tray)
function trayPath(g, x, y, w, h, rB, rT) {
  g.beginPath();
  g.moveTo(x + rT, y);
  g.lineTo(x + w - rT, y);
  g.arcTo(x + w, y, x + w, y + rT, rT);
  g.lineTo(x + w, y + h - rB);
  g.arcTo(x + w, y + h, x + w - rB, y + h, rB);
  g.lineTo(x + rB, y + h);
  g.arcTo(x, y + h, x, y + h - rB, rB);
  g.lineTo(x, y + rT);
  g.arcTo(x, y, x + rT, y, rT);
  g.closePath();
}
function pill(g, x, y, w, h) {
  const r = min(w, h) / 2;
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// side pad: a plain circle whose centre sits on (or behind, when pushed in) the wall.
// the cup clips it, so you see a clean round half-circle poking out
// ease out with overshoot (0..1 -> 0..1, peaks a bit above 1)
// bomb body: dark iron with a soft top-left sheen (whitens for a moment when its fuse ticks)
function bombFill(g, cx, cy, r, flash) {
  const gr = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.05, cx, cy, max(1, r));
  gr.addColorStop(0, lerpHex("#5a5d6e", "#ffffff", flash * 0.6));
  gr.addColorStop(0.35, lerpHex("#2b2d38", "#ffffff", flash * 0.45));
  gr.addColorStop(1, lerpHex("#101117", "#ffffff", flash * 0.3));
  return gr;
}
// rainbow blob: soft diagonal rainbow stripes
function rainbowFill(g, cx, cy, r, t) {
  const k = max(1, r);
  const gr = g.createLinearGradient(cx - k, cy - k, cx + k, cy + k);
  const n = RAINBOW.length;
  for (let i = 0; i <= n; i++) {
    const p = i / n;
    gr.addColorStop(p, lerpHex(RAINBOW[i % n], "#ffffff", 0.25));
  }
  return gr;
}
function backOut(p, k = 1.7) { const q = p - 1; return 1 + q * q * ((k + 1) * q + k); }

function padPath(g, k, bx) {
  g.beginPath();
  g.arc(bx, C.PORT_Y, C.BR, 0, 2 * PI);
}

const labelCache = new Map();
// new cup intro v3: the cup shows up small and drifts down loose (sways a bit, like it's floating),
// then a "magnifier" catches it: it zooms up to full size while gliding back to the centre and settles slowly.
// DRIFT = end of the free drift (start sound plays here), MAG = how long the zoom-in takes
const DRIFT = 0.6, MAG = 0.85;
const INTRO_SET = DRIFT, INTRO_PLAY = 1.3, INTRO_END = 2.15;
const I_S0 = 0.56, I_S1 = 0.6;            // cup size while drifting (grows a hair)
const I_Y0 = -0.26 * CH, I_Y1 = 0.24 * CH; // drift from above the middle down toward the bottom
// quintic hermite basis: from (value, speed) to rest at 0 with no jerk at the end
const hP = (u) => 1 - u * u * u * (10 - 15 * u + 6 * u * u);
const hV = (u) => u - u * u * u * (6 - 8 * u + 3 * u * u);
// 0..1 ease with flat start + flat end: it stays small while it dips to the bottom, then zooms up as it glides home
const magE = (u) => u * u * u * (10 - 15 * u + 6 * u * u);
const reduceMo = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.g = canvas.getContext("2d");
    this.views = new Map();
    this.particles = [];
    this.floaters = [];
    this.waves = [];
    this.palette = C.COLORS;
    this.skin = {};
    this.cup = { page: "#0e0e0e", plate: "#2c2c35", inside: "#000000", rim: "#1c1c24" };
    this.fxStyle = "classic";
    this.lite = false;
    this.fxOff = false;
    this.railV = [0, 0];
    this.scale = 1;
    this.ox = 0; this.oy = 0;
    this.jolt = { x: 0, y: 0 };
    this.cupImg = null;
    this.intro = null;                       // new-level drop-in animation
    this.lean = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, tx: 0, ty: 0, tr: 0 }; // cup pulled toward the aim
    this.onLand = null;
    this.lights = [];                        // lights out levels: merges light up the cup for a moment
  }
  addLight(x, y, r, col, life = 2.4) { this.lights.push({ x, y, r, col: col || "#ffd89a", t: life, life }); if (this.lights.length > 14) this.lights.shift(); }

  // new level: the cup rises in softly, the blobs pop in one after another (left to right),
  // the level name types itself in with a coloured chapter tag under it, then floats away.
  startIntro(title, sub, subCol) {
    this.intro = { t: 0, title, sub, subCol, landed: false, order: null, still: reduceMo(), x: 0, y: 0, r: 0, s: 1, mag: 0 };
  }
  // how much of the dip fits: on phones there's room under the cup, on wide screens the cup is nearly
  // full height, so the dip gets smaller there instead of the cup sliding off the bottom of the screen
  introRoom(I) {
    const vh = this.cv.clientHeight || innerHeight;
    const room = (vh - (this.oy + CH * this.scale)) / this.scale + 0.04 * CH;   // arena units free under the cup
    const vy = (I_Y1 - I_Y0) * 1.35 / DRIFT;
    let worst = 0;
    for (let u = 0; u <= 1; u += 0.02) {
      const y = I_Y1 * hP(u) + vy * MAG * hV(u), sc = I_S1 + (1 - I_S1) * magE(u);
      worst = max(worst, y - CH / 2 * (1 - sc));          // how far the cup's bottom goes past its home spot
    }
    return worst > 0 ? max(0.35, min(1, room / worst)) : 1;
  }
  // where the cup is during the intro: offset from its home (arena units), tilt, size, and how far the zoom is (0..1)
  introPose(I) {
    const t = I.t;
    if (I.still) { I.x = 0; I.y = 0; I.r = 0; I.s = 1; I.mag = min(1, t / (DRIFT + MAG)); return; }
    if (I.ky == null) I.ky = this.introRoom(I);
    const W = 2 * PI / 1.15;                       // sway speed
    const sway = (tt) => 15 * sin(W * tt - 0.6), tilt = (tt) => 0.055 * sin(W * tt + 0.5);
    if (t < DRIFT) {
      const q = t / DRIFT;
      I.y = (I_Y0 + (I_Y1 - I_Y0) * Math.pow(q, 1.35)) * I.ky;   // falls a bit faster as it goes, but softly
      I.x = sway(t); I.r = tilt(t);
      I.s = I_S0 + (I_S1 - I_S0) * q;
      I.mag = 0;
      return;
    }
    const u = min(1, (t - DRIFT) / MAG), T = MAG;
    // keep the speed it had at the end of the drift, so it carries on down a little, turns, and glides home
    const vy = (I_Y1 - I_Y0) * 1.35 / DRIFT;
    const vx = 15 * W * cos(W * DRIFT - 0.6), vr = 0.055 * W * cos(W * DRIFT + 0.5);
    I.y = (I_Y1 * hP(u) + vy * T * hV(u)) * I.ky;
    I.x = sway(DRIFT) * hP(u) + vx * T * hV(u);
    I.r = tilt(DRIFT) * hP(u) + vr * T * hV(u);
    I.mag = magE(u);
    I.s = I_S1 + (1 - I_S1) * I.mag;
  }
  get introOn() { return !!this.intro && this.intro.t < INTRO_PLAY; }

  // cup offset / tilt / squash for this frame (arena units), or null
  cupTf(dt) {
    let x = 0, y = 0, r = 0, sx = 1, sy = 1, any = false;
    const I = this.intro;
    if (I) {
      I.t += dt;
      const t = I.t;
      this.introPose(I);
      if (t >= INTRO_SET && !I.landed) { I.landed = true; if (this.onLand) this.onLand(); }
      if (t > INTRO_END) this.intro = null;
      any = true;
    }
    // lean: soft spring toward the target the game sets while aiming (springs back + wobbles on release)
    const L = this.lean, f = min(dt, 0.05);
    L.vx += ((L.tx - L.x) * 160 - L.vx * 13) * f; L.x += L.vx * f;
    L.vy += ((L.ty - L.y) * 160 - L.vy * 13) * f; L.y += L.vy * f;
    L.vr += ((L.tr - L.r) * 160 - L.vr * 13) * f; L.r += L.vr * f;
    if (abs(L.x) + abs(L.y) + abs(L.r) * 100 > 0.02) { x += L.x; y += L.y; r += L.r; any = true; }
    return any ? { x, y, r, sx, sy, I } : null;
  }
  // cup fade-in during the intro
  introAlpha() {
    const I = this.intro;
    return I ? min(1, I.t / 0.3) : 1;
  }
  // per-blob pop-in scale during the intro (row first, left to right, then the ones already in the cup)
  introBlobScale(world, b) {
    const I = this.intro;
    if (!I || I.t > 1.5) return 1;
    if (!I.order) {
      const list = world.blobs.slice().sort((p, q) => (q.onBar ? 1 : 0) - (p.onBar ? 1 : 0) || p.cx - q.cx);
      I.order = new Map(list.map((bb, i) => [bb.id, i]));
    }
    const i = I.order.get(b.id);
    if (i == null) return 1;
    const k = (I.t - (DRIFT - 0.05 + min(i, 10) * 0.04)) / 0.28;   // they pop in as the zoom catches the cup
    return k <= 0 ? 0 : k >= 1 ? 1 : backOut(k, 2.2);
  }

  // soft light bloom behind the cup in the chapter colour (screen space)
  // story levels: the chapter's colour glows softly behind the cup, with motes of light drifting up
  drawAmbient(g, dpr, dt) {
    const col = this.ambient;
    if (!col || this.fxOff) return;
    const t = (this.ambT = (this.ambT || 0) + dt);
    const [r, gg, b] = hexRgb(col);
    const cx = (this.ox + CW * this.scale / 2) * dpr, cy = (this.oy + CH * this.scale * 0.5) * dpr;
    const R0 = Math.max(CW, CH) * this.scale * dpr * 0.95;
    const a = 0.11 + 0.035 * sin(t * 0.9);
    const gr = g.createRadialGradient(cx, cy, R0 * 0.1, cx, cy, R0);
    gr.addColorStop(0, "rgba(" + r + "," + gg + "," + b + "," + a.toFixed(3) + ")");
    gr.addColorStop(0.55, "rgba(" + r + "," + gg + "," + b + "," + (a * 0.35).toFixed(3) + ")");
    gr.addColorStop(1, "rgba(" + r + "," + gg + "," + b + ",0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, this.cv.width, this.cv.height);
    if (this.lite) return;
    const W = this.cv.width, H = this.cv.height;
    this.drawFloaters(g, dpr, dt, t, col);
    if (!this.motes) this.motes = Array.from({ length: 22 }, (_, i) => ({ x: random(), y: random(), s: 0.4 + random() * 0.8, z: 1 + random() * 2.2, ph: random() * 6 }));
    for (const m of this.motes) {
      m.y -= dt * 0.018 * m.s;
      if (m.y < -0.05) { m.y = 1.05; m.x = random(); }
      const x = (m.x + 0.02 * sin(t * 0.5 + m.ph)) * W, y = m.y * H;
      const al = 0.35 * (0.5 + 0.5 * sin(t * 1.3 + m.ph)) * min(1, m.y * 4);
      const rr = m.z * 3 * dpr;
      const gm = g.createRadialGradient(x, y, 0, x, y, rr);
      gm.addColorStop(0, "rgba(" + r + "," + gg + "," + b + "," + al.toFixed(3) + ")");
      gm.addColorStop(1, "rgba(" + r + "," + gg + "," + b + ",0)");
      g.fillStyle = gm;
      g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  }

  // the level's own things (cup bars, snowflakes, coins, bombs, gears ...) drift up behind the cup and fade away.
  // R.ambKinds = list of kinds for this level (set by the game on start)
  drawFloaters(g, dpr, dt, t, col) {
    const kinds = this.ambKinds;
    if (!kinds || !kinds.length) return;
    const W = this.cv.width, H = this.cv.height;
    const N = 14;
    if (!this.flo || this.floKey !== kinds.join()) {
      this.floKey = kinds.join();
      this.flo = Array.from({ length: N }, (_, i) => this.newFloater(kinds, random()));
    }
    for (let i = 0; i < this.flo.length; i++) {
      const f = this.flo[i];
      f.life += dt;
      if (f.life > f.span) { this.flo[i] = this.newFloater(kinds, 1.05); continue; }
      const k = f.life / f.span;
      const y = (f.y0 - k * f.rise) * H, x = (f.x + 0.025 * sin(t * 0.4 + f.ph)) * W;
      let a = 0.3 * Math.min(1, k * 5) * Math.min(1, (1 - k) * 3);
      const sz = this.scoreZone;
      if (sz) { const dx = Math.abs(x / dpr - sz.x) / sz.w, dy = Math.abs(y / dpr - sz.y) / sz.h; const d = Math.max(dx, dy); if (d < 1.4) a *= Math.max(0.08, (d - 0.6) / 0.8); }
      g.save();
      g.translate(x, y);
      g.rotate(f.rot + f.spin * f.life);
      g.globalAlpha = a;
      drawFloater(g, f.kind, f.s * dpr, col, t + f.ph);
      g.restore();
    }
  }
  newFloater(kinds, y0) {
    return { kind: kinds[Math.floor(random() * kinds.length)], x: 0.04 + random() * 0.92, y0: y0 < 1 ? 0.15 + y0 * 0.9 : y0,
      rise: 0.35 + random() * 0.4, life: 0, span: 9 + random() * 9, s: 16 + random() * 18, rot: random() * 6.28, spin: (random() - 0.5) * 0.5, ph: random() * 9, pick: random() };
  }

  // lens feel: the edges of the screen are dark while the cup drifts and clear up as it zooms in
  drawIntroVignette(g) {
    const I = this.intro;
    if (!I || this.fxOff || I.still || I.mag >= 1) return;
    const W = this.cv.width, H = this.cv.height;
    const a = 0.55 * min(1, I.t / 0.25) * (1 - I.mag);
    if (a < 0.01) return;
    const cx = W / 2, cy = H / 2, R1 = Math.hypot(W, H) / 2;
    const gr = g.createRadialGradient(cx, cy, R1 * (0.3 + 0.45 * I.mag), cx, cy, R1);
    gr.addColorStop(0, "rgba(0,0,0,0)");
    gr.addColorStop(1, "rgba(0,0,0," + a.toFixed(3) + ")");
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  // faint copies of the cup's outline, bigger, closing in on it while it zooms (like a lens focusing)
  drawIntroEcho(g) {
    const I = this.intro;
    if (!I || this.fxOff || I.still || I.t < DRIFT || I.mag >= 0.995) return;
    const u = min(1, (I.t - DRIFT) / MAG);
    const a0 = 0.3 * min(1, u * 5) * (1 - I.mag);
    const col = I.subCol && I.subCol[0] === "#" ? I.subCol : "#a0a0b8";
    g.save();
    g.strokeStyle = col;
    for (let k = 1; k <= 2; k++) {
      const e = 1 + 0.11 * k * (1 - I.mag);
      g.save();
      g.globalAlpha = a0 / k;
      g.translate(CW / 2, CH / 2); g.scale(e, e); g.translate(-CW / 2, -CH / 2);
      g.lineWidth = 5 / e;
      trayPath(g, 0, 0, CW, CH, C.CORNER_R + 34, 16);
      g.stroke();
      g.restore();
    }
    g.restore();
  }

  drawIntroGlow(g, dpr) {
    const I = this.intro;
    if (!I || this.fxOff || I.t > DRIFT + MAG) return;
    const p = I.t / (DRIFT + MAG);
    // follows the cup while it moves
    const cs = this.scale * I.s;
    const cx = (this.ox + (CW / 2 + I.x) * this.scale) * dpr, cy = (this.oy + (CH / 2 + I.y) * this.scale + CH * cs * 0.05) * dpr;
    const R0 = CW * cs * dpr * (0.6 + 0.35 * (1 - Math.pow(1 - p, 2)));
    const [r, gg, b] = hexRgb(I.subCol && I.subCol[0] === "#" ? I.subCol : "#8a8aa0");
    const a = 0.34 * sin(PI * min(1, p * 1.1));
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R0);
    gr.addColorStop(0, "rgba(" + r + "," + gg + "," + b + "," + a + ")");
    gr.addColorStop(1, "rgba(" + r + "," + gg + "," + b + ",0)");
    g.fillStyle = gr;
    g.fillRect(cx - R0, cy - R0, R0 * 2, R0 * 2);
  }

  drawIntroText(g, dpr) {
    const I = this.intro;
    if (!I || !I.title) return;
    const t = I.t;
    const OUT0 = 1.62, OUT1 = INTRO_END - 0.05;
    const out = t < OUT0 ? 0 : min(1, (t - OUT0) / (OUT1 - OUT0));
    const outE = out * out * (3 - 2 * out);
    const cx = (this.ox + CW * this.scale / 2) * dpr;
    let fs = min(CW * this.scale * 0.16, 76) * dpr;
    // long titles ("test · level 140") shrink to fit the cup / phone width instead of running off screen
    g.font = "900 " + fs + "px " + FONT;
    const maxW = min(CW * this.scale, innerWidth) * dpr * 0.86;
    const tw0 = g.measureText(I.title).width + fs * 0.15;
    if (tw0 > maxW) fs *= maxW / tw0;
    const cy = (this.oy + CH * this.scale * 0.42) * dpr - outE * fs * 0.6;
    g.save();
    g.textAlign = "left"; g.textBaseline = "middle";
    g.lineJoin = "round";
    // dark soft spot behind the words so they read over the blobs
    const scrim = 0.6 * min(1, max(0, t - 0.5) / 0.25) * (1 - outE);
    if (scrim > 0.01) {
      const R0 = fs * 3.2;
      const gr = g.createRadialGradient(cx, cy + fs * 0.3, 0, cx, cy + fs * 0.3, R0);
      gr.addColorStop(0, "rgba(0,0,0," + scrim + ")");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.fillRect(cx - R0, cy + fs * 0.3 - R0, R0 * 2, R0 * 2);
    }
    // title: letters rise in one by one with a little bounce
    g.font = "900 " + fs + "px " + FONT;
    const chars = [...I.title];
    const ws = chars.map((c) => g.measureText(c).width);
    const total = ws.reduce((a, b) => a + b, 0);
    let x = cx - total / 2;
    g.lineWidth = fs * 0.15;
    chars.forEach((c, i) => {
      const k = (t - 0.62 - i * 0.035) / 0.32;
      if (k > 0) {
        const kk = min(1, k);
        const a = min(1, kk * 2.2) * (1 - outE);
        const yy = (1 - backOut(kk, 2.4)) * fs * 0.55;
        const sc = 0.6 + 0.4 * backOut(kk, 2.4);
        g.save();
        g.globalAlpha = a;
        g.translate(x + ws[i] / 2, cy + yy);
        g.scale(sc, sc);
        g.strokeStyle = "#000"; g.strokeText(c, -ws[i] / 2, 0);
        g.fillStyle = "#ffffff"; g.fillText(c, -ws[i] / 2, 0);
        g.restore();
      }
      x += ws[i];
    });
    // chapter tag: a coloured pill that stretches open under the title
    if (I.sub) {
      const k = (t - 0.88) / 0.3;
      if (k > 0) {
        const kk = min(1, k);
        const sfs = fs * 0.34;
        g.font = "900 " + sfs + "px " + FONT;
        const tw = g.measureText(I.sub).width;
        const pw = (tw + sfs * 1.6) * (0.25 + 0.75 * backOut(kk, 1.8)), ph = sfs * 1.75;
        const py = cy + fs * 0.88;
        g.globalAlpha = min(1, kk * 2) * (1 - outE);
        pill(g, cx - pw / 2, py - ph / 2, pw, ph);
        g.fillStyle = I.subCol || "#9a9a9a"; g.fill();
        g.lineWidth = fs * 0.06; g.strokeStyle = "rgba(0,0,0,0.55)"; g.stroke();
        const ta = max(0, min(1, (kk - 0.35) / 0.4));
        if (ta > 0) {
          g.globalAlpha = ta * (1 - outE);
          g.textAlign = "center";
          g.fillStyle = "#111";
          g.fillText(I.sub, cx, py + sfs * 0.05);
        }
      }
    }
    g.restore();
  }

  setLook(look) {
    if (look.colors && look.colors.palette) this.palette = look.colors.palette;
    if (look.skin) this.skin = look.skin;
    if (look.fx && look.fx.fx) this.fxStyle = look.fx.fx;
    if (look.trail) { this.trailStyle = look.trail.trail; this.trails = null; }
    if (look.cup) {
      this.cup = look.cup;
      if (look.cup.art === "blackhole" && !this.cupImg) {
        this.cupImg = new Image();
        this.cupImg.src = "img/cup_blackhole.jpg";
      }
    }
    this.views.clear();
  }

  // where the cup sits on screen (css px), set by the game on resize
  layout(x, y, s) { this.ox = x; this.oy = y; this.scale = s; }

  toArena(px, py) { return [(px - this.ox) / this.scale, (py - this.oy) / this.scale]; }

  // ------------------------------------------------------------ frame
  render(world, ui, dpr, dt) {
    const g = this.g;
    const W = this.cv.width, H = this.cv.height;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = this.cup.page || "#0e0e0e";
    g.fillRect(0, 0, W, H);
    this.drawAmbient(g, dpr, dt);
    if (ui.drawSides) ui.drawSides(g, dpr);
    this.drawIntroVignette(g);
    this.drawIntroGlow(g, dpr);
    const s = this.scale * dpr;
    g.setTransform(s, 0, 0, s, (this.ox + this.jolt.x * this.scale) * dpr, (this.oy + this.jolt.y * this.scale) * dpr);
    const tf = this.cupTf(dt);
    const I = tf && tf.I;
    if (I && !I.still) {
      // intro: move + zoom around the cup's middle
      g.translate(CW / 2 + I.x, CH / 2 + I.y);
      g.rotate(I.r);
      g.scale(I.s, I.s);
      g.translate(-CW / 2, -CH / 2);
      this.drawIntroEcho(g);
    }
    if (tf) {
      // pivot at the cup's bottom middle, so it squashes onto the ground and tilts like it's standing
      g.translate(CW / 2 + tf.x, CH + tf.y);
      g.rotate(tf.r);
      g.scale(tf.sx, tf.sy);
      g.translate(-CW / 2, -CH);
    }
    const ia = this.introAlpha();
    if (ia < 1) g.globalAlpha = ia;
    this.drawCup(world, ui);
    this.tt = (this.tt || 0) + dt;
    if (world) {
      // every twist overlay (icy floor tint, wind, bars, conveyor, portals) stays inside the cup's own
      // shape: the icy floor used to be a plain rectangle that poked out past the round bottom corners
      g.save();
      cupInside(g); g.clip();
      if (world.obst) drawTwistBg(g, world, this.cup, this.tt);
      drawBelt(g, world, this.tt); drawPortals(g, world, this.tt); drawHubs(g, world);
      g.restore();
    }
    if (world) {
      g.save();
      g.beginPath();
      g.rect(-200, -60, CW + 400, CH + 400);
      g.clip();
      stepTrails(this, world, dt);
      drawTrails(this, g);
      this.drawBlobs(world, ui, dt);
      g.restore();
      for (const l of this.lights) l.t -= dt;
      this.lights = this.lights.filter((l) => l.t > 0);
      if (world.dark && !this.lite) drawDark(g, world, this, this.tt);
      else if (world.dark) { g.save(); g.fillStyle = "rgba(4,3,14,0.75)"; cupInside(g, 215); g.fill(); g.restore(); }
      this.drawDots(world, ui);
      if (ui.sel && ui.dragging) this.drawAim(ui.sel, ui.aim);
    }
    g.globalAlpha = 1;
    this.stepFx(dt);
    this.drawWaves();
    this.drawFx();
    if (ui.drawPlate) ui.drawPlate(g);
    // the big score under the cup fades in once the cup has zoomed in (so the dipping cup doesn't fight with it)
    if (this.intro && !this.intro.still) g.globalAlpha = max(0, min(1, (this.intro.mag - 0.4) / 0.6));
    if (ui.drawTop) { g.setTransform(dpr, 0, 0, dpr, 0, 0); ui.drawTop(g); }
    g.globalAlpha = 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.drawIntroText(g, dpr);
  }

  drawCup(world, ui) {
    const g = this.g, cup = this.cup;
    const R = C.CORNER_R;
    trayPath(g, 0, 0, CW, CH, R + 34, 16);
    g.fillStyle = cup.plate; g.fill();
    trayPath(g, WL - 4, WT - 4, WR - WL + 8, WB - WT + 8, R + 4, 0);
    g.fillStyle = cup.rim; g.fill();
    trayPath(g, WL, WT, WR - WL, WB - WT, R, 0);
    g.fillStyle = cup.inside; g.fill();
    if (this.ambient && !this.lite) {
      // a little light falls into the cup from above, tinted by the chapter
      const [r, gg, b] = hexRgb(this.ambient);
      const lg = g.createLinearGradient(0, WT, 0, WB);
      lg.addColorStop(0, "rgba(" + r + "," + gg + "," + b + ",0.10)");
      lg.addColorStop(0.45, "rgba(" + r + "," + gg + "," + b + ",0.025)");
      lg.addColorStop(1, "rgba(" + r + "," + gg + "," + b + ",0.06)");
      trayPath(g, WL, WT, WR - WL, WB - WT, R, 0);
      g.fillStyle = lg; g.fill();
    }
    if (cup.art === "blackhole" && this.cupImg && this.cupImg.complete) {
      g.save();
      trayPath(g, WL, WT, WR - WL, WB - WT, R, 0);
      g.clip();
      g.globalAlpha = 0.9;
      g.drawImage(this.cupImg, WL, WT, WR - WL, WB - WT);
      g.restore();
    }
    // the row's track
    pill(g, WL + 4, C.BAR_Y - C.HH - 7, WR - WL - 8, 2 * C.HH + 14);
    g.fillStyle = cup.track || cup.rim; g.fill();
    if (!world) return;
    // side gauges
    for (let k = 0; k < 2; k++) {
      const cx = k === 0 ? 11 : CW - 11;
      const o = world.bumpers[k];
      const hot = min(1, o.d / C.B_MAX);
      pill(g, cx - 4.5, C.PORT_Y - 57, 9, 114);
      g.fillStyle = "#1b1b1b"; g.fill();
      const h = 8 + hot * 84;
      pill(g, cx - 3, C.PORT_Y - h / 2, 6, h);
      g.fillStyle = o.d > 0.5 ? "#e41c40" : "#6a6a6a"; g.fill();
    }
    // top rails: free room each side of the row
    for (let k = 0; k < 2; k++) {
      const x0 = k === 0 ? WL : WL + 302;
      const w = k === 0 ? 179 : WR - WL - 302;
      pill(g, x0, 8, w, 8);
      g.fillStyle = "#242424"; g.fill();
      const gap = world.gap ? world.gap[k] : 0;
      const target = max(0, min(1, gap / C.GAPFULL));
      this.railV[k] += (target - this.railV[k]) * 0.3;
      const r = this.railV[k];
      const ww = max(8, w * r);
      pill(g, k === 0 ? WL : WR - ww, 8, ww, 8);
      g.fillStyle = r > 0.97 ? "#e6e6e6" : "#8a8a8a"; g.fill();
    }
    // bumpers (pads): only the part poking out of the wall gets drawn (its own path, not a clip: on iPhone
    // the full ring's outline sometimes showed outside the cup, hugging the wall)
    g.save();
    g.beginPath(); g.rect(WL, WT, WR - WL, WB - WT); g.clip();
    for (let k = 0; k < 2; k++) {
      const o = world.bumpers[k];
      const hot = min(1, o.d / C.B_MAX);
      const bx = world.bumperX(k);
      const inX = k === 0 ? WL - bx : bx - WR; // signed distance from the pad centre to the wall (inside = negative)
      if (inX >= C.BR - 0.5) continue;        // pushed all the way into the wall
      const a = Math.acos(max(-1, min(1, inX / C.BR)));
      const a0 = k === 0 ? -a : PI - a, a1 = k === 0 ? a : PI + a;
      g.beginPath(); g.arc(bx, C.PORT_Y, C.BR, a0, a1); g.closePath();
      const col = lerpHex(BUMP_COL, "#e2544a", hot);
      g.fillStyle = col; g.fill();
      g.beginPath(); g.arc(bx, C.PORT_Y, C.BR, a0, a1); g.lineCap = "butt";
      g.lineWidth = 5; g.strokeStyle = "#3a3a46"; g.stroke();
      // soft shine on the round side
      g.beginPath();
      g.arc(bx, C.PORT_Y, C.BR * 0.62, k === 0 ? -0.9 : PI + 0.25, k === 0 ? -0.25 : PI + 0.9);
      g.lineWidth = 5; g.lineCap = "round"; g.strokeStyle = "rgba(255,255,255,0.16)"; g.stroke();
    }
    g.restore();
    // spawn lights
    for (let k = 0; k < 2; k++) {
      const a = min(1, world.slot[k] * 1.6);
      if (a > 0.01) {
        pill(g, k === 0 ? WL + 1 : WR - 6, C.BAR_Y - 22, 5, 44);
        g.fillStyle = "rgba(255,255,255," + a + ")"; g.fill();
      }
    }
  }

  // ------------------------------------------------------------ blobs
  makeView(b) {
    const col = b.stone ? STONE.col : this.palette[b.level] || C.COLORS[b.level];
    let sk = this.skin;
    if (this.lite) sk = { outline: sk.outline, see: sk.see, eyes: sk.eyes, label: sk.label };
    const edge = sk.outline || "#000000";
    const fillCol = b.stone ? STONE.fill : sk.see ? toHex(lerpHex(col, "#000000", sk.see)) : col;
    const baseOw = BEAD + (sk.outline ? C.OUTLINE_SKIN : C.OUTLINE);
    return { col, fillCol, edge, sk, baseOw, la: null, pa: null };
  }

  drawBlobs(world, ui, dt) {
    const g = this.g;
    const settle = Math.exp(-dt * 2.6);
    const warpOn = this.waves.length > 0 && !this.lite;
    const list = world.blobs.slice().sort((a, b) => this.zOf(a) - this.zOf(b));
    const seen = new Set();
    for (const b of list) {
      seen.add(b.id);
      let v = this.views.get(b.id);
      if (!v) { v = this.makeView(b); this.views.set(b.id, v); }
      // number angle: follows the spin, then settles back to straight
      const pa = v.pa == null ? b.ang : v.pa;
      let da = ((b.ang - pa + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI;
      if (abs(da) < 0.004 * dt * 60) da = 0;
      v.pa = b.ang;
      let la = ((v.la == null ? b.ang : v.la) + da) * settle;
      la = ((la + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI;
      if (abs(la) < 0.004) la = 0;
      v.la = la;
      const isSel = b === ui.sel || (b.sel && b.onBar) || (b === ui.hov && b.onBar);
      const pop = this.intro ? this.introBlobScale(world, b) : 1;
      if (pop < 1) {
        if (pop <= 0.01) continue;
        g.save();
        g.translate(b.cx, b.cy); g.scale(pop, pop); g.translate(-b.cx, -b.cy);
        this.drawBlob(g, b, v, isSel, warpOn);
        g.restore();
      } else this.drawBlob(g, b, v, isSel, warpOn);
    }
    for (const id of this.views.keys()) if (!seen.has(id)) this.views.delete(id);
  }

  zOf(b) { return (b.onBar ? 200 : (b.fresh > 0 ? 400 : 0)) + b.level; }

  drawBlob(g, b, v, isSel, warpOn, still) {
    const n = b.n;
    let x = b.x, y = b.y, cx = b.cx, cy = b.cy;
    if (warpOn) {
      let near = false;
      const rr = (b.rr || 60) + 4;
      for (const w of this.waves) {
        if (w.s > 0.05) {
          const dx = b.cx - w.x, dy = b.cy - w.y;
          if (abs(sqrt(dx * dx + dy * dy) - w.r) < w.wid * 2.6 + rr) { near = true; break; }
        }
      }
      if (near) {
        const wx = new Float64Array(n), wy = new Float64Array(n);
        for (let i = 0; i < n; i++) { const p = this.warpPt(x[i], y[i]); wx[i] = p[0]; wy[i] = p[1]; }
        x = wx; y = wy;
        [cx, cy] = this.warpPt(cx, cy);
      }
    }
    const sk = v.sk;
    let maxR = 0;
    for (let i = 0; i < n; i++) {
      const dx = x[i] - cx, dy = y[i] - cy;
      const d = dx * dx + dy * dy;
      if (d > maxR) maxR = d;
    }
    maxR = sqrt(maxR);
    // merge flash: mixed with white, fading back
    let col = v.col, fillCol = v.fillCol;
    if (b.flash > 0) {
      const w = 1 - Math.pow(1 - b.flash / b.flashMax, 1.7);
      col = lerpHex(v.col, "#ffffff", w * 0.85);
      fillCol = lerpHex(v.fillCol, "#ffffff", w * 0.85);
    }
    // rainbow blob (booster): skin colour runs through the rainbow
    const wild = !!b.wild;
    if (wild) {
      const h = ((this.tt || 0) * 1.6 + b.id * 0.7) % RAINBOW.length, i0 = floor(h);
      col = lerpHex(RAINBOW[i0], RAINBOW[(i0 + 1) % RAINBOW.length], h - i0);
    }
    const ow = isSel ? BEAD + 4 : v.baseOw;
    const edge = isSel ? "#ffffff" : v.edge;
    const ring = () => {
      g.beginPath();
      g.moveTo(x[0], y[0]);
      for (let i = 1; i < n; i++) g.lineTo(x[i], y[i]);
      g.closePath();
    };
    g.lineJoin = "round";
    g.lineCap = "round";
    ring();
    if (sk.glow) {
      g.lineWidth = 2 * ow + (sk.glowW || 7);
      g.strokeStyle = sk.glow === true ? lerpHex(v.col, "#000000", 0.35) : sk.glow === "own" ? v.col : sk.glow;
      g.stroke();
    }
    g.lineWidth = 2 * ow;
    g.strokeStyle = edge;
    g.stroke();
    // inside (a bomb is a dark iron ball; its skin keeps the size colour so you can still match it)
    const bombOn = b.bomb > 0 || wild;
    if (wild) g.fillStyle = rainbowFill(g, cx, cy, maxR, this.tt || 0);
    else if (bombOn) g.fillStyle = bombFill(g, cx, cy, maxR, b.flash > 0 ? 1 - Math.pow(1 - b.flash / b.flashMax, 1.7) : 0);
    else if (sk.grad && b.flash <= 0) {
      const [to, amt] = sk.grad;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, max(1, maxR));
      gr.addColorStop(0, lerpHex(v.fillCol, to, amt));
      gr.addColorStop(0.45, lerpHex(v.fillCol, to, amt * 0.55));
      gr.addColorStop(1, v.fillCol);
      g.fillStyle = gr;
    } else g.fillStyle = fillCol;
    g.fill();
    // skin
    g.lineWidth = 2 * BEAD;
    g.strokeStyle = col;
    g.stroke();
    if (sk.see && !bombOn) {
      // see-through: a dark line just inside leaves only a thin coloured ring
      const off = C.SEE_RING;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const dx = x[i] - cx, dy = y[i] - cy;
        const d = sqrt(dx * dx + dy * dy);
        const k = d > off ? (d - off) / d : 0;
        if (i === 0) g.moveTo(cx + dx * k, cy + dy * k); else g.lineTo(cx + dx * k, cy + dy * k);
      }
      g.closePath();
      g.strokeStyle = sk.grad ? lerpHex(v.fillCol, sk.grad[0], sk.grad[1] * 0.1) : fillCol;
      g.stroke();
    }
    const along = (d, i) => [cx + (x[i] - cx) * d, cy + (y[i] - cy) * d];
    if (sk.ring2 && !bombOn) {
      g.beginPath();
      for (let i = 0; i < n; i += 2) {
        const [px, py] = along(0.74, i);
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      g.lineWidth = 1.6;
      g.strokeStyle = sk.ring2 === true ? v.col : sk.ring2;
      g.stroke();
    }
    if (sk.spots && !bombOn) {
      g.fillStyle = typeof sk.spots === "string" ? sk.spots : lerpHex(v.col, "#000000", 0.38);
      for (const s of SPOTS) {
        const [px, py] = along(s[1], floor(s[0] * n) % n);
        g.beginPath(); g.arc(px, py, s[2] * maxR / 2, 0, 2 * PI); g.fill();
      }
    }
    if (sk.stars && !bombOn) {
      STARS.forEach((s, k) => {
        const [px, py] = along(s[1], floor(s[0] * n) % n);
        const sz = max(3, s[2] * maxR) / 2;
        g.fillStyle = (k + 1) % 3 === 0 ? "#ffe27a" : "#ffffff";
        g.beginPath(); g.moveTo(px, py - sz); g.lineTo(px + sz, py); g.lineTo(px, py + sz); g.lineTo(px - sz, py); g.closePath(); g.fill();
      });
    }
    if (sk.facets && !bombOn) {
      g.lineWidth = 1.6;
      g.strokeStyle = lerpHex(v.col, "#ffffff", 0.55);
      g.beginPath();
      for (const a of FACETS) {
        const [px, py] = along(0.78, floor(a * n) % n);
        g.moveTo(cx, cy); g.lineTo(px, py);
      }
      g.stroke();
    }
    if (sk.shine) {
      const pts = [];
      let best = 0, bd = 1e9;
      for (let i = 0; i < n; i++) {
        const a = atan2(y[i] - cy, x[i] - cx);
        if (a > -2.55 && a < -1.75) pts.push([a, i]);
        const d = abs(a + 1.2);
        if (d < bd) { bd = d; best = i; }
      }
      pts.sort((p, q) => p[0] - q[0]);
      if (pts.length >= 2) {
        g.beginPath();
        pts.forEach((p, k) => { const [px, py] = along(0.7, p[1]); if (k === 0) g.moveTo(px, py); else g.lineTo(px, py); });
        g.lineWidth = max(1, 0.13 * maxR);
        g.strokeStyle = "#ffffff";
        g.stroke();
      }
      const [px, py] = along(0.62, best);
      g.fillStyle = "#ffffff";
      g.beginPath(); g.arc(px, py, 0.055 * maxR, 0, 2 * PI); g.fill();
    }
    if (b.stone) { drawStoneMarks(g, b); return; }
    if (b.mark) drawMark(g, b, this.tt || 0);
    // number (+ eyes): turns with the blob, slowly pulled back to straight
    const la = b.onBar ? 0 : (v.la == null ? b.ang : v.la);
    const dim = !isSel && (b.onBar || b.fresh > 0) && !still;
    const lblCol = wild ? "#000000" : bombOn ? "#ffffff" : sk.label || (sk.see ? "#ffffff" : "#000000");
    g.save();
    g.translate(cx, cy);
    g.rotate(la);
    if (sk.eyes && !bombOn) {
      const r = b.rr;
      const up = b.onBar ? 11 : min(r * 0.5, 13 + r * 0.18);
      const side = b.onBar ? 9 : min(r * 0.32, 7 + r * 0.12);
      const es = b.onBar ? 4.5 : min(8, 4 + r * 0.05);
      g.fillStyle = sk.see ? "#ffffff" : "#000000";
      for (const sx of [-side, side]) { g.beginPath(); g.ellipse(sx, -up, es / 2, es * 0.625, 0, 0, 2 * PI); g.fill(); }
    }
    const txt = wild ? "?" : String(C.NUMS[b.level]);
    const len = txt.length;
    const nb = this.numBoost || 1; // previews of big blobs drawn small: bigger number so it stays readable
    const bw = min(2 * C.RAD[b.level] * 0.9, (16 * len + 6) * nb);
    const bh = (len >= 4 ? 20 : len === 3 ? 22 : 25) * nb;
    const fs = this.fitFont(txt, bw, bh);
    g.globalAlpha = dim ? 0.38 : 1;
    g.fillStyle = lblCol;
    g.font = "900 " + fs + "px " + FONT;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(txt, 0, fs * 0.06);
    g.restore();
    if (b.ice > 0 || b.gold || b.bomb > 0) drawBlobExtra(g, b, this.tt || 0);
  }

  fitFont(txt, bw, bh) {
    const key = txt + "|" + bw.toFixed(1) + "|" + bh;
    let fs = labelCache.get(key);
    if (fs) return fs;
    const g = this.g;
    g.save();
    g.font = "900 100px " + FONT;
    const w = g.measureText(txt).width / 100;
    g.restore();
    fs = min(bh * 0.92, bw / max(0.01, w));
    if (document.fonts && document.fonts.status === "loaded") labelCache.set(key, fs);
    return fs;
  }

  drawDots(world, ui) {
    const g = this.g;
    for (const b of world.blobs) {
      if (b.onBar && abs(b.cy - C.BAR_Y) <= C.HH + 20) {
        const on = b === ui.sel || b.sel;
        const s = on ? 12 : 7.2;
        g.fillStyle = on ? "#ffffff" : "#8d8d8d";
        g.beginPath(); g.arc(b.cx, WT + 4, s / 2, 0, 2 * PI); g.fill();
      }
    }
  }

  drawAim(b, aim) {
    const g = this.g;
    const full = aim.len >= 36;
    g.fillStyle = "rgba(255,255,255,0.34)";
    g.beginPath(); g.arc(aim.px, aim.py, 15, 0, 2 * PI); g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath(); g.arc(aim.px, aim.py, 4, 0, 2 * PI); g.fill();
    // power ring around the finger: fills up as you drag further, green at full power
    const pw = aim.p || 0;
    if (pw > 0) {
      g.lineCap = "round";
      g.lineWidth = 4;
      g.strokeStyle = "rgba(255,255,255,0.18)";
      g.beginPath(); g.arc(aim.px, aim.py, 24, 0, 2 * PI); g.stroke();
      g.strokeStyle = pw >= 1 ? "#5cf03a" : "#ffffff";
      g.beginPath(); g.arc(aim.px, aim.py, 24, -PI / 2, -PI / 2 + pw * 2 * PI); g.stroke();
    }
    if (!full) return;
    const dx = cos(aim.ang), dy = sin(aim.ang);
    const x0 = b.cx + dx * 14, y0 = b.cy + dy * 14;
    const tip = max(20, min(180, aim.len - 18));
    const x1 = b.cx + dx * tip, y1 = b.cy + dy * tip;
    const arm = min(42, 22 + aim.len * 0.09);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 5;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x0, y0); g.lineTo(x1, y1);
    const back = aim.ang + PI;
    for (const sp of [-0.46, 0.46]) { g.moveTo(x1, y1); g.lineTo(x1 + cos(back + sp) * arm, y1 + sin(back + sp) * arm); }
    g.stroke();
    g.fillStyle = "rgba(255,255,255,0.88)";
    g.beginPath(); g.arc(b.cx, b.cy, 15, 0, 2 * PI); g.fill();
    g.fillStyle = "#6b6b6b";
    const t = String(C.NUMS[b.level]);
    g.font = "900 " + this.fitFont(t, 24, 18) + "px " + FONT;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(t, b.cx, b.cy + 1);
  }

  // ------------------------------------------------------------ merge effects (looks only)
  addP(o) {
    if (this.halfFx && !o.s0 && !o.ring && random() < 0.5) return;
    o.life = o.life == null ? 1 : o.life;
    o.decay = o.decay || 2.1;
    o.rot = o.rot || 0;
    this.particles.push(o);
  }

  burst(x, y, level, pts) {
    const L = min(level, C.MAXL);
    const col = this.palette[L] || C.COLORS[L];
    if (!this.fxOff) {
      this.halfFx = this.lite;
      (STYLES[this.fxStyle] || STYLES.classic).call(this, x, y, L, col);
      if (this.fxStyle === "glasswave" && L >= 1) this.wave(x, y, L);
      this.halfFx = false;
    }
    if (pts) this.floaters.push({ x, y, t: 1, txt: "+" + pts, col: this.fxStyle === "gold" ? GOLD : "#ffffff" });
  }

  stepFx(dt) {
    for (const w of this.waves) w.age += dt;
    this.waves = this.waves.filter((w) => w.age < w.dur);
    for (const w of this.waves) {
      const p = w.age / w.dur;
      w.r = 6 + (w.R - 6) * (1 - Math.pow(1 - p, 2.4));
      w.s = w.amp * Math.pow(1 - p, 1.4) * min(1, w.age / 0.06);
      w.p = p;
    }
    const keep = [];
    for (const p of this.particles) {
      if (p.wait) { p.wait -= dt; if (p.wait > 0) { keep.push(p); continue; } p.wait = 0; }
      if (p.pull) {
        const dx = p.ox - p.x, dy = p.oy - p.y;
        const d = sqrt(dx * dx + dy * dy);
        if (d < 6) p.life = 0;
        else { p.vx += dx / d * p.pull * dt; p.vy += dy / d * p.pull * dt; }
      }
      p.vy += (p.g || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.drag !== false) { const k = Math.pow(0.93, dt * 60); p.vx *= k; p.vy *= k; }
      if (p.spin) p.rot += p.spin * dt * PI / 180;
      p.life -= p.decay * dt;
      if (p.life > 0) keep.push(p);
    }
    this.particles = keep;
    for (const f of this.floaters) { f.y -= 48 * dt; f.t -= 1.2 * dt; }
    this.floaters = this.floaters.filter((f) => f.t > 0);
  }

  drawFx() {
    const g = this.g;
    for (const p of this.particles) {
      if (p.wait > 0) continue;
      const a = max(0, min(1, p.life));
      const s = p.s0 ? max(0, p.s0 * (1 + (1 - p.life) * p.grow)) : p.s;
      g.save();
      g.globalAlpha = p.ring ? a : a;
      g.translate(p.x, p.y);
      if (p.rot) g.rotate(p.rot);
      if (p.type === "text") {
        g.font = "900 " + s + "px " + FONT;
        g.textAlign = "center"; g.textBaseline = "middle";
        if (p.st) { g.lineWidth = p.st; g.strokeStyle = "#000"; g.strokeText(p.txt, 0, 0); }
        g.fillStyle = p.col; g.fillText(p.txt, 0, 0);
      } else if (p.type === "bar") {
        g.strokeStyle = p.col; g.lineWidth = p.w; g.lineCap = "round";
        g.beginPath(); g.moveTo(p.x0 - p.x, p.y0 - p.y); g.lineTo(p.x1 - p.x, p.y1 - p.y); g.stroke();
      } else if (p.type === "crack") {
        g.fillStyle = p.col; g.rotate(p.ang); g.fillRect(0, -1.25, p.len, 2.5);
      } else if (p.ring) {
        g.strokeStyle = p.stc || p.col; g.lineWidth = p.st || 2;
        if (p.fillA) { g.globalAlpha = a * p.fillA; g.fillStyle = p.col; g.beginPath(); g.arc(0, 0, s / 2, 0, 2 * PI); g.fill(); g.globalAlpha = a; }
        g.beginPath(); g.arc(0, 0, max(0.1, s / 2), 0, 2 * PI); g.stroke();
      } else {
        g.fillStyle = p.col;
        if (p.square) { g.fillRect(-s / 2, -s / 2, s, s); if (p.st) { g.lineWidth = p.st; g.strokeStyle = p.stc || "#000"; g.strokeRect(-s / 2, -s / 2, s, s); } }
        else if (p.rect) { g.fillRect(-p.rw / 2, -p.rh / 2, p.rw, p.rh); }
        else {
          g.beginPath(); g.arc(0, 0, s / 2, 0, 2 * PI); g.fill();
          if (p.st) { g.lineWidth = p.st; g.strokeStyle = p.stc || "#000"; g.stroke(); }
        }
      }
      g.restore();
    }
    for (const f of this.floaters) {
      const a = 1 - min(1, f.t * 1.4);
      g.globalAlpha = 1 - a;
      g.font = "900 24px " + FONT;
      g.textAlign = "center"; g.textBaseline = "middle";
      g.lineWidth = 3; g.strokeStyle = "#000"; g.lineJoin = "round";
      g.strokeText(f.txt, f.x, f.y);
      g.fillStyle = f.col; g.fillText(f.txt, f.x, f.y);
      g.globalAlpha = 1;
    }
  }

  // ------------------------------------------------------------ glass shockwave
  warpPt(px, py) {
    let ox = 0, oy = 0;
    for (const w of this.waves) {
      const s = w.s;
      if (s > 0.05) {
        const dx = px - w.x, dy = py - w.y;
        const d = sqrt(dx * dx + dy * dy);
        if (d > 0.5) {
          const u = (d - w.r) / w.wid;
          if (u > -2.6 && u < 2.6) {
            const gg = Math.exp(-u * u);
            const push = s * gg * (0.55 - 0.95 * u);
            const tw = s * gg * 0.5 * w.spin;
            const nx = dx / d, ny = dy / d;
            ox += nx * push - ny * tw;
            oy += ny * push + nx * tw;
          }
        }
      }
    }
    return [px + ox, py + oy];
  }

  wave(x, y, level) {
    const L = min(level, C.MAXL);
    const cfg = WAVES[L];
    if (this.waves.length >= 4) {
      let lo = 0;
      this.waves.forEach((o, i) => { if (o.L < this.waves[lo].L) lo = i; });
      if (this.waves[lo].L > L) return;
      this.waves.splice(lo, 1);
    }
    const col = this.palette[L] || C.COLORS[L];
    const w = { x, y, L, age: 0, r: 0, s: 0, p: 0, R: cfg[0], dur: cfg[1], amp: cfg[2], wid: cfg[3], fk: cfg[4], spin: random() < 0.5 ? 1 : -1, col, arcs: [] };
    const nA = L >= 11 ? 4 : L >= 6 ? 3 : L >= 3 ? 2 : 0;
    for (let i = 1; i <= nA; i++) w.arcs.push({ col: i % 2 === 0 ? lerpHex(col, "#ffffff", 0.55) : "#ffffff", a0: i / nA * PI * 2 + random() * 0.6, span: 1.1 + random() * 0.9, rk: 0.8 + random() * 0.28, th: (3 + random() * 4) * min(1, 0.4 + L / 15) });
    const sp = w.R / w.dur * 1.15;
    const cnt = L >= 9 ? 8 + (L - 8) * 3 : 2 + floor(L / 2);
    for (let i = 1; i <= cnt; i++) {
      const a = random() * PI * 2, vv = sp * (0.55 + random() * 0.6);
      this.addP({ s: 3 + random() * 4, col: i % 3 === 0 ? "#7fe8ff" : i % 3 === 1 ? "#ffffff" : "#ff8fd8", x, y, vx: cos(a) * vv, vy: sin(a) * vv, decay: 1.25 / w.dur });
    }
    w.flash = L >= 11;
    this.waves.push(w);
  }

  drawWaves() {
    const g = this.g;
    for (const w of this.waves) {
      const p = w.p, r = w.r;
      const fade = Math.pow(p, w.fk);
      g.save();
      if (w.flash) {
        g.globalAlpha = max(0, 0.25 - w.age * 2.2 * 0.25);
        g.fillStyle = "#fff"; g.fillRect(-100, -100, CW + 200, CH + 200);
      }
      g.globalAlpha = 0.055 * (1 - fade);
      g.fillStyle = "#eaf6ff";
      g.beginPath(); g.arc(w.x, w.y, r, 0, 2 * PI); g.fill();
      const ringAt = (rad, th, a, c) => {
        g.globalAlpha = max(0, a); g.strokeStyle = c; g.lineWidth = th;
        g.beginPath(); g.arc(w.x, w.y, max(1, rad), 0, 2 * PI); g.stroke();
      };
      const bt = w.wid * 0.8;
      ringAt(r - bt * 0.15, bt, (1 - (0.45 + 0.55 * fade)) * 0.9, "#ffffff");
      ringAt(max(2, r - bt * 0.62), 1.4, 1 - (0.4 + 0.6 * fade), "#ffffff");
      const off = 3 + w.s * 0.35;
      ringAt(max(2, r - off), 2, 1 - (0.35 + 0.65 * fade), "#7fe8ff");
      ringAt(r + off, 2, 1 - (0.35 + 0.65 * fade), "#ff8fd8");
      ringAt(r, 2.4, 1 - (0.05 + 0.95 * fade), "#ffffff");
      g.globalAlpha = 1;
      for (const a of w.arcs) {
        const rr = r * a.rk;
        const ang = a.a0 + w.spin * (w.age * 2.6 + p * 1.5);
        const span = a.span * (0.6 + 0.4 * p) * (1 - 0.7 * fade);
        g.strokeStyle = a.col; g.lineWidth = max(0, a.th * (1 - fade)); g.lineCap = "round";
        g.beginPath();
        for (let k = 0; k <= 13; k++) {
          const t = ang + span * k / 13 * w.spin;
          const px = w.x + cos(t) * rr, py = w.y + sin(t) * rr;
          if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.stroke();
      }
      g.restore();
    }
  }
}

// ---------------- merge effect styles (same numbers as the Roblox ones)
const STYLES = {
  classic(x, y, L, col) {
    for (let i = 0; i < 8 + min(12, L); i++) {
      const a = random() * PI * 2, sp = (1 + random() * 3.5) * 60;
      this.addP({ s: 5 + random() * 7, col, st: 2, x, y, vx: cos(a) * sp, vy: sin(a) * sp });
    }
  },
  rings(x, y, L, col) {
    const r = C.RAD[L] || 30;
    for (let k = 1; k <= 2; k++) this.addP({ ring: true, col: k === 1 ? col : "#fff", st: k === 1 ? 6 : 3, x, y, vx: 0, vy: 0, s0: r * 2, grow: 1.6 + k * 0.5, decay: 1.7 + k * 0.3 });
    for (let i = 0; i < 6; i++) { const a = random() * PI * 2; this.addP({ s: 5, col, st: 1.5, x, y, vx: cos(a) * 160, vy: sin(a) * 160 }); }
  },
  sparkle(x, y, L, col) {
    for (let i = 1; i <= 10 + min(8, L); i++) {
      const a = random() * PI * 2, sp = 50 + random() * 170, s = 6 + random() * 9;
      this.addP({ square: true, rot: PI / 4, col: i % 3 === 0 ? GOLD : i % 3 === 1 ? "#fff" : col, x, y, vx: cos(a) * sp, vy: sin(a) * sp, spin: (random() - 0.5) * 600, decay: 1.6, s0: s, grow: -0.7 });
    }
  },
  confetti(x, y, L, col) {
    for (let i = 0; i < 16 + min(10, L); i++) {
      const a = -PI / 2 + (random() - 0.5) * 2.2, sp = 160 + random() * 220;
      this.addP({ rect: true, rw: 9, rh: 5, rot: random() * PI, col: RAINBOW[floor(random() * RAINBOW.length)], x, y, vx: cos(a) * sp, vy: sin(a) * sp, g: 520, spin: (random() - 0.5) * 900, decay: 1.1 });
    }
  },
  hearts(x, y, L, col) {
    for (let i = 1; i <= 6 + min(6, floor(L / 2)); i++) {
      this.addP({ type: "text", txt: "♥", s: 14 + random() * 12, st: 2, col: i % 2 === 0 ? "#ff5d8f" : col, x: x + (random() - 0.5) * 40, y, vx: (random() - 0.5) * 120, vy: -90 - random() * 120, decay: 1.2, drag: false, g: -40 });
    }
  },
  stars(x, y, L, col) {
    for (let i = 1; i <= 6; i++) {
      const a = (i / 6) * PI * 2 + random() * 0.5;
      this.addP({ type: "text", txt: "★", s: 18, st: 2, col: i % 2 === 0 ? GOLD : "#fff", x, y, vx: cos(a) * 330, vy: sin(a) * 330, spin: 360, decay: 1.5 });
      for (let k = 1; k <= 3; k++) this.addP({ s: 6 - k, col, x, y, vx: cos(a) * (330 - k * 60), vy: sin(a) * (330 - k * 60), decay: 1.8 + k * 0.3 });
    }
  },
  fireworks(x, y, L, col) {
    this.addP({ col: "#fff", x, y, vx: 0, vy: 0, s0: 40, grow: 2.5, decay: 4 });
    const n = 18 + min(10, L);
    for (let i = 1; i <= n; i++) {
      const a = i / n * PI * 2, c = RAINBOW[i % RAINBOW.length];
      this.addP({ s: 6, col: c, x, y, vx: cos(a) * 240, vy: sin(a) * 240, g: 160, decay: 1.05 });
      this.addP({ s: 4, col: lerpHex(c, "#ffffff", 0.5), x, y, vx: cos(a) * 150, vy: sin(a) * 150, g: 160, decay: 1.3 });
    }
  },
  lightning(x, y, L, col) {
    this.addP({ col: "#e6f7ff", x, y, vx: 0, vy: 0, s0: 50, grow: 2, decay: 5 });
    for (let i = 1; i <= 5; i++) {
      const a = i / 5 * PI * 2 + random() * 0.6;
      let px = x, py = y;
      for (let seg = 1; seg <= 3; seg++) {
        const aa = a + (seg % 2 === 0 ? 0.6 : -0.6), len = 26 + random() * 14;
        const nx = px + cos(aa) * len, ny = py + sin(aa) * len;
        this.particles.push({ type: "bar", x0: px, y0: py, x1: nx, y1: ny, w: 4, col: seg === 1 ? "#fff" : "#7fdcff", x: (px + nx) / 2, y: (py + ny) / 2, vx: 0, vy: 0, life: 1, decay: 3.2 - seg * 0.3, rot: 0 });
        px = nx; py = ny;
      }
    }
    STYLES.classic.call(this, x, y, min(L, 4), col);
  },
  blackhole(x, y, L, col) {
    const r = (C.RAD[L] || 30) * 1.6, n = 14 + min(10, L), hot = "#ffb347";
    for (let i = 1; i <= n; i++) {
      const a = i / n * PI * 2 + random() * 0.3, rr = r * (0.8 + random() * 0.6), sp = 170 + random() * 60;
      this.addP({ col: i % 3 === 0 ? "#fff" : i % 3 === 1 ? hot : col, x: x + cos(a) * rr, y: y + sin(a) * rr, vx: -sin(a) * sp, vy: cos(a) * sp, ox: x, oy: y, pull: 2600, drag: false, decay: 2.2, s0: 7, grow: -0.7 });
    }
    this.addP({ col: "#000", st: 3, stc: hot, x, y, vx: 0, vy: 0, s0: r * 0.7, grow: -0.9, decay: 2.2 });
    this.addP({ ring: true, col: "#fff1d6", st: 5, x, y, vx: 0, vy: 0, s0: 10, grow: r * 0.32, decay: 1.8, wait: 0.3 });
  },
  bubbles(x, y, L, col) {
    const tint = lerpHex(col, "#ffffff", 0.6);
    for (let i = 0; i < 7 + min(7, L); i++) {
      const s = 8 + random() * 12;
      this.addP({ ring: true, fillA: 0.18, col: tint, stc: "#fff", st: 1.6, x: x + (random() - 0.5) * 30, y: y + (random() - 0.5) * 20, vx: (random() - 0.5) * 160, vy: -(60 + random() * 120), g: -90, decay: 0.9 + random() * 0.5, s0: s, grow: 0.4 });
    }
  },
  splash(x, y, L, col) {
    for (let i = 0; i < 10 + min(8, L); i++) {
      const a = -PI / 2 + (random() - 0.5) * 2.2, sp = 200 + random() * 200, s = 6 + random() * 6;
      this.addP({ col: random() < 0.25 ? lerpHex(col, "#ffffff", 0.6) : col, x, y, vx: cos(a) * sp, vy: sin(a) * sp, g: 950, drag: false, decay: 1.3, s0: s, grow: -0.5 });
    }
    this.addP({ ring: true, col: lerpHex(col, "#ffffff", 0.4), st: 3, x, y, vx: 0, vy: 0, s0: 10, grow: 9, decay: 2.2 });
  },
  shatter(x, y, L, col) {
    const cols = ["#ffffff", "#bff3ff", "#ffd1f0", lerpHex(col, "#ffffff", 0.5)];
    const r = C.RAD[L] || 30;
    for (let i = 1; i <= 6; i++) this.particles.push({ type: "crack", ang: (i / 6 * 360 + random() * 40) * PI / 180, len: r * (0.9 + random() * 0.7), col: "#fff", x, y, vx: 0, vy: 0, life: 1, decay: 3, rot: 0 });
    this.addP({ col: "#fff", x, y, vx: 0, vy: 0, s0: r * 1.2, grow: 0.6, decay: 3.2, life: 0.6 });
    for (let i = 1; i <= 12 + min(10, L); i++) {
      const a = random() * PI * 2, sp = 180 + random() * 240;
      this.addP({ square: true, rot: random() * PI / 2, st: 1.2, stc: "#fff", s: 5 + random() * 8, col: cols[i % 4], x, y, vx: cos(a) * sp, vy: sin(a) * sp - 120, g: 720, decay: 0.95, spin: (random() - 0.5) * 800, life: 0.85 });
    }
  },
  glasswave(x, y, L, col) {
    const cols = ["#ffffff", "#bff3ff", lerpHex(col, "#ffffff", 0.5)];
    for (let i = 1; i <= 4 + min(6, floor(L / 2)); i++) {
      const a = random() * PI * 2, sp = 90 + random() * 120;
      this.addP({ s: 4 + random() * 3, col: cols[i % 3], x, y, vx: cos(a) * sp, vy: sin(a) * sp, decay: 2.4 });
    }
  },
  gold(x, y, L, col) {
    for (let i = 0; i < 10 + min(8, L); i++) {
      const a = -PI / 2 + (random() - 0.5) * 2.6, sp = 140 + random() * 200;
      this.addP({ s: 11, col: GOLD, st: 2, stc: GOLD_EDGE, x, y, vx: cos(a) * sp, vy: sin(a) * sp, g: 600, decay: 1.2 });
    }
  },
};

// a still blob drawn like in the game, for shop previews
export function drawPreview(canvas, look, level, aspect = 1.3, rotDeg = -8) {
  const r = new Renderer(canvas);
  r.palette = (look.colors && look.colors.palette) || C.COLORS;
  r.skin = look.skin || {};
  const R = C.RAD[level] - BEAD, n = 34;
  const ang = rotDeg * PI / 180;
  const b = { id: 0, level, n, x: new Float64Array(n), y: new Float64Array(n), cx: 0, cy: 0, ang, onBar: false, rr: R, flash: 0, fresh: 0 };
  const ca = cos(ang), sa = sin(ang);
  for (let i = 0; i < n; i++) {
    const th = i / n * 2 * PI;
    const k = 1 + 0.05 * cos(2 * th + 1) + 0.035 * cos(3 * th + 2);
    const ox = cos(th) * R * aspect * k, oy = sin(th) * R * k * 0.82;
    b.x[i] = ox * ca - oy * sa; b.y[i] = ox * sa + oy * ca;
  }
  const v = r.makeView(b);
  v.la = ang;
  const g = r.g;
  const W = canvas.width, H = canvas.height;
  const k = min(W / (2 * R * aspect + 16), H / (2 * R * 0.82 + 16));
  const len = String(C.NUMS[level]).length, bh0 = len >= 4 ? 20 : len === 3 ? 22 : 25;
  r.numBoost = max(1, (H * 0.3 / k) / bh0);
  g.setTransform(k, 0, 0, k, W / 2, H / 2);
  r.drawBlob(g, b, v, false, false, true);
}

// one floating background thing, centred on 0,0, about s px big
function drawFloater(g, kind, s, col, t) {
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = Math.max(1.5, s * 0.14); g.lineCap = "round"; g.lineJoin = "round";
  const circ = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, 2 * PI); if (fill) g.fill(); else g.stroke(); };
  if (kind === "blob") { circ(0, 0, s); g.beginPath(); g.arc(-s * 0.3, -s * 0.2, s * 0.1, 0, 2 * PI); g.arc(s * 0.3, -s * 0.2, s * 0.1, 0, 2 * PI); g.fill(); }
  else if (kind === "floor") { const r = s * 0.42; circ(-r, r * 0.6, r); circ(r, r * 0.6, r); circ(0, -r * 1.1, r); }
  else if (kind === "peg") { circ(0, 0, s * 0.8); circ(0, 0, s * 0.25, true); }
  else if (kind === "bar") { g.lineWidth = s * 0.5; g.beginPath(); g.moveTo(-s * 1.2, 0); g.lineTo(s * 1.2, 0); g.stroke(); g.lineWidth = s * 0.3; g.strokeStyle = "#000"; g.globalAlpha *= 0.6; g.beginPath(); g.moveTo(-s * 1.2, 0); g.lineTo(s * 1.2, 0); g.stroke(); }
  else if (kind === "square") { g.beginPath(); g.roundRect(-s * 0.8, -s * 0.8, s * 1.6, s * 1.6, s * 0.35); g.stroke(); }
  else if (kind === "pill") { g.beginPath(); g.roundRect(-s * 1.2, -s * 0.55, s * 2.4, s * 1.1, s * 0.55); g.stroke(); }
  else if (kind === "tri") { g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.9, s * 0.65); g.lineTo(-s * 0.9, s * 0.65); g.closePath(); g.stroke(); }
  else if (kind === "drop") { g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.75, s * 0.1, 0, s * 0.7); g.quadraticCurveTo(-s * 0.75, s * 0.1, 0, -s); g.stroke(); }
  else if (kind === "rock") { g.fillStyle = "#77778a"; g.beginPath(); [[-0.9, -0.2], [-0.4, -0.85], [0.5, -0.7], [0.95, 0.1], [0.4, 0.8], [-0.6, 0.7]].forEach(([x, y], i) => i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)); g.closePath(); g.fill(); }
  else if (kind === "bomb") {
    // little cartoon bomb: dark ball, chapter-coloured rim, grey cap, rope fuse, spark
    g.fillStyle = "#1b1c24"; circ(0, s * 0.15, s * 0.75, true); circ(0, s * 0.15, s * 0.75);
    g.save(); g.translate(s * 0.38, -s * 0.42); g.rotate(0.6); g.fillStyle = "#8d91a3"; g.fillRect(-s * 0.22, -s * 0.13, s * 0.44, s * 0.26); g.restore();
    g.strokeStyle = "#d9b27a"; g.lineWidth = Math.max(1.2, s * 0.1);
    g.beginPath(); g.moveTo(s * 0.5, -s * 0.58); g.quadraticCurveTo(s * 0.62, -s * 1.05, s * 1.05, -s * 0.95); g.stroke();
    g.fillStyle = "#ffd84a"; circ(s * 1.05, -s * 0.95, s * (0.2 + 0.08 * sin(t * 9)), true);
  }
  else if (kind === "flake") { g.strokeStyle = "#cfefff"; for (let i = 0; i < 3; i++) { g.rotate(PI / 3); g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.moveTo(s * 0.55, 0); g.lineTo(s * 0.8, -s * 0.25); g.moveTo(s * 0.55, 0); g.lineTo(s * 0.8, s * 0.25); g.stroke(); } }
  else if (kind === "coin") { g.fillStyle = "#ffcf40"; g.strokeStyle = "#ffcf40"; circ(0, 0, s * 0.8); circ(0, 0, s * 0.5); g.beginPath(); g.moveTo(0, -s * 0.28); g.lineTo(0, s * 0.28); g.stroke(); }
  else if (kind === "gear") { const n = 8; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * 2 * PI, r = i % 2 ? s * 0.72 : s; g.lineTo(cos(a) * r, sin(a) * r); } g.closePath(); g.stroke(); circ(0, 0, s * 0.3); }
  else if (kind === "ring") { circ(0, 0, s * 0.85); g.beginPath(); g.arc(0, 0, s * 0.5, t * 2, t * 2 + 2.2); g.stroke(); }
  else if (kind === "fly") { const gr = g.createRadialGradient(0, 0, 0, 0, 0, s); gr.addColorStop(0, "rgba(220,255,170,1)"); gr.addColorStop(1, "rgba(220,255,170,0)"); g.fillStyle = gr; g.globalAlpha = Math.min(1, g.globalAlpha * 4); circ(0, 0, s, true); }
  else if (kind === "chev") { for (const dx of [-s * 0.5, s * 0.4]) { g.beginPath(); g.moveTo(dx - s * 0.3, -s * 0.6); g.lineTo(dx + s * 0.3, 0); g.lineTo(dx - s * 0.3, s * 0.6); g.stroke(); } }
  else if (kind === "star") { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI - PI / 2, r = i % 2 ? s * 0.4 : s; g.lineTo(cos(a) * r, sin(a) * r); } g.closePath(); g.stroke(); }
  else circ(0, 0, s * 0.6);
}
