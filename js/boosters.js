// boosters (story levels only, from level 3): blob tools you can use any time in a level.
//   pop     = poke a blob with a pin, it pops (bombs / frozen / stones / glowing ones count for the goal)
//   grow    = feed a blob, it grows one size (counts as making that size)
//   jiggle  = wobble the whole cup, every blob bounces up and lands somewhere new
//   rainbow = a blob turns rainbow and merges with the first blob it touches, any size
//   newrow  = the row at the top gets swapped for new blobs
// Every chapter gives a few for free (the first time you play a level in it). Out of them = buy one with coins.
// Saved in save.boost { pop: n, ... } and save.boostGift { chapter: 1 }.
import { C } from "./config.js";

export const BOOSTS = [
  { id: "pop", name: "pop", price: 120, aim: true, col: "#ff5d8f", hint: "tap a blob to pop it" },
  { id: "grow", name: "grow", price: 150, aim: true, col: "#5cf03a", hint: "tap a blob to grow it one size" },
  { id: "jiggle", name: "jiggle", price: 80, aim: false, col: "#3ec5ff", hint: "" },
  { id: "rainbow", name: "rainbow", price: 200, aim: true, col: "#ffd23f", hint: "tap a blob: it merges with anything it touches" },
  { id: "newrow", name: "new row", price: 60, aim: false, col: "#b08cff", hint: "" },
];
export const BOOST_FROM = 3; // first level with boosters
// free ones per chapter: pop + jiggle always, plus one of the others (turns), bosses... are just levels
function giftFor(ch) {
  const g = { pop: 1, jiggle: 1 };
  g[["grow", "newrow", "rainbow"][ch % 3]] = 1;
  if (ch === 0) g.newrow = (g.newrow || 0) + 1;
  return g;
}

