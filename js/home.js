// HOME SCREEN bits: the colourful blob logo (a real blob hops across the letters and squishes them),
// and the round icon buttons under the big play pill. Pills + circles only (geo: no boxy cards).
// game.js builds the pills themselves in view("main") and calls these.
import { blobCanvas } from "./saga.js";
import { sfx } from "./sound.js";
import { H } from "./haptics.js";

const WORD = "wobblo";
const LETTER_COL = [1, 0, 2, 3, 5, 4];          // palette slot per letter (pink, yellow, blue, orange, green, purple on classic)
const TALL = { b: 1, l: 1 };                     // letters with a tall stem (the blob lands higher on those)
// little shine dot on each letter, like the shine on a real blob (x%, y% of the letter box)
const SHINE = { w: [20, 44], o: [26, 42], b: [14, 14], l: [26, 14] };

let hop = null; // running hop animation
const BW = 54, BH = 46; // hopping blob size (css px)

export function buildLogo(logo, look, version) {
  const pal = (look.colors && look.colors.palette) || [];
  logo.innerHTML = "";
  const word = document.createElement("div");
  word.className = "lgWord notranslate";
  word.setAttribute("translate", "no");
  [...WORD].forEach((ch, i) => {
    const s = document.createElement("span");
    s.className = "lg";
    s.textContent = ch;
    const sh = SHINE[ch] || [20, 30];
    s.style.cssText = `--c:${pal[LETTER_COL[i]] || "#ff5d8f"};--i:${i};--sx:${sh[0]}%;--sy:${sh[1]}%`;
    s.addEventListener("pointerdown", (e) => { e.stopPropagation(); squish(s, 1.4); sfx("hover"); H.tap(); });
    word.appendChild(s);
  });
  logo.appendChild(word);
  const cv = document.createElement("canvas");
  cv.className = "hopper";
  blobCanvas(cv, look, 1, BW, BH, 0);
  cv.addEventListener("pointerdown", (e) => { e.stopPropagation(); if (hop) hop.big = true; sfx("click"); H.tap(); });
  logo.appendChild(cv);
  const sm = document.createElement("small");
  sm.textContent = version;
  logo.appendChild(sm);
  startHop(logo, word, cv);
}

function squish(el, k = 1) {
  el.style.setProperty("--k", k);
  el.classList.remove("hit");
  void el.offsetWidth;
  el.classList.add("hit");
}

// the blob jumps letter to letter (ping-pong), squashes when it lands and the letter under it squishes down
function startHop(logo, word, cv) {
  if (hop) cancelAnimationFrame(hop.raf);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { cv.style.display = "none"; return; }
  const letters = [...word.children];
  const st = { raf: 0, at: 0, to: 1, dir: 1, t: 0, phase: "rest", rest: 0.6, big: false, h: 0, last: performance.now(), dur: 0.5 };
  hop = st;
  const spot = (i) => {
    const r = letters[i].getBoundingClientRect(), L = logo.getBoundingClientRect();
    const fs = parseFloat(getComputedStyle(letters[i]).fontSize) || 60;
    const top = r.top - L.top + fs * (TALL[WORD[i]] ? 0.13 : 0.4);
    return { x: r.left - L.left + r.width / 2, y: top };
  };
  const place = (x, y, sx, sy, rot) => {
    cv.style.transform = `translate(${(x - BW / 2).toFixed(1)}px, ${(y - BH * sy + 3).toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  };
  const tick = (now) => {
    if (hop !== st) return;
    if (!logo.isConnected || !logo.offsetParent) { hop = null; return; }
    const dt = Math.min(0.05, (now - st.last) / 1000);
    st.last = now;
    st.t += dt;
    const a = spot(st.at);
    if (st.phase === "rest") {
      // landing squash, then a little crouch before the next jump
      const t = st.t;
      let sx = 1, sy = 1;
      if (t < 0.2) { const k = Math.sin((t / 0.2) * Math.PI) * (st.h > 70 ? 0.34 : 0.24); sx = 1 + k; sy = 1 - k * 0.85; }
      else if (t > st.rest - 0.12) { const k = Math.sin(((t - (st.rest - 0.12)) / 0.12) * Math.PI * 0.5) * 0.16; sx = 1 + k; sy = 1 - k; }
      place(a.x, a.y, sx, sy, 0);
      if (t >= st.rest || st.big) {
        // pick the next letter: ping-pong along the word, sometimes skip one
        let to = st.at + st.dir * (Math.random() < 0.25 ? 2 : 1);
        if (to < 0 || to >= letters.length) { st.dir *= -1; to = st.at + st.dir; }
        st.to = Math.max(0, Math.min(letters.length - 1, to));
        st.h = st.big ? 120 : 34 + 16 * Math.abs(st.to - st.at) + Math.random() * 14;
        st.dur = st.big ? 0.95 : 0.42 + 0.06 * Math.abs(st.to - st.at);
        if (st.big) st.to = st.at;
        st.big = false;
        st.phase = "air"; st.t = 0;
      }
    } else {
      const b = spot(st.to);
      const u = Math.min(1, st.t / st.dur);
      const x = a.x + (b.x - a.x) * u;
      const y = a.y + (b.y - a.y) * u - st.h * 4 * u * (1 - u);
      const v = 1 - 2 * u; // + going up, - coming down
      const sy = 1 + 0.16 * Math.abs(v), sx = 1 - 0.1 * Math.abs(v);
      const rot = (b.x - a.x) === 0 ? 360 * u * (st.h > 100 ? 1 : 0) : Math.sign(b.x - a.x) * 14 * v * -1;
      place(x, y, sx, sy, rot);
      if (u >= 1) {
        st.at = st.to; st.phase = "rest"; st.t = 0; st.rest = 0.45 + Math.random() * 0.7;
        squish(letters[st.at], st.h > 70 ? 1.6 : 1);
      }
    }
    st.raf = requestAnimationFrame(tick);
  };
  requestAnimationFrame(() => { place(spot(0).x, spot(0).y, 1, 1, 0); st.last = performance.now(); st.raf = requestAnimationFrame(tick); });
}

const GEAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#b9b9c4" stroke="#000" stroke-width="1.3" stroke-linejoin="round" d="M10.3 2.5h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9-2.6-.5v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8z"/><circle cx="12" cy="12" r="3.4" fill="#2a2a30" stroke="#000" stroke-width="1.3"/></svg>`;

// round icon button with a small label under it (+ optional red badge)
export function iconBtn(label, icon, color, fn, badge) {
  const b = document.createElement("button");
  b.className = "ico btn";
  b.innerHTML = `<i class="icb">${icon === "gear" ? GEAR : `<img src="img/${icon}.webp" alt="">`}</i><b></b>`;
  b.querySelector("b").textContent = label;
  b.style.setProperty("--c", color);
  if (badge != null && badge !== false) { const d = document.createElement("span"); d.className = "dot"; d.textContent = badge === true ? "!" : badge; b.appendChild(d); b.classList.add("ready"); }
  b.addEventListener("click", (e) => { e.stopPropagation(); fn(b); });
  return b;
}
