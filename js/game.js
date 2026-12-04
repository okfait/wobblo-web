// Wobblo for the browser: game loop, input, menus, shop, quests, saving.
// (the Roblox WobbloClient + WobbloShop server, squeezed into one single-player page)
import { C } from "./config.js";
import { World, makeRng } from "./world.js";
import { Renderer, drawPreview, FONT } from "./render.js";
import { S } from "./shop.js";
import { Q } from "./quests.js";
import { D } from "./daily.js";
import { LV } from "./levels.js";
import { sfx, unlockAudio, setVolume } from "./sound.js";

const $ = (id) => document.getElementById(id);
const cv = $("cv");
const R = new Renderer(cv);
const CW = C.CW, CH = C.CH;

// ------------------------------------------------------------------ saving (this device only)
const SAVE_KEY = "wobblo_save_v1";
function freshSave() {
  return {
    v: 1, coins: 0, owned: {}, equip: { ...S.DEFAULT }, bestLevel: 0,
    best: { blobs: 0, empty: 0, daily: 0 }, totals: { games: 0, merges: 0, top: 0, time: 0 },
    fastest: [], q: {}, streak: { day: 0, last: -1 }, daily: { day: -1, score: 0, played: false },
    set: { vol: 100, perf: "auto", fx: true, shake: true, fps: false }, tut: false, levels: {},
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
let autoLite = false;
const ui = { sel: null, hov: null, dragging: false, aim: { ang: Math.PI / 2, len: 0, px: 0, py: 0 }, maxLen: 0 };

function look() {
  return {
    colors: S.BY_ID[save.equip.colors] || S.BY_ID.col_classic,
    skin: S.BY_ID[save.equip.skin] || S.BY_ID.skin_classic,
    cup: S.BY_ID[save.equip.cup] || S.BY_ID.cup_classic,
    fx: S.BY_ID[save.equip.fx] || S.BY_ID.fx_classic,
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
}

// ------------------------------------------------------------------ layout
let dpr = 1, vw = 0, vh = 0, wide = false;
function layout() {
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  vw = window.innerWidth; vh = window.innerHeight;
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
  const top = 50; // room for the level / daily banner
  const pad = 10;
  const s = Math.min((vw - 2 * pad) / CW, (vh - top - pad) / CH);
  const w = CW * s, h = CH * s;
  const x = (vw - w) / 2, y = top + (vh - top - pad - h) / 2;
  R.layout(x, y, s);
  wide = x > w * 0.3;
  $("menuBtn").style.display = wide ? "none" : "";
}
window.addEventListener("resize", layout);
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
  g.fillStyle = "#313131";
  g.font = "900 " + fs * d + "px " + FONT;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.translate((R.ox + w + w * 0.04 + fs / 2) * d, (R.oy + h / 2) * d);
  g.rotate(Math.PI / 2);
  const txt = String(Math.floor(shown));
  const mw = g.measureText(txt).width;
  if (mw > h * 0.9 * d) g.scale(h * 0.9 * d / mw, h * 0.9 * d / mw);
  g.fillText(txt, 0, 0);
  g.restore();
};
let sideHover = false;
ui.drawPlate = (g) => {
  if (wide || !world) return;
  g.font = "900 26px " + FONT;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = "#c9c9c9";
  g.fillText(String(Math.floor(shown)), CW / 2, (C.WB + CH) / 2 + 2);
};
function onSideText(px, py) {
  if (!wide) return false;
  const s = R.scale, w = CW * s, h = CH * s;
  const fs = Math.min(w * 0.17, 140);
  const cx = R.ox - w * 0.04 - fs / 2;
  return Math.abs(px - cx) < fs * 0.6 && py > R.oy + h * 0.05 && py < R.oy + h * 0.95;
}

// ------------------------------------------------------------------ chips + notes
function refreshChips() {
  $("chipCoins").querySelector("span").textContent = save.coins.toLocaleString("en-US");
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

// ------------------------------------------------------------------ hints (first game)
let hintStep = 0;
function hint(text) {
  const h = $("hint");
  if (!text) { h.style.display = "none"; return; }
  h.querySelector("span").textContent = text;
  h.style.display = "flex";
  h.style.animation = "none"; void h.offsetWidth; h.style.animation = "";
}

// ------------------------------------------------------------------ game start / over
function newRun() {
  return { merges: 0, top: 0, made: new Array(C.MAXL + 2).fill(0), firsts: new Array(C.MAXL + 2).fill(0), t: 0, counted: false, paid: 0, maxes: 0, throws: 0, maxL: 0, madeAt: 0 };
}

function startGame(m, n) {
  mode = m;
  world = new World();
  dailyInfo = null;
  lvl = null;
  if (m === "level") {
    const d = LV.get(n);
    lvl = { d, extra: 0, buys: 0, endT: null, won: false };
    LV.setup(world, d);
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
  showMenu(false);
  showOver(false);
  R.particles = []; R.floaters = []; R.waves = [];
  R.views.clear();
  hudKey = "";
  updateDailyHud();
  if (!save.tut) { hintStep = 1; hint("drag anywhere to aim, let go to throw"); }
}

function gameOver() {
  state = "over";
  gameActive = false;
  ui.sel = null; ui.dragging = false;
  hint(null);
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
  sfx("over");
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
    const can = save.coins >= price;
    const p = mkPill(c.name, () => {
      if (save.coins < price) { sfx("nope"); note("not enough coins  ·  " + price + " needed", "#ff4d5e"); return; }
      save.coins -= price;
      store(true);
      refreshChips();
      sfx("buy");
      world.continueRun(c.kind);
      for (const pp of world.pops) R.burst(pp.x, pp.y, pp.level, null);
      world.pops.length = 0;
      state = "play";
      gameActive = true;
      showOver(false);
    }, "#e6e6ea", c.icon);
    if (!can) p.classList.add("cant");
    const cost = document.createElement("span");
    cost.className = "cost";
    cost.innerHTML = `<img src="img/p_coins1.webp" alt="">` + price;
    cost.style.color = can ? "var(--green)" : "#ff4d5e";
    p.querySelector("img.r")?.remove();
    p.appendChild(cost);
    box.appendChild(p);
  });
}

// ------------------------------------------------------------------ merges -> score, quests, streak
let joltA = 0, joltT = 1;
function handleEvents() {
  let played = 0;
  for (const ev of world.events) {
    const pts = ev.max ? C.NUMS[C.MAXL] * 2 : C.NUMS[ev.level];
    score += pts;
    if (!ev.max) {
      run.merges++;
      if (ev.y < 140) run.top++;
      run.made[ev.level]++;
      if (!run.firsts[ev.level]) run.firsts[ev.level] = Math.max(0.1, run.t);
      save.totals.merges++;
      if (ev.y < 140) save.totals.top++;
      onMerge(ev.level, ev.y < 140);
      run.maxL = Math.max(run.maxL, ev.level);
      if (lvl && lvl.d.lv != null && ev.level >= lvl.d.lv) run.madeAt++;
    }
    if (played < 2) {
      sfx(ev.level % 3 === 2 ? "merge2" : "merge", Math.max(0.55, 1.4 * Math.pow(0.93, ev.level)) * (0.97 + Math.random() * 0.06), 0.8 + Math.min(0.3, ev.level * 0.03));
      if (ev.level >= 6) sfx("thud", 1.2 - Math.min(0.4, (ev.level - 6) * 0.08), 0.4 + Math.min(0.5, (ev.level - 6) * 0.1));
      played++;
    }
    if (ev.level >= 3) {
      const A = Math.min(20, 2.1 * Math.pow(1.47, ev.level - 5));
      joltA = Math.max(A, joltT < 0.25 ? joltA * (1 - joltT / 0.25) : 0);
      joltT = 0;
    }
    R.burst(ev.x, ev.y, ev.level, pts);
    if (hintStep === 2 && !ev.max) { hintStep = 3; hint(null); save.tut = true; store(); }
  }
  world.events.length = 0;
  world.hits.length = 0;
  questScore();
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
  // play streak: coins for the first real game of each day in a row
  const st = save.streak;
  if (st.last !== today) {
    st.day = st.last === today - 1 ? st.day + 1 : 1;
    st.last = today;
    const pay = S.STREAK[(st.day - 1) % S.STREAK.length];
    save.coins += pay;
    note("day " + st.day + " streak!  +" + pay + " coins", "var(--orange)");
    sfx("coin");
  }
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
let pressX = 0, pressY = 0, zipStep = -1, activePointer = null;
function aimAt(x, y, quiet) {
  const dx = x - pressX, dy = y - pressY;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len > 1) ui.aim.ang = Math.atan2(dy, dx);
  ui.aim.len = len; ui.aim.px = x; ui.aim.py = y;
  ui.maxLen = Math.max(ui.maxLen, len);
  if (!quiet) {
    if (len < C.THROW_MIN_DRAG) zipStep = -1;
    else {
      const p = Math.min(1, Math.max(0, (len - C.THROW_MIN_DRAG) / (C.THROW_MAX_DRAG - C.THROW_MIN_DRAG)));
      const st = Math.min(19, Math.floor(p * 20));
      if (st !== zipStep) { zipStep = st; sfx("zip", 0.7 + 1.1 * (st / 19), 0.75 + 0.25 * p); }
    }
  }
  return len;
}
cv.addEventListener("pointerdown", (e) => {
  unlockAudio();
  if (onSideText(e.clientX, e.clientY) && state === "play") { sfx("click"); openMenu("main"); return; }
  if (state !== "play" || ui.dragging) return;
  if (e.button === 2) return;
  if (lvl && lvl.d.limitKind === "throws" && throwsLeft() <= 0) return;
  const [x, y] = R.toArena(e.clientX, e.clientY);
  const hit = world.barBlobAt(x, y);
  const b = hit || world.sel;
  if (!b) return;
  pressX = x; pressY = y;
  ui.maxLen = 0;
  world.lockSel = b;
  ui.sel = b; ui.dragging = true; ui.hov = null;
  activePointer = e.pointerId;
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* */ }
  zipStep = -1;
  aimAt(x, y, true);
  sfx("hold");
});
cv.addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse") sideHover = onSideText(e.clientX, e.clientY);
  if (ui.dragging && e.pointerId === activePointer) {
    const [x, y] = R.toArena(e.clientX, e.clientY);
    aimAt(x, y);
  } else if (state === "play" && e.pointerType === "mouse") {
    const [x, y] = R.toArena(e.clientX, e.clientY);
    const h = world.barBlobAt(x, y);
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
  const [x, y] = R.toArena(e.clientX, e.clientY);
  const len = aimAt(x, y, true);
  if (len > C.THROW_MIN_DRAG) {
    const speed = C.THROW_PER_PX * Math.min(len, C.THROW_MAX_DRAG);
    world.throw(b, Math.cos(ui.aim.ang), Math.sin(ui.aim.ang), speed);
    sfx("throw", 0.85 + 0.35 * Math.min(1, len / C.THROW_MAX_DRAG));
    sfx("hold", 0.72, 0.9);
    run.throws++;
    if (lvl) { hudKey = ""; if (lvl.d.limitKind === "throws" && throwsLeft() <= 0) lvl.endT = run.t; }
    if (hintStep === 1) { hintStep = 2; hint("same numbers merge!  don't let the blobs push both side bumpers in"); }
  }
}
cv.addEventListener("pointerup", (e) => release(e, false));
cv.addEventListener("pointercancel", (e) => release(e, true));
cv.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (ui.dragging) { ui.dragging = false; ui.sel = null; activePointer = null; if (world) world.lockSel = null; }
});
cv.addEventListener("wheel", (e) => {
  if (state === "play" && !ui.dragging && world.shiftSel(e.deltaY < 0 ? -1 : 1)) sfx("hover", 1, 0.6);
}, { passive: true });
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (state === "play") openMenu("main");
    else if ($("menu").classList.contains("show") && gameActive) resume();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "play") openMenu("main");
  if (document.hidden) store(true);
});
$("menuBtn").addEventListener("click", () => {
  unlockAudio();
  sfx("click");
  if ($("menu").classList.contains("show")) { if (gameActive) resume(); }
  else openMenu("main");
});
document.addEventListener("pointerdown", unlockAudio, { once: false, passive: true });

