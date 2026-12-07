// Little feel-good animations drawn on top of the game (screen space, css px):
// orbs that fly from a merge into the score, the score popping when they land,
// touch ripples, a "new biggest blob" pop, and a red edge glow when the cup is nearly full.
import { FONT, lerpHex } from "./render.js";

const { random, cos, sin, sqrt, min, max, PI, pow } = Math;

export class Juice {
  constructor() { this.reset(); }

  reset() {
    this.orbs = [];
    this.sparks = [];
    this.ripples = [];
    this.banners = [];
    this.bank = 0;      // points that have "arrived" at the score so far
    this.pop = 0;       // score pop (1 -> 0)
    this.popCol = "#ffffff";
    this.danger = 0;
  }

  // a merge at screen (x, y) worth pts, blob colour col, size level L; orbs fly to (tx, ty)
  merge(x, y, pts, col, L, tx, ty, off) {
    if (off || this.orbs.length > 140) { this.land(pts, col, tx, ty, false); return; }
    const n = min(11, 3 + Math.floor(L * 0.6));
    const carry = pts / n;
    for (let i = 0; i < n; i++) {
      const a = random() * PI * 2, sp = 160 + random() * 280;
      this.orbs.push({
        x: x + cos(a) * 6, y: y + sin(a) * 6, vx: cos(a) * sp, vy: sin(a) * sp - 60,
        t: -i * 0.035, carry, col, tx, ty, s: 5 + random() * 3 + min(3, L * 0.2), trail: [],
      });
    }
  }

  land(pts, col, tx, ty, fx = true) {
    this.bank += pts;
    this.pop = 1;
    this.popCol = col;
    if (fx) for (let i = 0; i < 3; i++) {
      const a = random() * PI * 2, sp = 60 + random() * 120;
      this.sparks.push({ x: tx, y: ty, vx: cos(a) * sp, vy: sin(a) * sp, life: 1, col });
    }
  }

  ripple(x, y) { this.ripples.push({ x, y, t: 0 }); }

  banner(txt, sub, col, x, y) { this.banners = [{ txt, sub, col, x, y, t: 0 }]; }

  step(dt, target) {
    const keep = [];
    for (const o of this.orbs) {
      o.t += dt;
      if (o.t < 0) { keep.push(o); continue; }
      if (target) { o.tx = target.x; o.ty = target.y; }
      o.trail.push(o.x, o.y);
      if (o.trail.length > 10) o.trail.splice(0, 2);
      if (o.t < 0.22) {
        // burst out first
        const k = pow(0.02, dt);
        o.vx *= k; o.vy *= k;
      } else {
        // then home in on the score, faster and faster
        const dx = o.tx - o.x, dy = o.ty - o.y;
        const d = sqrt(dx * dx + dy * dy);
        if (d < 16 || o.t > 2.4) { this.land(o.carry, o.col, o.tx, o.ty); continue; }
        const sp = 260 + (o.t - 0.22) * 1700;
        const want = min(1, dt * (4 + o.t * 12));
        o.vx += (dx / d * sp - o.vx) * want;
        o.vy += (dy / d * sp - o.vy) * want;
      }
      o.x += o.vx * dt; o.y += o.vy * dt;
      keep.push(o);
    }
    this.orbs = keep;
    for (const p of this.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9; p.life -= dt * 3; }
    this.sparks = this.sparks.filter((p) => p.life > 0);
    for (const r of this.ripples) r.t += dt;
    this.ripples = this.ripples.filter((r) => r.t < 0.4);
    for (const b of this.banners) b.t += dt;
    this.banners = this.banners.filter((b) => b.t < 1.25);
    this.pop = max(0, this.pop - dt * 3.2);
  }

  popScale() { const p = this.pop; return 1 + 0.22 * p * p * (3 - 2 * p); }

