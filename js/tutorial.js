// FIRST-TIME TUTORIAL (level 1, or the first game you play): a finger shows drag-to-aim / let go to throw,
// then "same numbers merge" with a little 2 + 2 = 4 demo, then the side sensors get a spotlight (game paused),
// then (levels) the goal tile. Skippable any time, shown once, replay it from "how to play".
// This file only draws the overlay (finger, dots, spotlight, speech bubble). game.js decides the steps.
import { blobCanvas } from "./saga.js";

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const reduce = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

export class Tut {
  constructor() {
    const root = el("div");
    root.id = "tut";
    this.cv = el("canvas", "tutCv");
    this.hand = el("img", "tutHand");
    this.hand.src = "img/hand_tap.webp";
    this.hand.alt = "";
    this.bub = el("div", "tutBub");
    this.txt = el("div", "tutTxt");
    this.demo = el("div", "tutDemo");
    this.btn = el("button", "tutBtn btn");
    this.bub.append(this.demo, this.txt, this.btn);
    this.skip = el("button", "tutSkip btn", "<span>skip tutorial</span>");
    root.append(this.cv, this.hand, this.bub, this.skip);
    document.body.appendChild(root);
    this.root = root;
    this.o = null;
    this.t = 0;
    this.onSkip = null;
    this.skip.addEventListener("click", (e) => { e.stopPropagation(); if (this.onSkip) this.onSkip(); });
    this.btn.addEventListener("click", (e) => { e.stopPropagation(); const f = this.o && this.o.onButton; if (f) f(); });
  }

  // o: { key, text, alt (text while dragging), button, onButton, hand, demo (look), spot: "sensors" | "goal", y (bubble top, px), freeze }
  set(o) {
    const same = this.o && this.o.key === o.key;
    this.o = o;
    if (!same) this.t = 0;
    this.root.classList.add("show");
    this.root.classList.toggle("dim", !!o.spot);
    this.txt.textContent = o.text;
    this.shownText = o.text;
    this.btn.style.display = o.button ? "" : "none";
    if (o.button) this.btn.innerHTML = "<span></span>", this.btn.firstChild.textContent = o.button;
    this.demo.innerHTML = "";
    this.demo.style.display = o.demo ? "" : "none";
    if (o.demo) {
      // 2 + 2 slide together and pop into a 4 (looping)
      const a = el("i", "dA"), b = el("i", "dB"), c = el("i", "dC"), pl = el("b", "dP", "+");
      a.appendChild(blobCanvas(document.createElement("canvas"), o.demo, 1, 46, 40, -8));
      b.appendChild(blobCanvas(document.createElement("canvas"), o.demo, 1, 46, 40, 8));
      c.appendChild(blobCanvas(document.createElement("canvas"), o.demo, 2, 58, 50, -4));
      this.demo.append(a, pl, b, c);
    }
    this.hand.style.display = o.hand ? "" : "none";
    this.bub.style.top = Math.round(o.y || innerHeight * 0.5) + "px";
    this.root.style.pointerEvents = o.spot ? "auto" : "none";
    if (!same) { this.bub.classList.remove("pop"); void this.bub.offsetWidth; this.bub.classList.add("pop"); }
    this.resize();
  }
  hide() {
    this.o = null;
    this.root.classList.remove("show", "dim");
    this.hand.style.display = "none";
    const g = this.cv.getContext("2d");
    g.clearRect(0, 0, this.cv.width, this.cv.height);
  }
  get on() { return !!this.o; }
  resize() {
    const d = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(innerWidth * d), h = Math.round(innerHeight * d);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.d = d;
  }

  // P: { row: {x, y, r, col} | null, sensors: [{x, y, r}], goal: DOMRect | null, dragging }
  frame(dt, P) {
    const o = this.o;
    if (!o) return;
    this.t += dt;
    this.resize();
    const g = this.cv.getContext("2d"), d = this.d;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.cv.width, this.cv.height);
    g.setTransform(d, 0, 0, d, 0, 0);
    // swap the text while they're holding a blob ("now let go!")
    const want = P.dragging && o.alt ? o.alt : o.text;
    if (want !== this.shownText) { this.shownText = want; this.txt.textContent = want; }

