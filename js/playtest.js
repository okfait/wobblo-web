// PLAYTEST MODE (hidden): hold the "levels" pill for 3 seconds. Opens a short list of levels Claude picked to check
// (mixed difficulty, mostly levels only the bot has played). Playing them here gives no stars / coins and never touches
// the real map progress or the normal stats. When all are done, "copy report" puts a text on the clipboard with how
// every level went, to paste to Claude for retuning.
// Results live in save.pt[SET] = { lv: { n: { a: [attempts], felt, skip } }, t0 }.
import { C } from "./config.js";
import { LV } from "./levels.js";
import { H } from "./haptics.js";
import { sfx } from "./sound.js";
import { addRO } from "./i18n.js";

addRO({ "playtest": "test", "test passed!": "test trecut!", "next test": "următorul test", "list": "listă", "skip it": "sari peste", "skipped": "sărit",
  "how did it feel?": "cum ți s-a părut?", "too easy": "prea ușor", "just right": "exact cum trebuie", "too hard": "prea greu", "copy report": "copiază raportul",
  "report copied!": "raport copiat!", "no extras in test mode: just retry": "fără extra în modul test: doar reîncearcă",
  "too hard? skip it, that goes in the report too": "prea greu? sari peste, apare și asta în raport",
  "play it like normal. every try counts for the report": "joacă normal. fiecare încercare intră în raport",
  "levels picked to check how hard they really are. no stars or coins here and your map stays the same. beat them all, then copy the report for claude":
    "niveluri alese ca să vedem cât de grele sunt de fapt. fără stele sau monede aici, harta ta rămâne la fel. termină-le pe toate, apoi copiază raportul pentru claude" },
[[/^test · level (\d+)$/, "test · nivelul $1"], [/^(\d+)\/(\d+) test levels done$/, "$1/$2 niveluri de test gata"], [/^copy report  ·  (\d+)\/(\d+)$/, "copiază raportul  ·  $1/$2"],
  [/^tried (\d+) times?$/, "încercat de $1 ori"], [/^(\d+) tries$/, "$1 încercări"], [/^1 try$/, "1 încercare"], [/^try (\d+)$/, "încercarea $1"]]);

export const PT = {};
// bump SET (and change LIST) for a new round of testing. old results stay in the save under their own set number
PT.SET = 3;
// exp = how hard Claude meant it to be: 1 easy · 2 medium · 3 hard · 4 very hard
// set 3 (map v5): after set 2 -> gold on a steady beat, row bombs on a fixed schedule that fits the limit,
// ice tighter, "out of throws" waits for merge chains. retests: 80, 140, 158, 265. rest = later chapters nobody tested yet
PT.LIST = [
  { n: 80, exp: 4 },   // deep freeze boss: thaw the frozen blobs (retest, way fewer throws)
  { n: 98, exp: 3 },   // moving parts: points with a sweeper bar (chains + the new "last merges" wait)
  { n: 140, exp: 4 },  // frozen fuses boss: bombs + ice, row bombs every 5 throws now (retest)
  { n: 158, exp: 3 },  // golden storm: 11 gold, gold every ~3rd blob now (retest)
  { n: 190, exp: 4 },  // haunted cup boss: thaw 5 frozen in pitch black through a portal
  { n: 210, exp: 4 },  // treasure vault boss: 16 gold behind stones + shelves
  { n: 245, exp: 3 },  // blackout: bombs + stones in pitch black
  { n: 250, exp: 4 },  // blackout boss: 5 bombs + 4 from the row, pitch black
  { n: 265, exp: 3 },  // the gauntlet: 5x 64 in the dark (retest, fewer throws)
  { n: 275, exp: 3 },  // nightmare: frozen blobs on a conveyor in a pocket cup
  { n: 288, exp: 3 },  // the abyss: bombs in pitch black + row bombs
  { n: 300, exp: 4 },  // wobblo summit: the final boss, make a 1024
];
PT.EXP = ["", "easy", "medium", "hard", "very hard"];
PT.EXP_COL = ["", "#5cf03a", "#3ec5ff", "#ff9a3c", "#ff4d5e"];
PT.FELT = ["too easy", "just right", "too hard"];

PT.data = (save) => {
  save.pt ||= {};
  return (save.pt[PT.SET] ||= { lv: {}, t0: 0 });
};
PT.rec = (save, n) => {
  const d = PT.data(save);
  if (!d.t0) d.t0 = Date.now();
  return (d.lv[n] ||= { a: [] });
};
// one attempt: r = w (won) | f (failed) | q (quit / left), why = fail reason, t = level clock secs, u = throws used,
// st = stars it would give, pr = goal progress "have/need" when it ended, big = biggest blob made
PT.add = (save, n, att) => {
  const r = PT.rec(save, n);
  r.a.push(att);
  if (r.a.length > 40) r.a.splice(1, 1); // keep the first try, drop old middle ones
};
PT.won = (r) => !!(r && r.a.some((a) => a.r === "w"));
PT.isDone = (r) => PT.won(r) || !!(r && r.skip);
PT.doneCount = (save) => PT.LIST.filter((x) => PT.isDone(PT.data(save).lv[x.n])).length;
PT.allDone = (save) => PT.doneCount(save) === PT.LIST.length;
PT.next = (save, after) => {
  const i = PT.LIST.findIndex((x) => x.n === after);
  for (let k = 1; k <= PT.LIST.length; k++) {
    const x = PT.LIST[(i + k) % PT.LIST.length];
    if (!PT.isDone(PT.data(save).lv[x.n])) return x.n;
  }
  return null;
};
PT.expOf = (n) => (PT.LIST.find((x) => x.n === n) || {}).exp || 0;