  draw(g, vw, vh) {
    // nearly full: red glow from the edges, pulsing
    if (this.danger > 0.01) {
      const a = this.danger * (0.55 + 0.45 * sin(performance.now() / 1000 * (6 + this.danger * 6)));
      const gr = g.createRadialGradient(vw / 2, vh / 2, min(vw, vh) * 0.42, vw / 2, vh / 2, max(vw, vh) * 0.75);
      gr.addColorStop(0, "rgba(228,28,64,0)");
      gr.addColorStop(1, "rgba(228,28,64," + (0.42 * a).toFixed(3) + ")");
      g.fillStyle = gr;
      g.fillRect(0, 0, vw, vh);
    }
    for (const r of this.ripples) {
      const p = r.t / 0.4;
      g.globalAlpha = 0.5 * (1 - p);
      g.strokeStyle = "#ffffff"; g.lineWidth = 3 * (1 - p) + 1;
      g.beginPath(); g.arc(r.x, r.y, 10 + p * 34, 0, 2 * PI); g.stroke();
    }
    g.globalAlpha = 1;
    for (const o of this.orbs) {
      if (o.t < 0) continue;
      const tr = o.trail;
      g.lineCap = "round";
      for (let i = 0; i + 3 < tr.length; i += 2) {
        const k = (i + 2) / tr.length;
        g.globalAlpha = 0.45 * k;
        g.strokeStyle = o.col; g.lineWidth = o.s * k * 1.4;
        g.beginPath(); g.moveTo(tr[i], tr[i + 1]); g.lineTo(tr[i + 2], tr[i + 3]); g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = o.col;
      g.beginPath(); g.arc(o.x, o.y, o.s, 0, 2 * PI); g.fill();
      g.fillStyle = "rgba(255,255,255,0.75)";
      g.beginPath(); g.arc(o.x - o.s * 0.3, o.y - o.s * 0.3, o.s * 0.38, 0, 2 * PI); g.fill();
    }
    for (const p of this.sparks) {
      g.globalAlpha = max(0, p.life);
      g.fillStyle = p.col;
      g.beginPath(); g.arc(p.x, p.y, 2.6, 0, 2 * PI); g.fill();
    }
    g.globalAlpha = 1;
    for (const b of this.banners) {
      const t = b.t;
      const inP = min(1, t / 0.28);
      const sc = inP < 1 ? 0.3 + 0.95 * (1 - pow(1 - inP, 3)) : 1.25 - 0.25 * min(1, (t - 0.28) / 0.2);
      const a = t < 0.85 ? 1 : max(0, 1 - (t - 0.85) / 0.4);
      g.save();
      g.globalAlpha = a;
      g.translate(b.x, b.y - t * 18);
      g.scale(sc, sc);
      g.textAlign = "center"; g.textBaseline = "middle";
      g.lineJoin = "round";
      g.font = "900 54px " + FONT;
      g.lineWidth = 9; g.strokeStyle = "#000"; g.strokeText(b.txt, 0, 0);
      g.fillStyle = b.col; g.fillText(b.txt, 0, 0);
      if (b.sub) {
        g.font = "900 15px " + FONT;
        g.lineWidth = 5; g.strokeText(b.sub, 0, 36);
        g.fillStyle = "#ffffff"; g.fillText(b.sub, 0, 36);
      }
      g.restore();
    }
  }

  // big score under the cup (phones)
  drawScore(g, x, y, fs, value, label, labelCol) {
    const k = this.popScale();
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "900 " + fs + "px " + FONT;
    const col = this.pop > 0 ? lerpHex("#e8e8e8", this.popCol, min(1, this.pop) * 0.85) : "#e8e8e8";
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillText(value, 0, fs * 0.06);
    g.fillStyle = col;
    g.fillText(value, 0, 0);
    g.restore();
    if (label) {
      g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "900 " + max(11, fs * 0.22) + "px " + FONT;
      g.fillStyle = labelCol || "#5a5a5a";
      g.fillText(label, x, y + fs * 0.62 + 6);
    }
  }
}
