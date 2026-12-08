// Wobblo for the browser: game loop, input, menus, shop, quests, saving.
// (the Roblox WobbloClient + WobbloShop server, squeezed into one single-player page)
import { C } from "./config.js";
import { World, makeRng } from "./world.js";
import { Renderer, drawPreview, FONT, lerpHex, hexRgb } from "./render.js";
import { S } from "./shop.js";
import { Q } from "./quests.js";
import { D } from "./daily.js";
import { LV } from "./levels.js";
import { sfx, unlockAudio, setVolume, mergeSfx, MERGE_TEMPO } from "./sound.js";
import { Juice } from "./juice.js";
import { buildMap, openCard, closeCard, blobCanvas, cardOpen } from "./saga.js";
import { CH as CHEST, openChest } from "./chest.js";
import { PT } from "./playtest.js";
import { Tut } from "./tutorial.js";
import { SP, makeWheel } from "./spin.js";
import { ghostOut, stagger } from "./fx.js";
import { buildLogo, iconBtn } from "./home.js";
import { trailPreview } from "./trails.js";
import { LANG, setLang, tr } from "./i18n.js";
import { H, setHaptics } from "./haptics.js";
import { newCombo, comboHit, showCombo, hideCombo } from "./combo.js";
import { initBoosters, boostLevel, boostFrame, boostTap, boostCancel, BOOST_FROM } from "./boosters.js";

const $ = (id) => document.getElementById(id);
const cv = $("cv");
const R = new Renderer(cv);
const J = new Juice();
const CW = C.CW, CH = C.CH;

// ------------------------------------------------------------------ saving (this device only)
const SAVE_KEY = "wobblo_save_v1";
function freshSave() {
  return {
    v: 1, coins: 0, owned: {}, equip: { ...S.DEFAULT }, bestLevel: 0,
    best: { blobs: 0, empty: 0, daily: 0 }, totals: { games: 0, merges: 0, top: 0, time: 0 },
    fastest: [], q: {}, streak: { day: 0, last: -1 }, daily: { day: -1, score: 0, played: false },
    set: { vol: 100, perf: "auto", fx: true, shake: true, fps: false, vib: true }, tut: false, levels: {},
    spin: { day: -1 }, tickets: 0, lvs: {}, lvSince: 0,
  };
}
let save = freshSave();
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) {
    const d = JSON.parse(raw);
    save = Object.assign(freshSave(), d);
    save.set = Object.assign(freshSave().set, d.set || {});
    save.best = Object.assign(freshSave().best, d.best || {});
    save.totals = Object.assign(freshSave().totals, d.totals || {});
    save.equip = Object.assign({ ...S.DEFAULT }, d.equip || {});
    save.levels = Object.assign({}, d.levels || {});
    save.lvs = Object.assign({}, d.lvs || {});
  }
} catch (e) { /* private mode etc: plays without saving */ }
let saveT = null;
function store(now) {
  clearTimeout(saveT);
  const go = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* full / blocked */ } };
  if (now) go(); else saveT = setTimeout(go, 400);
}

// ------------------------------------------------------------------ state
let world = null;
let state = "menu"; // menu | play | over
let gameActive = false;
let mode = "blobs";
let score = 0, shown = 0;
let run = null;
let dailyInfo = null;
let lvl = null; // current level: { d, extra, buys, endT, won }
// goal reached: the cup keeps going for a moment (so you SEE the winning merge) before the win card + song.
// null = not waiting, else seconds waited. Input, the clock and fails are all off while it runs.
const WIN_WAIT = 2;
let winWait = null;
let autoLite = false;
const ui = { sel: null, hov: null, dragging: false, aim: { ang: Math.PI / 2, len: 0, px: 0, py: 0 }, maxLen: 0 };

function look() {
  return {
    colors: S.BY_ID[save.equip.colors] || S.BY_ID.col_classic,
    skin: S.BY_ID[save.equip.skin] || S.BY_ID.skin_classic,
    cup: S.BY_ID[save.equip.cup] || S.BY_ID.cup_classic,
    fx: S.BY_ID[save.equip.fx] || S.BY_ID.fx_classic,
    trail: S.BY_ID[save.equip.trail] || S.BY_ID.trail_none,
  };
}
function applyLook() {
  const L = look();
  R.setLook(L);
  document.documentElement.style.setProperty("--page", L.cup.page);
  document.body.style.background = L.cup.page;
  document.querySelector('meta[name="theme-color"]').setAttribute("content", L.cup.page);
  menuBlobs(L);
}
// slow floating blobs behind the menu (the menu itself is solid, the game doesn't show through)
function menuBlobs(L) {
  const bg = $("menuBg");
  bg.innerHTML = "";
  const n = 11;
  for (let i = 0; i < n; i++) {
    const lv = [0, 1, 2, 3, 4, 5, 6, 7, 2, 4, 8][i];
    const d = Math.round(C.RAD[lv] * 2.2);
    const el = document.createElement("div");
    el.className = "mb";
    el.textContent = C.NUMS[lv];
    const dur = 18 + (i * 7) % 13;
    el.style.cssText = `width:${d}px;height:${d}px;left:calc(${((i * 37) % 100)}% - ${d / 2}px);background:${L.colors.palette[lv]};` +
      `font:900 ${Math.round(d * 0.36)}px ${FONT};animation-duration:${dur}s, ${2.2 + (i % 4) * 0.5}s;animation-delay:${-((i * 5.3) % dur)}s, ${-i * 0.4}s;--y:${(i * 29) % 90}%`;
    bg.appendChild(el);
  }
}
function applySettings() {
  const s = save.set;
  setVolume((Number(s.vol) || 0) / 100);
  R.lite = s.perf === "on" || (s.perf === "auto" && autoLite);
  R.fxOff = s.fx === false;
  R.views.clear();
  $("fps").style.display = s.fps ? "block" : "none";
  if (s.vib === undefined) s.vib = true;
  setHaptics(s.vib);
}
// every button tap = a tiny vibration (bigger ones like "not enough coins" replace it)
document.addEventListener("click", (e) => {
  if (e.target.closest && e.target.closest("button, .pill, .item, .qrow .bar.ready, .sn, .node")) H.tap();
}, true);

// ------------------------------------------------------------------ layout
let dpr = 1, vw = 0, vh = 0, wide = false;
// where the score goes: "side" (big text right of the cup), "below" (big number under the cup, phones), "plate" (on the cup)
const scoreSpot = { mode: "plate", x: 0, y: 0, fs: 26 };
const safeProbe = document.createElement("div");
safeProbe.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
document.body.appendChild(safeProbe);
function layout() {
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  vw = window.innerWidth; vh = window.innerHeight;
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
  const cs = getComputedStyle(safeProbe);
  const sT = parseFloat(cs.paddingTop) || 0, sB = parseFloat(cs.paddingBottom) || 0;
  const sL = parseFloat(cs.paddingLeft) || 0, sR = parseFloat(cs.paddingRight) || 0;
  const portrait = vh > vw * 1.2;
  // phones: room for the chips + level banner on top, and the cup as wide as the screen allows
  const top = sT + (mode === "level" && lvl ? 132 : portrait ? 98 : 50); // back button row (+ level goal tiles)
  const bot = sB + 10 + (mode === "level" && lvl && lvl.d.n >= BOOST_FROM ? 78 : 0); // (+ booster bar)
  const pad = portrait ? 5 : 10;
  const sW = (vw - sL - sR - 2 * pad) / CW;
  const sH = (vh - top - bot) / CH;
  let s = Math.min(sW, sH);
  const w = CW * s, h = CH * s;
  const x = sL + (vw - sL - sR - w) / 2;
  let y = top + (vh - top - bot - h) / 2;
  wide = x > w * 0.3;
  scoreSpot.mode = wide ? "side" : "plate";
  if (!wide) {
    const free = vh - top - bot - h;
    if (free >= 76) {
      // a big score under the cup; the cup sits a bit above the middle of what's left
      const zone = Math.min(free, Math.max(76, Math.min(190, free * 0.62)));
      y = top + (free - zone) * 0.45;
      scoreSpot.mode = "below";
      scoreSpot.fs = Math.max(34, Math.min(70, zone * 0.5, vw * 0.16));
      scoreSpot.x = vw / 2;
      scoreSpot.y = y + h + Math.min(zone * 0.5, scoreSpot.fs * 0.5 + 26);
    }
  }
  R.layout(x, y, s);
  if (scoreSpot.mode === "plate") { scoreSpot.x = x + CW / 2 * s; scoreSpot.y = y + ((C.WB + CH) / 2 + 2) * s; scoreSpot.fs = 26 * s; }
  else if (scoreSpot.mode === "side") { const fs = Math.min(w * 0.17, 140); scoreSpot.x = x + w + w * 0.04 + fs / 2; scoreSpot.y = y + h / 2; scoreSpot.fs = fs; }
}
window.addEventListener("resize", layout);
window.addEventListener("orientationchange", () => setTimeout(layout, 120));
layout();

// big side texts when there's room (left 'wobblo' = menu button), else score on the cup's bottom plate
ui.drawSides = (g, d) => {
  if (!wide || !world) return;
  const s = R.scale, w = CW * s, h = CH * s;
  const fs = Math.min(w * 0.17, 140);
  g.save();
  g.font = "900 " + fs * d + "px " + FONT;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = sideHover ? "#8a8a8a" : "#313131";
  g.translate((R.ox - w * 0.04 - fs / 2) * d, (R.oy + h / 2) * d);
  g.rotate(-Math.PI / 2);
  g.fillText("wobblo", 0, 0);
  g.restore();
  g.save();
  g.fillStyle = J.pop > 0 ? lerpHex("#313131", J.popCol, Math.min(1, J.pop) * 0.7) : "#313131";
  g.font = "900 " + fs * d + "px " + FONT;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.translate((R.ox + w + w * 0.04 + fs / 2) * d, (R.oy + h / 2) * d);
  g.rotate(Math.PI / 2);
  g.scale(J.popScale(), J.popScale());
  const txt = String(Math.floor(shown));
  const mw = g.measureText(txt).width;
  if (mw > h * 0.9 * d) g.scale(h * 0.9 * d / mw, h * 0.9 * d / mw);
  g.fillText(txt, 0, 0);
  g.restore();
};
let sideHover = false;
ui.drawPlate = (g) => {
  if (scoreSpot.mode !== "plate" || !world || noScore()) return;
  const k = J.popScale();
  g.save();
  g.translate(CW / 2, (C.WB + CH) / 2 + 2);
  g.scale(k, k);
  g.font = "900 26px " + FONT;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = J.pop > 0 ? lerpHex("#c9c9c9", J.popCol, Math.min(1, J.pop) * 0.8) : "#c9c9c9";
  g.fillText(String(Math.floor(shown)), 0, 0);
  g.restore();
};
// screen-space layer: big score under the cup on phones + orbs, ripples, danger glow
ui.drawTop = (g) => {
  if (!world) return;
  R.scoreZone = scoreSpot.mode === "below" && !noScore() ? { x: scoreSpot.x, y: scoreSpot.y + scoreSpot.fs * 0.2, w: scoreSpot.fs * 1.7, h: scoreSpot.fs * 0.8 } : null;
  if (scoreSpot.mode === "below" && !noScore()) {
    const lb = bestAt > 0 ? (bestPassed ? tr("new best!") : tr("best " + bestAt.toLocaleString("en-US"))) : tr("score");
    J.drawScore(g, scoreSpot.x, scoreSpot.y, scoreSpot.fs, Math.floor(shown).toLocaleString("en-US"), lb, bestPassed ? "#ffcf40" : null);
  }
  J.draw(g, vw, vh);
};
function onSideText(px, py) {
  if (!wide) return false;
  const s = R.scale, w = CW * s, h = CH * s;
  const fs = Math.min(w * 0.17, 140);
  const cx = R.ox - w * 0.04 - fs / 2;
  return Math.abs(px - cx) < fs * 0.6 && py > R.oy + h * 0.05 && py < R.oy + h * 0.95;
}

// ------------------------------------------------------------------ chips + notes
let menuCoinsShown = null, menuCoinsRaf = 0;
function refreshMenuCoins() {
  const el = $("menuCoins");
  if (!el) return;
  const sp = el.querySelector("span");
  const to = save.coins - coinHold;
  if (menuCoinsShown === null || !$("menu").classList.contains("show")) { menuCoinsShown = to; sp.textContent = to.toLocaleString("en-US"); return; }
  if (to === menuCoinsShown) return;
  const from = menuCoinsShown, t0 = performance.now(), dur = Math.min(900, 350 + Math.abs(to - from) * 0.4);
  el.classList.remove("up", "down"); void el.offsetWidth; el.classList.add(to > from ? "up" : "down");
  cancelAnimationFrame(menuCoinsRaf);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    menuCoinsShown = Math.round(from + (to - from) * e);
    sp.textContent = menuCoinsShown.toLocaleString("en-US");
    if (k < 1) menuCoinsRaf = requestAnimationFrame(step); else menuCoinsShown = to;
  };
  menuCoinsRaf = requestAnimationFrame(step);
}
// claimed coins: they burst out of the reward, hang for a moment, then get pulled into the coin pill
// like a magnet (faster and faster), and the counter ticks up as each one lands
let coinHold = 0;
// held = the coins are already in coinHold (added when they were won)
function coinFly(fromEl, amount, n, held) {
  const chip = $("menuCoins");
  const fr = fromEl.getBoundingClientRect(), tr0 = chip.getBoundingClientRect();
  if (!tr0.width || matchMedia("(prefers-reduced-motion: reduce)").matches) { if (held) coinHold = Math.max(0, coinHold - amount); refreshMenuCoins(); return; }
  const tx = tr0.left + 20, ty = tr0.top + tr0.height / 2;
  const sx = fr.left + fr.width / 2, sy = fr.top + fr.height / 2;
  if (!held) coinHold += amount;
  let left = amount;
  const coins = [];
  for (let i = 0; i < n; i++) {
    const el = document.createElement("i");
    el.className = "flyCoin";
    document.body.appendChild(el);
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;        // mostly up and out
    const sp = 420 + Math.random() * 420;
    coins.push({ el, x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: -i * 0.022, hold: 0.3 + Math.random() * 0.2, rot: Math.random() * 360, vr: (Math.random() - 0.5) * 900, share: i === n - 1 ? -1 : Math.floor(amount / n), done: false });
  }
  let last = performance.now();
  const step = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    let alive = 0;
    for (const c of coins) {
      if (c.done) continue;
      alive++;
      c.t += dt;
      if (c.t < 0) { c.el.style.opacity = "0"; continue; }
      if (c.t < c.hold) {
        // burst: flies out, slows down, falls a little
        c.vx *= Math.pow(0.008, dt); c.vy = c.vy * Math.pow(0.008, dt) + 520 * dt;
      } else {
        // magnet: steer toward the pill, pull gets stronger every frame
        const m = c.t - c.hold;
        const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy) || 1;
        const want = 260 + 3200 * m * m + 500 * m;
        const k = Math.min(1, dt * (2.5 + 22 * m));
        c.vx += (dx / d * want - c.vx) * k; c.vy += (dy / d * want - c.vy) * k;
        if (d < 16 || (c.vx * dx + c.vy * dy < 0 && d < 40) || m > 1.6) {
          c.done = true; c.el.remove();
          const add = c.share < 0 ? left : c.share;
          left -= add; coinHold = Math.max(0, coinHold - add);
          refreshMenuCoins();
          chip.classList.remove("hit"); void chip.offsetWidth; chip.classList.add("hit");
          continue;
        }
      }
      c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
      const sc = c.t < 0.12 ? 0.4 + 0.6 * (c.t / 0.12) : 1;
      c.el.style.opacity = "1";
      c.el.style.transform = `translate(${c.x - 11}px, ${c.y - 11}px) rotate(${c.rot}deg) scale(${sc}, ${sc * (0.55 + 0.45 * Math.abs(Math.cos(c.rot * Math.PI / 180)))})`;
    }
    if (alive) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function coinChipShake() {
  const el = $("menuCoins");
  if (!el) return;
  el.classList.remove("nope"); void el.offsetWidth; el.classList.add("nope");
  clearTimeout(coinChipShake.t);
  coinChipShake.t = setTimeout(() => el.classList.remove("nope"), 450);
}
function refreshChips() {
  $("chipCoins").querySelector("span").textContent = save.coins.toLocaleString("en-US");
  refreshMenuCoins();
  $("chipBest").querySelector("span").textContent = Math.max(save.best.blobs, save.best.empty).toLocaleString("en-US");
  const st = save.streak;
  const today = D.today();
  const alive = st.last >= today - 1 ? st.day : 0;
  $("chipStreak").style.display = alive > 0 ? "" : "none";
  $("chipStreak").querySelector("span").textContent = alive;
}
let noteT = null;
function note(text, color) {
  const n = $("note");
  n.textContent = text;
  n.style.color = color || "var(--green)";
  n.classList.add("show");
  clearTimeout(noteT);
  noteT = setTimeout(() => n.classList.remove("show"), 3000);
}
function confetti(x, y, n = 20, spread = 380) {
  const cols = ["#ff5d8f", "#ffd23f", "#3ec5ff", "#2ef0a0", "#9b6bff", "#ff9a3c"];
  for (let i = 0; i < n; i++) {
    const el = document.createElement("div");
    el.className = "confetti";
    el.style.background = cols[i % cols.length];
    document.body.appendChild(el);
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, sp = spread * (0.5 + Math.random() * 0.7);
    let vx = Math.cos(a) * sp, vy = Math.sin(a) * sp, px = x, py = y, rot = Math.random() * 360, t = 0;
    const step = () => {
      t += 1 / 60; vy += 900 / 60; px += vx / 60; py += vy / 60; rot += 8;
      el.style.transform = `translate(${px}px, ${py}px) rotate(${rot}deg)`;
      el.style.opacity = String(Math.max(0, 1 - t / 1.4));
      if (t < 1.4) requestAnimationFrame(step); else el.remove();
    };
    step();
  }
}

