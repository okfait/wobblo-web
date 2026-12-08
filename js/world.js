// Wobblo world: the whole game simulation (no drawing here). Ported line by line from the Roblox
// World module (v1.8). Each blob is a ring of small round beads. A skin keeps neighbouring beads
// together and a pressure ("air inside") pushes the ring outward. Solved with small steps (XPBD).
import { C } from "./config.js";

const BEAD = C.BEAD;
const D = 2 * BEAD;
const D2 = D * D;
const MARGIN = 6;
const CELL = D + MARGIN;
const { sqrt, min, max, abs, floor, cos, sin, atan2, exp } = Math;
const PI = Math.PI;

const WL = C.WL, WR = C.WR, WT = C.WT, WB = C.WB;
const CRL = WL + C.CORNER_R, CRR = WR - C.CORNER_R, CRY = WB - C.CORNER_R, CRB = C.CORNER_R - C.BEAD;
const BH = C.BUMP_H;
const BAR_Y = C.BAR_Y, HH = C.HH;

// grid for finding nearby beads (cells clamped: never misses a neighbour, see buildPairs)
const GW = 48, GHT = 48;
const head = new Int32Array(GW * GHT);

// seeded dice (daily cup: everyone gets the same row blobs)
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  const next = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (a, b) => a + floor(next() * (b - a + 1)) };
}
const randInt = (a, b) => a + floor(Math.random() * (b - a + 1));

function area(b) {
  const x = b.x, y = b.y, n = b.n;
  let A = 0, xp = x[n - 1], yp = y[n - 1];
  for (let i = 0; i < n; i++) {
    const xi = x[i], yi = y[i];
    A += xp * yi - xi * yp;
    xp = xi; yp = yi;
  }
  return A * 0.5;
}

function bbox(b) {
  const x = b.x, y = b.y;
  let a = 1e9, c = -1e9, d = 1e9, e = -1e9, sx = 0, sy = 0;
  for (let i = 0; i < b.n; i++) {
    const xi = x[i], yi = y[i];
    sx += xi; sy += yi;
    if (xi < a) a = xi;
    if (xi > c) c = xi;
    if (yi < d) d = yi;
    if (yi > e) e = yi;
  }
  b.minx = a - BEAD; b.maxx = c + BEAD; b.miny = d - BEAD; b.maxy = e + BEAD;
  b.cx = sx / b.n; b.cy = sy / b.n;
}

function folded(b) {
  const x = b.x, y = b.y, n = b.n;
  for (let i = 0; i <= n - 3; i++) {
    const ax = x[i], ay = y[i], bx = x[i + 1], by = y[i + 1];
    const ex = bx - ax, ey = by - ay;
    const last = i === 0 ? n - 2 : n - 1;
    for (let j = i + 2; j <= last; j++) {
      const j2 = j === n - 1 ? 0 : j + 1;
      const cx = x[j], cy = y[j], dx = x[j2], dy = y[j2];
      const d1 = ex * (cy - ay) - ey * (cx - ax);
      const d2 = ex * (dy - ay) - ey * (dx - ax);
      if (d1 * d2 < 0) {
        const fx = dx - cx, fy = dy - cy;
        const d3 = fx * (ay - cy) - fy * (ax - cx);
        const d4 = fx * (by - cy) - fy * (bx - cx);
        if (d3 * d4 < 0 && min(j - i, n - (j - i)) >= 4) return true;
      }
    }
  }
  return false;
}

function bboxHit(A, B, m) {
  return !(A.maxx + m < B.minx || B.maxx + m < A.minx || A.maxy + m < B.miny || B.maxy + m < A.miny);
}

export function meanVel(b) {
  let sx = 0, sy = 0;
  for (let i = 0; i < b.n; i++) { sx += b.vx[i]; sy += b.vy[i]; }
  return [sx / b.n, sy / b.n];
}

function angleOf(b) {
  const x = b.x, y = b.y, ux = b.ux, uy = b.uy, cx = b.cx, cy = b.cy;
  let sd = 0, sc = 0;
  for (let i = 0; i < b.n; i++) {
    const qx = x[i] - cx, qy = y[i] - cy;
    sd += ux[i] * qx + uy[i] * qy;
    sc += ux[i] * qy - uy[i] * qx;
  }
  return atan2(sc, sd);
}

function inside(px, py, b) {
  const x = b.x, y = b.y, n = b.n;
  let c = false, j = n - 1;
  for (let i = 0; i < n; i++) {
    const xi = x[i], yi = y[i], xj = x[j], yj = y[j];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c;
    j = i;
  }
  return c;
}

function nearestOnSkin(px, py, b) {
  const x = b.x, y = b.y, n = b.n;
  let best = 1e18, bx = px, by = py;
  for (let i = 0; i < n; i++) {
    const j = i === n - 1 ? 0 : i + 1;
    const ax = x[i], ay = y[i];
    const ex = x[j] - ax, ey = y[j] - ay;
    let l2 = ex * ex + ey * ey;
    if (l2 < 1e-9) l2 = 1e-9;
    let u = ((px - ax) * ex + (py - ay) * ey) / l2;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    const qx = ax + ex * u, qy = ay + ey * u;
    const d2 = (qx - px) * (qx - px) + (qy - py) * (qy - py);
    if (d2 < best) { best = d2; bx = qx; by = qy; }
  }
  return [sqrt(best), bx, by];
}

function rayReach(b, mx, my, dx, dy) {
  const x = b.x, y = b.y, n = b.n;
  let best = 0, px = x[n - 1], py = y[n - 1];
  for (let i = 0; i < n; i++) {
    const qx = x[i], qy = y[i];
    const ex = qx - px, ey = qy - py;
    const den = dx * ey - dy * ex;
    if (abs(den) > 1e-9) {
      const wx = px - mx, wy = py - my;
      const t = (wx * ey - wy * ex) / den;
      const s = (wx * dy - wy * dx) / den;
      if (t > best && s >= 0 && s <= 1) best = t;
    }
    px = qx; py = qy;
  }
  return best;
}

// the free part of a's skin (beads not pressed against b): [start, count] or null
function freeRun(a, b) {
  const n = a.n, x = a.x, y = a.y, bx = b.x, by = b.y, bn = b.n;
  const lim = (D * 1.3) ** 2;
  const free = new Array(n).fill(true);
  let any = false;
  for (let i = 0; i < n; i++) {
    const xi = x[i], yi = y[i];
    if (xi > b.minx - 14 && xi < b.maxx + 14 && yi > b.miny - 14 && yi < b.maxy + 14) {
      for (let j = 0; j < bn; j++) {
        const dx = xi - bx[j], dy = yi - by[j];
        if (dx * dx + dy * dy < lim) { free[i] = false; any = true; break; }
      }
    }
  }
  if (!any) return null;
  let start = -1, runs = 0;
  for (let i = 0; i < n; i++) {
    const ip = i === 0 ? n - 1 : i - 1;
    if (free[i] && !free[ip]) { runs++; start = i; }
  }
  if (runs !== 1) return null;
  let cnt = 0, i = start;
  while (free[i] && cnt < n) { cnt++; i = i === n - 1 ? 0 : i + 1; }
  return [start, cnt];
}

// LEVEL TWISTS (web only): blob shapes. A shape = a small polygon grown by a round corner,
// resampled to n points with the same skin length as a circle (perimeter 2*PI at radius 1).
const SHAPES = {
  square: { v: [[-1, -1], [1, -1], [1, 1], [-1, 1]], rc: 0.45 },
  tri: { v: [[0, -1.25], [1.08, 0.62], [-1.08, 0.62]], rc: 0.42 },
  pill: { v: [[-1, 0], [1, 0]], rc: 0.85 },
  rock: { v: [[-0.9, -0.7], [0.3, -1.05], [1.05, -0.35], [0.85, 0.75], [-0.2, 1.05], [-1.05, 0.3]], rc: 0.55 },
};
const shapeCache = new Map();
export function shapeOffsets(kind, n) {
  const key = kind + "|" + n;
  if (shapeCache.has(key)) return shapeCache.get(key);
  const S = SHAPES[kind], rc = S.rc, m = S.v.length;
  let V = S.v, sa = 0;
  for (let i = 0; i < m; i++) { const a = V[i], b = V[(i + 1) % m]; sa += a[0] * b[1] - b[0] * a[1]; }
  if (sa < 0) V = V.slice().reverse();
  const pts = [];
  const sgn = 1;
  for (let i = 0; i < m; i++) {
    const p = V[(i + m - 1) % m], c = V[i], q = V[(i + 1) % m];
    // outward normals of the edges in and out of this corner
    const nIn = norm(c[0] - p[0], c[1] - p[1], sgn), nOut = norm(q[0] - c[0], q[1] - c[1], sgn);
    let a0 = atan2(nIn[1], nIn[0]), a1 = atan2(nOut[1], nOut[0]);
    if (m === 2) { a0 = i === 0 ? PI / 2 : -PI / 2; a1 = a0 + PI; }
    let da = a1 - a0;
    while (da <= 0) da += 2 * PI;
    if (m === 2) da = PI;
    const k = max(2, Math.ceil(da / 0.1));
    for (let j = 0; j <= k; j++) { const a = a0 + da * j / k; pts.push([c[0] + rc * cos(a), c[1] + rc * sin(a)]); }
  }
  const K = pts.length, cum = [0];
  for (let i = 1; i <= K; i++) { const a = pts[i - 1], b = pts[i % K]; cum[i] = cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const P = cum[K], sc = 2 * PI / P;
  let mx = 0, my = 0;
  for (const q of pts) { mx += q[0]; my += q[1]; }
  mx /= K; my /= K;
  const sx = new Float64Array(n), sy = new Float64Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const want = i / n * P;
    while (k < K - 1 && cum[k + 1] < want) k++;
    const a = pts[k], b = pts[(k + 1) % K], seg = cum[k + 1] - cum[k];
    const u = seg > 1e-9 ? (want - cum[k]) / seg : 0;
    sx[i] = (a[0] + (b[0] - a[0]) * u - mx) * sc;
    sy[i] = (a[1] + (b[1] - a[1]) * u - my) * sc;
  }
  // centre exactly on (0,0): any leftover offset would push the blob along like a little engine
  let ax = 0, ay = 0;
  for (let i = 0; i < n; i++) { ax += sx[i]; ay += sy[i]; }
  for (let i = 0; i < n; i++) { sx[i] -= ax / n; sy[i] -= ay / n; }
  let A = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; A += sx[i] * sy[j] - sx[j] * sy[i]; }
  const out = { sx, sy, k: abs(A) / 2 / PI };
  shapeCache.set(key, out);
  return out;
}
function norm(dx, dy, sgn) { const l = Math.hypot(dx, dy) || 1; return [sgn * dy / l, -sgn * dx / l]; }

