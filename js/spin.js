// DAILY SPIN: one free spin a day (local date). Spinning on days in a row grows your streak:
// every streak day also pays the old "streak coins" as a bonus, and every 7th day is a GOLDEN wheel with bigger prizes.
// This file = the prize list + the wheel (drawn on a canvas, turned with CSS). game.js does the card + saving.

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

export const SP = {};
// kind: coins | cont (free continue tickets) | item (a random shop item you don't have yet). w = how likely
SP.NORMAL = [
  { kind: "coins", n: 50, w: 22 },
  { kind: "cont", n: 1, w: 12 },
  { kind: "coins", n: 100, w: 18 },
  { kind: "item", w: 5 },
  { kind: "coins", n: 75, w: 20 },
  { kind: "coins", n: 250, w: 8 },
  { kind: "coins", n: 150, w: 12 },
  { kind: "coins", n: 500, w: 3, jackpot: true },
];
SP.GOLD = [
  { kind: "coins", n: 150, w: 20 },
  { kind: "cont", n: 2, w: 14 },
  { kind: "coins", n: 300, w: 18 },
  { kind: "item", w: 10 },
  { kind: "coins", n: 200, w: 18 },
  { kind: "coins", n: 600, w: 9 },
  { kind: "coins", n: 400, w: 8 },
  { kind: "coins", n: 1000, w: 3, jackpot: true },
];
// most expensive shop item the wheel can give
SP.ITEM_CAP = { normal: 1500, gold: 3700 };

// the wheel for today. no item left to win = that slice turns into coins
SP.slices = (golden, haveItems) => (golden ? SP.GOLD : SP.NORMAL).map((s) => (s.kind === "item" && !haveItems ? { kind: "coins", n: golden ? 350 : 120, w: s.w } : { ...s }));
SP.roll = (slices, rnd = Math.random) => {
  const tot = slices.reduce((a, s) => a + s.w, 0);
  let r = rnd() * tot;
  for (let i = 0; i < slices.length; i++) { r -= slices[i].w; if (r < 0) return i; }
  return slices.length - 1;
};
SP.icon = (s) => s.kind === "cont" ? "p_cont_small" : s.kind === "item" ? "shop_bag" : s.n >= 500 ? "coin_chest" : s.n >= 150 ? "coin_pile" : "p_coins1";

// ------------------------------------------------------------------ the wheel
const imgs = {};
function img(name, redraw) {
  if (!imgs[name]) { const i = new Image(); i.src = "img/" + name + ".webp"; imgs[name] = i; }
  const i = imgs[name];
  if (!i.complete && redraw) i.addEventListener("load", redraw, { once: true });
  return i;
}
const PEGS = ["#5cf03a", "#3ec5ff", "#c56cff", "#ff9a3c", "#ff5d8f", "#ffcf40"];

