// UI juice: squishy button presses, little blob droplets on click, menu screens sliding in/out.
// Works on every button by itself (event delegation), so the rest of the code doesn't have to know about it.

const PRESS = "button, .pill.btn, .item, .qrow .bar.ready";
const reduce = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// press = squash, release = springy boing
document.addEventListener("pointerdown", (e) => {
  const b = e.target.closest && e.target.closest(PRESS);
  if (!b || b.disabled) return;
  b.classList.remove("boing");
  b.classList.add("squish");
  const up = () => {
    b.classList.remove("squish");
    if (!reduce()) { void b.offsetWidth; b.classList.add("boing"); }
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
  };
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}, { passive: true });
document.addEventListener("animationend", (e) => { if (e.animationName === "boing") e.target.classList.remove("boing"); });

// droplets: a few tiny blobs splash out of the button you clicked, in its own colour
document.addEventListener("click", (e) => {
  if (reduce()) return;
  const b = e.target.closest && e.target.closest(PRESS);
  if (!b || b.classList.contains("sn") && b.classList.contains("locked")) return;
  const r = b.getBoundingClientRect();
  const x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top + r.height / 2;
  const cs = getComputedStyle(b);
  let col = b.classList.contains("go") || b.classList.contains("sn") ? cs.backgroundColor : cs.color;
  if (!col || col === "rgba(0, 0, 0, 0)") col = "#e6e6ea";
  const n = b.classList.contains("go") ? 9 : 6;
  for (let i = 0; i < n; i++) {
    const d = document.createElement("i");
    d.className = "drop";
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.6, dist = 26 + Math.random() * 30, z = 5 + Math.random() * 6;
    d.style.cssText = `left:${x}px;top:${y}px;width:${z}px;height:${z}px;background:${col};--dx:${Math.cos(a) * dist}px;--dy:${Math.sin(a) * dist - 8}px`;
    document.body.appendChild(d);
    d.addEventListener("animationend", () => d.remove());
  }
}, true);

// menu screens: the old list fades/shrinks away while the new one pops in row by row
export function ghostOut(list) {
  if (reduce() || !list.children.length || !list.offsetParent) return;
  const r = list.getBoundingClientRect();
  const g = list.cloneNode(true);
  g.removeAttribute("id");
  g.className = "ghostList";
  g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  g.querySelectorAll("canvas").forEach((c) => c.remove());
  (list.parentElement || document.body).appendChild(g);
  g.addEventListener("animationend", () => g.remove());
  setTimeout(() => g.remove(), 400);
}
export function stagger(list) {
  [...list.children].forEach((c, i) => { c.style.animationDelay = Math.min(i, 10) * 34 + "ms"; });
}