// ------------------------------------------------------------------ loop
const STEP = 1 / 60;
const menuEl = $("menu");
let acc = 0, last = performance.now();
let warnT = 0, lastBump = [0, 0];
const perf = { t: 0, frames: 0 };
let lowRun = 0;
function frame(now) {
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state === "play" && world) {
    acc = Math.min(acc + dt, 2 * STEP);
    let steps = 0;
    while (acc >= STEP && steps < 2) {
      world.update(STEP);
      run.t += STEP;
      handleEvents();
      acc -= STEP;
      steps++;
    }
    questTime(dt);
    if (ui.sel && (!ui.sel.onBar || !world.blobs.includes(ui.sel))) { ui.sel = null; ui.dragging = false; activePointer = null; world.lockSel = null; }
    // bumper sounds: higher = pressed more
    for (let k = 0; k < 2; k++) {
      const st = Math.floor(world.bumpers[k].d / C.B_MAX * 4);
      if (st > lastBump[k] && st > 0) sfx("press", 0.8 + st * 0.15, 0.7);
      lastBump[k] = st;
    }
    if (mode === "daily" || mode === "level") updateDailyHud();
    if (dailyInfo && dailyInfo.id === "rush" && run.t >= D.RUSH) world.over = true;
    if (lvl) levelTick();
    if (state === "play" && world.over) { endRunStats(); gameOver(); }
    if (world.full > 0.6) {
      const p = (world.full - 0.6) / 0.4;
      warnT -= dt;
      if (warnT <= 0) { sfx("warn", 1 + p * 0.45); warnT = Math.max(0.2, 0.8 - p * 0.6); }
    } else warnT = 0;
  }
  // score rolls up to the real one
  if (shown < score) shown = Math.min(score, shown + Math.max(1, (score - shown) * Math.min(1, dt * 10)));
  // cup jolt on big merges
  if (joltT < 0.25 && save.set.shake !== false) {
    joltT += dt;
    const p = joltA * Math.sin(Math.PI * Math.min(1, joltT / 0.25));
    R.jolt.x = -p * 0.33; R.jolt.y = p;
  } else { R.jolt.x = 0; R.jolt.y = 0; joltT = Math.max(joltT, 0.25); }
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