    // ---- spotlight: dark everywhere except soft holes around what we're talking about
    if (o.spot) {
      const holes = [];
      if (o.spot === "sensors") for (const s of P.sensors || []) holes.push({ x: s.x, y: s.y, r: s.r });
      if (o.spot === "goal" && P.goal) { const r = P.goal; holes.push({ rect: r }); }
      const fade = smooth(this.t / 0.35);
      g.fillStyle = "rgba(0,0,0," + (0.74 * fade).toFixed(3) + ")";
      g.fillRect(0, 0, innerWidth, innerHeight);
      g.save();
      g.globalCompositeOperation = "destination-out";
      for (const h of holes) {
        if (h.rect) {
          const r = h.rect, p = 10;
          g.beginPath(); g.roundRect(r.left - p, r.top - p, r.width + 2 * p, r.height + 2 * p, 28); g.fill();
        } else {
          const gr = g.createRadialGradient(h.x, h.y, h.r * 0.7, h.x, h.y, h.r * 1.15);
          gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = gr;
          g.beginPath(); g.arc(h.x, h.y, h.r * 1.15, 0, Math.PI * 2); g.fill();
        }
      }
      g.restore();
      // pulsing rings
      const k = (this.t * 1.1) % 1;
      for (const h of holes) {
        g.lineWidth = 4;
        g.strokeStyle = o.spot === "sensors" ? "rgba(255,77,94," + (0.9 * (1 - k)).toFixed(3) + ")" : "rgba(92,240,58," + (0.9 * (1 - k)).toFixed(3) + ")";
        g.beginPath();
        if (h.rect) { const r = h.rect, p = 10 + k * 14; g.roundRect(r.left - p, r.top - p, r.width + 2 * p, r.height + 2 * p, 28 + k * 10); }
        else g.arc(h.x, h.y, h.r * (0.8 + 0.45 * k), 0, Math.PI * 2);
        g.stroke();
      }
      // little bouncing arrows pointing at the sensors
      if (o.spot === "sensors") {
        const b = Math.sin(this.t * 6) * 6;
        for (const s of P.sensors || []) {
          const dir = s.x < innerWidth / 2 ? -1 : 1;
          const ax = s.x - dir * (s.r * 1.25 + 14 + b), ay = s.y;
          g.save(); g.translate(ax, ay); g.scale(dir, 1);
          g.beginPath(); g.moveTo(14, 0); g.lineTo(-4, -13); g.lineTo(-4, 13); g.closePath();
          g.fillStyle = "#ff4d5e"; g.fill(); g.lineWidth = 3; g.strokeStyle = "#000"; g.stroke();
          g.restore();
        }
      }
    }

    // ---- the finger: press on the row blob, drag down, let go, the blob flies
    if (o.hand) {
      const row = P.row;
      if (!row || P.dragging || reduce()) { this.hand.style.opacity = "0"; return; }
      const T = 2.5, t = this.t % T;
      const dist = clamp(innerHeight * 0.17, 100, 150);
      const ang = Math.PI / 2 + clamp((innerWidth / 2 - row.x) / 600, -0.3, 0.3);   // mostly straight down, a bit toward the middle
      const dx = Math.cos(ang), dy = Math.sin(ang);
      const sx = row.x, sy = row.y + row.r * 0.3;
      let p = 0, op = 0, sc = 1, press = false;
      if (t < 0.35) { op = smooth(t / 0.2); sc = 1.15 - 0.27 * smooth(t / 0.35); }
      else if (t < 1.25) { p = smooth((t - 0.35) / 0.9); op = 1; sc = 0.88; press = true; }
      else if (t < 1.55) { p = 1; const u = (t - 1.25) / 0.3; op = 1 - smooth(u); sc = 0.88 + 0.3 * smooth(u); }
      const hx = sx + dx * dist * p, hy = sy + dy * dist * p;
      // the pull line: dots from the blob in the throw direction (same way you drag)
      if (press || (t >= 1.25 && t < 1.55)) {
        const len = dist * p * 1.25, fadeL = t < 1.25 ? 1 : 1 - (t - 1.25) / 0.3;
        for (let s = 18; s < len; s += 15) {
          const a = (0.75 - 0.5 * s / Math.max(len, 1)) * fadeL;
          g.beginPath(); g.arc(sx + dx * s, sy + dy * s, 3.4, 0, Math.PI * 2);
          g.fillStyle = "rgba(255,255,255," + Math.max(0, a).toFixed(3) + ")"; g.fill();
        }
        // press ring under the fingertip
        g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255," + (0.35 * fadeL).toFixed(3) + ")";
        g.beginPath(); g.arc(hx, hy, 20 + 3 * Math.sin(this.t * 10), 0, Math.PI * 2); g.stroke();
      }
      // let go: a ghost of the blob flies down the line
      if (t >= 1.25 && t < 1.75) {
        const u = (t - 1.25) / 0.5, e = 1 - Math.pow(1 - u, 2);
        const gx = sx + dx * dist * 1.9 * e, gy = sy + dy * dist * 1.9 * e;
        g.beginPath(); g.arc(gx, gy, row.r * (1 - 0.25 * u), 0, Math.PI * 2);
        g.fillStyle = (row.col || "#ffffff") + Math.round(110 * (1 - u)).toString(16).padStart(2, "0"); g.fill();
      }
      // the fingertip of the picture is at about (55%, 75%); the hand stays above it, so the line ahead stays visible
      const W = 88;
      this.hand.style.opacity = op.toFixed(3);
      this.hand.style.transform = `translate(${(hx - W * 0.55).toFixed(1)}px, ${(hy - W * 0.75).toFixed(1)}px) rotate(-8deg) scale(${sc.toFixed(3)})`;
    }
  }
}