export class World {
  constructor() {
    this.blobs = [];
    this.nextId = 1;
    this.events = [];
    this.hits = [];
    this.bumpers = [
      { side: -1, d: 0, load: 0, pos: 0, from: 0, goal: 0 },
      { side: 1, d: 0, load: 0, pos: 0, from: 0, goal: 0 },
    ];
    this.slot = [0, 0];
    this.spawnCool = [0, 0];
    this.spawnT = 0;
    this.full = 0;
    this.overT = 0;
    this.over = false;
    this.openLeft = 2;
    this.best = 0;
    this.sel = null;
    this.lockSel = null;
    this.pick = null;
    this.frame = 0;
    this.gap = [WR - WL, WR - WL];
    this.shoveT = 0;
    this.continues = 0;
    this.pops = [];
    // level twists (web only): obstacles in the cup, blob shapes, stones, wind, slippery floor
    this.obst = [];
    this.time = 0;
    this.wind = 0;
    this.fric = null;
    this.shapes = null;
    this.cleared = 0;
    this.breaks = [];
    this.warps = [];
    // story mode extras: moving bars, portals, conveyor floor, gold / bomb / frozen blobs
    this.movers = null;    // [{ q: obstacle index, kind: "spin"|"slide"|"lift", cx, cy, len, amp, sp, ph }]
    this.portals = null;   // [{ ax, ay, bx, by, r }]: a FLYING blob that goes in one ring comes out the other
    this.belt = 0;         // floor conveyor speed (+ = to the right)
    this.beltFlip = 0;     // seconds between direction flips (0 = never)
    this.goldP = 0;        // chance a new row blob is golden
    this.goldGot = 0;      // golden blobs merged
    this.goldEvery = 0;    // gold-goal levels: a golden row blob every ~N new blobs (steady, not luck)
    this.goldWait = 2;     // new blobs until the next golden one
    this.bombEvery = 0;    // a bomb joins the row every N throws (0 = none)
    this.bombFuse = 8;     // throws a row bomb gets
    this.bombLeft = -1;    // row bombs still to come (-1 = no cap)
    this.nextBomb = 0;     // throw count when the next row bomb shows up
    this.throwN = 0;       // throws so far
    this.defused = 0;      // bombs merged away
    this.boom = null;      // the bomb that went off (game over)
    this.thawed = 0;       // frozen blobs thawed
    this.spawnN = 0;       // row blobs spawned so far
    // candidate bead pairs (rebuilt every frame)
    this.np = 0;
    this.PA = []; this.PI = []; this.PB = []; this.PJ = [];
    this.WA = []; this.WB = []; this.SOFT = []; this.FR = [];
    this.nxt = new Int32Array(4096);
    this.GB = []; this.GI = new Int32Array(4096);
    this.pairOk = new Map();
  }

  rnd(a, b) { return this.rng ? this.rng.int(a, b) : randInt(a, b); }

  // ------------------------------------------------------------ blobs
  makeBlob(x, y, level, vx, vy, g, ell) {
    const rr = C.RAD[level] - BEAD;
    const spc = min(C.SPACING_MAX, C.SPACING * Math.pow(C.RAD[level] / C.RAD[0], C.SPACING_POW));
    const n = max(8, floor(2 * PI * rr / spc + 0.5));
    const F = () => new Float64Array(n);
    const b = {
      id: this.nextId, level, n, rr,
      restL: 2 * rr * sin(PI / n),
      A0: 0.5 * n * rr * rr * sin(2 * PI / n),
      x: F(), y: F(), vx: F(), vy: F(), px: F(), py: F(), gx: F(), gy: F(), ux: F(), uy: F(),
      g: g || 1, popT: 0, infl: 1,
      onBar: false, fresh: 0, grace: 0, cool: 0, born: 0, age: 0,
      cx: x, cy: y, ang: 0, minx: x - rr, maxx: x + rr, miny: y - rr, maxy: y + rr,
      flash: 0, flashMax: 1, ignore: {}, driveT: 0, dvx: 0, dvy: 0, calm: 0,
      tx: x, speed: 0, lastSpeed: 0, dirty: true, slack: C.SKIN_SLACK,
      lowT: 0, band: null, sel: false,
      soft: 0, softT: 0, softDur: 0, softPeak: 0, round: 0, roundT: 0, roundDur: 0,
    };
    this.nextId++;
    b.alpha = C.SQUISH * b.A0 * Math.pow(spc / C.SPACING, C.SPACING_AIR);
    b.skinSoft = C.SKIN_SOFT * Math.pow(C.RAD[0] / C.RAD[level], C.SKIN_SIZE_POW) * Math.pow(spc / C.SPACING, C.SPACING_SKIN);
    const phase = Math.random() * 2 * PI;
    for (let i = 0; i < n; i++) {
      const t = phase + i / n * 2 * PI;
      const c = cos(t), s = sin(t);
      b.ux[i] = c; b.uy[i] = s;
      let ox, oy;
      if (ell) {
        const a = ell.a * c, bb = ell.b * s;
        ox = ell.ux * a - ell.uy * bb; oy = ell.uy * a + ell.ux * bb;
      } else {
        ox = c * rr * b.g; oy = s * rr * b.g;
      }
      b.x[i] = x + ox; b.y[i] = y + oy;
      b.px[i] = b.x[i]; b.py[i] = b.y[i];
      b.vx[i] = vx; b.vy[i] = vy;
    }
    const sh = this.shapes && this.shapes(level);
    if (sh) this.setShape(b, sh);
    this.blobs.push(b);
    return b;
  }

  setShape(b, kind, stiff) {
    const o = shapeOffsets(kind, b.n);
    b.shape = kind; b.sx = o.sx; b.sy = o.sy; b.shapeK = o.k; b.shapeStiff = stiff || C.SHAPE_STIFF;
  }

  // shaped blobs go jelly for a moment (hard hits, hard throws, right after a merge):
  // amt 0..1 = how soft (1 = barely holds its shape), dur = seconds to firm up again
  soften(b, amt, dur) {
    if (!b.shape || b.stone || b.onBar) return;
    amt = min(1, amt);
    if (amt < b.soft) return;
    b.softPeak = amt; b.soft = amt; b.softT = dur; b.softDur = dur;
  }

  // a fresh merge starts out as a plain round blob and grows into its shape over dur seconds
  roundOut(b, dur) {
    if (!b.shape || b.stone || b.onBar) return;
    b.roundPeak = C.SHAPE_MERGE_ROUNDNESS; b.round = b.roundPeak; b.roundT = dur; b.roundDur = dur;
  }

  // a stone: never merges, cracks when a merge happens right next to it
  makeStone(x, y, level, hp) {
    const b = this.makeBlob(x, y, level, 0, 0, 0.9);
    b.stone = hp;
    b.stoneMax = hp;
    this.setShape(b, "rock", 0.3);
    b.cool = 1e9;
    bbox(b);
    return b;
  }

  // a frozen blob: can't merge until a merge right next to it cracks the ice (hp times)
  makeIce(x, y, level, hp) {
    const b = this.makeBlob(x, y, level, 0, 0, 0.9);
    b.ice = hp; b.iceMax = hp;
    bbox(b);
    return b;
  }
  // a bomb blob: a normal blob with a fuse (throws). Merge it before the fuse runs out
  makeBomb(x, y, level, fuse) {
    const b = this.makeBlob(x, y, level, 0, 0, 0.9);
    b.bomb = fuse; b.bombMax = fuse;
    bbox(b);
    return b;
  }
  // moving bars: updated every frame before the physics
  moveObst() {
    const t = this.time;
    for (const m of this.movers) {
      const o = this.obst[m.q];
      if (!o) continue;
      let x1, y1, x2, y2;
      if (m.kind === "spin") {
        const a = m.ph + m.sp * t;
        const ex = cos(a) * m.len, ey = sin(a) * m.len;
        x1 = m.cx - ex; y1 = m.cy - ey; x2 = m.cx + ex; y2 = m.cy + ey;
      } else if (m.kind === "lift") {
        const y = m.cy + m.amp * sin(m.ph + m.sp * t);
        x1 = m.cx - m.len; x2 = m.cx + m.len; y1 = y2 = y;
      } else {
        const x = m.cx + m.amp * sin(m.ph + m.sp * t);
        x1 = x - m.len; x2 = x + m.len; y1 = y2 = m.cy;
      }
      o.x1 = x1; o.y1 = y1; o.x2 = x2; o.y2 = y2;
      o.l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
      o.minx = min(x1, x2) - o.r - BEAD - 1; o.maxx = max(x1, x2) + o.r + BEAD + 1;
      o.miny = min(y1, y2) - o.r - BEAD - 1; o.maxy = max(y1, y2) + o.r + BEAD + 1;
    }
  }
  // portals: only blobs that are still flying from a throw go through
  warp() {
    for (const b of this.blobs) {
      if (b.onBar || b.stone || b.ice || !(b.fresh > 0) || b.landed) continue;
      if (b.warpT > 0) { b.warpT -= 1 / 60; continue; }
      for (const p of this.portals) {
        let dx = 0, dy = 0, hit = false;
        if (Math.hypot(b.cx - p.ax, b.cy - p.ay) < p.r) { dx = p.bx - p.ax; dy = p.by - p.ay; hit = true; }
        else if (Math.hypot(b.cx - p.bx, b.cy - p.by) < p.r) { dx = p.ax - p.bx; dy = p.ay - p.by; hit = true; }
        if (!hit) continue;
        for (let i = 0; i < b.n; i++) { b.x[i] += dx; b.y[i] += dy; b.px[i] += dx; b.py[i] += dy; }
        b.cx += dx; b.cy += dy;
        bbox(b);
        b.warpT = 0.7;
        b.fresh = max(b.fresh, 0.6);
        this.warps.push({ x: b.cx - dx, y: b.cy - dy, x2: b.cx, y2: b.cy, level: b.level });
        break;
      }
    }
  }