let hudKey = "";
function updateDailyHud() {
  const box = $("daily");
  if (mode === "level" && lvl && state !== "menu") {
    box.style.display = "block";
    const d = lvl.d;
    const [h, need] = LV.progress(d, run, score);
    const left = d.limitKind === "time" ? Q.mmss(Math.max(0, timeLeft())) + " left" : throwsLeft() + (throwsLeft() === 1 ? " throw left" : " throws left");
    const prog = need > 1 ? "  ·  " + h.toLocaleString("en-US") + "/" + need.toLocaleString("en-US") : "";
    const key = d.n + left + prog;
    if (key === hudKey) return;
    hudKey = key;
    $("dailyTop").textContent = "level " + d.n + "  ·  " + LV.goalText(d);
    $("dailyTop").style.color = LV.CHAPTERS[d.chapter].color;
    $("dailyLine").textContent = left + prog;
    $("dailyLine").style.color = (d.limitKind === "time" ? timeLeft() < 15 : throwsLeft() <= 3) ? "#ff4d5e" : "";
    return;
  }
  $("dailyTop").style.color = ""; $("dailyLine").style.color = "";
  if (mode !== "daily" || !dailyInfo || state === "menu") { box.style.display = "none"; return; }
  box.style.display = "block";
  $("dailyTop").textContent = "daily cup #" + dailyInfo.n + "  ·  " + dailyInfo.name;
  let line = dailyInfo.desc;
  if (dailyInfo.id === "rush" && run) line = Q.mmss(Math.max(0, D.RUSH - run.t)) + " left";
  $("dailyLine").textContent = line;
}

