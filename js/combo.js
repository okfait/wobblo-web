// combo chains: merges that come quickly one after another (a merge setting off the next one) count
// x2, x3 ... up to x5 points. A wobbly blob pops up top-right of the cup with the multiplier.
// The bot (tools/bot.mjs) uses comboHit() too, so score goals stay tuned with combos counted.

export const COMBO = { GAP: 0.7, MAX: 5 };
const COLS = ["#5cf03a", "#5cf03a", "#5cf03a", "#ffd23f", "#ff9a3c", "#ff5d8f"];

export function newCombo() { return { n: 0, t: -9, best: 0 }; }
// a merge happened at time t (world seconds): returns the points multiplier for it
export function comboHit(c, t) {
  c.n = t - c.t <= COMBO.GAP ? c.n + 1 : 1;
  c.t = t;
  if (c.n > c.best) c.best = c.n;
  return Math.min(c.n, COMBO.MAX);
}

// ---- the popup (DOM, so it stays crisp + cheap)
let el = null, hideT = null;
function make() {
  el = document.createElement("div");
  el.id = "combo";
  el.innerHTML = `<div class="cbBlob"><b></b></div><small>combo!</small>`;
  document.body.appendChild(el);
}
// n = chain count (2+), x/y = where its right/top edge goes (css px)
export function showCombo(n, x, y) {
  if (typeof document === "undefined") return;
  if (!el) make();
  const m = Math.min(n, COMBO.MAX);
  el.style.setProperty("--cb", COLS[m]);
  el.style.left = "auto";
  el.style.right = Math.max(6, window.innerWidth - x) + "px";
  el.style.top = Math.max(4, y) + "px";
  el.querySelector("b").textContent = "x" + m;
  el.querySelector("small").textContent = n > COMBO.MAX ? "combo x" + n + "!" : n >= 4 ? "mega combo!" : "combo!";
  el.classList.toggle("big", m >= 4);
  // restart the pop animation
  el.classList.remove("show", "out");
  void el.offsetWidth;
  el.classList.add("show");
  clearTimeout(hideT);
  hideT = setTimeout(() => el.classList.add("out"), 1150);
}
export function hideCombo() { if (el) { clearTimeout(hideT); el.classList.remove("show", "out"); } }