  // ------------------------------------------------------------ pairs
  canTouch(A, B) {
    if (A.ignore[B.id] || B.ignore[A.id]) return false;
    if (A.onBar !== B.onBar) {
      const L = A.onBar ? B : A;
      const O = A.onBar ? A : B;
      if (L.rowGhost) return L.level === O.level && L.cool <= 0 && O.cool <= 0 && L.grace <= 0 && O.grace <= 0;
      if (L.fresh > 0) return true;
      if (O.age < 0.6) return false;
    }
    return true;
  }

  buildPairs() {
    head.fill(-1);
    const pairOk = this.pairOk;
    pairOk.clear();
    let total = 0;
    for (const b of this.blobs) total += b.n;
    if (this.nxt.length < total) { this.nxt = new Int32Array(total * 2); this.GI = new Int32Array(total * 2); }
    const nxt = this.nxt, GB = this.GB, GI = this.GI;
    const cellOf = (x, y) => {
      let gx = floor(x / CELL) + 4, gy = floor(y / CELL) + 4;
      gx = gx < 0 ? 0 : gx >= GW ? GW - 1 : gx;
      gy = gy < 0 ? 0 : gy >= GHT ? GHT - 1 : gy;
      return [gx, gy];
    };
    let k = 0;
    for (const b of this.blobs) {
      const x = b.x, y = b.y;
      for (let i = 0; i < b.n; i++) {
        GB[k] = b; GI[k] = i;
        const [gx, gy] = cellOf(x[i], y[i]);
        const key = gx * GHT + gy;
        nxt[k] = head[key];
        head[key] = k;
        k++;
      }
    }
    const PA = this.PA, PI_ = this.PI, PB = this.PB, PJ = this.PJ, PWA = this.WA, PWB = this.WB, SOFT = this.SOFT, FR = this.FR;
    let np = 0;
    const R2 = (D + MARGIN) * (D + MARGIN);
    for (let a = 0; a < k; a++) {
      const A = GB[a], i = GI[a];
      const ax = A.x[i], ay = A.y[i];
      const [gx, gy] = cellOf(ax, ay);
      for (let ox = -1; ox <= 1; ox++) {
        const cx = gx + ox;
        if (cx < 0 || cx >= GW) continue;
        for (let oy = -1; oy <= 1; oy++) {
          const cy = gy + oy;
          if (cy < 0 || cy >= GHT) continue;
          let c = head[cx * GHT + cy];
          while (c >= 0) {
            if (c > a) {
              const B = GB[c], j = GI[c];
              const dx = ax - B.x[j], dy = ay - B.y[j];
              if (dx * dx + dy * dy < R2) {
                let ok = true, wa = 1, wb = 1, soft = false, fr = 1;
                if (A === B) {
                  const di = abs(i - j);
                  if (di <= 2 || di >= A.n - 2 || A.tangled) ok = false;
                } else {
                  const key = A.id < B.id ? A.id * 65536 + B.id : B.id * 65536 + A.id;
                  let v = pairOk.get(key);
                  if (v === undefined) { v = this.canTouch(A, B); pairOk.set(key, v); }
                  ok = v;
                  if (A.onBar && !B.onBar) { wa = B.fresh > 0 ? 1 : 0; wb = 1; }
                  else if (B.onBar && !A.onBar) { wa = 1; wb = A.fresh > 0 ? 1 : 0; }
                  if (A.onBar !== B.onBar) fr = 0;
                  soft = A.born > 0 || B.born > 0;
                }
                if (ok) {
                  PA[np] = A; PI_[np] = i; PB[np] = B; PJ[np] = j;
                  PWA[np] = wa; PWB[np] = wb; SOFT[np] = soft; FR[np] = fr;
                  np++;
                }
              }
            }
            c = nxt[c];
          }
        }
      }
    }
    this.np = np;
  }

  // ------------------------------------------------------------ bar row
  barGather() {
    const row = [];
    for (const b of this.blobs) if (b.onBar && abs(b.cy - BAR_Y) < HH + 30) row.push(b);
    row.sort((a, b) => a.cx - b.cx);
    if (this.pick && !(this.pick.onBar && row.includes(this.pick))) this.pick = null;
    let sel = this.lockSel || this.pick;
    if (!(sel && sel.onBar && row.includes(sel))) {
      sel = null;
      const mid = (WL + WR) / 2;
      let bd = 1e9;
      for (const b of row) {
        const d = abs(b.cx - mid) - (b === this.sel ? 14 : 0);
        if (b.age > 0.3 && d < bd) { bd = d; sel = b; }
      }
    }
    if (this.sel !== sel) {
      if (this.sel) this.sel.sel = false;
      if (sel) sel.sel = true;
      this.sel = sel;
    }
    let W = 0;
    const offs = [];
    for (let i = 0; i < row.length; i++) {
      const b = row[i];
      const w = 0.95 * max(b.maxx - b.minx, (b.sel ? C.BARW_SEL : C.BARW)[b.level]);
      offs[i] = W + w / 2;
      W += w;
    }
    let x0 = (WL + WR) / 2 - W / 2;
    let sum = 0, cnt = 0;
    for (let i = 0; i < row.length; i++) {
      const b = row[i];
      if (b.age > C.ROW_SETTLE) { sum += b.cx - offs[i]; cnt++; }
    }
    if (cnt > 0) {
      const mid = x0;
      x0 = sum / cnt;
      x0 += (mid - x0) * C.BAR_CENTER;
    }
    x0 = max(WL, min(WR - W, x0));
    for (let i = 0; i < row.length; i++) row[i].tx = x0 + offs[i];
    for (const b of this.blobs) if (b.onBar && !row.includes(b)) b.tx = (WL + WR) / 2;
  }

  // ------------------------------------------------------------ one small step
  substep(dt) {
    const blobs = this.blobs;
    const grav = C.GRAVITY * (this.grav || 1) * dt;
    const inner = exp(-C.INNER_DAMP * dt);
    const air = exp(-C.AIR_DAMP * dt);
    const dt2 = dt * dt;

    // 1. move every bead by its speed
    for (const b of blobs) {
      const n = b.n, x = b.x, y = b.y, vx = b.vx, vy = b.vy, px = b.px, py = b.py;
      const [mx, my] = meanVel(b);
      let pushx = 0, pushy = 0;
      let inn = inner;
      let fly = b.air || 0;
      if (b.calm > 0) { inn = exp(-30 * dt); fly = 0; }
      else if (fly > 0) inn = exp(-(C.FLY_DAMP + (C.INNER_DAMP - C.FLY_DAMP) * (1 - fly)) * dt);
      if (b.onBar) {
        const young = b.age < C.ROW_SETTLE;
        const gain = young ? 6 : C.BAR_GAIN, lim = young ? C.SPAWN_SPEED : C.BAR_SPEED;
        let tvx = max(-lim, min(lim, (b.tx - b.cx) * gain));
        const tvy = (BAR_Y - b.cy) * 9;
        const k = min(1, 14 * dt);
        let kx = k;
        if (this.shoveT > 0 && b.age >= C.SHOVE_MIN_AGE) { tvx = 0; kx = min(1, C.SHOVE_GRIP * dt); }
        pushx = (tvx - mx) * kx; pushy = (tvy - my) * k;
        inn = min(inn, exp(-C.BAR_DAMP * dt));
      } else {
        pushy = grav;
        if (this.wind) pushx += this.wind * dt;
        if (b.rowHit && b.cy > BAR_Y - HH) pushy += C.ROW_SQUEEZE * dt;
        if (b.driveT > 0) {
          const k = min(1, 22 * dt);
          pushx += (b.dvx - mx) * k;
          pushy += (b.dvy - my) * k;
        }
      }
      const nmx = mx * air, nmy = my * air;
      if (fly > 0) {
        let cx = 0, cy = 0;
        for (let i = 0; i < n; i++) { cx += x[i]; cy += y[i]; }
        cx /= n; cy /= n;
        const ux = b.ux, uy = b.uy;
        let sd = 0, sc = 0;
        for (let i = 0; i < n; i++) {
          const qx = x[i] - cx, qy = y[i] - cy;
          sd += ux[i] * qx + uy[i] * qy;
          sc += ux[i] * qy - uy[i] * qx;
        }
        const th = atan2(sc, sd), cs = cos(th), sn = sin(th);
        const shp = b.shape && !b.onBar;
        const r = sqrt(max(area(b), 1) / PI / (shp ? b.shapeK : 1));
        const k = C.FLY_SPRING * fly * dt * (shp ? 1 - 0.85 * b.soft : 1);
        for (let i = 0; i < n; i++) {
          const rx = (shp ? b.sx[i] : ux[i]) * r, ry = (shp ? b.sy[i] : uy[i]) * r;
          vx[i] += (cx + rx * cs - ry * sn - x[i]) * k;
          vy[i] += (cy + rx * sn + ry * cs - y[i]) * k;
        }
      }
      for (let i = 0; i < n; i++) {
        const ix = nmx + (vx[i] - mx) * inn + pushx;
        const iy = nmy + (vy[i] - my) * inn + pushy;
        px[i] = x[i]; py[i] = y[i];
        x[i] += ix * dt; y[i] += iy * dt;
      }
    }

    // 2. skin + pressure
    for (const b of blobs) {
      if (b.morphT) continue;
      const n = b.n, x = b.x, y = b.y;
      let L = b.restL * b.g;
      const aS = (b.onBar ? C.BAR_SKIN : b.skinSoft) / dt2;
      const den = 1 / (2 + aS);
      let denIn = den;
      if (!b.onBar) { L *= b.slack || 1; denIn = 1 / (2 + aS * C.SKIN_PUSH); }
      for (let i = 0; i < n; i++) {
        const j = i === n - 1 ? 0 : i + 1;
        const dx = x[j] - x[i], dy = y[j] - y[i];
        const d = sqrt(dx * dx + dy * dy);
        if (d > 1e-6) {
          const s = (d - L) * (d < L ? denIn : den) / d;
          x[i] += dx * s; y[i] += dy * s;
          x[j] -= dx * s; y[j] -= dy * s;
        }
      }
      const At = b.A0 * b.g * b.g * b.infl;
      const A = area(b);
      const gx = b.gx, gy = b.gy;
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const ip = i === 0 ? n - 1 : i - 1;
        const inx = i === n - 1 ? 0 : i + 1;
        const ax = (y[inx] - y[ip]) * 0.5, ay = (x[ip] - x[inx]) * 0.5;
        gx[i] = ax; gy[i] = ay;
        sum += ax * ax + ay * ay;
      }
      const alpha = b.onBar ? b.alpha * 0.3 : b.alpha;
      const lam = -(A - At) / (sum + alpha / dt2);
      for (let i = 0; i < n; i++) { x[i] += gx[i] * lam; y[i] += gy[i] * lam; }
      if (b.shape && !b.onBar && !b.tangled) this.holdShape(b);
      if (b.tangled) {
        let cx = 0, cy = 0;
        for (let i = 0; i < n; i++) { cx += x[i]; cy += y[i]; }
        cx /= n; cy /= n;
        const ux = b.ux, uy = b.uy;
        let sd = 0, sc = 0;
        for (let i = 0; i < n; i++) {
          const qx = x[i] - cx, qy = y[i] - cy;
          sd += ux[i] * qx + uy[i] * qy;
          sc += ux[i] * qy - uy[i] * qx;
        }
        const th = atan2(sc, sd), cs = cos(th), sn = sin(th);
        const r = b.rr * b.g * sqrt(b.infl);
        const px = b.px, py = b.py;
        const capS = C.TANGLE_STEP;
        for (let i = 0; i < n; i++) {
          const rx = ux[i] * r, ry = uy[i] * r;
          const tx = cx + rx * cs - ry * sn, ty = cy + rx * sn + ry * cs;
          let ddx = (tx - x[i]) * 0.06, ddy = (ty - y[i]) * 0.06;
          const dd = ddx * ddx + ddy * ddy;
          if (dd > capS * capS) { const s = capS / sqrt(dd); ddx *= s; ddy *= s; }
          x[i] += ddx; y[i] += ddy;
          px[i] += ddx; py[i] += ddy;
        }
      }
    }