// ------------------------------------------------------------------ levels
function throwsLeft() { return lvl.d.limit + lvl.extra - run.throws; }
function timeLeft() { return lvl.d.limit + lvl.extra - run.t; }
function levelTick() {
  const d = lvl.d;
  const [h, need] = LV.progress(d, run, score);
  if (h >= need) { levelEnd(true); return; }
  if (d.limitKind === "time" && timeLeft() <= 0) { levelEnd(false, "time's up!"); return; }
  // out of throws: give the last blob a few seconds to land and merge
  if (d.limitKind === "throws" && throwsLeft() <= 0 && lvl.endT != null && run.t - lvl.endT > 3) levelEnd(false, "out of throws!");
}
function levelEnd(won, reason) {
  const d = lvl.d;
  state = "over";
  gameActive = false;
  ui.sel = null; ui.dragging = false;
  hint(null);
  endRunStats();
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
    sfx("win");
  } else sfx("over");
  store(true);
  refreshChips();
  $("daily").style.display = "none";
  showLevelOver(won, reason, stars, coins);
}
function showLevelOver(won, reason, stars, coins) {
  const d = lvl.d;
  const o = $("over");
  $("overNew").textContent = won ? (d.boss ? "boss beaten!" : "level complete!") : "";
  $("overNew").classList.remove("show");
  const sc = $("overScore");
  sc.className = won ? "stars" : "txt";
  if (won) {
    sc.innerHTML = "";
    for (let i = 0; i < 3; i++) { const st = document.createElement("span"); st.textContent = "★"; sc.appendChild(st); }
  } else sc.textContent = reason;
  $("overBest").textContent = "level " + d.n + "  ·  " + LV.goalText(d);
  $("overCoins").textContent = coins > 0 ? "+" + coins + " coins" : "";
  $("overCont").textContent = "";
  $("contBtns").innerHTML = "";
  const btns = $("overBtns");
  btns.innerHTML = "";
  if (won) {
    setTimeout(() => {
      if (state !== "over") return;
      $("overNew").classList.add("show");
      const r = $("overNew").getBoundingClientRect();
      confetti(r.left + r.width / 2, r.top + r.height / 2, 30);
    }, 700);
    // stars pop in one by one
    [...sc.children].forEach((st, i) => setTimeout(() => {
      if (state !== "over" || i >= stars) return;
      st.classList.add("on");
      sfx("star", 1 + i * 0.12);
    }, 900 + i * 330));
    const next = d.n < LV.COUNT ? mkPill("next level", () => startGame("level", d.n + 1), "var(--green)") : null;
    btns.append(...[next, mkPill("map", () => { showOver(false); openMenu("levels"); })].filter(Boolean));
    if (stars < 3) $("overCont").textContent = d.limitKind === "time" ? "finish faster for more stars" : "finish with throws to spare for more stars";
  } else {
    levelExtras(reason);
    btns.append(mkPill("retry", () => startGame("level", d.n), "var(--green)"), mkPill("map", () => { showOver(false); openMenu("levels"); }));
  }
  o.className = "overlay show" + (won ? " win" : "");
  requestAnimationFrame(() => {
    o.classList.add("anim1");
    setTimeout(() => { if (state === "over") o.classList.add("anim2"); }, 300);
    setTimeout(() => { if (state === "over") o.classList.add("anim3"); }, 600);
  });
}
// ran out: buy more throws / time, or the usual pop-blobs continues when the cup is full
function levelExtras(reason) {
  const d = lvl.d, box = $("contBtns");
  box.innerHTML = "";
  if (reason === "cup full!") { refreshCont(); return; }
  if (lvl.buys >= LV.EXTRA_COST.length) return;
  const price = LV.EXTRA_COST[lvl.buys];
  const can = save.coins >= price;
  const label = d.limitKind === "time" ? "+" + LV.EXTRA.time + " seconds" : "+" + LV.EXTRA.throws + " throws";
  $("overCont").textContent = "so close?  (only 1 star if you buy)";
  const p = mkPill(label, () => {
    if (save.coins < price) { sfx("nope"); note("not enough coins  ·  " + price + " needed", "#ff4d5e"); return; }
    save.coins -= price;
    store(true); refreshChips(); sfx("buy");
    lvl.buys++;
    lvl.extra += d.limitKind === "time" ? LV.EXTRA.time : LV.EXTRA.throws;
    lvl.endT = null;
    hudKey = "";
    state = "play"; gameActive = true;
    showOver(false);
    updateDailyHud();
  }, "#e6e6ea", d.limitKind === "time" ? "rec_watch" : "hand_tap");
  if (!can) p.classList.add("cant");
  const cost = document.createElement("span");
  cost.className = "cost";
  cost.innerHTML = `<img src="img/p_coins1.webp" alt="">` + price;
  cost.style.color = can ? "var(--green)" : "#ff4d5e";
  p.appendChild(cost);
  box.appendChild(p);
}
function starsTotal() { let t = 0; for (const k in save.levels) t += save.levels[k]; return t; }
function levelsDone() { let n = 0; while (save.levels[n + 1]) n++; return n; }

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