// o: { golden, palette, size }
export function makeWheel(slices, o) {
  const N = slices.length, S = 360 / N;
  const size = Math.round(o.size);
  const wrap = el("div", "wheel" + (o.golden ? " gold" : ""));
  wrap.style.width = size + "px"; wrap.style.height = size + "px";
  const cv = el("canvas", "wDisc");
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr);
  cv.style.width = size + "px"; cv.style.height = size + "px";
  const hub = el("div", "wHub");
  const ptr = el("div", "wPtr", `<svg viewBox="0 0 40 52" aria-hidden="true"><path d="M20 49 C 13 38, 3 28, 3 19 A 17 17 0 0 1 37 19 C 37 28, 27 38, 20 49 Z" fill="currentColor" stroke="#000" stroke-width="4" stroke-linejoin="round"/><ellipse cx="13.5" cy="14" rx="5" ry="3.2" fill="rgba(255,255,255,.45)" transform="rotate(-30 13.5 14)"/></svg>`);
  wrap.append(cv, hub, ptr);
  let win = -1;

  function draw() {
    const g = cv.getContext("2d");
    const R = size / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    g.translate(R, R);
    const rIn = R - 9;
    // slices
    for (let i = 0; i < N; i++) {
      const s = slices[i];
      const a0 = (-90 + i * S) * Math.PI / 180, a1 = a0 + S * Math.PI / 180;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rIn, a0, a1); g.closePath();
      let col = o.golden ? (i % 2 ? "#2a210a" : "#1d1707") : (i % 2 ? "#202020" : "#171717");
      if (s.jackpot) col = o.golden ? "#4a3608" : "#33280a";
      if (i === win) col = o.golden ? "#6a4f10" : "#3b3b3b";
      g.fillStyle = col; g.fill();
      // soft coloured blob behind the prize
      const mid = (a0 + a1) / 2, br = rIn * 0.6;
      const bx = Math.cos(mid) * br, by = Math.sin(mid) * br;
      const c = s.jackpot ? "#ffcf40" : s.kind === "item" ? "#c56cff" : s.kind === "cont" ? "#ff5d8f" : PEGS[i % PEGS.length];
      const gr = g.createRadialGradient(bx, by, 0, bx, by, rIn * 0.3);
      gr.addColorStop(0, c + (i === win ? "66" : "2e")); gr.addColorStop(1, c + "00");
      g.fillStyle = gr; g.beginPath(); g.arc(bx, by, rIn * 0.3, 0, Math.PI * 2); g.fill();
    }
    // slice lines
    g.lineWidth = 3; g.strokeStyle = "#000";
    for (let i = 0; i < N; i++) {
      const a = (-90 + i * S) * Math.PI / 180;
      g.beginPath(); g.moveTo(Math.cos(a) * rIn * 0.22, Math.sin(a) * rIn * 0.22); g.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn); g.stroke();
    }
    // prizes: icon + number, turned to face out from the middle
    for (let i = 0; i < N; i++) {
      const s = slices[i];
      const mid = (-90 + (i + 0.5) * S) * Math.PI / 180;
      g.save();
      g.rotate(mid + Math.PI / 2);
      const ic = img(SP.icon(s), draw);
      const isz = rIn * (s.jackpot ? 0.31 : 0.26);
      if (ic.complete && ic.naturalWidth) g.drawImage(ic, -isz / 2, -rIn * 0.79, isz, isz);
      const label = s.kind === "item" ? "?" : s.kind === "cont" ? "×" + s.n : String(s.n);
      const fs = Math.round(rIn * (label.length >= 4 ? 0.12 : 0.14));
      g.font = "900 " + fs + "px Montserrat, 'Arial Rounded MT Bold', system-ui, sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle";
      g.lineWidth = 4; g.strokeStyle = "#000"; g.lineJoin = "round";
      const ty = -rIn * 0.79 + isz + fs * 0.62;
      g.strokeText(label, 0, ty);
      g.fillStyle = s.jackpot ? "#ffcf40" : s.kind === "coins" ? "#ffe08a" : s.kind === "cont" ? "#ff9ad5" : "#d9b3ff";
      g.fillText(label, 0, ty);
      g.restore();
    }
    // rim
    g.beginPath(); g.arc(0, 0, rIn + 3, 0, Math.PI * 2);
    g.lineWidth = 8; g.strokeStyle = o.golden ? "#ffcf40" : "#2c2c35"; g.stroke();
    g.beginPath(); g.arc(0, 0, R - 2, 0, Math.PI * 2);
    g.lineWidth = 3; g.strokeStyle = "#000"; g.stroke();
    g.beginPath(); g.arc(0, 0, rIn - 1, 0, Math.PI * 2);
    g.lineWidth = 3; g.strokeStyle = "#000"; g.stroke();
    // pegs = tiny blobs on the rim, one per slice line
    for (let i = 0; i < N; i++) {
      const a = (-90 + i * S) * Math.PI / 180;
      const px = Math.cos(a) * (rIn + 2), py = Math.sin(a) * (rIn + 2);
      g.beginPath(); g.arc(px, py, 6.5, 0, Math.PI * 2);
      g.fillStyle = o.golden ? "#fff1b8" : PEGS[i % PEGS.length]; g.fill();
      g.lineWidth = 3; g.strokeStyle = "#000"; g.stroke();
    }
    // winning slice: bright outline
    if (win >= 0) {
      const a0 = (-90 + win * S) * Math.PI / 180, a1 = a0 + S * Math.PI / 180;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rIn - 3, a0, a1); g.closePath();
      g.lineWidth = 5; g.lineJoin = "round"; g.strokeStyle = o.golden ? "#fff1b8" : "#ffffff"; g.stroke();
    }
  }
  draw();
  // the hub = a little blob with a face
  hub.style.setProperty("--hc", o.golden ? "#ffcf40" : (o.palette && o.palette[1]) || "#ff5d8f");

  // ---- spinning
  let rot = 0, praf = 0;
  const pt = { a: 0, v: 0 };
  const setRot = () => { cv.style.transform = `rotate(${rot.toFixed(2)}deg)`; };
  function kickPtr(speed) { pt.v -= 160 + 260 * Math.min(1, speed); }
  function ptrLoop(last) {
    cancelAnimationFrame(praf);
    const step = (now) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      pt.v += (-pt.a * 260 - pt.v * 14) * dt; pt.a += pt.v * dt;
      pt.a = Math.max(-34, Math.min(8, pt.a));
      ptr.style.transform = `translateX(-50%) rotate(${pt.a.toFixed(2)}deg)`;
      if (wrap.isConnected && (Math.abs(pt.a) > 0.05 || Math.abs(pt.v) > 0.5 || spinning)) praf = requestAnimationFrame(step);
    };
    praf = requestAnimationFrame(step);
  }
  let spinning = false;
  // land on slice i (somewhere inside it, not on a line). onTick(speed 0..1) each time a peg passes the pointer
  function spinTo(i, onTick, onLand) {
    spinning = true;
    const u = 0.22 + Math.random() * 0.56;
    const target = (((360 - (i + u) * S) % 360) + 360) % 360;
    const from = rot;
    const delta = (((target - from) % 360) + 360) % 360;
    const total = delta + 360 * 5;
    const WIND = 0.34, MAIN = 4.4, BACK = 0.5, PULL = 12, OVER = 3.5;
    const t0 = performance.now();
    let lastPeg = Math.floor(rot / S), lastA = rot, lastT = t0;
    ptrLoop(t0);
    const step = (now) => {
      const t = (now - t0) / 1000;
      if (t < WIND) rot = from - PULL * Math.sin(Math.PI / 2 * t / WIND);                       // wind up
      else if (t < WIND + MAIN) { const p = (t - WIND) / MAIN; rot = from - PULL + (total + PULL + OVER) * (1 - Math.pow(1 - p, 4)); }
      else if (t < WIND + MAIN + BACK) { const q = (t - WIND - MAIN) / BACK; rot = from + total + OVER * (1 - q * q * (3 - 2 * q)); } // settles back
      else rot = from + total;
      setRot();
      const peg = Math.floor(rot / S);
      const dt = Math.max(0.001, (now - lastT) / 1000);
      const speed = Math.min(1, Math.abs(rot - lastA) / dt / 900);
      if (peg !== lastPeg && t > WIND) { kickPtr(speed); onTick && onTick(speed); }
      lastPeg = peg; lastA = rot; lastT = now;
      if (t < WIND + MAIN + BACK && wrap.isConnected) requestAnimationFrame(step);
      else { spinning = false; rot = ((from + total) % 360 + 360) % 360; setRot(); onLand && onLand(); }
    };
    requestAnimationFrame(step);
  }
  function showWin(i) { win = i; draw(); wrap.classList.add("won"); }
  return { el: wrap, spinTo, showWin, get spinning() { return spinning; } };
}