    // 3. bead against bead, with friction
    const PA = this.PA, PI_ = this.PI, PB = this.PB, PJ = this.PJ, PWA = this.WA, PWB = this.WB, SOFT = this.SOFT, FR = this.FR;
    const mu = this.fric != null ? C.FRICTION * this.fric : C.FRICTION, cap = C.BORN_CAP;
    for (let p = 0; p < this.np; p++) {
      const A = PA[p], i = PI_[p], B = PB[p], j = PJ[p];
      const Ax = A.x, Ay = A.y, Bx = B.x, By = B.y;
      let ax = Ax[i], ay = Ay[i], bx = Bx[j], by = By[j];
      const dx = ax - bx, dy = ay - by;
      const d2 = dx * dx + dy * dy;
      if (d2 < D2) {
        if (A !== B) {
          A.hit = true; B.hit = true;
          if (A.onBar !== B.onBar) {
            const L = A.onBar ? B : A;
            L.rowHitNow = true;
            if (L.fresh > 0 && L.fresh < 1.68) {
              this.shoveHit = true;
              if (!L.shoved) this.shoveBy = L;
            }
          }
        }
        const wa = PWA[p], wb = PWB[p];
        const ws = wa + wb;
        if (ws > 0) {
          const d = sqrt(d2);
          let nx, ny;
          if (d > 1e-5) { nx = dx / d; ny = dy / d; } else { nx = 0; ny = -1; }
          const pen = D - d;
          let corr = pen / ws;
          if (SOFT[p] && corr > cap) corr = cap;
          ax += nx * corr * wa; ay += ny * corr * wa;
          bx -= nx * corr * wb; by -= ny * corr * wb;
          const rx = (ax - A.px[i]) - (bx - B.px[j]);
          const ry = (ay - A.py[i]) - (by - B.py[j]);
          const rn = rx * nx + ry * ny;
          const tx = rx - rn * nx, ty = ry - rn * ny;
          const tl = sqrt(tx * tx + ty * ty);
          if (tl > 1e-7) {
            const lim = mu * FR[p] * corr * ws;
            let f = tl < lim ? 1 : lim / tl;
            f /= ws;
            ax -= tx * f * wa; ay -= ty * f * wa;
            bx += tx * f * wb; by += ty * f * wb;
          }
          Ax[i] = ax; Ay[i] = ay; Bx[j] = bx; By[j] = by;
        }
      }
    }

    // 4. walls, bumpers, bar row
    const xl = WL + BEAD, xr = WR - BEAD, yt = WT + BEAD, yb = WB - BEAD;
    const wmu = this.fric != null ? C.WALL_FRICTION * this.fric : C.WALL_FRICTION;
    const obst = this.obst, nob = obst.length;
    const belt = this.belt ? this.belt * (this.beltDir || 1) * dt : 0;
    const bumps = this.bumpers;
    const BRB = C.BR + BEAD;
    const bx1 = this.bumperX(0), bx2 = this.bumperX(1);
    const by0 = C.PORT_Y;
    for (const b of blobs) {
      const n = b.n, x = b.x, y = b.y, px = b.px, py = b.py;
      const bar = b.onBar;
      const band = (b.band || HH) - BEAD;
      const blo = BAR_Y - band, bhi = BAR_Y + band;
      const nearBump = !bar && b.maxy > by0 - BRB - BH && b.miny < by0 + BRB + BH;
      const clampRow = bar && !b.morphT && abs(b.cy - BAR_Y) < HH + 60;
      for (let i = 0; i < n; i++) {
        let xi = x[i], yi = y[i];
        if (xi < xl || xi > xr || yi > yb || yi < yt) b.hit = true;
        if (xi < xl) {
          const pen = xl - xi; xi = xl;
          const s = yi - py[i];
          yi -= s * min(1, wmu * pen / (abs(s) + 1e-9));
        } else if (xi > xr) {
          const pen = xi - xr; xi = xr;
          const s = yi - py[i];
          yi -= s * min(1, wmu * pen / (abs(s) + 1e-9));
        }
        if (yi > yb) {
          const pen = yi - yb; yi = yb;
          // floor friction. On a conveyor the floor itself moves: friction pulls the blob toward the belt's
          // speed (never past it). Before it just shoved beads sideways every substep = blobs flew at ~400px/s
          const s = xi - px[i] - belt;
          xi -= s * min(1, wmu * pen / (abs(s) + 1e-9));
        } else if (yi < yt) yi = yt;
        if (yi > CRY && (xi < CRL || xi > CRR)) {
          const ccx = xi < CRL ? CRL : CRR;
          const dx = xi - ccx, dy = yi - CRY;
          const d = sqrt(dx * dx + dy * dy);
          if (d > CRB) { const k = CRB / d; xi = ccx + dx * k; yi = CRY + dy * k; }
        }
        if (nearBump) {
          for (let k = 0; k < 2; k++) {
            const cx = k === 0 ? bx1 : bx2;
            const dx = xi - cx;
            let dy = yi - by0;
            dy = dy > BH ? dy - BH : (dy < -BH ? dy + BH : 0);
            const dd = dx * dx + dy * dy;
            if (dd < BRB * BRB) {
              const d = sqrt(dd) + 1e-9;
              const pen = BRB - d;
              xi += dx / d * pen; yi += dy / d * pen;
              bumps[k].load += pen * abs(dx / d);
              b.hit = true;
            }
          }
        }
        if (nob && !bar) {
          for (let q = 0; q < nob; q++) {
            const o = obst[q];
            if (xi < o.minx || xi > o.maxx || yi < o.miny || yi > o.maxy) continue;
            const ex = o.x2 - o.x1, ey = o.y2 - o.y1;
            let u = o.l2 > 0 ? ((xi - o.x1) * ex + (yi - o.y1) * ey) / o.l2 : 0;
            u = u < 0 ? 0 : u > 1 ? 1 : u;
            const dx = xi - (o.x1 + ex * u), dy = yi - (o.y1 + ey * u);
            const dd = dx * dx + dy * dy, R = o.r + BEAD;
            if (dd < R * R) {
              const d = sqrt(dd) + 1e-9, nx = dx / d, ny = dy / d, pen = R - d;
              xi += nx * pen; yi += ny * pen;
              const sx = xi - px[i], sy = yi - py[i];
              const sn = sx * nx + sy * ny, tx = sx - sn * nx, ty = sy - sn * ny;
              const tl = sqrt(tx * tx + ty * ty) + 1e-9, f = min(1, wmu * pen / tl);
              xi -= tx * f; yi -= ty * f;
              b.hit = true;
            }
          }
        }
        if (clampRow) {
          if (yi < blo) yi = blo; else if (yi > bhi) yi = bhi;
        }
        x[i] = xi; y[i] = yi;
      }
    }