let curView = "main";
function showMenu(on) {
  $("menu").classList.toggle("show", on);
  if (on) $("daily").style.display = "none";
}
function openMenu(v) {
  if (state === "play") state = "menu";
  ui.dragging = false; ui.sel = null; activePointer = null;
  if (world) world.lockSel = null;
  hint(null);
  showMenu(true);
  view(v);
}
function resume() {
  showMenu(false);
  state = "play";
  last = performance.now();
  updateDailyHud();
  if (hintStep === 1) hint("drag anywhere to aim, let go to throw");
}

function view(v, keepScroll) {
  const list = $("list");
  const prevScroll = list.querySelector(".scroll")?.scrollTop || 0;
  const changed = v !== curView;
  curView = v;
  list.innerHTML = "";
  const add = (...els) => els.forEach((e) => e && list.appendChild(e));
  $("logo").querySelector("small").textContent = C.VERSION;
  $("logo").style.display = v === "main" ? "" : "none";
  refreshChips();

  if (v === "main") {
    if (gameActive) add(mkPill(mode === "level" && lvl ? "resume level " + lvl.d.n : "resume", resume, "var(--green)"));
    const lp = mkPill("levels", () => view("levels"), "#c56cff", "quest_check", "rec_medal");
    const st = document.createElement("small");
    st.className = "sub";
    st.textContent = levelsDone() + "/" + LV.COUNT + "  ·  " + starsTotal() + " ★";
    lp.querySelector("span").appendChild(st);
    add(lp);
    add(mkPill(gameActive ? "endless  ·  new game" : "endless", () => view("mode"), "var(--green)", "play_pile", "play_land"));
    const dInfo = D.info(D.today());
    const playedToday = save.daily.day === D.today() && save.daily.played;
    add(mkPill(playedToday ? "daily cup  ·  done" : "daily cup", () => view("daily"), "var(--pink)", "daily_sun", "daily_glass"));
    add(gap());
    add(mkPill("shop", () => view("shop"), "var(--gold)", "shop_bag", "shop_coins"));
    const qp = mkPill("quests", () => view("quests"), "var(--orange)", "quest_scroll", "quest_check");
    const nq = questsReady();
    if (nq > 0) { const d = document.createElement("span"); d.className = "dot"; d.textContent = nq; qp.appendChild(d); }
    add(qp);
    add(mkPill("records", () => view("records"), "var(--blue)", "rec_medal", "rec_watch"));
    add(gap());
    const r2 = document.createElement("div");
    r2.className = "row2";
    r2.append(mkPill("how to play", () => view("howto")), mkPill("settings", () => view("settings")));
    add(r2);
    void dInfo;
  } else if (v === "levels") {
    add(head("levels", "#c56cff"));
    const sc = document.createElement("div");
    sc.className = "scroll map";
    const done = levelsDone();
    let cur = null;
    LV.CHAPTERS.forEach((ch, c) => {
      const h = document.createElement("div");
      h.className = "qsec";
      h.innerHTML = `<div></div><span></span>`;
      h.children[0].textContent = (c + 1) + ". " + ch.name;
      h.children[0].style.color = ch.color;
      let got = 0;
      for (let i = 1; i <= LV.PER; i++) got += save.levels[c * LV.PER + i] || 0;
      h.children[1].textContent = got + "/" + LV.PER * 3 + " ★";
      sc.appendChild(h);
      const t = document.createElement("div");
      t.className = "text";
      t.textContent = ch.desc;
      sc.appendChild(t);
      const grid = document.createElement("div");
      grid.className = "lvgrid";
      for (let i = 1; i <= LV.PER; i++) {
        const n = c * LV.PER + i;
        const d = LV.get(n);
        const b = document.createElement("button");
        const stars = save.levels[n] || 0;
        const open = n <= done + 1;
        b.className = "lvb" + (stars ? " done" : "") + (!open ? " locked" : "") + (n === done + 1 ? " cur" : "") + (d.boss ? " boss" : "");
        b.style.setProperty("--c", ch.color);
        b.innerHTML = `<b></b><i></i>`;
        b.querySelector("b").textContent = open ? n : "🔒";
        b.querySelector("i").textContent = stars ? "★".repeat(stars) + "☆".repeat(3 - stars) : d.boss ? "boss" : "";
        b.addEventListener("click", () => {
          unlockAudio();
          if (!open) { sfx("nope"); note("beat level " + (done + 1) + " first", "var(--gold)"); return; }
          sfx("click");
          view("lv_" + n);
        });
        if (n === done + 1) cur = b;
        grid.appendChild(b);
      }
      sc.appendChild(grid);
    });
    add(sc);
    add(mkPill("back", () => view("main")));
    if (!changed || keepScroll) sc.scrollTop = prevScroll;
    else if (cur) requestAnimationFrame(() => { sc.scrollTop = Math.max(0, cur.offsetTop - sc.offsetTop - sc.clientHeight / 2 + 30); });
  } else if (v.startsWith("lv_")) {
    const n = Number(v.slice(3));
    const d = LV.get(n), ch = LV.CHAPTERS[d.chapter];
    add(head((d.boss ? "boss · " : "") + "level " + n, ch.color));
    add(mkPill(LV.goalText(d), null, "#e6e6ea", "quest_scroll"));
    add(mkPill(LV.limitText(d), null, "#bdbdbd", d.limitKind === "time" ? "rec_watch" : "hand_tap"));
    add(textLine(LV.twistText(d)));
    const stars = save.levels[n] || 0;
    const sd = document.createElement("div");
    sd.className = "stars small";
    for (let i = 0; i < 3; i++) { const st = document.createElement("span"); st.textContent = "★"; if (i < stars) st.className = "on"; sd.appendChild(st); }
    add(sd);
    add(textLine(stars ? "best: " + stars + " star" + (stars > 1 ? "s" : "") + "  ·  more to spare = more stars" : "first clear: +" + d.reward + " coins"));
    add(gap());
    add(mkPill("play", () => startGame("level", n), "var(--green)", "play_pile", "play_land"));
    add(mkPill("back", () => view("levels")));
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
    add(textLine("coins come from points (1 coin per 100), quests + your daily streak. no real money anywhere"));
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
    const OPTS = { vol: [100, 75, 50, 25, 0], perf: ["auto", "on", "off"], fx: [true, false], shake: [true, false], fps: [false, true] };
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
    const vol = Number(s.vol);
    add(row("sound", vol === 0 ? "off" : vol + "%", "vol", vol === 0 ? "var(--grey)" : "var(--green)"));
    const on = s.perf === "on" || (s.perf === "auto" && autoLite);
    add(row("performance mode", s.perf === "auto" ? (autoLite ? "auto · on" : "auto") : s.perf, "perf", on ? "var(--green)" : s.perf === "auto" ? "var(--gold)" : "var(--grey)"));
    add(row("merge effects", onOff(s.fx !== false), "fx", s.fx !== false ? "var(--green)" : "var(--grey)"));
    add(row("cup shake", onOff(s.shake !== false), "shake", s.shake !== false ? "var(--green)" : "var(--grey)"));
    add(row("show fps", onOff(s.fps), "fps", s.fps ? "var(--green)" : "var(--grey)"));
    add(textLine("performance mode = smoother on slow phones. auto = turns on by itself if the game lags"));
    add(textLine("your progress is saved in this browser on this device"));
    add(gap());
    add(mkPill("back", () => view("main")));
  } else if (v === "howto") {
    add(head("how to play", "#e6e6ea"));
    [
      "drag anywhere to aim the blob in the top row, let go to throw it",
      "tap a blob in the row to pick that one (scroll wheel on pc)",
      "drag back to where you started = cancel",
      "two blobs with the same number merge into the next one",
      "you can throw UP at the row to merge with a blob up there",
      "game over when the pile pushes BOTH side bumpers in",
      "1 coin per 100 points, spend them in the shop or on continues",
      "levels: hit the goal before you run out of throws or time. more to spare = more stars",
    ].forEach((t) => add(mkPill(t, null, "#bdbdbd")));
    list.querySelectorAll(".pill").forEach((p) => { p.classList.add("small"); });
    add(gap());
    add(mkPill("back", () => view("main")));
  }
  if (changed) { list.classList.remove("pop"); void list.offsetWidth; list.classList.add("pop"); }
}