const ICONS = {
  // a pin poking a blob
  pop: `<svg viewBox="0 0 40 40"><path d="M7 27c0-6 5-10 11-10s12 4 12 10-5 8-11.5 8S7 33 7 27z" fill="currentColor" stroke="#000" stroke-width="2.6"/><path d="M25 19L34.5 6.5" stroke="#000" stroke-width="5" stroke-linecap="round"/><path d="M25 19L34.5 6.5" stroke="#e8e8ee" stroke-width="2.2" stroke-linecap="round"/><circle cx="34" cy="7" r="4.3" fill="#ff3d55" stroke="#000" stroke-width="2.4"/><path d="M18 12.5l-1.5-3.6M22.6 13.6l1.4-3.7M13.6 15.4l-3-2.4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  // small blob -> big blob
  grow: `<svg viewBox="0 0 40 40"><circle cx="9.5" cy="28" r="5.6" fill="currentColor" stroke="#000" stroke-width="2.4"/><path d="M14.5 33.5c0-8.2 5.4-15.5 12.6-15.5S38 24.7 38 30.8c0 3.7-3.6 5.2-11.2 5.2s-12.3-.4-12.3-2.5z" fill="currentColor" stroke="#000" stroke-width="2.6"/><path d="M14 13.5V3.8M9.6 8L14 3.6 18.4 8" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 13.5V3.8M9.6 8L14 3.6 18.4 8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  // a cup with blobs, wobble lines
  jiggle: `<svg viewBox="0 0 40 40"><path d="M8 13v12a8 8 0 0 0 8 8h8a8 8 0 0 0 8-8V13" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/><circle cx="16" cy="26" r="4.4" fill="currentColor" stroke="#000" stroke-width="2"/><circle cx="24.5" cy="20.5" r="3.6" fill="currentColor" stroke="#000" stroke-width="2"/><path d="M3 15q-2 4 0 8M37 15q2 4 0 8M5.5 9q-1.6 2 0 4M34.5 9q1.6 2 0 4" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  // rainbow blob
  rainbow: `<svg viewBox="0 0 40 40"><defs><clipPath id="bbRb"><path d="M5 26c0-8 6.6-15 15-15s15 6 15 14c0 6-6.5 9-15 9S5 32 5 26z"/></clipPath></defs><g clip-path="url(#bbRb)"><rect x="0" y="8" width="40" height="6" fill="#ff5d8f"/><rect x="0" y="14" width="40" height="5" fill="#ff9a3c"/><rect x="0" y="19" width="40" height="5" fill="#ffd23f"/><rect x="0" y="24" width="40" height="5" fill="#2ef0a0"/><rect x="0" y="29" width="40" height="7" fill="#3ec5ff"/></g><path d="M5 26c0-8 6.6-15 15-15s15 6 15 14c0 6-6.5 9-15 9S5 32 5 26z" fill="none" stroke="#000" stroke-width="2.6"/><path d="M12.5 19.5a9 9 0 0 1 5-3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M31 4.5l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2z" fill="#fff"/></svg>`,
  // the row with a swap arrow
  newrow: `<svg viewBox="0 0 40 40"><rect x="3" y="22" width="34" height="12" rx="6" fill="#2a2a33" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="28" r="4" fill="currentColor"/><circle cx="25" cy="28" r="4.6" fill="currentColor"/><path d="M9 14a11 8 0 0 1 20-2.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M30.5 5.5l-.8 7-6.8-1.6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

let A = null;       // api from game.js
let bar = null, hintEl = null;
let armed = null;   // booster waiting for a blob tap
let buyArm = null, buyT = null; // tapped once with none left: tap again to buy
let shown = false;
const btns = {};

export function initBoosters(api) {
  A = api;
  bar = document.createElement("div");
  bar.id = "boostBar";
  for (const b of BOOSTS) {
    const el = document.createElement("button");
    el.className = "bb";
    el.style.setProperty("--c", b.col);
    el.setAttribute("aria-label", b.name);
    el.innerHTML = `<span class="bbIc">${ICONS[b.id]}</span><i class="bbN"></i><small class="bbP"><img src="img/p_coins1.webp" alt="">${b.price}</small>`;
    el.addEventListener("pointerdown", (e) => { e.stopPropagation(); });
    el.addEventListener("click", (e) => { e.stopPropagation(); tapBtn(b); });
    bar.appendChild(el);
    btns[b.id] = el;
  }
  hintEl = document.createElement("div");
  hintEl.id = "boostHint";
  document.body.appendChild(bar);
  document.body.appendChild(hintEl);
}

const have = (id) => (A.save.boost && A.save.boost[id]) || 0;
function refresh() {
  for (const b of BOOSTS) {
    const el = btns[b.id], n = have(b.id);
    el.querySelector(".bbN").textContent = n > 0 ? String(n) : "+";
    el.classList.toggle("none", n <= 0);
    el.classList.toggle("armed", armed === b);
    el.classList.toggle("buy", buyArm === b);
    el.classList.toggle("cant", n <= 0 && A.save.coins < b.price);
  }
}

// a level starts: hand out this chapter's free boosters the first time, show the bar
export function boostLevel(d) {
  cancel();
  if (!d || d.n < BOOST_FROM) { setShown(false); return; }
  const s = A.save;
  s.boost ||= {}; s.boostGift ||= {};
  if (!s.boostGift[d.chapter]) {
    s.boostGift[d.chapter] = 1;
    const g = giftFor(d.chapter);
    for (const k in g) { s.boost[k] = (s.boost[k] || 0) + g[k]; }
    const first = !s.boostSeen;
    s.boostSeen = 1;
    A.store(true);
    // after the cup intro: a note + the buttons that got one bounce
    setTimeout(() => {
      A.note(first ? "new: boosters! free ones below" : "chapter gift: free boosters!", "#ffd23f");
      for (const k in g) { const el = btns[k]; el.classList.remove("gift"); void el.offsetWidth; el.classList.add("gift"); }
      A.sfx("star", 1.5, 0.5);
    }, 3300);
  }
  refresh();
}

// every frame: bar shows only while you can actually play a level that has boosters
export function boostFrame() {
  const on = A.canShow();
  if (on !== shown) setShown(on);
  if (!A.canUse() && armed) cancel();
}
function setShown(on) {
  shown = on;
  bar.classList.toggle("show", on);
  if (!on) cancel();
  else refresh();
}
export function boostCancel() { cancel(); }
function cancel() {
  armed = null; buyArm = null; clearTimeout(buyT);
  if (hintEl) hintEl.classList.remove("show");
  if (bar) refresh();
}

function tapBtn(b) {
  A.unlock();
  if (!A.canUse()) { A.sfx("nope"); return; }
  if (armed === b) { cancel(); A.sfx("back"); return; }
  if (have(b.id) <= 0) {
    // none left: first tap shows the price, second tap buys one
    if (buyArm !== b) {
      cancel();
      buyArm = b; refresh();
      A.sfx("click");
      showHint(A.save.coins >= b.price ? "tap again to buy 1 " + b.name + "  ·  " + b.price + " coins" : "not enough coins  ·  " + b.price + " needed", A.save.coins >= b.price ? null : "#ff4d5e");
      clearTimeout(buyT);
      buyT = setTimeout(() => { if (buyArm === b) cancel(); }, 3000);
      return;
    }
    if (A.save.coins < b.price) { A.sfx("nope"); A.H.nope(); A.coinShake(); return; }
    A.save.coins -= b.price;
    A.save.boost[b.id] = (A.save.boost[b.id] || 0) + 1;
    A.store(true); A.refreshChips();
    A.sfx("buy"); A.H.buy();
    buyArm = null; clearTimeout(buyT);
  }
  if (b.aim) {
    cancel();
    armed = b;
    A.sfx("hold");
    showHint(b.hint);
    refresh();
    return;
  }
  cancel();
  if (use(b, null)) spend(b);
}
function showHint(t, col) {
  hintEl.textContent = A.tr(t);
  hintEl.style.color = col || "";
  hintEl.classList.add("show");
}
function spend(b) {
  A.save.boost[b.id] = Math.max(0, have(b.id) - 1);
  A.onUsed(b.id);
  A.store(true);
  const el = btns[b.id];
  el.classList.remove("used"); void el.offsetWidth; el.classList.add("used");
  refresh();
}

// canvas tap while a booster is armed: returns true when it took the tap
export function boostTap(e) {
  if (!armed && !buyArm) return false;
  if (!armed) { cancel(); return false; }
  const b = armed;
  const [x, y] = A.R.toArena(e.clientX, e.clientY);
  const t = blobAt(x, y, b.id === "rainbow");
  if (!t) { A.sfx("nope"); showHint(b.hint); return true; }
  if (use(b, t)) { spend(b); cancel(); }
  else A.sfx("nope");
  return true;
}

function blobAt(x, y, row) {
  const w = A.world;
  let best = null, bd = 1.25;
  for (const b of w.blobs) {
    if (b.onBar && !row) continue;
    const r = Math.max(b.rr, (b.maxx - b.minx) / 2, 26);
    const d = Math.hypot(x - b.cx, y - b.cy) / r;
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

// ---- what each one does to the world
function use(b, t) {
  const w = A.world, R = A.R;
  if (b.id === "pop") {
    if (t.onBar) return false;
    if (t.bomb > 0) { w.defused++; t.bomb = 0; }
    if (t.ice > 0) w.thawed++;
    if (t.mark) w.cleared++;
    drop(w, t);
    R.burst(t.cx, t.cy, Math.max(4, t.level), 0);
    R.burst(t.cx, t.cy, t.level, 0);
    if (w.dark) R.addLight(t.cx, t.cy, 160, "#ff5d8f");
    A.jolt(Math.min(10, 3 + t.level * 0.6));
    A.sfx("merge", 1.8, 0.9); A.sfx("fold", 1.6, 0.5); A.H.merge(Math.max(3, t.level), 1);
    return true;
  }
  if (b.id === "grow") {
    if (t.onBar || t.stone || t.level >= C.MAXL) return false;
    const L = t.level + 1;
    const nb = w.makeBlob(t.cx, t.cy, L, 0, -40, C.RAD[t.level] / C.RAD[L]);
    for (const k of ["bomb", "bombMax", "gold", "mark", "ice", "iceMax"]) if (t[k] != null) nb[k] = t[k];
    nb.flash = nb.flashMax = 0.6; nb.cool = 0.25; nb.age = t.age;
    if (L > w.best) w.best = L;
    drop(w, t);
    w.events.push({ x: t.cx, y: t.cy, level: L, max: false, grow: true });
    A.sfx("buy", 1.2, 0.6);
    return true;
  }
  if (b.id === "rainbow") {
    if (t.stone || t.ice > 0 || t.wild) return false;
    t.wild = true; t.flash = t.flashMax = 0.6; t.cool = Math.min(t.cool, 0.15);
    R.burst(t.cx, t.cy, 9, 0);
    A.sfx("star", 1.3, 0.7); A.H.buy();
    return true;
  }
  if (b.id === "jiggle") {
    let n = 0;
    for (const o of w.blobs) {
      if (o.onBar || o.stone) continue;
      const k = 1 / Math.pow(1.08, o.level);
      const kx = (Math.random() - 0.5) * 300 * k, ky = -(300 + Math.random() * 260) * k;
      for (let i = 0; i < o.n; i++) { o.vx[i] += kx; o.vy[i] += ky; }
      o.dirty = true; n++;
    }
    if (!n) return false;
    A.jolt(16);
    A.shake(0.6);
    A.sfx("fold", 0.8, 1); A.sfx("hover", 0.7, 0.8); A.H.fold(4);
    return true;
  }
  if (b.id === "newrow") {
    const row = w.blobs.filter((o) => o.onBar);
    if (!row.length) return false;
    for (const o of row) { R.burst(o.cx, o.cy, o.level, 0); drop(w, o); }
    w.sel = null; w.pick = null; w.lockSel = null;
    w.spawnCool = [0, 0]; w.spawnT = 1;
    A.sfx("hover", 1.3, 0.9); A.sfx("click", 0.8, 0.7);
    return true;
  }
  return false;
}
function drop(w, t) {
  w.blobs = w.blobs.filter((o) => o !== t);
  if (w.sel === t) w.sel = null;
  if (w.pick === t) w.pick = null;
  if (w.lockSel === t) w.lockSel = null;
  w.np = 0;
}