// ------------------------------------------------------------------ first-time tutorial (drawing in tutorial.js)
// steps: wait (cup intro) -> aim (finger) -> merge (2+2=4 demo) -> nice -> sensors (paused, spotlight) -> goal (levels) -> done
const T = new Tut();
let tut = null; // { step, freeze, bsave, t, niceText }
function cupY(f) { return R.oy + CH * R.scale * f; }
function tutBegin() { tut = { step: "wait", freeze: false, bsave: null, t: 0 }; T.hide(); }
function tutGo(step) {
  if (!tut) return;
  if (tut.step === "sensors" && step !== "sensors") tutBumpers(false);
  tut.step = step;
  tut.t = 0;
  tut.freeze = step === "sensors" || step === "goal";
  if (step === "done") { tutEnd(true); H.buy(); sfx("star", 1.19); note("you got it! have fun"); return; }
  if (state !== "play" || menuEl.classList.contains("show") || step === "wait") { T.hide(); return; } // shows again on resume
  T.onSkip = () => { sfx("back"); tutEnd(true); note("tutorial skipped  ·  replay it from how to play", "var(--grey)"); };
  if (step === "aim") T.set({ key: "aim", text: "drag anywhere to aim, let go to throw", alt: "now let go to throw!", hand: true, y: cupY(0.66) });
  else if (step === "merge") T.set({ key: "merge", text: "same numbers merge into a bigger blob!", demo: look(), y: cupY(0.5) });
  else if (step === "nice") T.set({ key: "nice", text: tut.niceText, y: cupY(0.5) });
  else if (step === "sensors") {
    sfx("fold", 1, 0.8); H.fold(2);
    T.set({ key: "sensors", text: "watch the side sensors: if the pile pushes BOTH of them in, it's game over", button: "got it", spot: "sensors", y: cupY(0.5),
      onButton: () => { sfx("click"); H.tap(); tutGo(lvl ? "goal" : "done"); } });
  } else if (step === "goal") {
    const r = $("lvHud").getBoundingClientRect();
    T.set({ key: "goal", text: "hit the goal before your throws run out. throws left over = more stars", button: "let's go!", spot: "goal", y: r.height ? r.bottom + 26 : cupY(0.3),
      onButton: () => { sfx("click"); tutGo("done"); } });
  }
}
function tutEnd(finished) {
  if (!tut) return;
  tutBumpers(false);
  tut = null;
  T.hide();
  if (finished) { save.tut = true; store(); }
}
// sensor step: the two pads squish in and out by themselves (the game is paused), then go back to how they were
function tutBumpers(on, t) {
  if (!world || !tut) return;
  if (!on) { if (tut.bsave) { world.bumpers.forEach((o, k) => Object.assign(o, tut.bsave[k])); tut.bsave = null; } return; }
  if (!tut.bsave) tut.bsave = world.bumpers.map((o) => ({ pos: o.pos, d: o.d }));
  const w = 0.5 - 0.5 * Math.cos(t * 2.3);
  world.bumpers.forEach((o, k) => { o.pos = tut.bsave[k].pos + C.PUSH_MAX * 0.85 * w; o.d = Math.max(tut.bsave[k].d, C.B_MAX * 0.95 * w); });
}
function tutFrame(dt) {
  if (!tut || !world) return;
  tut.t += dt;
  if (tut.step === "wait" && state === "play" && !hudHold && !R.introOn && (!R.intro || R.intro.t > 1.7)) tutGo("aim");
  if (tut.step === "sensors") tutBumpers(true, tut.t);
  if (!T.on || state !== "play") return;
  const b = world.sel || world.blobs.find((q) => q.onBar);
  const s = R.scale;
  const row = b ? { x: R.ox + b.cx * s, y: R.oy + b.cy * s, r: C.RAD[b.level] * s, col: R.palette[b.level] || "#ffffff" } : null;
  const sr = Math.max(34, 64 * s);
  const sensors = [0, 1].map((k) => ({ x: R.ox + (k ? C.WR - 6 : C.WL + 6) * s, y: R.oy + C.PORT_Y * s, r: sr }));
  const goal = tut.step === "goal" ? $("lvHud").getBoundingClientRect() : null;
  T.frame(dt, { row, sensors, goal, dragging: ui.dragging });
}

// ------------------------------------------------------------------ game start / over
function newRun() {
  return { merges: 0, top: 0, made: new Array(C.MAXL + 2).fill(0), firsts: new Array(C.MAXL + 2).fill(0), t: 0, counted: false, paid: 0, maxes: 0, throws: 0, maxL: 0, madeAt: 0, combo: newCombo() };
}

// what floats behind the cup in a level: the level's own things
function ambKinds(d) {
  const k = [];
  if (d.cup || d.mov) k.push("peg", "bar");
  if (d.mov) k.push("gear");
  if (d.shape) k.push(...(d.shape === "mix" ? ["square", "pill", "tri"] : [d.shape === "tri" ? "tri" : d.shape]));
  if (d.wx.length) k.push(d.wx.includes("ice") ? "flake" : "drop");
  if (d.st) k.push("rock");
  if (d.bombs || d.bombRow) k.push("bomb");
  if (d.ice) k.push("flake");
  if (d.goldP) k.push("coin", "star");
  if (d.portal) k.push("ring");
  if (d.belt) k.push("chev");
  if (d.dark) k.push("fly", "fly");
  if (d.floor && !k.length) k.push("floor", "blob");
  if (!k.length) k.push("blob", d.chapter === 0 ? "blob" : "floor");
  return k;
}
function startGame(m, n, opt) {
  // leaving a level that was still going (restart / another level / another mode) = a quit
  if (mode === "level" && lvl && gameActive && run) { if (lvl.test) ptAttempt("q"); else { lvFlush(); lvStat(lvl.d.n).q++; } }
  mode = m;
  winWait = null;
  tutEnd(false);
  world = new World();
  dailyInfo = null;
  lvl = null;
  if (m === "level") {
    const d = LV.get(n);
    lvl = { d, extra: 0, buys: 0, endT: null, won: false, tf: 0, failed: false, test: !!(opt && opt.test) };
    LV.setup(world, d);
    if (!lvl.test) {
      lvStat(n).p++;
      if (!save.lvSince) save.lvSince = Date.now();
    }
    store();
  } else if (m === "daily") {
    const day = D.today();
    dailyInfo = D.info(day);
    world.rng = makeRng(dailyInfo.seed);
    D.setup(world, dailyInfo);
    save.daily = { day, score: 0, played: true };
    store(true);
  } else if (m === "blobs") world.fillStack();
  score = 0; shown = 0;
  run = newRun();
  state = "play";
  gameActive = true;
  ui.sel = null; ui.dragging = false;
  closeCard();
  showMenu(false);
  showOver(false);
  R.particles = []; R.floaters = []; R.waves = []; R.lights = [];
  hideCombo();
  boostLevel(lvl && !lvl.test ? lvl.d : null); // no boosters in playtest levels (clean difficulty data)
  R.ambient = m === "level" && lvl ? LV.CHAPTERS[lvl.d.chapter].color : null;
  R.ambKinds = m === "level" && lvl ? ambKinds(lvl.d) : ["blob", "blob", "floor"];
  endlessStart();
  J.reset();
  R.views.clear();
  hudKey = "";
  hudReset(m === "level");
  layout();
  updateDailyHud();
  lastBump = [0, 0]; foldT = [-9, -9];
  leanOff();
  // new cup: drifts down small, zooms up into the middle, blobs pop in, the level name types in (input waits ~1.3s)
  let title = null, sub = null, subCol = null;
  if (m === "level") {
    const ch = LV.CHAPTERS && LV.CHAPTERS[lvl.d.chapter];
    title = (lvl.test ? "test · " : "") + "level " + n;
    sub = lvl.d.boss ? "boss level!" : ch ? ch.name : null;
    subCol = lvl.d.boss ? "#ff4d5e" : ch ? ch.color : null;
  } else if (m === "daily") { title = "daily cup"; sub = dailyInfo && dailyInfo.name ? dailyInfo.name : null; subCol = "#ff8ad8"; }
  // (this used to play the side-sensor sound as a "whoosh": that was the sensor noise during the intro)
  R.startIntro(title && tr(title), sub && tr(sub), subCol);
  // first game ever (or "play the tutorial" in how to play): the tutorial starts once the cup has landed
  if (!save.tut || (opt && opt.tut)) tutBegin();
}

function gameOver() {
  state = "over";
  gameActive = false;
  ui.sel = null; ui.dragging = false;
  if (tut) tutEnd(tut.step !== "wait" && tut.step !== "aim");
  if (mode === "level") { levelEnd(false, "cup full!"); return; }
  const best = save.best[mode] || 0;
  const newBest = score > best && mode !== "daily" && best > 0;
  if (score > best) save.best[mode] = score;
  if (mode === "daily") save.daily.score = Math.max(save.daily.score || 0, score);
  // coins for the points made since the last payout
  const pts = Math.max(0, score - run.paid);
  run.paid = Math.max(run.paid, score);
  const coins = Math.floor(pts / C.POINTS_PER_COIN);
  save.coins += coins;
  save.bestLevel = Math.max(save.bestLevel, world.best);
  store(true);
  refreshChips();
  overScare();
  showOver(true, { newBest, coins });
}

function showOver(on, info) {
  const o = $("over");
  if (!on) { o.className = "overlay"; return; }
  $("overScore").className = "";
  $("overScore").textContent = score.toLocaleString("en-US");
  $("overNew").textContent = "new best!";
  $("overBest").textContent = mode === "daily" ? "daily cup #" + dailyInfo.n + " · come back tomorrow" : "best " + (save.best[mode] || 0).toLocaleString("en-US");
  $("overCoins").textContent = info.coins > 0 ? "+" + info.coins + " coins" : "";
  $("overNew").classList.remove("show");
  if (info.newBest) setTimeout(() => {
    if (state !== "over") return;
    $("overNew").classList.add("show");
    const r = $("overNew").getBoundingClientRect();
    confetti(r.left + r.width / 2, r.top + r.height / 2, 24);
    sfx("merge", 1.5, 1);
  }, 900);
  refreshCont();
  const btns = $("overBtns");
  btns.innerHTML = "";
  btns.append(
    mkPill(mode === "daily" ? "records" : "again", () => mode === "daily" ? (showOver(false), openMenu("records")) : startGame(mode), mode === "daily" ? null : "var(--green)"),
    mkPill("menu", () => { showOver(false); openMenu("main"); }),
  );
  o.className = "overlay show";
  requestAnimationFrame(() => {
    o.classList.add("anim1");
    setTimeout(() => { if (state === "over") o.classList.add("anim2"); }, 300);
    setTimeout(() => { if (state === "over") o.classList.add("anim3"); }, 600);
  });
}

// continues: were robux, now coins (price goes up each time, max 3 a game, no continues in the daily cup)
function refreshCont() {
  const box = $("contBtns");
  box.innerHTML = "";
  const left = S.MAX_CONTINUES - world.continues;
  if (mode === "daily" || left <= 0) {
    $("overCont").textContent = mode === "daily" ? "daily cup = one life" : "";
    return;
  }
  $("overCont").textContent = "keep going?  (" + left + " left)";
  S.CONTINUES.forEach((c) => {
    const price = c.coins[world.continues];
    const free = (save.tickets || 0) > 0;
    const can = free || save.coins >= price;
    const p = mkPill(c.name, () => {
      if (free && save.tickets > 0) save.tickets--;
      else {
        if (save.coins < price) { sfx("nope"); H.nope(); note("not enough coins  ·  " + price + " needed", "#ff4d5e"); return; }
        save.coins -= price;
      }
      store(true);
      refreshChips();
      sfx("buy"); H.buy();
      world.continueRun(c.kind);
      for (const pp of world.pops) R.burst(pp.x, pp.y, pp.level, null);
      world.pops.length = 0;
      state = "play";
      gameActive = true;
      showOver(false);
    }, "#e6e6ea", c.icon);
    if (!can) p.classList.add("cant");
    p.querySelector("img.r")?.remove();
    p.appendChild(costEl(price, can, free));
    if (free) p.classList.add("freeC");
    box.appendChild(p);
  });
}

// price tag on a continue / extra-throws button: coins, or "free" when you have a free continue from the daily spin
function costEl(price, can, free) {
  const cost = document.createElement("span");
  cost.className = "cost" + (free ? " free" : "");
  if (free) cost.innerHTML = `<span>free</span><small>×${save.tickets}</small>`;
  else cost.innerHTML = `<img src="img/p_coins1.webp" alt="">` + price;
  cost.style.color = can ? "var(--green)" : "#ff4d5e";
  return cost;
}