// ---- shop rows
let armed = null;
function priceOf(it) { return it.coins || 0; }
function shopRow(it) {
  const row = document.createElement("div");
  row.className = "item";
  const pv = document.createElement("canvas");
  pv.width = 184; pv.height = 108;
  row.appendChild(pv);
  drawItemPreview(pv, it);
  const nm = document.createElement("div");
  nm.className = "name";
  nm.textContent = it.name;
  row.appendChild(nm);
  const pr = document.createElement("div");
  pr.className = "price";
  const owned = S.has(it, save);
  const on = save.equip[it.kind] === it.id;
  if (on) { pr.textContent = "on"; pr.style.color = "var(--green)"; }
  else if (owned) { pr.textContent = "use"; pr.style.color = "#e6e6ea"; }
  else if (it.unlock != null) { pr.textContent = "make a " + C.NUMS[it.unlock]; pr.style.color = "var(--grey)"; row.classList.add("locked"); }
  else {
    const p = priceOf(it);
    pr.innerHTML = `<img src="img/p_coins1.webp" alt=""><span>${armed === it.id ? "tap again" : p.toLocaleString("en-US")}</span>`;
    pr.style.color = save.coins >= p ? "var(--green)" : "#ff4d5e";
    if (armed === it.id) row.classList.add("armed");
  }
  row.addEventListener("click", () => {
    unlockAudio();
    if (on) return;
    if (owned) {
      save.equip[it.kind] = it.id;
      store(); applyLook(); sfx("click");
      view(curView, true);
      return;
    }
    if (it.unlock != null) { sfx("nope"); note("make a " + C.NUMS[it.unlock] + " to unlock this", "var(--gold)"); return; }
    const p = priceOf(it);
    if (save.coins < p) { sfx("nope"); note("not enough coins  ·  " + p.toLocaleString("en-US") + " needed", "#ff4d5e"); return; }
    if (armed !== it.id) { armed = it.id; sfx("click"); view(curView, true); setTimeout(() => { if (armed === it.id) { armed = null; if (curView.startsWith("shop_")) view(curView, true); } }, 3000); return; }
    armed = null;
    save.coins -= p;
    save.owned[it.id] = true;
    save.equip[it.kind] = it.id;
    store(true); applyLook(); sfx("buy");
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
    g.fillStyle = "#0e0e0e"; g.fillRect(0, 0, pv.width, pv.height);
    drawPreview(pv, { colors: L.colors, skin: it }, 4);
  } else if (it.kind === "cup") {
    g.fillStyle = it.page; g.fillRect(0, 0, pv.width, pv.height);
    const rr = (x, y, w, h, r, col) => { g.beginPath(); g.roundRect(x, y, w, h, [6, 6, r, r]); g.fillStyle = col; g.fill(); };
    rr(46, 8, 92, 92, 26, it.plate);
    rr(55, 14, 74, 74, 20, it.rim);
    rr(58, 17, 68, 68, 18, it.inside);
    g.fillStyle = it.track || it.rim; g.beginPath(); g.roundRect(60, 24, 64, 9, 4.5); g.fill();
    [[78, 70, 9, 0], [96, 72, 7, 1], [88, 58, 6, 2]].forEach(([x, y, r, l]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = L.colors.palette[l]; g.fill(); });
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
      if (t > 0.75) { t = 0; lv = 3 + Math.floor(Math.random() * 6); rr.burst(CW / 2, CH / 2, lv, null); }
      const k = pv.height / 180;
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
        store(true); sfx("coin");
        const rc = bar.getBoundingClientRect();
        confetti(rc.left + rc.width / 2, rc.top, 14, 300);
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
      store(true); sfx("buy");
      const rc = bar.getBoundingClientRect();
      confetti(rc.left + rc.width / 2, rc.top, 24, 360);
      view("quests", true);
    });
  } else bar.querySelector("b").textContent = claimed + "/" + qs.length;
  sc.appendChild(b);
}

// ------------------------------------------------------------------ boot
function boot() {
  applyLook();
  applySettings();
  refreshChips();
  openMenu("main");
  if (!save.tut && save.totals.games === 0) note("welcome to wobblo! tap start game", "var(--green)");
  requestAnimationFrame((t) => { last = t; frame(t); });
}
document.fonts?.ready?.then(() => R.views.clear());
boot();
// test hook (only with ?debug in the address)
if (location.search.includes("debug")) {
  window.__w = { get world() { return world; }, save, kill() { if (world) world.over = true; }, coins(n) { save.coins += n; refreshChips(); store(true); }, win() { if (run) { run.maxL = 99; run.madeAt = 99; run.merges = 999; score += 1e6; } }, throwsOut() { if (run && lvl) { run.throws = lvl.d.limit + lvl.extra; lvl.endT = run.t - 5; } }, get lvl() { return lvl; } };
}