    // 4b. a blob just merged into the row glides into a long flat pill
    const mk = 1 - exp(-C.TOP_MORPH_RATE * dt);
    for (const b of blobs) {
      if (!b.morphT) continue;
      const n = b.n, x = b.x, y = b.y, px = b.px, py = b.py, ox = b.mox, oy = b.moy;
      let cx = 0;
      for (let i = 0; i < n; i++) cx += x[i];
      const m = b.mos + BEAD + 1;
      cx = max(WL + m, min(WR - m, cx / n));
      for (let i = 0; i < n; i++) {
        const ddx = (cx + ox[i] - x[i]) * mk, ddy = (BAR_Y + oy[i] - y[i]) * mk;
        x[i] += ddx; y[i] += ddy; px[i] += ddx; py[i] += ddy;
      }
    }

    // 5. new speeds from how far each bead moved
    const vmax = C.MAX_SPEED, idt = 1 / dt, bmax = C.BOUNCE_MAX;
    for (const b of blobs) {
      const x = b.x, y = b.y, px = b.px, py = b.py, vx = b.vx, vy = b.vy, n = b.n;
      for (let i = 0; i < n; i++) {
        let ux = (x[i] - px[i]) * idt, uy = (y[i] - py[i]) * idt;
        const s2 = ux * ux + uy * uy;
        if (s2 > vmax * vmax) { const k = vmax / sqrt(s2); ux *= k; uy *= k; }
        vx[i] = ux; vy[i] = uy;
      }
      if (b.morphT) {
        const [mx, my] = meanVel(b);
        for (let i = 0; i < n; i++) { vx[i] = mx; vy[i] = my; }
      } else if (!b.onBar && !b.air && b.driveT <= 0 && !b.upOK) {
        let my = 0;
        for (let i = 0; i < n; i++) my += vy[i];
        my /= n;
        if (my < -bmax) {
          const k = -bmax - my;
          for (let i = 0; i < n; i++) vy[i] += k;
        }
      }
    }
  }

  // pull a shaped blob gently toward its shape (best-fit turn, same size as its air says)
  holdShape(b) {
    const n = b.n, x = b.x, y = b.y, sx = b.sx, sy = b.sy;
    let cx = 0, cy = 0;
    for (let i = 0; i < n; i++) { cx += x[i]; cy += y[i]; }
    cx /= n; cy /= n;
    let sd = 0, sc = 0;
    for (let i = 0; i < n; i++) {
      const qx = x[i] - cx, qy = y[i] - cy;
      sd += sx[i] * qx + sy[i] * qy;
      sc += sx[i] * qy - sy[i] * qx;
    }
    const th = atan2(sc, sd), cs = cos(th), sn = sin(th);
    const r = b.rr * b.g * sqrt(max(0.2, b.infl / b.shapeK));
    const soft = b.soft, rnd = b.round;
    // while it grows into its shape: the round target (same fit as a round blob) blended in
    let rcs = 0, rsn = 0, rr = 0;
    if (rnd > 0.001) {
      const ux = b.ux, uy = b.uy;
      let qd = 0, qc = 0;
      for (let i = 0; i < n; i++) {
        const qx = x[i] - cx, qy = y[i] - cy;
        qd += ux[i] * qx + uy[i] * qy;
        qc += ux[i] * qy - uy[i] * qx;
      }
      const t2 = atan2(qc, qd);
      rcs = cos(t2); rsn = sin(t2);
      rr = b.rr * b.g * sqrt(max(0.2, b.infl));
    }
    // soft = jelly: the pull drops a lot (geometric, so the wobble slows down smoothly) and
    // each bead can only be tugged a little per step, so a shape never snaps or shoves neighbours
    const k = soft > 0.001 ? b.shapeStiff * Math.pow(C.SHAPE_SOFT_MIN, soft) : b.shapeStiff;
    const cap = soft > 0.001 ? C.SHAPE_SOFT_CAP : 1e9, cap2 = cap * cap;
    for (let i = 0; i < n; i++) {
      const rx = sx[i] * r, ry = sy[i] * r;
      let tx = cx + rx * cs - ry * sn, ty = cy + rx * sn + ry * cs;
      if (rnd > 0.001) {
        const ox = b.ux[i] * rr, oy = b.uy[i] * rr;
        tx += (cx + ox * rcs - oy * rsn - tx) * rnd;
        ty += (cy + ox * rsn + oy * rcs - ty) * rnd;
      }
      let dx = (tx - x[i]) * k, dy = (ty - y[i]) * k;
      const dd = dx * dx + dy * dy;
      if (dd > cap2) { const s = cap / sqrt(dd); dx *= s; dy *= s; }
      x[i] += dx; y[i] += dy;
    }
  }

  // static bars / pegs inside the cup: [x1, y1, x2, y2, radius] (x2,y2 = x1,y1 for a round peg)
  setObstacles(list) {
    this.obst = list.map(([x1, y1, x2, y2, r]) => ({
      x1, y1, x2, y2, r, l2: (x2 - x1) ** 2 + (y2 - y1) ** 2,
      minx: min(x1, x2) - r - BEAD - 1, maxx: max(x1, x2) + r + BEAD + 1,
      miny: min(y1, y2) - r - BEAD - 1, maxy: max(y1, y2) + r + BEAD + 1,
    }));
  }

  bumperX(k) {
    const o = this.bumpers[k];
    if (o.side < 0) return WL + C.B_OUT - C.BR - o.pos;
    return WR - C.B_OUT + C.BR + o.pos;
  }

  // ------------------------------------------------------------ un-sticking
  unstick(A, B) {
    if (B.tangled) return;
    const x = A.x, y = A.y, px = A.px, py = A.py;
    const list = [];
    for (let i = 0; i < A.n; i++) {
      const xi = x[i], yi = y[i];
      if (xi > B.minx && xi < B.maxx && yi > B.miny && yi < B.maxy && inside(xi, yi, B)) list.push(i);
    }
    if (list.length === 0) return;
    if (list.length > A.n * 0.4) {
      let ux = A.cx - B.cx, uy = A.cy - B.cy;
      const l = sqrt(ux * ux + uy * uy);
      if (l < 1) { ux = 0; uy = -1; } else { ux /= l; uy /= l; }
      const s = min(6, B.rr * 0.15 + 2);
      for (let i = 0; i < A.n; i++) { x[i] += ux * s; y[i] += uy * s; px[i] += ux * s; py[i] += uy * s; }
    } else {
      for (const i of list) {
        const [d, qx, qy] = nearestOnSkin(x[i], y[i], B);
        if (d > 1e-4) {
          const nx = (qx - x[i]) / d, ny = (qy - y[i]) / d;
          const mx = qx + nx * BEAD - x[i], my = qy + ny * BEAD - y[i];
          x[i] += mx; y[i] += my; px[i] += mx; py[i] += my;
        }
      }
    }
    A.dirty = true;
  }

  rescue() {
    const bl = this.blobs;
    for (let a = 0; a < bl.length; a++) {
      const A = bl[a];
      for (let c = a + 1; c < bl.length; c++) {
        const B = bl[c];
        if (bboxHit(A, B, -BEAD) && this.canTouch(A, B)) { this.unstick(A, B); this.unstick(B, A); }
      }
    }
  }

  // ------------------------------------------------------------ merges
  doMerges() {
    const PA = this.PA, PI_ = this.PI, PB = this.PB, PJ = this.PJ, np = this.np;
    const R = D + 2.5, R2 = R * R;
    const gone = new Set();
    for (let p = 0; p < np; p++) {
      const A = PA[p], B = PB[p];
      // rainbow blobs (booster) merge with any size they touch, once they're down in the cup
      if (A !== B && (A.level === B.level || ((A.wild || B.wild) && !A.onBar && !B.onBar)) && !gone.has(A) && !gone.has(B) && !A.stone && !B.stone && !A.ice && !B.ice
        && A.grace <= 0 && B.grace <= 0 && A.cool <= 0 && B.cool <= 0) {
        const i = PI_[p], j = PJ[p];
        const dx = A.x[i] - B.x[j], dy = A.y[i] - B.y[j];
        if (dx * dx + dy * dy < R2) { gone.add(A); gone.add(B); if (A.wild && !B.wild) this.merge(B, A); else this.merge(A, B); }
      }
    }
    if (this.cracked) {
      for (const s of this.cracked) gone.add(s);
      this.cracked = null;
    }
    if (gone.size) {
      this.blobs = this.blobs.filter((b) => !gone.has(b));
      this.np = 0;
    }
  }

  // a merge right next to a stone cracks it; it breaks when out of hits
  crackStones(nb, A, B) {
    if (A.mark) this.cleared++;
    if (B.mark) this.cleared++;
    if (A.gold || B.gold) { this.goldGot++; this.breaks.push({ x: nb.cx, y: nb.cy, level: nb.level, gold: true }); }
    // two bombs merged together = both of them defused (before it counted 1 and a level could become unwinnable)
    if (A.bomb > 0 || B.bomb > 0) { this.defused += (A.bomb > 0 && B.bomb > 0) ? 2 : 1; this.breaks.push({ x: nb.cx, y: nb.cy, level: nb.level, defused: true }); }
    for (const s of this.blobs) {
      // a merge right next to a bomb puts its fuse out
      if (s.bomb > 0 && !s.onBar && s !== A && s !== B && (bboxHit(s, A, 14) || bboxHit(s, B, 14) || bboxHit(s, nb, 10))) {
        s.bomb = 0; s.flash = s.flashMax = 0.35;
        this.defused++;
        this.breaks.push({ x: s.cx, y: s.cy, level: s.level, defused: true });
        continue;
      }
      if (s.ice > 0 && s !== A && s !== B && (bboxHit(s, A, 14) || bboxHit(s, B, 14) || bboxHit(s, nb, 10))) {
        s.ice--;
        s.flash = s.flashMax = 0.35;
        if (s.ice <= 0) { s.ice = 0; s.cool = 0.25; this.thawed++; }
        this.breaks.push({ x: s.cx, y: s.cy, level: s.level, ice: true, broke: s.ice <= 0 });
        continue;
      }
      if (!s.stone || s.stone <= 0) continue;
      if (!(bboxHit(s, A, 14) || bboxHit(s, B, 14) || bboxHit(s, nb, 10))) continue;
      s.stone--;
      s.flash = s.flashMax = 0.35;
      if (s.stone <= 0) {
        (this.cracked ||= []).push(s);
        this.breaks.push({ x: s.cx, y: s.cy, level: s.level, broke: true });
      } else this.breaks.push({ x: s.cx, y: s.cy, level: s.level, broke: false });
    }
  }

  foreignInside(ox, oy, K, A, B, nb) {
    let a = 1e9, c = -1e9, d = 1e9, e = -1e9;
    for (let k = 0; k < K; k++) { a = min(a, ox[k]); c = max(c, ox[k]); d = min(d, oy[k]); e = max(e, oy[k]); }
    let cnt = 0;
    for (const o of this.blobs) {
      if (o !== A && o !== B && o !== nb && o.maxx > a && o.minx < c && o.maxy > d && o.miny < e) {
        const x = o.x, y = o.y;
        for (let i = 0; i < o.n; i++) {
          const px = x[i], py = y[i];
          if (px > a && px < c && py > d && py < e) {
            let ins = false, j = K - 1;
            for (let k = 0; k < K; k++) {
              const xk = ox[k], yk = oy[k], xj = ox[j], yj = oy[j];
              if ((yk > py) !== (yj > py) && px < (xj - xk) * (py - yk) / (yj - yk) + xk) ins = !ins;
              j = k;
            }
            if (ins) cnt++;
          }
        }
      }
    }
    return cnt;
  }

  meltShape(nb, A, B) {
    const wa = A.A0, wb = B.A0;
    let mx = (A.cx * wa + B.cx * wb) / (wa + wb), my = (A.cy * wa + B.cy * wb) / (wa + wb);
    const n = nb.n, x = nb.x, y = nb.y;
    const [ax, ay] = meanVel(A);
    const [bx, by] = meanVel(B);
    const vx = (ax + bx) / 2, vy = (ay + by) / 2;
    let ox = [], oy = [], K = 0;
    const ra = freeRun(A, B), rb = freeRun(B, A);
    const okRuns = ra && rb && ra[1] >= 3 && rb[1] >= 3;
    if (okRuns) {
      const [sa, ca] = ra, [sb, cb] = rb;
      const ea = (sa + ca - 1) % A.n;
      const eb = (sb + cb - 1) % B.n;
      const dd = (p, q, P, Q) => (p.x[q] - P.x[Q]) ** 2 + (p.y[q] - P.y[Q]) ** 2;
      if (dd(A, ea, B, sb) + dd(B, eb, A, sa) <= dd(A, ea, B, eb) + dd(B, sb, A, sa)) {
        for (let q = 0; q < ca; q++) { const i = (sa + q) % A.n; ox[K] = A.x[i]; oy[K] = A.y[i]; K++; }
        for (let q = 0; q < cb; q++) { const i = (sb + q) % B.n; ox[K] = B.x[i]; oy[K] = B.y[i]; K++; }
        if (this.foreignInside(ox, oy, K, A, B, nb) > 2) K = 0;
      }
    }
    if (K === 0) {
      const R = n * 4;
      ox = []; oy = [];
      for (let k = 0; k < R; k++) {
        const t = k / R * 2 * PI;
        const c = cos(t), s = sin(t);
        let r = max(rayReach(A, mx, my, c, s), rayReach(B, mx, my, c, s));
        if (r <= 0) r = nb.rr * 0.5;
        ox[k] = mx + c * r; oy[k] = my + s * r;
      }
      K = R;
      if (this.foreignInside(ox, oy, K, A, B, nb) > 2) K = 0;
    }
    if (K === 0) {
      const P = (A.maxx - A.minx) * (A.maxy - A.miny) >= (B.maxx - B.minx) * (B.maxy - B.miny) ? A : B;
      ox = []; oy = [];
      for (let i = 0; i < P.n; i++) { ox[i] = P.x[i]; oy[i] = P.y[i]; }
      K = P.n;
    }
    mx = 0; my = 0;
    for (let k = 0; k < K; k++) { mx += ox[k]; my += oy[k]; }
    mx /= K; my /= K;
    const cum = new Float64Array(K + 1);
    ox[K] = ox[0]; oy[K] = oy[0];
    cum[0] = 0;
    for (let k = 1; k <= K; k++) cum[k] = cum[k - 1] + sqrt((ox[k] - ox[k - 1]) ** 2 + (oy[k] - oy[k - 1]) ** 2);
    const P = cum[K];
    let k = 0;
    for (let i = 0; i < n; i++) {
      const want = i / n * P;
      while (k < K - 1 && cum[k + 1] < want) k++;
      const seg = cum[k + 1] - cum[k];
      const u = seg > 1e-9 ? (want - cum[k]) / seg : 0;
      x[i] = ox[k] + (ox[k + 1] - ox[k]) * u;
      y[i] = oy[k] + (oy[k + 1] - oy[k]) * u;
      nb.px[i] = x[i]; nb.py[i] = y[i];
      nb.vx[i] = vx; nb.vy[i] = vy;
    }
    const ph = atan2(y[0] - my, x[0] - mx);
    for (let i = 0; i < n; i++) {
      const a = ph + i / n * 2 * PI;
      nb.ux[i] = cos(a); nb.uy[i] = sin(a);
    }
    nb.g = max(1, P / (n * nb.restL));
    nb.infl = area(nb) / (nb.A0 * nb.g * nb.g);
    nb.shrink = C.MELT_SPEED;
    nb.melt = true;
    bbox(nb);
  }

  rowMorph(nb) {
    const n = nb.n, x = nb.x, y = nb.y;
    const h = HH - BEAD - 0.5;
    const s = max(0, (nb.A0 * C.BARA[nb.level] - PI * h * h) / (4 * h));
    const P = 4 * s + 2 * PI * h;
    const pt = (u) => {
      u = ((u % P) + P) % P;
      if (u < 2 * s) return [-s + u, -h];
      u -= 2 * s;
      if (u < PI * h) { const a = u / h; return [s + h * sin(a), -h * cos(a)]; }
      u -= PI * h;
      if (u < 2 * s) return [s - u, h];
      const a = (u - 2 * s) / h;
      return [-s - h * sin(a), h * cos(a)];
    };
    let cx = 0, cy = 0;
    for (let i = 0; i < n; i++) { cx += x[i]; cy += y[i]; }
    cx /= n; cy /= n;
    const M = 64;
    let best = 1e18, bu = 0, bd = 1;
    for (const dir of [1, -1]) {
      for (let k = 0; k < M; k++) {
        const u0 = k / M * P;
        let cost = 0;
        for (let i = 0; i < n; i++) {
          const [tx, ty] = pt(u0 + dir * i / n * P);
          cost += (x[i] - cx - tx) ** 2 + (y[i] - cy - ty) ** 2;
          if (cost >= best) break;
        }
        if (cost < best) { best = cost; bu = u0; bd = dir; }
      }
    }
    const ox = new Float64Array(n), oy = new Float64Array(n);
    for (let i = 0; i < n; i++) { const [a, b] = pt(bu + bd * i / n * P); ox[i] = a; oy[i] = b; }
    nb.mox = ox; nb.moy = oy; nb.mos = s + h;
    nb.morphT = C.TOP_MORPH_TIME;
  }

  merge(A, B) {
    let x = (A.cx + B.cx) / 2, y = (A.cy + B.cy) / 2;
    const [ax, ay] = meanVel(A);
    const [bx, by] = meanVel(B);
    const bar = A.onBar || B.onBar;
    if (A.level >= C.MAXL) {
      this.events.push({ x, y, level: A.level, max: true });
      return;
    }
    const L = A.level + 1;
    let ux = B.cx - A.cx, uy = B.cy - A.cy;
    const dist = sqrt(ux * ux + uy * uy);
    if (dist < 1e-3) { ux = 1; uy = 0; } else { ux /= dist; uy /= dist; }
    const rr = C.RAD[L] - BEAD;
    let ell;
    const melt = A.onBar === B.onBar || C.TOP_MELT;
    if (bar) {
      if (A.onBar && B.onBar) x = (A.cx + B.cx) / 2;
      else x = A.onBar ? A.cx : B.cx;
      y = BAR_Y;
      const eb = HH - BEAD - 1;
      const ea = max(eb, C.BARA[L] * rr * rr / eb);
      x = max(WL + BEAD + ea + 1, min(WR - BEAD - ea - 1, x));
      ell = { ux: 1, uy: 0, a: ea, b: eb };
    } else {
      const a = max(rr, min(rr * 1.25, dist / 2 + A.rr * 0.55));
      ell = { ux, uy, a, b: rr * rr / a * 0.97 };
    }
    const nb = this.makeBlob(x, y, L, (ax + bx) / 2, bar ? 0 : (ay + by) / 2, 1, ell);
    nb.grace = 0.07;
    nb.born = 0.5;
    nb.onBar = bar;
    nb.age = max(A.age, B.age);
    nb.infl = bar ? C.BARA[L] : 1;
    nb.flashMax = min(C.MERGE_COOL_MAX, C.MERGE_COOL_BASE + C.MERGE_COOL_PER * (L - 1));
    nb.flash = nb.flashMax;
    nb.cool = nb.flashMax;
    if (L > this.best) this.best = L;
    nb.popT = 0.1;
    bbox(nb);
    if (melt) {
      nb.popT = 0;
      nb.band = max(A.band || HH, B.band || HH);
      this.meltShape(nb, A, B);
      if (bar) {
        for (let i = 0; i < nb.n; i++) { nb.vx[i] = 0; nb.vy[i] = 0; }
        this.rowMorph(nb);
      }
    }
    if (!bar) { this.soften(nb, C.SHAPE_MERGE_SOFTNESS, C.SHAPE_MERGE_SOFT); this.roundOut(nb, C.SHAPE_MERGE_ROUND); }
    this.crackStones(nb, A, B);
    this.events.push({ x, y, level: L, max: false });
  }

  // ------------------------------------------------------------ spawning
  rollLevel(avoid) {
    const U = C.SPAWN_UNLOCK;
    let top = U[min(this.best, U.length - 1)];
    if (this.spawnHi != null) top = min(top, this.spawnHi);
    top += this.spawnPlus || 0;
    const opts = [];
    for (let l = this.spawnLo || 0; l <= top; l++) if (l !== avoid) opts.push(l);
    if (opts.length === 0) return null;
    return opts[this.rnd(0, opts.length - 1)];
  }

  spawn(level, side) {
    const g = 0.6;
    const rr = C.RAD[level] - BEAD;
    const eb = HH - BEAD - 1;
    const ea = max(eb, C.BARA[level] * rr * rr * g * g / eb);
    const x = side < 0 ? WL + BEAD + ea + 1 : WR - BEAD - ea - 1;
    const b = this.makeBlob(x, BAR_Y, level, -side * C.SPAWN_SPEED * 0.6, 0, g, { ux: 1, uy: 0, a: ea, b: eb });
    b.onBar = true;
    b.grace = 0.15;
    b.tx = x;
    b.infl = C.BARA[level];
    this.spawnN++;
    // row bombs: on a fixed beat (every N throws, a set number of them) so every try gets the same ones
    if (this.bombEvery && this.bombLeft !== 0 && this.throwN >= (this.nextBomb || this.bombEvery)) {
      b.bomb = this.bombFuse; b.bombMax = this.bombFuse;
      this.nextBomb = this.throwN + this.bombEvery;
      if (this.bombLeft > 0) this.bombLeft--;
    }
    if (b.bomb) { /* a bomb is never golden too */ }
    else if (this.goldEvery) {
      if (--this.goldWait <= 0) { b.gold = 1; this.goldWait = this.goldEvery + this.rnd(-1, 1); }
    } else if (this.goldP && this.rnd(0, 999) < this.goldP * 1000) b.gold = 1;
    this.slot[side < 0 ? 0 : 1] = 1;
    bbox(b);
    return b;
  }

  updateSpawning(dt) {
    this.spawnT += dt;
    let lo = WR, hi = WL, n = 0;
    const row = [];
    for (const b of this.blobs) {
      if (b.onBar && abs(b.cy - BAR_Y) < 50) {
        n++; row.push(b);
        if (b.minx < lo) lo = b.minx;
        if (b.maxx > hi) hi = b.maxx;
      }
    }
    const gap = n > 0 ? [lo - WL, WR - hi] : [WR - WL, WR - WL];
    this.gap = gap;
    for (let k = 0; k < 2; k++) {
      this.spawnCool[k] = max(0, this.spawnCool[k] - dt);
      this.slot[k] = max(0, this.slot[k] - dt * 0.7);
    }
    if (this.spawnT < 0.12) return;
    const order = gap[0] >= gap[1] ? [0, 1] : [1, 0];
    for (const k of order) {
      if (gap[k] >= C.GAPFULL && this.spawnCool[k] <= 0) {
        if (this.openLeft > 0 && n > 0) return;
        const side = k === 0 ? -1 : 1;
        let lvl;
        if (this.openLeft > 0) { this.openLeft--; lvl = this.spawnLo || 0; } // "no 1s" levels open with their smallest size
        else {
          let near = null, bd = 1e9;
          for (const b of row) {
            const dd = side < 0 ? b.cx - WL : WR - b.cx;
            if (dd < bd) { bd = dd; near = b; }
          }
          lvl = this.rollLevel(near ? near.level : -1);
        }
        if (lvl != null) {
          this.spawn(lvl, side);
          this.spawnCool[k] = 0.35;
          this.spawnT = 0;
          return;
        }
        this.spawnCool[k] = 0.2;
      }
    }
  }

  // ------------------------------------------------------------ throwing
  barBlobAt(x, y) {
    let best = null, bd = 1e9;
    for (const b of this.blobs) {
      if (b.onBar && abs(b.cy - BAR_Y) <= HH + 56) {
        if (x >= b.minx - 12 && x <= b.maxx + 12 && y >= b.miny - 16 && y <= b.maxy + 16) {
          const d = abs(x - b.cx);
          if (d < bd) { bd = d; best = b; }
        }
      }
    }
    return best;
  }

  throw(b, dx, dy, speed) {
    if (!b.onBar) return;
    // every throw burns one step off every bomb's fuse (not the one you're throwing)
    for (const o of this.blobs) {
      if (o.bomb > 0 && o !== b) {
        o.bomb--;
        o.flash = o.flashMax = 0.3;
        if (o.bomb <= 0 && !this.boom) this.boom = o;
      }
    }
    this.throwN++;
    b.onBar = false;
    b.sel = false;
    if (this.sel === b) this.sel = null;
    if (this.lockSel === b) this.lockSel = null;
    if (this.pick === b) this.pick = null;
    b.fresh = 1.8;
    b.popT = C.POP_TIME;
    b.infl = 1;
    b.ignore = {};
    b.rowGhost = null;
    const vx = dx * speed, vy = dy * speed;
    const dl = sqrt(dx * dx + dy * dy) + 1e-9;
    const ex = dx / dl, ey = dy / dl;
    const kick = C.FLY_KICK * min(1, speed / 500);
    let cx = 0, cy = 0;
    for (let i = 0; i < b.n; i++) { cx += b.x[i]; cy += b.y[i]; }
    cx /= b.n; cy /= b.n;
    for (let i = 0; i < b.n; i++) {
      const ox = b.x[i] - cx, oy = b.y[i] - cy;
      const along = ox * ex + oy * ey, side = oy * ex - ox * ey;
      b.vx[i] = vx * 0.55 + kick * (along * ex + side * ey);
      b.vy[i] = vy * 0.55 + kick * (along * ey - side * ex);
    }
    b.dvx = vx; b.dvy = vy;
    b.driveT = 0.12;
    b.air = 1; b.landed = false;
    b.dirty = true;
    if (b.shape && speed > C.SHAPE_THROW_SOFT) this.soften(b, (speed - C.SHAPE_THROW_SOFT) / 500, 0.4);
  }

  // ------------------------------------------------------------ frame
  step(dt) {
    this.frame++;
    this.time += dt;
    if (this.gust) this.wind = this.gust * sin(this.time * 2 * PI / 7);
    if (this.movers) this.moveObst();
    if (this.beltFlip) this.beltDir = Math.floor(this.time / this.beltFlip) % 2 ? -1 : 1;
    for (const b of this.blobs) bbox(b);
    this.barGather();
    this.buildPairs();
    const sub = C.SUBSTEPS, h = dt / sub;
    for (const o of this.bumpers) { o.load = 0; o.from = o.pos; }
    for (const b of this.blobs) { b.hit = false; b.rowHit = b.rowHitNow; b.rowHitNow = false; }
    this.shoveHit = false;
    for (let s = 1; s <= sub; s++) {
      for (const o of this.bumpers) o.pos = o.from + (o.goal - o.from) * s / sub;
      this.substep(h);
    }
    for (const b of this.blobs) bbox(b);
    if (this.shoveHit) {
      this.shoveT = C.SHOVE_TIME;
      const L = this.shoveBy;
      if (L && !L.shoved) {
        L.shoved = true;
        const kx = meanVel(L)[0] * C.SHOVE_KICK;
        for (const b of this.blobs) {
          if (b.onBar && b.age >= C.SHOVE_MIN_AGE) for (let i = 0; i < b.n; i++) b.vx[i] += kx;
        }
      }
      this.shoveBy = null;
    } else if (this.shoveT > 0) this.shoveT -= dt;
    this.rescue();
    this.doMerges();
    if (this.portals) this.warp();

    for (const b of this.blobs) {
      b.age += dt;
      if (b.grace > 0) b.grace -= dt;
      if (b.cool > 0) b.cool -= dt;
      if (b.born > 0) b.born -= dt;
      if (b.fresh > 0) b.fresh -= dt;
      if (b.flash > 0) b.flash -= dt;
      if (b.driveT > 0) b.driveT -= dt;
      if (b.calm > 0) b.calm -= dt;
      if (b.popT > 0) b.popT -= dt;
      if (b.air) {
        if ((b.hit && b.fresh < 1.68) || b.onBar || b.fresh <= 0) b.landed = true;
        if (b.landed) {
          const my = meanVel(b)[1];
          b.upOK = my < -60;
          b.air = null;
        }
      }
      if (b.upOK && b.fresh <= 0) b.upOK = null;
      if (b.morphT) {
        b.morphT -= dt;
        if (b.morphT <= 0) {
          const n = b.n, x = b.x, y = b.y, px = b.px, py = b.py, ox = b.mox, oy = b.moy;
          let cx = 0;
          for (let i = 0; i < n; i++) cx += x[i];
          const m = b.mos + BEAD + 1;
          cx = max(WL + m, min(WR - m, cx / n));
          for (let i = 0; i < n; i++) {
            const ddx = cx + ox[i] - x[i], ddy = BAR_Y + oy[i] - y[i];
            x[i] += ddx; y[i] += ddy; px[i] += ddx; py[i] += ddy;
          }
          b.morphT = null; b.mox = null; b.moy = null;
          b.g = 1; b.infl = C.BARA[b.level];
          b.melt = false; b.shrink = null;
          bbox(b);
        }
      }
      if (b.onBar) b.rowGhost = null;
      else if (b.rowGhost) {
        if (b.miny > BAR_Y + HH + C.SEL_GROW + 2) b.rowGhost = null;
      } else if (b.cy < BAR_Y - (b.fresh > 0 ? 8 : 0)) {
        b.perchT = (b.perchT || 0) + dt;
        if (b.perchT >= C.ROW_PERCH || b.fresh <= 0) b.rowGhost = true;
      } else b.perchT = 0;
      const gt = b.popT > 0 ? C.POP : 1;
      b.g += (gt - b.g) * min(1, dt * (b.g < gt ? 16 : (b.shrink || 6)));
      if (b.melt && b.g < 1.01) { b.melt = false; b.shrink = null; }
      const bt = b.sel ? HH + C.SEL_GROW : HH;
      const bb = b.band || HH;
      const br = (b.melt && bb > bt) ? C.TOP_MELT_SQUEEZE : 25;
      b.band = bb + max(-br * dt, min(25 * dt, bt - bb));
      let it = b.shapeK || 1;
      if (b.onBar) it = b.sel ? C.BARA_SEL[b.level] : C.BARA[b.level] * C.BAR_SLACK;
      b.infl += (it - b.infl) * min(1, dt * (b.melt ? C.MELT_SPEED : b.onBar ? 12 : 7));
      b.ang = angleOf(b);
      const ar = area(b) / (b.A0 * b.g * b.g * b.infl);
      if (b.foldT && b.foldT > 0) b.foldT -= dt;
      if (!b.onBar && (this.frame + b.id) % 4 === 0 && folded(b)) b.foldT = 0.2;
      const isFold = b.foldT && b.foldT > 0;
      if (ar < C.TANGLE_AR && b.age > 0.4 && !b.melt) b.lowT = (b.lowT || 0) + dt;
      else b.lowT = 0;
      if ((b.lowT > C.TANGLE_TIME || isFold) && !b.onBar) b.tangled = true;
      else if (b.onBar) b.tangled = false;
      else if (ar > 0.85 && !isFold) b.tangled = false;
      b.ar = ar;
      const [mx, my] = meanVel(b);
      const sp = sqrt(mx * mx + my * my);
      if (!b.onBar && b.age > 0.2 && b.lastSpeed - sp > 110) this.hits.push({ x: b.cx, y: b.cy, level: b.level, s: b.lastSpeed - sp });
      if (b.shape && b.age > 0.1 && b.lastSpeed - sp > C.SHAPE_HIT_SOFT) this.soften(b, 0.3 + (b.lastSpeed - sp - C.SHAPE_HIT_SOFT) / 550, 0.55);
      if (b.softT > 0) {
        b.softT -= dt;
        // stays fully soft for the first 30%, then firms up smoothly
        const e = max(0, min(1, b.softT / (b.softDur * 0.7)));
        b.soft = b.softPeak * e * e * (3 - 2 * e);
        if (b.softT <= 0) b.soft = 0;
      }
      if (b.roundT > 0) {
        b.roundT -= dt;
        const e = max(0, min(1, b.roundT / (b.roundDur * 0.75)));
        b.round = b.roundT > 0 ? b.roundPeak * e * e * (3 - 2 * e) : 0;
      }
      b.lastSpeed = sp;
      let wob = 0;
      for (let i = 0; i < b.n; i += 3) wob += abs(b.vx[i]) + abs(b.vy[i]);
      b.speed = wob / (b.n / 3);
      if (b.speed - (abs(mx) + abs(my)) > 700 || b.tangled) b.calm = 0.3;
      for (const id in b.ignore) {
        const o = this.blobs.find((q) => q.id === +id);
        if (!o || !bboxHit(b, o, 12)) delete b.ignore[id];
      }
    }

    // bumpers: pressure sensors
    const R0 = C.BR + BEAD, RANGE = C.SENSE_RANGE;
    for (let k = 0; k < 2; k++) {
      const o = this.bumpers[k];
      // sensing zone stays where the old (more exposed) pad was, so the game is just as long as before
      const SO = C.SENSE_OUT ?? C.B_OUT;
      const cx = k === 0 ? (WL + SO - C.BR) : (WR - SO + C.BR);
      const cy = C.PORT_Y;
      const reach = R0 + RANGE;
      let gap = 1e9;
      for (const b of this.blobs) {
        if (!b.onBar && b.fresh <= 0 && b.lastSpeed < C.SENSE_MAX_SPEED
          && b.maxy > cy - reach - BH && b.miny < cy + reach + BH && b.minx < cx + reach && b.maxx > cx - reach) {
          const x = b.x, y = b.y;
          for (let i = 0; i < b.n; i++) {
            const dx = x[i] - cx;
            let dy = y[i] - cy;
            const low = dy > 0 ? dy * C.SENSE_LOW : 0;
            dy = dy > BH ? dy - BH : (dy < -BH ? dy + BH : 0);
            const g = sqrt(dx * dx + dy * dy) - R0 + low;
            if (g < gap) gap = g;
          }
        }
      }
      const near = max(0, min(1, 1 - gap / RANGE));
      const target = max(0, min(C.B_MAX, max(near * C.B_MAX * C.NEAR_CAP, o.load * C.BUMP_GAIN)));
      o.d += (target - o.d) * min(1, dt * (target > o.d ? 6 : 2.5));
      // how far the pad itself gets shoved into the wall (what you see)
      // shoved by contact, and sunk in further the more the sensor is crowded (so you can see it working)
      const crowd = C.PUSH_D ? Math.pow(o.d / C.B_MAX, 0.8) * C.PUSH_MAX * C.PUSH_D : 0;
      const pt = max(0, min(C.PUSH_MAX ?? C.B_MAX, max(crowd, o.load * (C.PUSH_GAIN ?? C.BUMP_GAIN))));
      if (pt > o.pos) o.goal = o.pos + (pt - o.pos) * min(1, dt * (C.PUSH_IN ?? 6));
      else if (o.load <= 0 || pt < o.pos) o.goal = o.pos + (pt - o.pos) * min(1, dt * 2.5);
      else o.goal = o.pos;
    }
    this.full = min(this.bumpers[0].d, this.bumpers[1].d) / C.B_MAX;
    if (this.full >= C.FULL_AT) this.overT += dt;
    else this.overT = max(0, this.overT - dt * 1.5);
    if (this.full >= C.FULL_AT && this.overT >= C.FULL_TIME) this.over = true;
  }

  update(dt) {
    if (this.over) return;
    this.updateSpawning(dt);
    this.step(dt);
  }

  // ------------------------------------------------------------ continue (coins now, was robux)
  continueRun(kind) {
    const loose = this.blobs.filter((b) => !b.onBar);
    const gone = new Set();
    if (kind === "small") {
      loose.sort((a, b) => a.level !== b.level ? a.level - b.level : a.cy - b.cy);
      const k = min(loose.length, max(3, floor(loose.length / 3 + 0.5)));
      for (let i = 0; i < k; i++) gone.add(loose[i]);
    } else if (kind === "half") {
      loose.sort((a, b) => a.cy - b.cy);
      for (let i = 0; i < floor(loose.length / 2 + 0.5); i++) gone.add(loose[i]);
    } else if (kind === "shrink") {
      for (const b of loose) gone.add(b);
    }
    const old = this.blobs;
    const keep = [];
    this.blobs = keep;
    for (const b of old) {
      if (gone.has(b)) {
        if (kind === "shrink" && b.level > 0) {
          const nb = this.makeBlob(b.cx, b.cy, b.level - 1, (Math.random() - 0.5) * 40, -60 - Math.random() * 60, 1);
          nb.cool = 0.6; nb.flashMax = 0.6; nb.flash = 0.6;
          bbox(nb);
          this.pops.push({ x: b.cx, y: b.cy, level: b.level, shrink: true });
        } else if (kind === "shrink") keep.push(b);
        else this.pops.push({ x: b.cx, y: b.cy, level: b.level });
      } else keep.push(b);
    }
    this.np = 0;
    for (const o of this.bumpers) { o.d = 0; o.load = 0; }
    this.full = 0; this.overT = 0; this.over = false;
    this.continues++;
  }

  // daily cup pattern floor
  placePattern(rows) {
    let below = null, top = 0;
    for (const row of rows) {
      const ps = [];
      if (!below) {
        let w = 0;
        for (const l of row) w += 2 * C.RAD[l] + 6;
        let x = (WL + WR) / 2 - w / 2;
        row.forEach((l, i) => {
          const r = C.RAD[l];
          x += r + 3;
          ps[i] = { x, y: WB - r - 2, r };
          x += r + 3;
        });
      } else {
        row.forEach((l, i) => {
          const r = C.RAD[l];
          const a = below[i], b = below[i + 1] || below[i];
          const x = (a.x + b.x) / 2;
          let y = Infinity;
          for (const o of [a, b]) {
            const reach = o.r + r + 3;
            const dx = abs(x - o.x);
            const dy = dx < reach ? sqrt(reach * reach - dx * dx) : 0;
            y = min(y, o.y - dy);
          }
          ps[i] = { x, y, r };
        });
      }
      row.forEach((l, i) => {
        const p = ps[i];
        const bl = this.makeBlob(p.x, p.y, l, 0, 0, 0.9);
        bl.cool = 6;
        bbox(bl);
        top = max(top, l);
      });
      below = ps;
    }
    this.best = max(this.best, min(top, 4));
    for (let i = 0; i < 330; i++) this.step(1 / 60);
    this.events.length = 0;
    this.hits.length = 0;
  }

  fillStack() {
    let prev = -1;
    for (let i = 0; i <= 8; i++) {
      let l;
      do { l = [1, 1, 2, 2, 3, 3, 4][this.rnd(0, 6)]; } while (l === prev);
      prev = l;
      const b = this.makeBlob(60 + (i % 5) * 101 + (i >= 5 ? 50 : 0), i >= 5 ? 300 : 440, l, 0, 0, 0.5);
      b.cool = 6;
      bbox(b);
      this.best = max(this.best, l);
    }
    for (let i = 0; i < 330; i++) this.step(1 / 60);
    this.events.length = 0;
    this.hits.length = 0;
  }

  shiftSel(dir) {
    const row = this.blobs.filter((b) => b.onBar && abs(b.cy - BAR_Y) < HH + 30 && b.age > 0.3);
    row.sort((a, b) => a.cx - b.cx);
    const i = row.indexOf(this.sel);
    const nb = i >= 0 ? row[i + dir] : null;
    if (!nb) return false;
    this.pick = nb;
    if (this.sel) this.sel.sel = false;
    nb.sel = true;
    this.sel = nb;
    return true;
  }
}