// ------------------------------------------------------------------ merges -> score, quests, streak
let joltA = 0, joltT = 1;
let hapL = 0, hapP = 1;
function handleEvents() {
  let played = 0;
  hapL = 0;
  if (world.events.length && run) run.lastMergeT = run.t; // "out of throws" waits while merges keep coming
  for (const ev of world.events) {
    // quick merges one after another = combo: x2, x3 ... points (popup top-right of the cup)
    const mult = comboHit(run.combo, world.time);
    if (mult >= 2) comboJuice(run.combo.n);
    const pts = (ev.max ? C.NUMS[C.MAXL] * 2 : C.NUMS[ev.level]) * mult;
    score += pts;
    if (!ev.max) {
      run.merges++;
      if (ev.y < 140) run.top++;
      run.made[ev.level]++;
      if (!run.firsts[ev.level]) run.firsts[ev.level] = Math.max(0.1, run.t);
      save.totals.merges++;
      if (ev.y < 140) save.totals.top++;
      onMerge(ev.level, ev.y < 140);
      if (ev.level > run.maxL && ev.level >= 6) bigBanner(ev);
      run.maxL = Math.max(run.maxL, ev.level);
      // only a merge that makes exactly the goal size counts (64+64 = 128 is not "a 64")
      if (lvl && lvl.d.lv != null && ev.level === lvl.d.lv) run.madeAt++;
    }
    if (played < 2) {
      // every size has its own merge sound: small = quick, from 128 up slower + deeper each size
      const pitch = MERGE_TEMPO[Math.min(17, ev.level)] || 1;
      mergeSfx(ev.level, played ? 0.7 : 1);
      // vibration follows the merge sound: tiny + quick for small blobs, strong + slower for big ones
      if (ev.level >= hapL) { hapL = ev.level; hapP = pitch; }
      played++;
    }
    if (ev.level >= 3) {
      const A = Math.min(20, 2.1 * Math.pow(1.47, ev.level - 5));
      joltA = Math.max(A, joltT < 0.25 ? joltA * (1 - joltT / 0.25) : 0);
      joltT = 0;
    }
    R.burst(ev.x, ev.y, ev.level, pts);
    if (world.dark) R.addLight(ev.x, ev.y, 110 + Math.min(ev.level, 12) * 12, R.palette[Math.min(ev.level, C.MAXL)] || "#ffd89a");
    mergeJuice(ev, pts);
    if (tut && tut.step === "merge" && !ev.max) {
      tut.niceText = "nice! that made a " + C.NUMS[Math.min(ev.level, C.MAXL)] + "!";
      tutGo("nice");
      setTimeout(() => { if (tut && tut.step === "nice") tutGo("sensors"); }, 1700);
    }
  }
  if (hapL > 0) H.merge(hapL, hapP);
  world.events.length = 0;
  world.hits.length = 0;
  // level stones cracking / breaking
  for (const br of world.breaks) {
    if (br.gold) { R.burst(br.x, br.y, 9, 0); sfx("star", 1.5, 0.55); if (world.dark) R.addLight(br.x, br.y, 150, "#ffd84a"); continue; }
    if (br.defused) { R.burst(br.x, br.y, 4, 0); sfx("buy", 0.8, 0.8); H.buy(); continue; }
    if (br.ice) { R.burst(br.x, br.y, br.broke ? 3 : 1, 0); sfx(br.broke ? "star" : "fold", br.broke ? 1.25 : 1.5, br.broke ? 0.6 : 0.5); continue; }
    R.burst(br.x, br.y, br.broke ? 6 : 2, 0);
    sfx("fold", br.broke ? 0.7 : 1.1, br.broke ? 1 : 0.7);
    if (br.broke) { joltA = Math.max(joltA, 6); joltT = 0; }
  }
  world.breaks.length = 0;
  // portals: a little whoosh + light at both ends
  for (const wp of world.warps) {
    R.burst(wp.x, wp.y, 2, 0); R.burst(wp.x2, wp.y2, 2, 0);
    sfx("hover", 1.3, 0.6);
    if (world.dark) { R.addLight(wp.x, wp.y, 90, "#ff7af5", 1.2); R.addLight(wp.x2, wp.y2, 110, "#5fd8ff", 1.6); }
  }
  world.warps.length = 0;
  questScore();
}

function comboJuice(n) {
  showCombo(n, R.ox + CW * R.scale - 4, R.oy - 34);
  sfx("star", Math.pow(2, Math.min(n + 3, 12) / 12), 0.32);
}
// levels with a goal that isn't points: no score under the cup, the merge orbs fly into the goal tile instead
function noScore() { return mode === "level" && lvl && lvl.d.kind !== "score"; }
let goalPt = { x: 0, y: 0 }, goalPtT = -1, lastPop = 0;
function orbTarget() {
  if (!noScore()) return scoreSpot;
  const now = performance.now();
  if (now - goalPtT > 500) {
    goalPtT = now;
    const el = document.querySelector("#lvHud .lt.goal");
    const r = el && el.getBoundingClientRect();
    if (r && r.width) goalPt = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; else goalPt = { x: vw / 2, y: 60 };
  }
  return goalPt;
}

// ---- endless polish: the glow behind the cup takes the colour of your biggest blob (eases over), the cup's
// blobs drift behind it like in levels, the score shows your best under it, and passing it = a "new best!" moment
let ambRgb = null, bestPassed = false, bestAt = 0;
function endlessStart() {
  ambRgb = null; bestPassed = false;
  bestAt = mode === "blobs" || mode === "empty" ? save.best[mode] || 0 : 0;
}
function endlessFrame(dt) {
  // orbs landing in the level goal tile: a little bump
  if (noScore() && J.pop > lastPop + 0.3) { const el = document.querySelector("#lvHud .lt.goal"); if (el) { el.classList.remove("gulp"); void el.offsetWidth; el.classList.add("gulp"); el.addEventListener("animationend", () => el.classList.remove("gulp"), { once: true }); } }
  lastPop = J.pop;
  if (!world || !run || mode === "level") return;
  const L = Math.max(1, Math.min(C.MAXL, run.maxL || 0));
  const want = hexRgb(R.palette[L] || C.COLORS[L] || "#3ec5ff");
  if (!ambRgb) ambRgb = want.slice();
  const k = Math.min(1, dt * 1.2);
  for (let i = 0; i < 3; i++) ambRgb[i] += (want[i] - ambRgb[i]) * k;
  R.ambient = "#" + ambRgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  if (!bestPassed && bestAt > 0 && shown > bestAt && state === "play") {
    bestPassed = true;
    const x = R.ox + CW / 2 * R.scale, y = R.oy + CH * 0.36 * R.scale;
    J.banner(tr("new best!"), tr("you passed " + bestAt.toLocaleString("en-US")), "#ffcf40", x, y);
    confetti(scoreSpot.x, scoreSpot.y, 34, 420);
    sfx("star", 1.12, 0.8);
    H.win();
  }
}

// orbs fly from the merge into the score; the score only counts up as they land
function mergeJuice(ev, pts) {
  const L = Math.min(ev.level, C.MAXL);
  const col = R.palette[L] || C.COLORS[L];
  const sx = R.ox + ev.x * R.scale, sy = R.oy + ev.y * R.scale;
  const tg = orbTarget();
  J.merge(sx, sy, pts, col, L, tg.x, tg.y, save.set.fx === false);
}
// first time this run a big blob shows up: a quick pop over the cup
function bigBanner(ev) {
  const L = Math.min(ev.level, C.MAXL);
  const col = R.palette[L] || C.COLORS[L];
  J.banner(String(C.NUMS[L]) + "!", tr("new biggest blob"), col, R.ox + CW / 2 * R.scale, R.oy + CH * 0.42 * R.scale);
}

// ---- quests
function qState(p) {
  const [id] = Q.period(p);
  let s = save.q[p];
  if (!s || s.id !== id || s.v !== Q.VER) {
    s = { id, v: Q.VER, prog: [], got: [], bonus: false, days: [] };
    save.q[p] = s;
  }
  return s;
}
function forQuests(fn) {
  for (const p of Q.PERIODS) {
    const s = qState(p);
    const qs = Q.pick(p, s.id);
    qs.forEach((q, i) => {
      const need = Q.need(q);
      const before = s.prog[i] || 0;
      if (before >= need) return;
      const after = Math.min(need, fn(q, before, s));
      if (after !== before) {
        s.prog[i] = after;
        if (after >= need) note("quest done!  " + Q.text(q));
      }
    });
  }
  store();
}
function onMerge(L, top) {
  forQuests((q, have) => {
    switch (q.kind) {
      case "merges": return have + 1;
      case "top": return top ? have + 1 : have;
      case "make": return L >= q.lv ? 1 : have;
      case "makeN": return L >= q.lv ? have + 1 : have;
      case "fast": return L >= q.lv && run.t <= q.s ? 1 : have;
      case "makeE": return L >= q.lv && mode === "empty" ? 1 : have;
    }
    return have;
  });
  if (!run.counted && run.merges >= 15) {
    run.counted = true;
    countGame();
  }
}
function questScore() {
  if (!run) return;
  forQuests((q, have) => q.kind === "score" && score >= q.n ? q.n : have);
}
function countGame() {
  save.totals.games++;
  const today = D.today();
  forQuests((q, have, s) => {
    if (q.kind === "games") return have + 1;
    if (q.kind === "days") {
      if (!s.days.includes(today)) { s.days.push(today); return have + 1; }
    }
    return have;
  });
  // (the streak coins are paid by the daily spin now: spin on days in a row = streak)
  store();
  refreshChips();
}
let timeAcc = 0;
function questTime(dt) {
  timeAcc += dt;
  if (timeAcc < 5) return;
  const add = timeAcc;
  timeAcc = 0;
  save.totals.time += add;
  forQuests((q, have) => q.kind === "time" ? have + add : have);
}
function questsReady() {
  let n = 0;
  for (const p of Q.PERIODS) {
    const s = qState(p);
    const qs = Q.pick(p, s.id);
    let claimed = 0;
    qs.forEach((q, i) => {
      if ((s.prog[i] || 0) >= Q.need(q)) { if (!s.got[i]) n++; else claimed++; }
    });
    if (claimed === qs.length && !s.bonus) n++;
  }
  return n;
}

function endRunStats() {
  if (!run) return;
  for (let l = 0; l <= C.MAXL; l++) {
    if (run.firsts[l] && (!save.fastest[l] || run.firsts[l] < save.fastest[l])) save.fastest[l] = Math.round(run.firsts[l]);
  }
}

// ------------------------------------------------------------------ input
let pressX = 0, pressY = 0, zipStep = -1, activePointer = null, dragK = 1, pressTouch = false;
const AIM_NOTES = [0, 2, 4, 7, 9, 12];
// drag length is measured on screen. phones need a longer drag for full power (small screen, fast thumbs),
// so a touch drag counts as if the cup was at least TOUCH_SCALE big.
const TOUCH_SCALE = 1.22;
// touch: full power has to fit on the screen in the direction you drag. a side throw only has the room
// between your finger and the screen edge (~half the phone), so it used to max out around 50% power
function roomK(dx, dy) {
  if (!pressTouch) return 1;
  const l = Math.sqrt(dx * dx + dy * dy);
  if (l < 6) return 1;
  const ex = dx / l, ey = dy / l, m = 14;
  const W = window.innerWidth, H = window.innerHeight;
  let t = 1e9;
  if (ex > 0.02) t = Math.min(t, (W - m - pressX) / ex); else if (ex < -0.02) t = Math.min(t, (pressX - m) / -ex);
  if (ey > 0.02) t = Math.min(t, (H - m - pressY) / ey); else if (ey < -0.02) t = Math.min(t, (pressY - m) / -ey);
  const full = C.THROW_MAX_DRAG * dragK;      // px of drag for full power
  const fit = Math.max(80, t * 0.9);          // what actually fits before your finger hits the edge
  return fit < full ? full / fit : 1;
}
function aimAt(sx, sy, quiet) {
  const dx = sx - pressX, dy = sy - pressY;
  const len = Math.sqrt(dx * dx + dy * dy) / dragK * roomK(dx, dy);
  if (len > 1) ui.aim.ang = Math.atan2(dy, dx);
  const [x, y] = R.toArena(sx, sy);
  ui.aim.len = len; ui.aim.px = x; ui.aim.py = y;
  ui.aim.p = Math.min(1, Math.max(0, (len - C.THROW_MIN_DRAG) / (C.THROW_MAX_DRAG - C.THROW_MIN_DRAG)));
  ui.maxLen = Math.max(ui.maxLen, len);
  if (!quiet) {
    if (len < C.THROW_MIN_DRAG) zipStep = -1;
    else {
      const p = ui.aim.p;
      // 6 soft rising notes while you pull back (was a fast 20-step "zipper")
      const st = Math.min(5, Math.floor(p * 6));
      if (st > zipStep) sfx("aim", 0.85 * Math.pow(2, AIM_NOTES[st] / 12), 0.7 + 0.3 * p);
      zipStep = st;
    }
  }
  return len;
}
// which row blob a press means: near the row, the closest one sideways (big touch area);
// lower down in the cup it's "drag anywhere" for the selected one
function pickAt(x, y, touch) {
  const row = world.blobs.filter((b) => b.onBar && Math.abs(b.cy - C.BAR_Y) <= C.HH + 30);
  if (!row.length) return null;
  const zone = C.BAR_Y + C.HH + (touch ? 70 : 34);
  if (y > zone || y < -60) return null;
  const pad = touch ? Math.max(14, 22 / R.scale) : 10;
  let best = null, bd = 1e9;
  for (const b of row) {
    const half = Math.max(b.maxx - b.minx, 30) / 2;
    const d = Math.abs(x - b.cx) - half;
    if (d < bd) { bd = d; best = b; }
  }
  return bd <= pad ? best : null;
}
cv.addEventListener("pointerdown", (e) => {
  unlockAudio();
  if (winWait != null) return; // level already won, just watching it play out
  if (onSideText(e.clientX, e.clientY) && state === "play") { sfx("click"); openMenu("main"); return; }
  if (state !== "play" || ui.dragging || R.introOn || hudHold || (tut && tut.freeze)) return;
  if (e.button === 2) return;
  if (boostTap(e)) return; // a booster is waiting for a blob tap
  if (lvl && lvl.d.limitKind === "throws" && throwsLeft() <= 0) return;
  const touch = e.pointerType !== "mouse";
  const [x, y] = R.toArena(e.clientX, e.clientY);
  const hit = pickAt(x, y, touch);
  const b = hit || world.sel;
  if (!b) return;
  if (hit) world.pick = hit; // tapping a blob keeps it picked
  pressX = e.clientX; pressY = e.clientY;
  dragK = touch ? Math.max(R.scale, TOUCH_SCALE) : R.scale;
  pressTouch = touch;
  ui.maxLen = 0;
  world.lockSel = b;
  ui.sel = b; ui.dragging = true; ui.hov = null;
  activePointer = e.pointerId;
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* */ }
  zipStep = -1;
  aimAt(e.clientX, e.clientY, true);
  J.ripple(e.clientX, e.clientY);
  sfx("hold");
  H.grab();
});
cv.addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse") sideHover = onSideText(e.clientX, e.clientY);
  if (ui.dragging && e.pointerId === activePointer) {
    aimAt(e.clientX, e.clientY);
  } else if (state === "play" && e.pointerType === "mouse") {
    const [x, y] = R.toArena(e.clientX, e.clientY);
    const h = pickAt(x, y, false);
    if (h && h !== ui.hov) sfx("hover", 1, 0.6);
    ui.hov = h;
  }
  cv.style.cursor = sideHover ? "pointer" : "default";
});
function release(e, cancel) {
  if (!ui.dragging || e.pointerId !== activePointer) return;
  ui.dragging = false;
  activePointer = null;
  world.lockSel = null;
  const b = ui.sel;
  ui.sel = null;
  if (cancel || !b || !b.onBar || !world.blobs.includes(b)) return;
  const len = aimAt(e.clientX, e.clientY, true);
  if (len > C.THROW_MIN_DRAG) {
    const speed = C.THROW_PER_PX * Math.min(len, C.THROW_MAX_DRAG);
    world.throw(b, Math.cos(ui.aim.ang), Math.sin(ui.aim.ang), speed);
    run.throws++;
    H.throw(ui.aim.p);
    if (lvl) { hudKey = ""; if (lvl.d.limitKind === "throws" && throwsLeft() <= 0) lvl.endT = run.t; }
    if (tut && (tut.step === "wait" || tut.step === "aim")) tutGo("merge");
  }
}
cv.addEventListener("pointerup", (e) => release(e, false));
cv.addEventListener("pointercancel", (e) => release(e, true));
cv.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (ui.dragging) { ui.dragging = false; ui.sel = null; activePointer = null; if (world) world.lockSel = null; }
});
cv.addEventListener("wheel", (e) => {
  if (state === "play" && winWait == null && !ui.dragging && world.shiftSel(e.deltaY < 0 ? -1 : 1)) sfx("hover", 1, 0.6);
}, { passive: true });
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (state === "play" && winWait == null) openMenu("main");
    else if ($("menu").classList.contains("show") && gameActive) resume();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "play" && winWait != null) levelEnd(true); // app closed mid-wait: count the win now
  else if (document.hidden && state === "play") openMenu("main");
  if (document.hidden) store(true);
});
$("menuBtn").addEventListener("click", () => {
  unlockAudio();
  if (winWait != null) return;
  sfx("click");
  if ($("menu").classList.contains("show")) { if (gameActive) resume(); }
  else openMenu("main");
});
document.addEventListener("pointerdown", unlockAudio, { once: false, passive: true });