// ------------------------------------------------------------------ the report
const mm = (v) => Math.floor(v / 60) + ":" + String(Math.round(v % 60)).padStart(2, "0");
function device() {
  const u = navigator.userAgent;
  const kind = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : "other";
  return kind + " " + window.innerWidth + "x" + window.innerHeight + (matchMedia("(pointer: coarse)").matches ? " touch" : " mouse");
}
PT.report = (save) => {
  const D = PT.data(save);
  const out = [];
  const now = new Date();
  const day = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  let totT = 0, won = 0, skipped = 0, firstTry = 0;
  for (const x of PT.LIST) {
    const r = D.lv[x.n];
    if (!r) continue;
    for (const a of r.a) totT += a.t || 0;
    if (PT.won(r)) { won++; if (r.a[0] && r.a[0].r === "w") firstTry++; } else if (r.skip) skipped++;
  }
  out.push("wobblo PLAYTEST report · set " + PT.SET + " · " + day + " " + now.toTimeString().slice(0, 5) + " · map v" + LV.VERSION + " · " + device());
  out.push(PT.LIST.length + " levels · won " + won + " (" + firstTry + " on the 1st try) · skipped " + skipped + " · time in levels " + mm(totT));
  out.push("format: L# chapter [goal · limit] expected=meant to be | tries (w/f/q) | 1st win on try # | 1st win: time, used/limit, stars | felt | every try in order");
  out.push("no boosters, no extras in test mode. try codes: W = won, F = failed (why), Q = left it. time = level clock, t = throws used, pr = goal progress at the end, big = biggest blob");
  out.push("");
  for (const x of PT.LIST) {
    const d = LV.get(x.n), r = D.lv[x.n];
    const lim = d.limitKind === "time" ? mm(d.limit) : d.limit + "t";
    let line = "L" + x.n + (d.boss ? "B" : "") + " ch" + (d.chapter + 1) + " " + LV.CHAPTERS[d.chapter].name + " [" + LV.goalText(d) + " · " + lim + "] expected=" + PT.EXP[x.exp];
    if (!r || !r.a.length) { out.push(line + " | not played"); continue; }
    const w = r.a.filter((a) => a.r === "w").length, f = r.a.filter((a) => a.r === "f").length, q = r.a.filter((a) => a.r === "q").length;
    const fi = r.a.findIndex((a) => a.r === "w");
    line += " | " + r.a.length + " (" + w + "/" + f + "/" + q + ")";
    if (fi >= 0) {
      const a = r.a[fi];
      const used = d.limitKind === "time" ? mm(a.t) + "/" + lim : a.u + "/" + lim;
      line += " | try " + (fi + 1) + " | " + mm(a.t) + ", " + used + ", ★" + a.st;
    } else line += " | " + (r.skip ? "SKIPPED" : "not beaten yet");
    line += " | felt " + (r.felt ? PT.FELT[r.felt - 1] : "-");
    out.push(line);
    const tries = r.a.map((a) => {
      const big = a.big ? " big " + C.NUMS[a.big] : "";
      const used = d.limitKind === "time" ? "" : " " + a.u + "t";
      if (a.r === "w") return "W " + mm(a.t) + used + " ★" + a.st;
      if (a.r === "f") return "F(" + (a.why || "?") + ") " + mm(a.t) + used + (a.pr ? " pr " + a.pr : "") + big;
      return "Q " + mm(a.t) + used + (a.pr ? " pr " + a.pr : "");
    });
    out.push("   " + tries.join(" · "));
  }
  return out.join("\n");
};

// ------------------------------------------------------------------ hold to open
// hold el for ms: a ring fills up around it (only shows after a moment, so normal taps look normal),
// little ticks on the way, then fn(). The tap that ends a finished hold is swallowed.
PT.armHold = (el, ms, fn) => {
  if (!el || el.dataset.ptHold) return;
  el.dataset.ptHold = "1";
  el.classList.add("ptHoldable");
  const bar = document.createElement("i");
  bar.className = "ptHold";
  el.appendChild(bar);
  let t0 = 0, raf = 0, fired = false, ticks = 0, sx = 0, sy = 0;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; t0 = 0; el.classList.remove("ptHolding"); bar.style.setProperty("--p", 0); };
  const step = (now) => {
    if (!t0) return;
    const f = Math.min(1, (now - t0) / ms);
    // nothing visible for the first 0.45s (a normal tap), then the fill runs to the end
    const show = Math.max(0, (f * ms - 450) / (ms - 450));
    el.classList.toggle("ptHolding", show > 0);
    bar.style.setProperty("--p", show.toFixed(3));
    const tk = Math.floor(f * 3);
    if (tk > ticks && f < 1) { ticks = tk; H.tap(); sfx("hover", 0.8 + tk * 0.15, 0.6); }
    if (f >= 1) { fired = true; stop(); H.win(); fn(); return; }
    raf = requestAnimationFrame(step);
  };
  el.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    fired = false; ticks = 0; sx = e.clientX; sy = e.clientY;
    t0 = performance.now();
    raf = requestAnimationFrame(step);
  });
  el.addEventListener("pointermove", (e) => { if (t0 && Math.hypot(e.clientX - sx, e.clientY - sy) > 14) stop(); });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(ev, () => { if (t0) stop(); });
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  // swallow the click that comes right after a finished hold (capture = before the pill's own handler)
  el.addEventListener("click", (e) => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
};