// ------------------------------------------------------------------ loop
const STEP = 1 / 60;
const menuEl = $("menu");
let acc = 0, last = performance.now();
let warnT = 0, lastBump = [0, 0], foldT = [-9, -9];
const perf = { t: 0, frames: 0 };
let lowRun = 0;
function frame(now) {
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // level HUD: once the "level N" title is floating away, the tiles pop up big in the middle and glide into place
  if (state === "play" && world && hudHold && !hudAnims && (!R.intro || R.intro.t >= HUD_AT)) hudFly();
  if (state === "play" && world && (R.introOn || (tut && tut.freeze))) { acc = 0; }
  else if (state === "play" && world) {
    acc = Math.min(acc + dt, 2 * STEP);
    let steps = 0;
    while (acc >= STEP && steps < 2) {
      world.update(STEP);
      if (!hudHold && winWait == null) run.t += STEP; // the level clock waits for the HUD to land (and stops once you've won)
      handleEvents();
      acc -= STEP;
      steps++;
    }
    questTime(dt);
    if (ui.sel && (!ui.sel.onBar || !world.blobs.includes(ui.sel))) { ui.sel = null; ui.dragging = false; activePointer = null; world.lockSel = null; }
    // bumper sounds: higher = pressed more
    for (let k = 0; k < 2; k++) {
      const st = Math.floor(world.bumpers[k].d / C.B_MAX * 4);
      // side sensor fold sound: when a sensor starts folding, and again if it gets pushed further
      if (st > lastBump[k] && st > 0 && run.t - foldT[k] > 0.9) { sfx("fold", 0.95 + st * 0.05, 0.7 + st * 0.1); H.fold(st); foldT[k] = run.t; }
      lastBump[k] = st;
    }
    if (mode === "daily" || mode === "level") updateDailyHud();
    if (dailyInfo && dailyInfo.id === "rush" && run.t >= D.RUSH) world.over = true;
    if (lvl) levelTick(dt);
    if (state === "play" && winWait == null && world.over) { endRunStats(); gameOver(); }
    // (no extra warning beeps when both sensors are pushed: only the sensor sound plays, the red edge glow warns)
  }
  // score rolls up to what has landed (orbs), and never lags behind once they're all in
  if (J.orbs.length === 0 || state !== "play") J.bank = score;
  J.bank = Math.min(J.bank, score);
  if (shown < J.bank) shown = Math.min(J.bank, shown + Math.max(1, (J.bank - shown) * Math.min(1, dt * 9)));
  if (shown > score) shown = score;
  J.danger = state === "play" && world ? Math.max(0, Math.min(1, (world.full - 0.55) / 0.4)) : 0;
  J.step(dt, orbTarget());
  endlessFrame(dt);
  // cup jolt on big merges
  if (joltT < 0.25 && save.set.shake !== false) {
    joltT += dt;
    const p = joltA * Math.sin(Math.PI * Math.min(1, joltT / 0.25));
    R.jolt.x = -p * 0.33; R.jolt.y = p;
  } else { R.jolt.x = 0; R.jolt.y = 0; joltT = Math.max(joltT, 0.25); }
  leanStep();
  tutFrame(dt);
  boostFrame();
  if (!menuEl.classList.contains("show")) R.render(world, ui, dpr, dt);
  // fps (+ auto performance mode)
  perf.frames++; perf.t += dt;
  if (perf.t >= 0.5) {
    const fps = perf.frames / perf.t;
    if (save.set.fps) { $("fps").textContent = Math.round(fps) + " fps"; $("fps").style.color = fps < 40 ? "#e41c40" : "#6a6a6a"; }
    if (save.set.perf === "auto" && !autoLite && state === "play") {
      lowRun = fps < 42 ? lowRun + 1 : 0;
      if (lowRun >= 8) { autoLite = true; applySettings(); note("game was lagging  ·  performance mode on (settings)"); }
    } else lowRun = 0;
    perf.frames = 0; perf.t = 0;
  }
  requestAnimationFrame(frame);
}

// the cup gets pulled a little toward where you aim: barely for a 2, clearly for a 64+
function leanStep() {
  const L = R.lean;
  if (ui.dragging && ui.sel && state === "play" && save.set.shake !== false) {
    const p = ui.aim.p || 0;
    const A = Math.min(13, 0.7 * Math.pow(1.52, (ui.sel.level || 1) - 1)) * p;
    const dx = Math.cos(ui.aim.ang), dy = Math.sin(ui.aim.ang);
    L.tx = dx * A; L.ty = dy * A * 0.35; L.tr = dx * A * 0.0042;
  } else { L.tx = 0; L.ty = 0; L.tr = 0; }
}
// game over "jumpscare": louder + higher game over sounds, a red flash and a hard screen shake that slowly calms down
let scareRaf = 0;
function overScare() {
  sfx("over", 1.14, 1.6); sfx("over2", 1.12, 1.6); H.lose();
  const fl = $("scare");
  fl.classList.remove("on"); void fl.offsetWidth; fl.classList.add("on");
  if (save.set.shake === false) return;
  const el = document.body, T = 2.1, t0 = performance.now();
  cancelAnimationFrame(scareRaf);
  const step = (now) => {
    const t = (now - t0) / 1000;
    if (t >= T) { el.style.transform = ""; return; }
    const k = Math.pow(1 - t / T, 2.2);           // strong at first, slowly calms down
    const a = 34 * k, f = t * 38;
    const x = a * (Math.sin(f * 1.0) + 0.5 * Math.sin(f * 2.3 + 1)) / 1.5;
    const y = a * 0.8 * (Math.sin(f * 1.3 + 2) + 0.5 * Math.sin(f * 2.9)) / 1.5;
    const r = 2.2 * k * Math.sin(f * 0.9 + 0.5);
    const z = 1 + 0.06 * Math.max(0, 1 - t / 0.18) * (t < 0.18 ? 1 : 0);
    el.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) rotate(" + r.toFixed(2) + "deg) scale(" + z.toFixed(3) + ")";
    scareRaf = requestAnimationFrame(step);
  };
  scareRaf = requestAnimationFrame(step);
}
function leanOff() { Object.assign(R.lean, { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, tx: 0, ty: 0, tr: 0 }); }
R.onLand = () => {
  sfx("start"); H.land();
};

// ---- level HUD intro: the two tiles show up big in the middle of the cup, hang there for a beat,
// then swoop on a curve up to their normal spots. the timer (and throwing) only starts once they've landed.
const HUD_AT = 1.7; // seconds into the cup intro (the "level N" title is fading out by then)
let hudHold = false, hudAnims = null;
function hudReset(on) {
  if (hudAnims) hudAnims.forEach((a) => a.cancel());
  hudAnims = null;
  hudHold = on;
  $("lvHud").classList.remove("wait");
}
function hudFly() {
  const lh = $("lvHud");
  const tiles = [...lh.querySelectorAll(".lt")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!lh.classList.contains("show") || !tiles.length || reduce) { hudDone(); return; }
  lh.classList.remove("in");
  const rs = tiles.map((t) => t.getBoundingClientRect());
  // side by side if that's big enough, else stacked (phones) so they can be properly big
  const gap = 12, W = rs.reduce((a, r) => a + r.width, 0) + gap * (rs.length - 1);
  const maxW = Math.max(...rs.map((r) => r.width)), stackH = rs.reduce((a, r) => a + r.height, 0) + gap * (rs.length - 1);
  const cupH = CH * R.scale;
  let S = Math.min(1.75, (innerWidth - 36) / W);
  const stack = S < 1.4;
  if (stack) S = Math.max(1, Math.min(1.8, (innerWidth - 40) / maxW, (cupH * 0.62) / stackH));
  const cx = innerWidth / 2, cy = R.oy + cupH * 0.44;
  let off = 0;
  const ease = (u) => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const P0 = 0.18, P1 = 0.5, P2 = 0.9, DUR = 1650; // pop in | hold | fly | land
  hudAnims = tiles.map((t, i) => {
    const r = rs[i];
    const fx = r.left + r.width / 2, fy = r.top + r.height / 2;               // where it ends up
    const bx = stack ? cx : cx - (W * S) / 2 + (off + r.width / 2) * S;     // where it starts, big
    const by = stack ? cy - (stackH * S) / 2 + (off + r.height / 2) * S : cy;
    off += (stack ? r.height : r.width) + gap;
    const side = fx < innerWidth / 2 ? -1 : 1;
    // curve control point: out to the side and a bit below, so it swings up like a thrown ball
    const kx = (bx + fx) / 2 + side * Math.max(50, Math.abs(fx - bx) * 0.9), ky = by - (by - fy) * 0.2;
    const tf = (x, y, sx, sy, rot = 0) => `translate(${(x - fx).toFixed(1)}px, ${(y - fy).toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${(sy ?? sx).toFixed(3)})`;
    const kf = [
      { offset: 0, transform: tf(bx, by + 30, S * 0.35), opacity: 0 },
      { offset: P0 * 0.6, transform: tf(bx, by - 4, S * 1.1), opacity: 1 },
      { offset: P0, transform: tf(bx, by, S), opacity: 1 },
      { offset: P1, transform: tf(bx, by - 6, S), opacity: 1 },
    ];
    const N = 14;
    for (let k = 1; k <= N; k++) {
      const u = ease(k / N), v = 1 - u;
      const x = v * v * bx + 2 * v * u * kx + u * u * fx;
      const y = v * v * by + 2 * v * u * ky + u * u * fy;
      const sc = S + (1 - S) * u;
      const rot = side * 9 * Math.sin(Math.PI * u);                           // leans into the turn
      kf.push({ offset: P1 + (P2 - P1) * k / N, transform: tf(x, y, sc, sc, rot), opacity: 1 });
    }
    kf.push({ offset: P2 + (1 - P2) * 0.45, transform: tf(fx, fy, 1.1, 0.88), opacity: 1 }); // squish on landing
    kf.push({ offset: 1, transform: "none", opacity: 1 });
    return t.animate(kf, { duration: DUR, delay: i * 90, easing: "linear", fill: "backwards" });
  });
  lh.classList.remove("wait");
  sfx("click", 1.25, 0.7); H.tap();
  const anims = hudAnims;
  setTimeout(() => { if (hudAnims === anims) sfx("click", 0.85, 0.55); }, DUR * P2 + 60);
  anims[anims.length - 1].finished.then(() => { if (hudAnims === anims) hudDone(); }).catch(() => {});
}
function hudDone() {
  hudHold = false;
  $("lvHud").classList.remove("wait");
  H.tap();
  // the clock starts now: give the time tile a little kick so you see it's running
  if (lvl && lvl.d.limitKind === "time") { const lim = $("lvLim"); lim.classList.remove("bump"); void lim.offsetWidth; lim.classList.add("bump"); }
}

let hudKey = "";
function updateDailyHud() {
  const box = $("daily"), lh = $("lvHud");
  if (mode === "level" && lvl && state !== "menu") {
    box.style.display = "none";
    lh.classList.add("show");
    const d = lvl.d;
    const [h, need] = LV.progress(d, run, score);
    const isTime = d.limitKind === "time";
    const leftN = isTime ? Q.mmss(Math.max(0, timeLeft())) : String(Math.max(0, throwsLeft()));
    const key = d.n + "|" + leftN + "|" + h + "|" + lvl.extra + "|" + (lvl.settling ? 1 : 0);
    if (key === hudKey) return;
    const first = !hudKey.startsWith(d.n + "|");
    hudKey = key;
    const col = LV.CHAPTERS[d.chapter].color;
    lh.style.setProperty("--c", col);
    if (first) {
      lh.querySelector(".lvN").textContent = "level " + d.n;
      const gb = $("lvGoal"), cv2 = lh.querySelector(".lvBlob");
      cv2.style.display = d.kind === "make" || d.kind === "makeN" ? "" : "none";
      if (d.kind === "make" || d.kind === "makeN") blobCanvas(cv2, look(), d.lv, 60, 46);
      lh.querySelector(".lvGoalL").textContent = d.kind === "makeN" ? "make" : LV.goalWord(d);
      gb.style.display = d.kind === "make" ? "none" : "";
      lh.querySelector(".lvLimL").textContent = isTime ? "time left" : "throws left";
      if (!hudHold) { lh.classList.remove("in"); void lh.offsetWidth; lh.classList.add("in"); }
    }
    lh.classList.toggle("wait", hudHold && !hudAnims);
    const gb = $("lvGoal");
    if (d.kind === "makeN") gb.textContent = h + "/" + need;
    else if (d.kind !== "make") { const k = (v) => v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : String(v); gb.textContent = k(h) + "/" + k(need); }
    lh.querySelector(".lvBar i").style.width = (need > 1 ? Math.min(100, h / need * 100) : 0) + "%";
    lh.querySelector(".lvBar").style.display = need > 1 ? "" : "none";
    const lim = $("lvLim"), was = lim.textContent;
    lim.textContent = leftN;
    const low = isTime ? timeLeft() < 15 : throwsLeft() <= 3;
    lh.querySelector(".lt.lim").classList.toggle("low", low);
    // out of throws but merges are still going: say so (the fail waits for them)
    if (!isTime) lh.querySelector(".lvLimL").textContent = lvl.settling ? "last merges…" : "throws left";
    if (!first && was !== leftN && !isTime) { lim.classList.remove("bump"); void lim.offsetWidth; lim.classList.add("bump"); }
    return;
  }
  lh.classList.remove("show");
  $("dailyTop").style.color = ""; $("dailyLine").style.color = "";
  if (mode !== "daily" || !dailyInfo || state === "menu") { box.style.display = "none"; return; }
  box.style.display = "block";
  $("dailyTop").textContent = "daily cup #" + dailyInfo.n + "  ·  " + dailyInfo.name;
  let line = dailyInfo.desc;
  if (dailyInfo.id === "rush" && run) line = Q.mmss(Math.max(0, D.RUSH - run.t)) + " left";
  $("dailyLine").textContent = line;
}

// ------------------------------------------------------------------ level stats (per level, for "copy my stats")
// p = plays, w = wins, f = fails, cf = fails by full cup, q = quits, t = seconds played (level clock),
// fw = tries it took to first win, bu = fewest throws/seconds used on a win, lu = used on the last win,
// ls = stars last win, bs = best stars since tracking, ex = extras bought
function lvStat(n) { return (save.lvs[n] ||= { p: 0, w: 0, f: 0, q: 0, t: 0 }); }
function lvFlush() {
  if (mode !== "level" || !lvl || !run || lvl.test) return;
  const s = lvStat(lvl.d.n);
  s.t = Math.round((s.t + (run.t - lvl.tf)) * 10) / 10;
  lvl.tf = run.t;
}
document.addEventListener("visibilitychange", () => { if (document.hidden && state === "play") { lvFlush(); store(true); } });
function statsText() {
  const mm = (v) => Math.floor(v / 60) + ":" + String(Math.round(v % 60)).padStart(2, "0");
  const day = (t) => { const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const out = [];
  out.push("wobblo story stats · copied " + day(Date.now()) + " " + new Date().toTimeString().slice(0, 5));
  out.push("levels done " + levelsDone() + "/" + LV.COUNT + " · stars " + starsTotal() + "/" + LV.COUNT * 3 + " · map v" + LV.VERSION);
  out.push("all modes: games " + save.totals.games + " · merges " + save.totals.merges + " · played " + mm(save.totals.time) + " · biggest blob " + C.NUMS[save.bestLevel]);
  out.push(save.lvSince ? "detailed stats tracked since " + day(save.lvSince) + " (older wins only have stars)" : "detailed stats: none yet (tracking starts with your next level)");
  out.push("format: L# ★stars [limit] | plays/wins/fails(cup full)/quits | time played | tries to 1st win | best used | extras");
  LV.CHAPTERS.forEach((ch, c) => {
    const first = c * LV.PER + 1;
    let got = 0;
    for (let i = 0; i < LV.PER; i++) got += save.levels[first + i] || 0;
    let played = got > 0;
    for (let i = 0; i < LV.PER; i++) if (save.lvs[first + i] && save.lvs[first + i].p) played = true;
    out.push("");
    out.push("ch" + (c + 1) + " " + ch.name + " · " + got + "/" + LV.PER * 3 + "★" + (played ? "" : " · not played yet"));
    if (!played) return;
    for (let i = 0; i < LV.PER; i++) {
      const n = first + i, d = LV.get(n), st = save.levels[n] || 0, s = save.lvs[n];
      const lim = (d.limitKind === "time" ? mm(d.limit) : d.limit + "t");
      let line = "L" + n + (d.boss ? "B" : "") + " ★" + st + " [" + lim + "]";
      if (s && s.p) {
        const u = (v) => v == null ? "-" : d.limitKind === "time" ? mm(v) : v + "t";
        line += " | " + s.p + "/" + s.w + "/" + s.f + (s.cf ? "(" + s.cf + ")" : "") + "/" + s.q + " | " + mm(s.t) + " | " + (s.fw || "-") + " | " + u(s.bu) + (s.ex ? " | ex" + s.ex : "");
      }
      out.push(line);
    }
  });
  return out.join("\n");
}
async function copyStats() {
  const txt = statsText();
  let ok = false;
  try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) { /* older browsers: try the old way */ }
  const ta = document.createElement("textarea");
  ta.className = "statsBox notranslate"; ta.readOnly = true; ta.value = txt;
  if (!ok) {
    document.body.appendChild(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
  }
  H.tap();
  openCard({
    color: "#3ec5ff", ribbon: ok ? "copied!" : "copy this", noStars: true, look: look(), ears: [3, 4], cls: "statsCard",
    line: ok ? "now paste it in the chat with claude" : "hold the text, select all, copy",
    extra: [ta],
    buttons: [mkPill("done", () => closeCard())],
    onClose: () => { sfx("back"); closeCard(); },
  });
  if (ok) sfx("buy");
}

// ------------------------------------------------------------------ levels
function throwsLeft() { return lvl.d.limit + lvl.extra - run.throws; }
function timeLeft() { return lvl.d.limit + lvl.extra - run.t; }
function levelTick(dt) {
  const d = lvl.d;
  if (winWait != null) {
    // already won: let the merge finish + sound play out, nothing can fail now
    winWait += dt;
    if (winWait >= WIN_WAIT) levelEnd(true);
    return;
  }
  const [h, need] = LV.progress(d, run, score);
  if (h >= need) {
    winWait = 0;
    // drop whatever you were holding, no more throws
    ui.dragging = false; ui.sel = null; ui.hov = null; activePointer = null; world.lockSel = null;
    if (tut) tutEnd(tut.step !== "wait" && tut.step !== "aim");
    hudKey = "";
    return;
  }
  if (world.boom) { kaboom(world.boom); levelEnd(false, "kaboom!"); return; }
  if (d.limitKind === "time" && timeLeft() <= 0) { levelEnd(false, "time's up!"); return; }
  // out of throws: don't fail while the cup is still doing something. wait for the last blob to land,
  // for a merge chain to finish (2 -> 4 -> 8 ...) and, on levels with moving parts, for same numbers
  // that are about to be pushed together. hard cap so it can't hang forever
  if (d.limitKind === "throws" && throwsLeft() <= 0 && lvl.endT != null) {
    const since = run.t - lvl.endT;
    const quiet = run.t - Math.max(lvl.endT, run.lastMergeT || 0);
    const moving = !!(world.movers || world.belt || world.portals || world.gust);
    const pair = chainChance(moving);
    const calm = since > 2.5 && quiet > 1.6;
    const done = (calm && !pair) || quiet > (moving ? 7 : 4) || since > 30;
    lvl.settling = !done && since > 1.2;
    if (done) { lvl.settling = false; levelEnd(false, "out of throws!"); }
  }
}
// could something still merge without another throw? two same numbers (out of the row, not stone/ice)
// touching or nearly touching. on levels with moving bars / a conveyor / portals / wind, same numbers
// a bit further apart count too (the cup can still push them together)
function chainChance(moving) {
  const gap = moving ? 70 : 14;
  const bl = world.blobs.filter((b) => !b.onBar && !b.stone && !b.ice);
  for (let i = 0; i < bl.length; i++) {
    const A = bl[i];
    for (let j = i + 1; j < bl.length; j++) {
      const B = bl[j];
      if (A.level !== B.level && !A.wild && !B.wild) continue;
      if (A.maxx + gap > B.minx && B.maxx + gap > A.minx && A.maxy + gap > B.miny && B.maxy + gap > A.miny) return true;
    }
  }
  return false;
}
// a bomb's fuse ran out: big bang where it was
function kaboom(b) {
  for (let i = 0; i < 3; i++) R.burst(b.cx + (i - 1) * 20, b.cy, 10, 0);
  if (world.dark) R.addLight(b.cx, b.cy, 320, "#ff5a3c", 2.5);
  joltA = 20; joltT = 0;
  world.blobs = world.blobs.filter((o) => o !== b);
}
function levelEnd(won, reason) {
  const d = lvl.d;
  winWait = null;
  state = "over";
  gameActive = false;
  ui.sel = null; ui.dragging = false;
  if (tut) tutEnd(tut.step !== "wait" && tut.step !== "aim");
  endRunStats();
  if (lvl.test) { ptLevelEnd(won, reason); return; }
  lvFlush();
  const ls = lvStat(d.n);
  if (run.combo.best >= 2) ls.cb = Math.max(ls.cb || 0, run.combo.best); // longest combo chain
  save.bestLevel = Math.max(save.bestLevel, world.best);
  let coins = 0, stars = 0, newStars = 0;
  if (won) {
    lvl.won = true;
    const left = d.limitKind === "time" ? Math.max(0, timeLeft()) : Math.max(0, throwsLeft());
    stars = lvl.extra > 0 ? 1 : LV.stars(d, left);
    const had = save.levels[d.n] || 0;
    newStars = Math.max(0, stars - had);
    if (!had) coins += d.reward;
    coins += newStars * 15;
    save.levels[d.n] = Math.max(had, stars);
    save.coins += coins;
    // stats: what this win took
    const used = d.limitKind === "time" ? Math.round(run.t) : run.throws;
    ls.w++;
    if (!ls.fw) ls.fw = ls.p; // tries it took to win it the first time (since tracking started)
    ls.lu = used; ls.ls = stars;
    if (lvl.extra === 0 && (ls.bu == null || used < ls.bu)) ls.bu = used;
    ls.bs = Math.max(ls.bs || 0, stars);
    sfx("win"); H.win();
  } else {
    if (!lvl.failed) { lvl.failed = true; ls.f++; if (reason === "cup full!") ls.cf = (ls.cf || 0) + 1; }
    overScare();
  }
  store(true);
  refreshChips();
  $("daily").style.display = "none";
  $("lvHud").classList.remove("show");
  showLevelOver(won, reason, stars, coins);
}
function showLevelOver(won, reason, stars, coins) {
  const d = lvl.d, ch = LV.CHAPTERS[d.chapter];
  const toMap = (then) => { mapJust = d.n; mapThen = then || null; openMenu("levels"); };
  if (won) {
    const left = d.limitKind === "time" ? Math.max(0, Math.floor(timeLeft())) : Math.max(0, throwsLeft());
    const leftTxt = lvl.extra > 0 ? "used extra " + (d.limitKind === "time" ? "time" : "throws")
      : d.limitKind === "time" ? Q.mmss(left) + " to spare" : left + (left === 1 ? " throw" : " throws") + " to spare";
    const next = d.n < LV.COUNT ? mkPill("next", () => toMap(() => levelCard(d.n + 1)), null, "play_pile", "play_land") : null;
    if (next) next.classList.add("go");
    const card = openCard({
      win: true, color: ch.color, ribbon: d.boss ? "boss beaten!" : "level " + d.n + " done!",
      sub: d.boss ? "level " + d.n + "  ·  " + ch.name : null,
      starsAnim: stars,
      onStar: (i, el) => {
        sfx("star", Math.pow(2, [0, 4, 7][i] / 12)); // each star a step higher (do-mi-sol)
        if (i === stars - 1) { const r = el.getBoundingClientRect(); confetti(r.left + r.width / 2, r.top + r.height / 2, stars === 3 ? 40 : 22); }
      },
      look: look(), ears: [2, 3],
      tiles: [goalTile(d, "ok"), lvl.extra > 0 ? { label: "left", big: "0", foot: leftTxt } : { label: "to spare", big: d.limitKind === "time" ? Q.mmss(left) : String(left), foot: d.limitKind === "time" ? "time" : left === 1 ? "throw" : "throws", mark: "ok" }],
      line: stars >= 3 ? "perfect! all 3 stars" : d.limitKind === "time" ? "finish faster for more stars" : "finish with more throws to spare for more stars",
      coins, coinsAnim: true,
      buttons: [next, [mkPill("retry", () => startGame("level", d.n)), mkPill("map", () => toMap())]],
      onClose: () => { sfx("back"); toMap(); },
    });
    void card;
  } else {
    const [h, need] = LV.progress(d, run, score);
    const side = d.kind === "make" ? "best " + C.NUMS[Math.max(0, run.maxL)] : h.toLocaleString("en-US") + "/" + need.toLocaleString("en-US");
    const retry = mkPill("retry", () => startGame("level", d.n), null, "play_pile", "play_land");
    retry.classList.add("go");
    openCard({
      fail: true, color: ch.color, ribbonColor: "#ff4d5e", ribbon: reason, sub: "level " + d.n,
      look: look(), ears: [0, 0],
      tiles: [goalTile(d, "x", side)],
      extra: levelExtras(reason),
      buttons: [retry, mkPill("map", () => toMap())],
      onClose: () => { sfx("back"); toMap(); },
    });
  }
}
// ran out: buy more throws / time (nothing to buy when the cup filled up)
function levelExtras(reason) {
  const d = lvl.d;
  if (reason === "cup full!" || reason === "kaboom!" || lvl.buys >= LV.EXTRA_COST.length) return [];
  const price = LV.EXTRA_COST[lvl.buys];
  const free = (save.tickets || 0) > 0;
  const can = free || save.coins >= price;
  const label = d.limitKind === "time" ? "+" + LV.EXTRA.time + " seconds" : "+" + LV.EXTRA.throws + " throws";
  const p = mkPill(label, () => {
    if (free && save.tickets > 0) save.tickets--;
    else {
      if (save.coins < price) { sfx("nope"); H.nope(); note("not enough coins  ·  " + price + " needed", "#ff4d5e"); return; }
      save.coins -= price;
    }
    store(true); refreshChips(); sfx("buy"); H.buy();
    lvl.buys++;
    lvStat(d.n).ex = (lvStat(d.n).ex || 0) + 1;
    lvl.extra += d.limitKind === "time" ? LV.EXTRA.time : LV.EXTRA.throws;
    lvl.endT = null;
    hudKey = "";
    state = "play"; gameActive = true;
    closeCard();
    updateDailyHud();
  }, "#e6e6ea", d.limitKind === "time" ? "rec_watch" : "hand_tap");
  p.classList.add("buy");
  if (!can) p.classList.add("cant");
  p.appendChild(costEl(price, can, free));
  return [textLine("so close?  (only 1 star if you buy)"), p];
}
// big goal / limit tiles on the level cards
function fmtK(v) { return v >= 10000 ? Math.round(v / 1000) + "k" : v.toLocaleString("en-US"); }
function goalTile(d, mark, foot) {
  const t = { label: "goal", mark };
  if (d.kind === "make") Object.assign(t, { word: "make", blob: d.lv });
  else if (d.kind === "makeN") Object.assign(t, { word: "make", blob: d.lv, big: "×" + d.count });
  else if (d.kind === "score") Object.assign(t, { big: fmtK(d.score), foot: "points" });
  else if (d.kind === "clear") Object.assign(t, { big: String(d.marks), foot: "blobs to clear" });
  else if (d.kind === "stones") Object.assign(t, { big: String(d.stones), foot: d.stones === 1 ? "stone to break" : "stones to break" });
  else if (d.kind === "bombs") Object.assign(t, { big: String(d.bombsN), foot: d.bombsN === 1 ? "bomb to defuse" : "bombs to defuse" });
  else if (d.kind === "ice") Object.assign(t, { big: String(d.iceN), foot: "frozen to thaw" });
  else if (d.kind === "gold") Object.assign(t, { big: String(d.gold), foot: "golden merges" });
  else Object.assign(t, { big: String(d.merges), foot: "merges" });
  if (foot) t.foot = foot;
  return t;
}
function limitTile(d) {
  return d.limitKind === "time" ? { label: "time", big: Q.mmss(d.limit) } : { label: "throws", big: String(d.limit) };
}
// the "level N" card you see before playing
function levelCard(n) {
  const d = LV.get(n), ch = LV.CHAPTERS[d.chapter];
  const stars = save.levels[n] || 0;
  const play = mkPill("play", () => startGame("level", n), null, "play_pile", "play_land");
  play.classList.add("go");
  openCard({
    color: ch.color, ribbon: (d.boss ? "boss · " : "") + "level " + n, sub: ch.name, look: look(), ears: [0, 1],
    stars,
    tiles: [goalTile(d), limitTile(d)],
    chips: LV.twistText(d).split("  ·  "),
    line: stars ? "more to spare = more stars" : null,
    coins: stars ? 0 : d.reward, coinsLabel: "first clear",
    buttons: [play],
    onClose: () => { sfx("back"); closeCard(); },
  });
}
let mapJust = 0, mapThen = null;
function showMap() {
  const just = mapJust, then = mapThen;
  mapJust = 0; mapThen = null;
  mapApi = buildMap($("saga"), {
    done: levelsDone(), stars: (n) => save.levels[n] || 0, total: starsTotal(), look: look(), best: save.bestLevel,
    just, ...chestOpts(just),
    onPick: (n, open) => {
      unlockAudio();
      if (!open) { sfx("nope"); H.nope(); note("beat level " + (levelsDone() + 1) + " first", "var(--gold)"); return false; }
      sfx("click");
      levelCard(n);
      return true;
    },
    onBack: () => { unlockAudio(); sfx("back"); view("main"); },
    onStats: () => { unlockAudio(); sfx("click"); copyStats(); },
    onTap: () => { unlockAudio(); sfx("click"); H.tap(); },
    onHop: () => { if (then && curView === "levels" && $("menu").classList.contains("show")) setTimeout(then, 350); },
  });
}
function starsTotal() { let t = 0; for (const k in save.levels) t += save.levels[k]; return t; }
function levelsDone() { let n = 0; while (save.levels[n + 1]) n++; return n; }

// ------------------------------------------------------------------ chapter chests (js/chest.js)
// save.chests[c] = 1 once chapter c's chest is opened. It's ready once that chapter's boss is beaten.
let mapApi = null;
function chestState(c) {
  save.chests ||= {};
  if (save.chests[c]) return "open";
  return save.levels[(c + 1) * LV.PER] ? "ready" : "lock";
}
function chestOpts(just) {
  const o = { chest: chestState, onChestTap: chestTap, onReveal: () => { sfx("start", 1.25, 0.7); H.land(); } };
  // just beat a chapter's boss and its chest is still shut: it opens right away, then the next area shows up
  if (just && just % LV.PER === 0 && save.levels[just]) {
    const c = just / LV.PER - 1;
    if (chestState(c) === "ready") {
      o.chestNow = c;
      let fresh = c + 1 < LV.CHAPTERS.length;
      for (let i = 1; fresh && i <= LV.PER; i++) if (save.levels[(c + 1) * LV.PER + i]) fresh = false;
      if (fresh) o.reveal = c + 1;
    }
  }
  return o;
}
function chestTap(c, st, node, after) {
  unlockAudio();
  if (st === "lock") {
    sfx("nope"); H.nope();
    note("beat level " + (c + 1) * LV.PER + " to open this chest", "var(--gold)");
    node.classList.remove("shake"); void node.offsetWidth; node.classList.add("shake");
    return;
  }
  if (st === "open") { sfx("click", 0.8); H.tap(); note("chapter " + (c + 1) + " chest: already opened", "#8d8d8d"); return; }
  const ch = LV.CHAPTERS[c], rw = CHEST.reward(c);
  const palette = (look().colors && look().colors.palette) || C.COLORS;
  openChest({
    c, name: ch.name, color: ch.color, palette, coins: rw.coins, tickets: rw.tickets,
    onCollect: () => {
      save.chests ||= {};
      if (save.chests[c]) return; // can't be paid twice
      save.chests[c] = 1;
      save.coins += rw.coins;
      save.tickets = (save.tickets || 0) + rw.tickets;
      store(true); refreshChips();
    },
    onDone: () => { if (mapApi && mapApi.setChest) mapApi.setChest(c, "open"); after && after(); },
  });
}

// ------------------------------------------------------------------ playtest mode (js/playtest.js)
// hidden list of levels to test; no stars / coins / map progress / normal stats. Every try is written down for the report.
function ptAttempt(r, why) {
  if (!lvl || !lvl.test || !run || lvl.ptDone) return;
  lvl.ptDone = true;
  const d = lvl.d;
  const [h, need] = LV.progress(d, run, score);
  const a = { r, t: Math.round(run.t * 10) / 10, u: run.throws, big: run.maxL || 0 };
  if (r !== "w") a.pr = d.kind === "make" ? (run.maxL > 0 ? "best " + C.NUMS[run.maxL] : "-") : h + "/" + need;
  if (why) a.why = why;
  if (r === "w") {
    const left = d.limitKind === "time" ? Math.max(0, timeLeft()) : Math.max(0, throwsLeft());
    a.st = LV.stars(d, left);
  }
  PT.add(save, d.n, a);
  store(true);
  return a;
}
function ptLevelEnd(won, reason) {
  const d = lvl.d;
  const a = ptAttempt(won ? "w" : "f", won ? null : reason) || {};
  if (won) { lvl.won = true; sfx("win"); H.win(); } else overScare();
  store(true);
  $("daily").style.display = "none";
  $("lvHud").classList.remove("show");
  const ch = LV.CHAPTERS[d.chapter], r = PT.rec(save, d.n);
  const tries = r.a.filter((x) => x.r !== "q").length;
  const toList = () => openMenu("playtest");
  if (won) {
    const left = d.limitKind === "time" ? Math.max(0, Math.floor(timeLeft())) : Math.max(0, throwsLeft());
    // how did it feel? (this goes in the report, next to how hard it was meant to be)
    const felt = document.createElement("div");
    felt.className = "ptFelt";
    PT.FELT.forEach((t, i) => {
      const b = mkPill(t, () => { r.felt = i + 1; store(true); H.tap(); felt.querySelectorAll(".pill").forEach((x, k) => x.classList.toggle("on", k === i)); });
      b.classList.add("small");
      if (r.felt === i + 1) b.classList.add("on");
      felt.appendChild(b);
    });
    const nx = PT.next(save, d.n);
    const go = nx ? mkPill("next test", () => ptCard(nx), null, "play_pile", "play_land") : mkPill("copy report", () => ptCopy(), null, "quest_check", "quest_scroll");
    go.classList.add("go");
    openCard({
      win: true, color: ch.color, ribbon: "test passed!", sub: "level " + d.n + "  ·  " + ch.name + "  ·  try " + tries,
      starsAnim: a.st || 0,
      onStar: (i) => sfx("star", Math.pow(2, [0, 4, 7][i] / 12)),
      look: look(), ears: [2, 3],
      tiles: [goalTile(d, "ok"), { label: "to spare", big: d.limitKind === "time" ? Q.mmss(left) : String(left), foot: d.limitKind === "time" ? "time" : left === 1 ? "throw" : "throws" }],
      line: "how did it feel?",
      extra: [felt, textLine(PT.doneCount(save) + "/" + PT.LIST.length + " test levels done")],
      buttons: [go, [mkPill("retry", () => ptStart(d.n)), mkPill("list", toList)]],
      onClose: () => { sfx("back"); toList(); },
    });
  } else {
    const [h, need] = LV.progress(d, run, score);
    const side = d.kind === "make" ? "best " + C.NUMS[Math.max(0, run.maxL)] : h.toLocaleString("en-US") + "/" + need.toLocaleString("en-US");
    const retry = mkPill("retry", () => ptStart(d.n), null, "play_pile", "play_land");
    retry.classList.add("go");
    const skip = mkPill(r.skip ? "skipped" : "skip it", () => {
      r.skip = true; store(true);
      const nx = PT.next(save, d.n);
      if (nx) ptCard(nx); else toList();
    });
    openCard({
      fail: true, color: ch.color, ribbonColor: "#ff4d5e", ribbon: reason, sub: "test  ·  level " + d.n + "  ·  try " + tries,
      look: look(), ears: [0, 0],
      tiles: [goalTile(d, "x", side)],
      extra: [textLine(tries >= 3 ? "too hard? skip it, that goes in the report too" : "no extras in test mode: just retry")],
      buttons: [retry, [skip, mkPill("list", toList)]],
      onClose: () => { sfx("back"); toList(); },
    });
  }
}
function ptStart(n) { startGame("level", n, { test: true }); }
// the "test · level N" card before playing one
function ptCard(n) {
  const d = LV.get(n), ch = LV.CHAPTERS[d.chapter], r = PT.data(save).lv[n];
  const play = mkPill("play", () => ptStart(n), null, "play_pile", "play_land");
  play.classList.add("go");
  const tries = r ? r.a.length : 0;
  openCard({
    color: ch.color, ribbon: "test · level " + n, sub: ch.name, look: look(), ears: [0, 1], noStars: true,
    tiles: [goalTile(d), limitTile(d)],
    chips: LV.twistText(d).split("  ·  "),
    line: tries ? "tried " + tries + (tries === 1 ? " time" : " times") + (PT.won(r) ? "  ·  beaten" : "") : "play it like normal. every try counts for the report",
    buttons: [play],
    onClose: () => { sfx("back"); closeCard(); if (curView === "playtest") view("playtest"); },
  });
}
function ptView(add) {
  const D = PT.data(save), done = PT.doneCount(save), all = done === PT.LIST.length;
  add(head("playtest", "#c56cff"));
  add(textLine("levels picked to check how hard they really are. no stars or coins here and your map stays the same. beat them all, then copy the report for claude"));
  const sc = document.createElement("div");
  sc.className = "scroll ptList";
  PT.LIST.forEach((x, i) => {
    const d = LV.get(x.n), r = D.lv[x.n];
    const st = PT.won(r) ? "won" : r && r.skip ? "skip" : r && r.a.length ? "tried" : "new";
    const p = mkPill("level " + x.n, () => ptCard(x.n), null);
    p.classList.add("ptRow", st);
    p.style.setProperty("--c", LV.CHAPTERS[d.chapter].color);
    const sub = document.createElement("small");
    sub.className = "sub";
    sub.textContent = LV.CHAPTERS[d.chapter].name + "  ·  " + LV.goalText(d);
    p.querySelector("span").appendChild(sub);
    const num = document.createElement("i"); num.className = "ptNum"; num.textContent = i + 1; p.prepend(num);
    const tag = document.createElement("em"); tag.className = "ptTag";
    tag.textContent = st === "won" ? "done" : st === "skip" ? "skipped" : st === "tried" ? r.a.length + (r.a.length === 1 ? " try" : " tries") : "";
    if (tag.textContent) p.appendChild(tag);
    sc.appendChild(p);
  });
  add(sc);
  const cp = mkPill(all ? "copy report" : "copy report  ·  " + done + "/" + PT.LIST.length, () => ptCopy(), null, all ? "quest_check" : null, all ? "quest_scroll" : null);
  cp.classList.add(all ? "ptCopy" : "ptCopyDim");
  add(cp);
  add(mkPill("back", () => view("main")));
  // jump the list to the first level still to do
  const first = PT.LIST.findIndex((x) => !PT.isDone(D.lv[x.n]));
  if (first > 2) requestAnimationFrame(() => { const el = sc.children[first]; if (el) sc.scrollTop = el.offsetTop - sc.offsetTop - 8; });
}
async function ptCopy() {
  const txt = PT.report(save);
  let ok = false;
  try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) { /* older browsers: the old way */ }
  const ta = document.createElement("textarea");
  ta.className = "statsBox notranslate"; ta.readOnly = true; ta.value = txt;
  if (!ok) {
    document.body.appendChild(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
  }
  H.tap();
  openCard({
    color: "#c56cff", ribbon: ok ? "report copied!" : "copy this", noStars: true, look: look(), ears: [3, 4], cls: "statsCard",
    line: ok ? "now paste it in the chat with claude" : "hold the text, select all, copy",
    extra: [ta],
    buttons: [mkPill("done", () => { closeCard(); if (curView === "playtest") view("playtest"); })],
    onClose: () => { sfx("back"); closeCard(); },
  });
  if (ok) sfx("buy");
}

// ------------------------------------------------------------------ menu
function mkPill(text, fn, color, iconL, iconR) {
  const b = document.createElement(fn ? "button" : "div");
  b.className = "pill" + (fn ? " btn" : "");
  b.innerHTML = (iconL ? `<img class="l" src="img/${iconL}.webp" alt="">` : "") + `<span></span>` + (iconR ? `<img class="r" src="img/${iconR}.webp" alt="">` : "");
  b.querySelector("span").textContent = text;
  if (color) b.style.color = color;
  if (fn) b.addEventListener("click", (e) => { e.stopPropagation(); unlockAudio(); sfx(text === "back" || text === "map" ? "back" : "click"); fn(b); });
  return b;
}
function gap() { const g = document.createElement("div"); g.className = "gap"; return g; }
function textLine(t) { const d = document.createElement("div"); d.className = "text"; d.textContent = t; return d; }
function head(t, color) { const d = document.createElement("div"); d.className = "head"; d.textContent = t; if (color) d.style.color = color; return d; }

// the big "levels" entry on the home screen. hook for long-press stuff (tester mode etc), called every time view("main") builds it
function onLevelsPill(el) {
  // hold it 3 seconds = the hidden playtest list (js/playtest.js)
  PT.armHold(el, 3000, () => { unlockAudio(); sfx("buy"); view("playtest"); });
}

let curView = "main";
function showMenu(on) {
  $("menu").classList.toggle("show", on);
  if (on) { $("daily").style.display = "none"; $("lvHud").classList.remove("show"); }
}
function openMenu(v) {
  if (state === "play") state = "menu";
  ui.dragging = false; ui.sel = null; activePointer = null;
  if (world) world.lockSel = null;
  T.hide();
  closeCard();
  showMenu(true);
  view(v);
}
function resume() {
  showMenu(false);
  state = "play";
  last = performance.now();
  updateDailyHud();
  if (tut) tutGo(tut.step);
}

function view(v, keepScroll) {
  const list = $("list");
  const prevScroll = list.querySelector(".scroll")?.scrollTop || 0;
  const changed = v !== curView;
  if (changed && $("menu").classList.contains("show")) ghostOut(list);
  curView = v;
  list.innerHTML = "";
  const add = (...els) => els.forEach((e) => e && list.appendChild(e));
  $("logo").querySelector("small").textContent = C.VERSION;
  $("logo").style.display = v === "main" ? "" : "none";
  $("menu").classList.toggle("mapmode", v === "levels");
  refreshChips();

  if (v === "main") {
    // home: big "play level N" pill, endless + daily cup side by side, then round icon buttons
    buildLogo($("logo"), look(), C.VERSION);
    if (gameActive) add(mkPill(mode === "level" && lvl ? "resume level " + lvl.d.n : "resume", resume, "var(--green)"));
    const nextN = Math.min(LV.COUNT, levelsDone() + 1), allDone = levelsDone() >= LV.COUNT;
    const lp = mkPill(allDone ? "levels" : "play level " + nextN, () => {
      view("levels");
      if (!allDone) setTimeout(() => { if (curView === "levels" && !cardOpen()) levelCard(nextN); }, 380);
    }, null, "mode_drop", "rec_medal");
    lp.classList.add("playBig");
    const st = document.createElement("small");
    st.className = "sub";
    st.textContent = allDone ? "all " + LV.COUNT + " done  ·  " + starsTotal() + " ★" : LV.CHAPTERS[LV.get(nextN).chapter].name + "  ·  " + starsTotal() + " ★";
    lp.querySelector("span").appendChild(st);
    const gl = document.createElement("i"); gl.className = "glint"; lp.prepend(gl);
    lp.id = "levelsPill";
    onLevelsPill(lp);
    add(lp);
    // long translations (romanian) shrink to stay on one line
    { const len = tr(allDone ? "levels" : "play level " + nextN).length; if (len > 13) lp.style.fontSize = Math.max(19, 27 - (len - 13) * 1.6) + "px"; }
    const modes = document.createElement("div");
    modes.className = "row2 modes";
    const ep = mkPill("endless", () => view("mode"), "var(--green)", "mode_pile");
    const es = document.createElement("small"); es.className = "sub";
    es.textContent = gameActive && mode !== "level" ? "new game" : "best " + Math.max(save.best.blobs, save.best.empty).toLocaleString("en-US");
    ep.querySelector("span").appendChild(es);
    const playedToday = save.daily.day === D.today() && save.daily.played;
    const dp = mkPill("daily cup", () => view("daily"), "var(--pink)", "daily_sun");
    const ds = document.createElement("small"); ds.className = "sub";
    ds.textContent = playedToday ? "done" : "1 try today";
    dp.querySelector("span").appendChild(ds);
    if (!playedToday) { const d = document.createElement("span"); d.className = "dot new"; dp.appendChild(d); }
    modes.append(ep, dp);
    add(modes);
    // daily spin: a red dot when today's spin is waiting; pops up by itself once a day (after the tutorial)
    const si = spinInfo();
    const nq = questsReady();
    const icons = document.createElement("div");
    icons.className = "icoRow";
    const go = (fn) => () => { unlockAudio(); sfx("click"); fn(); };
    const spb = iconBtn("spin", "coin_chest", "var(--gold)", go(() => spinCard()), si.done ? null : true);
    spb.classList.add("spinIco");
    icons.append(
      iconBtn("shop", "shop_bag", "var(--gold)", go(() => view("shop"))),
      spb,
      iconBtn("quests", "quest_scroll", "var(--orange)", go(() => view("quests")), nq > 0 ? nq : null),
      iconBtn("records", "board_trophy", "var(--blue)", go(() => view("records"))),
      iconBtn("settings", "gear", "#a9a9b4", go(() => view("settings"))),
    );
    add(icons);
    if (!si.done && save.tut && !gameActive && spinAutoDay !== si.today) {
      spinAutoDay = si.today;
      setTimeout(() => { if (curView === "main" && $("menu").classList.contains("show") && !cardOpen() && !spinInfo().done) spinCard(); }, 650);
    }
  } else if (v === "levels") {
    showMap();
  } else if (v === "playtest") {
    ptView(add);
  } else if (v === "mode") {
    add(mkPill("start with blobs", () => startGame("blobs"), "var(--text)", "mode_pile"));
    add(mkPill("start empty", () => startGame("empty"), "var(--text)", "mode_cup"));
    add(textLine("best with blobs " + save.best.blobs.toLocaleString("en-US") + "  ·  best empty " + save.best.empty.toLocaleString("en-US")));
    add(gap());
    add(mkPill("back", () => view("main")));
  } else if (v === "daily") {
    const day = D.today();
    const info = D.info(day);
    const played = save.daily.day === day && save.daily.played;
    add(head("daily cup #" + info.n, "var(--pink)"));
    add(mkPill(info.name, null, "#e6e6ea", info.kind === "pattern" ? "mode_pile" : "fx_sparkle"));
    add(textLine(info.desc));
    add(textLine("same cup for everyone today  ·  ONE try  ·  no continues"));
    add(gap());
    if (played) {
      add(mkPill("today: " + (save.daily.score || 0).toLocaleString("en-US"), null, "var(--gold)"));
      add(textLine("new cup in " + Q.left(Q.period("d")[1])));
    } else add(mkPill("play today's cup", () => startGame("daily"), "var(--green)", "daily_sun"));
    add(gap());
    add(mkPill("back", () => view("main")));
  } else if (v === "shop") {
    add(mkPill("blob colours", () => view("shop_colors"), "#e6e6ea", "play_pile"));
    add(mkPill("skins", () => view("shop_skin"), "#e6e6ea", "mode_one"));
    add(mkPill("cup themes", () => view("shop_cup"), "#e6e6ea", "mode_cup"));
    add(mkPill("merge effects", () => view("shop_fx"), "#e6e6ea", "fx_sparkle"));
    add(mkPill("throw trails", () => view("shop_trail"), "#e6e6ea", "mode_drop"));
    add(textLine("coins come from points (1 coin per 100), quests + the daily spin. no real money anywhere"));
    add(gap());
    add(mkPill("back", () => view("main")));
  } else if (v.startsWith("shop_")) {
    const kind = v.slice(5);
    add(head(S.KIND_NAMES[kind], "var(--gold)"));
    const sc = document.createElement("div");
    sc.className = "scroll";
    for (const it of S.order(kind)) sc.appendChild(shopRow(it));
    add(sc);
    add(mkPill("back", () => view("shop")));
    if (!changed || keepScroll) sc.scrollTop = prevScroll;
  } else if (v === "quests") {
    add(head("quests", "var(--orange)"));
    const sc = document.createElement("div");
    sc.className = "scroll";
    for (const p of Q.PERIODS) questSection(sc, p);
    add(sc);
    add(mkPill("back", () => view("main")));
    if (!changed || keepScroll) sc.scrollTop = prevScroll;
  } else if (v === "records") {
    add(head("records", "var(--blue)"));
    const sc = document.createElement("div");
    sc.className = "scroll";
    const stat = (k, val) => { const d = document.createElement("div"); d.className = "stat"; d.innerHTML = `<span></span><b></b>`; d.children[0].textContent = k; d.children[1].textContent = val; sc.appendChild(d); };
    stat("best · with blobs", save.best.blobs.toLocaleString("en-US"));
    stat("best · start empty", save.best.empty.toLocaleString("en-US"));
    if (save.daily.day === D.today()) stat("today's daily cup", (save.daily.score || 0).toLocaleString("en-US"));
    stat("levels", levelsDone() + "/" + LV.COUNT + "  ·  " + starsTotal() + " ★");
    stat("biggest blob", save.bestLevel > 0 ? C.NUMS[save.bestLevel].toLocaleString("en-US") : "-");
    stat("games", save.totals.games.toLocaleString("en-US"));
    stat("merges", save.totals.merges.toLocaleString("en-US"));
    stat("top row merges", save.totals.top.toLocaleString("en-US"));
    stat("time played", Math.floor(save.totals.time / 3600) + "h " + Math.floor((save.totals.time % 3600) / 60) + "m");
    for (let l = 6; l <= 13; l++) if (save.fastest[l]) stat("fastest " + C.NUMS[l], Q.mmss(save.fastest[l]));
    add(sc);
    add(mkPill("back", () => view("main")));
  } else if (v === "settings") {
    const s = save.set;
    const OPTS = { vol: [100, 75, 50, 25, 0], perf: ["auto", "on", "off"], fx: [true, false], shake: [true, false], fps: [false, true], vib: [true, false] };
    const change = (k) => {
      const o = OPTS[k];
      const i = o.indexOf(s[k]);
      s[k] = o[(i + 1) % o.length];
      if (k === "perf") autoLite = false;
      applySettings();
      store();
      view("settings");
    };
    const onOff = (b) => b ? "on" : "off";
    const row = (label, val, k, col) => {
      const p = mkPill(label + "  ·  " + val, () => change(k), col);
      return p;
    };
    add(head("settings", "#9a9a9a"));
    add(mkPill("how to play", () => view("howto"), "var(--text)", "hand_tap"));
    const vol = Number(s.vol);
    add(row("sound", vol === 0 ? "off" : vol + "%", "vol", vol === 0 ? "var(--grey)" : "var(--green)"));
    const on = s.perf === "on" || (s.perf === "auto" && autoLite);
    add(row("performance mode", s.perf === "auto" ? (autoLite ? "auto · on" : "auto") : s.perf, "perf", on ? "var(--green)" : s.perf === "auto" ? "var(--gold)" : "var(--grey)"));
    add(row("merge effects", onOff(s.fx !== false), "fx", s.fx !== false ? "var(--green)" : "var(--grey)"));
    add(row("cup shake", onOff(s.shake !== false), "shake", s.shake !== false ? "var(--green)" : "var(--grey)"));
    add(row("vibration", onOff(s.vib !== false), "vib", s.vib !== false ? "var(--green)" : "var(--grey)"));
    add(row("show fps", onOff(s.fps), "fps", s.fps ? "var(--green)" : "var(--grey)"));
    add(mkPill("language  ·  " + (LANG === "ro" ? "română" : "english"), () => { setLang(LANG === "ro" ? "en" : "ro"); view("settings"); }, "var(--blue)"));
    add(textLine("performance mode = smoother on slow phones. auto = turns on by itself if the game lags"));
    add(textLine("your progress is saved in this browser on this device"));
    add(textLine("sounds from freesound, CC BY 4.0: \"soft-blip-E Major\" by newagesoup (merge), \"Success Jingle\" by JustInvoke (stars), \"Slow Spell (Less Powerful)\" by SilverIllusionist (game over). all edited (trimmed, faded, pitched). other sounds CC0, list in sfx/CREDITS.txt"));
    add(gap());
    add(mkPill("back", () => view("main")));
  } else if (v === "howto") {
    add(head("how to play", "#e6e6ea"));
    const tp = mkPill("play the tutorial", () => startGame("level", 1, { tut: true }), "var(--green)", "hand_tap", "play_land");
    add(tp);
    [
      "drag anywhere to aim the blob in the top row, let go to throw it",
      "tap a blob in the row to pick that one (scroll wheel on pc)",
      "drag back to where you started = cancel",
      "two blobs with the same number merge into the next one",
      "you can throw UP at the row to merge with a blob up there",
      "game over when the pile pushes BOTH side bumpers in",
      "1 coin per 100 points, spend them in the shop or on continues",
      "levels: hit the goal before you run out of throws or time. more to spare = more stars",
      "spin the daily wheel every day in a row for a bigger streak bonus. day 7 = golden wheel",
    ].forEach((t) => add(mkPill(t, null, "#bdbdbd")));
    list.querySelectorAll(".pill").forEach((p) => { if (p !== tp) p.classList.add("small"); });
    add(gap());
    add(mkPill("back", () => view("settings")));
  }
  if (changed) { list.classList.remove("pop"); void list.offsetWidth; list.classList.add("pop"); stagger(list); }
}

// ------------------------------------------------------------------ daily spin (wheel in spin.js)
// one spin per local day. spinning on days in a row = streak: each day pays its streak bonus (the old streak coins),
// every 7th day is the golden wheel. the result is saved the moment you tap spin (a refresh can't re-roll it).
let spinAutoDay = -1, spinForce = null; // spinForce: test hook (?debug) to land on a set slice
function spinInfo() {
  const today = D.today(), st = save.streak;
  const done = !!save.spin && save.spin.day === today;
  const day = done || st.last === today ? Math.max(1, st.day) : st.last === today - 1 ? st.day + 1 : 1;
  const broke = !done && st.last !== today && st.day > 1 && st.last < today - 1;
  return { today, done, day, golden: day % 7 === 0, bonus: S.STREAK[(day - 1) % S.STREAK.length], broke };
}
function spinItems(golden) {
  const cap = golden ? SP.ITEM_CAP.gold : SP.ITEM_CAP.normal;
  return S.ITEMS.filter((it) => it.coins && it.coins <= cap && !S.has(it, save));
}
const CROWN_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill="currentColor" stroke="#000" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
function streakRow(si) {
  const row = document.createElement("div");
  row.className = "streak";
  const base = Math.floor((si.day - 1) / 7) * 7;
  for (let k = 1; k <= 7; k++) {
    const n = base + k;
    const d = document.createElement("div");
    const got = n < si.day || (n === si.day && si.done);
    d.className = "sd" + (got ? " got" : n === si.day ? " now" : "") + (k === 7 ? " g" : "");
    d.innerHTML = `<i></i><small></small>`;
    if (k === 7) d.querySelector("i").innerHTML = CROWN_SVG; else d.querySelector("i").textContent = n;
    d.querySelector("small").textContent = "+" + S.STREAK[(n - 1) % S.STREAK.length];
    d.style.animationDelay = 80 + k * 50 + "ms";
    row.appendChild(d);
  }
  return row;
}
const KIND_ONE = { colors: "blob colours", skin: "skin", cup: "cup theme", fx: "merge effect", trail: "throw trail" };
function spinCard() {
  if (cardOpen()) closeCard();
  const si = spinInfo();
  const pool = spinItems(si.golden);
  const slices = SP.slices(si.golden, pool.length > 0);
  const size = Math.max(190, Math.min(290, innerWidth - 92, innerHeight - 372));
  const wheel = makeWheel(slices, { golden: si.golden, palette: look().colors.palette, size });
  const wbox = document.createElement("div");
  wbox.className = "wheelBox";
  wbox.appendChild(wheel.el);
  const line = textLine(si.done ? "you already spun today. come back tomorrow!" : si.broke ? "streak lost, back to day 1. spin every day to keep it going!"
    : si.golden ? "day 7: golden wheel, bigger prizes!" : "spin every day in a row: bigger streak bonus, day 7 = golden wheel");
  line.className = "cline spinLine";
  const res = document.createElement("div");
  res.className = "crows spinRes";
  wbox.appendChild(res);
  let phase = si.done ? "done" : "ready";
  let payout = 0, fromEl = null, item = null;
  const btn = mkPill(si.done ? "next spin in " + Q.left(Q.period("d")[1]) : "spin!", () => {
    if (phase === "ready") go();
    else if (phase === "landed") collect();
    else if (phase === "done") { sfx("nope"); H.nope(); }
  }, null, si.done ? null : "fx_sparkle");
  if (!si.done) btn.classList.add("go"); else btn.classList.add("wait");
  const card = openCard({
    cls: "spinCard" + (si.golden ? " golden" : ""), color: si.golden ? "#ffcf40" : "#ff9ad5", ribbon: si.golden ? "golden spin!" : "daily spin",
    sub: "day " + si.day + " streak", look: look(), ears: si.golden ? [6, 7] : [1, 3], noStars: true,
    extra: [streakRow(si), wbox, line], buttons: [btn],
    onClose: () => {
      if (phase === "spinning") return;
      if (phase === "landed") { collect(); return; }
      sfx("back"); closeCard();
    },
  });
  void card;
  function go() {
    phase = "spinning";
    unlockAudio();
    btn.classList.add("busy");
    btn.querySelector("span").textContent = "good luck!";
    btn.querySelector("img.l")?.remove();
    const i = spinForce != null ? spinForce : SP.roll(slices);
    spinForce = null;
    const prize = slices[i];
    // save right away
    const st = save.streak;
    if (st.last !== si.today) { st.day = st.last === si.today - 1 ? st.day + 1 : 1; st.last = si.today; }
    save.spin = { day: si.today };
    if (prize.kind === "coins") payout += prize.n;
    else if (prize.kind === "cont") save.tickets = (save.tickets || 0) + prize.n;
    else if (prize.kind === "item") { item = pool[Math.floor(Math.random() * pool.length)]; save.owned[item.id] = true; }
    payout += si.bonus;
    save.coins += payout;
    coinHold += payout; // the coin counter waits until the coins fly in
    store(true);
    sfx("hold", 0.9); H.grab();
    line.classList.add("hide");
    wheel.spinTo(i, (sp) => { sfx("hover", 1.05 + 0.45 * sp + Math.random() * 0.05, 0.5 + 0.4 * sp); H.tap(); }, () => land(i, prize));
  }
  function land(i, prize) {
    phase = "landed";
    wheel.showWin(i);
    const big = prize.jackpot || prize.kind === "item" || si.golden;
    if (big) sfx("win"); else sfx("star", 1.19);
    H.win();
    const wr = wheel.el.getBoundingClientRect();
    confetti(wr.left + wr.width / 2, wr.top + wr.height * 0.35, big ? 44 : 24, big ? 460 : 360);
    const row = (icon, text, side, cls, sub) => {
      const r = document.createElement("div");
      r.className = "crow pop" + (cls ? " " + cls : "");
      if (icon instanceof HTMLElement) r.appendChild(icon); else { const im = document.createElement("img"); im.src = "img/" + icon + ".webp"; im.alt = ""; r.appendChild(im); }
      const sp = document.createElement("span"); sp.textContent = text; r.appendChild(sp);
      if (sub) { const em = document.createElement("em"); em.textContent = sub; sp.appendChild(em); }
      if (side) { const sm = document.createElement("small"); sm.textContent = side; r.appendChild(sm); }
      res.appendChild(r);
      return r;
    };
    if (prize.kind === "coins") fromEl = row(SP.icon(prize), "+" + prize.n + " coins", prize.jackpot ? "jackpot!" : null, prize.jackpot ? "jack" : "").querySelector("img");
    else if (prize.kind === "cont") row("p_cont_small", "free continue ×" + prize.n, null, "jack", "use it after game over or when you're out of throws");
    else if (item) {
      const pv = document.createElement("canvas");
      pv.width = 184; pv.height = 108; pv.className = "ipv";
      drawItemPreview(pv, item);
      row(pv, "got " + item.name + "!", KIND_ONE[item.kind], "jack");
    }
    const br = row("p_flame", "day " + si.day + " streak bonus", "+" + si.bonus + " coins");
    br.style.animationDelay = ".18s";
    if (!fromEl) fromEl = br.querySelector("img");
    btn.classList.remove("busy");
    btn.querySelector("span").textContent = "collect!";
    if (item) {
      const use = mkPill("use it", () => { save.equip[item.kind] = item.id; store(); applyLook(); collect(); }, "var(--gold)");
      btn.parentElement.appendChild(use);
    }
  }
  function collect() {
    if (phase !== "landed") return;
    phase = "done";
    coinFly(fromEl, payout, Math.min(16, 6 + Math.round(payout / 50)), true);
    sfx("coin"); H.buy();
    closeCard();
    if (curView === "main" && $("menu").classList.contains("show")) view("main");
    refreshChips();
  }
}

// ---- shop rows
let armed = null;
function priceOf(it) { return it.coins || 0; }
const LOCK_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 11V8.2a4 4 0 0 1 8 0V11" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><rect x="4.6" y="10.4" width="14.8" height="10.6" rx="3.2" fill="currentColor"/></svg>`;
const CHECK_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function shopRow(it) {
  const row = document.createElement("div");
  row.className = "item";
  const owned = S.has(it, save);
  const on = save.equip[it.kind] === it.id;
  // preview, with a padlock badge on everything you don't own yet
  const pw = document.createElement("div");
  pw.className = "pvw";
  const pv = document.createElement("canvas");
  pv.width = 184; pv.height = 108;
  pw.appendChild(pv);
  if (!owned) { const lk = document.createElement("i"); lk.className = "lk"; lk.innerHTML = LOCK_SVG; pw.appendChild(lk); }
  row.appendChild(pw);
  drawItemPreview(pv, it);
  const nm = document.createElement("div");
  nm.className = "name";
  nm.textContent = it.name;
  row.appendChild(nm);
  // right side: on / use / price / how to unlock
  const pr = document.createElement("div");
  pr.className = "price";
  if (on) { pr.innerHTML = CHECK_SVG + "<span>equipped</span>"; pr.classList.add("on"); row.classList.add("equipped"); }
  else if (owned) { pr.innerHTML = "<span>use</span>"; pr.classList.add("use"); }
  else if (it.unlock != null) {
    pr.innerHTML = LOCK_SVG + "<span></span>";
    pr.querySelector("span").textContent = "make a " + C.NUMS[it.unlock].toLocaleString("en-US");
    pr.classList.add("unlock");
    row.classList.add("locked");
  } else {
    const p = priceOf(it);
    const can = save.coins >= p;
    pr.innerHTML = `<img src="img/p_coins1.webp" alt=""><span>${armed === it.id ? "tap again" : p.toLocaleString("en-US")}</span>`;
    pr.classList.add(can ? "buy" : "cant");
    row.classList.add("forsale");
    if (armed === it.id) row.classList.add("armed");
  }
  row.appendChild(pr);
  row.addEventListener("click", () => {
    unlockAudio();
    if (on) return;
    if (owned) {
      save.equip[it.kind] = it.id;
      store(); applyLook(); sfx("click");
      view(curView, true);
      return;
    }
    if (it.unlock != null) { sfx("nope"); H.nope(); note("make a " + C.NUMS[it.unlock] + " to unlock this", "var(--gold)"); return; }
    const p = priceOf(it);
    if (save.coins < p) { sfx("nope"); H.nope(); note("not enough coins  ·  " + p.toLocaleString("en-US") + " needed", "#ff4d5e"); coinChipShake(); return; }
    if (armed !== it.id) { armed = it.id; sfx("click"); view(curView, true); setTimeout(() => { if (armed === it.id) { armed = null; if (curView.startsWith("shop_")) view(curView, true); } }, 3000); return; }
    armed = null;
    save.coins -= p;
    save.owned[it.id] = true;
    save.equip[it.kind] = it.id;
    store(true); applyLook(); sfx("buy"); H.buy();
    const r = row.getBoundingClientRect();
    confetti(r.left + r.width / 2, r.top + r.height / 2, 18);
    note("got " + it.name + "!", "var(--gold)");
    view(curView, true);
  });
  return row;
}
function drawItemPreview(pv, it) {
  const g = pv.getContext("2d");
  const L = look();
  if (it.kind === "colors") {
    g.fillStyle = "#0e0e0e"; g.fillRect(0, 0, pv.width, pv.height);
    const lv = [0, 2, 4, 6, 8];
    lv.forEach((l, i) => {
      const x = 22 + i * 35, y = 54 + (i % 2 ? -10 : 10);
      g.beginPath(); g.arc(x, y, 15, 0, Math.PI * 2);
      g.fillStyle = it.palette[l]; g.fill();
      g.lineWidth = 3; g.strokeStyle = "#000"; g.stroke();
    });
  } else if (it.kind === "skin") {
    // two blobs in different colours (each skin gets its own pair, so the list doesn't look samey);
    // see-through skins get stripes behind them so you can tell they're see-through
    const i = S.order("skin").indexOf(it);
    const PAIRS = [[3, 1], [2, 0], [5, 3], [4, 1], [6, 2], [1, 5], [7, 3], [2, 6], [5, 0], [4, 7], [6, 1], [3, 5], [8, 4], [2, 7], [1, 6], [7, 5]];
    const [big, small] = PAIRS[Math.max(0, i) % PAIRS.length];
    const W = pv.width, Hh = pv.height;
    g.fillStyle = "#0e0e0e"; g.fillRect(0, 0, W, Hh);
    const hero = L.colors.palette[big];
    const gl = g.createRadialGradient(W * 0.42, Hh * 0.55, 4, W * 0.42, Hh * 0.55, W * 0.55);
    gl.addColorStop(0, hero + "38"); gl.addColorStop(1, hero + "00");
    g.fillStyle = gl; g.fillRect(0, 0, W, Hh);
    if (it.see) {
      g.save(); g.strokeStyle = "rgba(255,255,255,0.09)"; g.lineWidth = 7;
      for (let x = -Hh; x < W + Hh; x += 20) { g.beginPath(); g.moveTo(x, Hh); g.lineTo(x + Hh, 0); g.stroke(); }
      g.restore();
    }
    const one = (lv, w, h, rot) => { const c = document.createElement("canvas"); c.width = w; c.height = h; drawPreview(c, { colors: L.colors, skin: it }, lv, 1.2, rot); return c; };
    g.drawImage(one(big, 120, 96, -8), W * 0.06, Hh * 0.1, 120, 96);
    g.drawImage(one(small, 72, 60, 10), W * 0.58, Hh * 0.04, 72, 60);
  } else if (it.kind === "cup") {
    g.fillStyle = it.page; g.fillRect(0, 0, pv.width, pv.height);
    const rr = (x, y, w, h, r, col) => { g.beginPath(); g.roundRect(x, y, w, h, [6, 6, r, r]); g.fillStyle = col; g.fill(); };
    rr(46, 8, 92, 92, 26, it.plate);
    rr(55, 14, 74, 74, 20, it.rim);
    rr(58, 17, 68, 68, 18, it.inside);
    g.fillStyle = it.track || it.rim; g.beginPath(); g.roundRect(60, 24, 64, 9, 4.5); g.fill();
    [[78, 70, 9, 0], [96, 72, 7, 1], [88, 58, 6, 2]].forEach(([x, y, r, l]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = L.colors.palette[l]; g.fill(); });
  } else if (it.kind === "trail") {
    trailPreview(pv, L, it.trail, Renderer, drawPreview);
  } else if (it.kind === "fx") {
    // a little looping preview of the effect
    const rr = new Renderer(pv);
    rr.palette = L.colors.palette;
    rr.fxStyle = it.fx;
    let t = 0.7, lastT = performance.now(), lv = 3;
    const loop = (now) => {
      if (!pv.isConnected) return;
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      t += dt;
      if (t > 0.9) { t = 0; lv = 4 + Math.floor(Math.random() * 6); rr.burst(CW / 2, CH / 2, lv, null); }
      const k = pv.height / 95;
      rr.g.setTransform(1, 0, 0, 1, 0, 0);
      rr.g.fillStyle = "#0e0e0e"; rr.g.fillRect(0, 0, pv.width, pv.height);
      rr.g.setTransform(k, 0, 0, k, pv.width / 2 - CW / 2 * k, pv.height / 2 - CH / 2 * k);
      rr.stepFx(dt);
      rr.drawWaves();
      rr.drawFx();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

// ---- quest rows
function questSection(sc, p) {
  const s = qState(p);
  const qs = Q.pick(p, s.id);
  const left = Q.period(p)[1];
  const h = document.createElement("div");
  h.className = "qsec";
  h.innerHTML = `<div></div><span></span>`;
  h.children[0].textContent = Q.NAMES[p] + " quests";
  h.children[0].style.color = p === "d" ? "var(--green)" : p === "w" ? "var(--blue)" : "#c56cff";
  h.children[1].textContent = "new in " + Q.left(left);
  sc.appendChild(h);
  let claimed = 0;
  qs.forEach((q, i) => {
    const need = Q.need(q), have = s.prog[i] || 0;
    const done = have >= need, got = !!s.got[i];
    if (got) claimed++;
    const r = document.createElement("div");
    r.className = "qrow";
    r.innerHTML = `<div class="qt"></div><div class="bar"><i></i><b></b></div><div class="rw"><img src="img/p_coins1.webp" alt=""><span></span></div>`;
    r.querySelector(".qt").textContent = Q.text(q);
    r.querySelector(".rw span").textContent = "+" + q.reward;
    const bar = r.querySelector(".bar");
    bar.querySelector("i").style.width = Math.min(100, have / need * 100) + "%";
    if (got) { bar.classList.add("done"); bar.querySelector("b").textContent = "claimed"; }
    else if (done) {
      bar.classList.add("ready");
      bar.querySelector("b").textContent = "claim!";
      bar.addEventListener("click", () => {
        if (s.got[i]) return;
        s.got[i] = true;
        save.coins += q.reward;
        coinFly(r.querySelector(".rw img"), q.reward, Math.min(14, 6 + Math.round(q.reward / 60)));
        store(true); sfx("coin"); H.buy();
        const rc = bar.getBoundingClientRect();
        confetti(rc.left + rc.width / 2, rc.top, 10, 260);
        view("quests", true);
      });
    } else bar.querySelector("b").textContent = Q.prog(q.kind, have, need) || "not yet";
    sc.appendChild(r);
  });
  // bonus for claiming them all
  const b = document.createElement("div");
  b.className = "qrow";
  b.innerHTML = `<div class="qt"></div><div class="bar"><i></i><b></b></div><div class="rw"><img src="img/p_coins1.webp" alt=""><span></span></div>`;
  b.querySelector(".qt").textContent = "finish all " + Q.NAMES[p] + " quests";
  b.querySelector(".qt").style.color = "var(--gold)";
  b.querySelector(".rw span").textContent = "+" + Q.BONUS[p];
  const bar = b.querySelector(".bar");
  bar.querySelector("i").style.width = (claimed / qs.length * 100) + "%";
  if (s.bonus) { bar.classList.add("done"); bar.querySelector("b").textContent = "claimed"; }
  else if (claimed === qs.length) {
    bar.classList.add("ready");
    bar.querySelector("b").textContent = "claim!";
    bar.addEventListener("click", () => {
      if (s.bonus) return;
      s.bonus = true;
      save.coins += Q.BONUS[p];
      coinFly(b.querySelector(".rw img"), Q.BONUS[p], 20);
      store(true); sfx("coin"); sfx("coin", 1.26, 0.7, 0.16); H.buy();
      const rc = bar.getBoundingClientRect();
      confetti(rc.left + rc.width / 2, rc.top, 24, 360);
      view("quests", true);
    });
  } else bar.querySelector("b").textContent = claimed + "/" + qs.length;
  sc.appendChild(b);
}

// ------------------------------------------------------------------ boosters (js/boosters.js)
initBoosters({
  get world() { return world; }, get save() { return save; }, R, H, sfx, note, tr, store, refreshChips, unlock: unlockAudio,
  coinShake: () => coinChipShake(),
  canShow: () => state === "play" && mode === "level" && !!lvl && !lvl.test && lvl.d.n >= BOOST_FROM && winWait == null && !R.introOn && !hudHold,
  canUse: () => state === "play" && mode === "level" && !!lvl && winWait == null && !R.introOn && !hudHold && !ui.dragging && !(tut && tut.freeze),
  onUsed: (id) => { const ls = lvStat(lvl.d.n); ls.bo = (ls.bo || 0) + 1; (ls.bk ||= {})[id] = (ls.bk[id] || 0) + 1; },
  jolt: (a) => { joltA = Math.max(joltA, a); joltT = 0; },
  shake: () => { if (save.set.shake === false) return; R.lean.vx += 230 * (Math.random() < 0.5 ? -1 : 1); R.lean.vy -= 90; R.lean.vr += 0.9 * (Math.random() < 0.5 ? -1 : 1); },
});

// ------------------------------------------------------------------ boot
function boot() {
  applyLook();
  applySettings();
  refreshChips();
  openMenu("main");
  if (!save.tut && save.totals.games === 0) note("welcome to wobblo! tap levels to start", "var(--green)");
  requestAnimationFrame((t) => { last = t; frame(t); });
}
document.fonts?.ready?.then(() => R.views.clear());
boot();
// test hook (only with ?debug in the address)
if (location.search.includes("debug")) {
  window.__w = { get world() { return world; }, save, kill() { if (world) world.over = true; }, coins(n) { save.coins += n; refreshChips(); store(true); }, win() { if (run) { run.maxL = 99; run.madeAt = 99; run.merges = 999; score += 1e6; } }, throwsOut() { if (run && lvl) { run.throws = lvl.d.limit + lvl.extra; lvl.endT = run.t - 5; } }, get lvl() { return lvl; }, start(m, n, o) { startGame(m, n, o); }, get ui() { return ui; }, get R() { return R; }, get J() { return J; }, scoreSpot, view(v) { view(v); }, card(n) { levelCard(n); }, spin() { spinCard(); }, force(i) { spinForce = i; }, tickets(n) { save.tickets = n; }, get tut() { return tut; }, set spinDay(d) { save.spin.day = d; }, end(won, why) { levelEnd(won, why); }, over() { if (world) world.over = true; } };
}
