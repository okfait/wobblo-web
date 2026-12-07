// SAGA MAP: the levels as one long winding road you swipe through sideways (level 1 on the left).
// Plus the level cards (start / complete / failed) that pop up over the map or the cup.
// Pure DOM + inline SVG, Wobblo look (dark, blobs, chapter colours). game.js feeds it the save data.
import { C } from "./config.js";
import { LV } from "./levels.js";
import { drawPreview, FONT } from "./render.js";
import { CH } from "./chest.js";

const STEP = 104;      // space between two levels, measured along the road
const GAP = 170;       // extra road between chapters (room for the chapter sign)
const PADR = 200;
const STAR = `<svg viewBox="0 0 24 24"><path d="M12 1.8l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.6l-6.2 3.3 1.2-6.9-5-4.9 6.9-1z"/></svg>`;
const LOCK = `<svg viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2h.5A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10zm2.5 0h5V8a2.5 2.5 0 0 0-5 0z"/></svg>`;
const CROWN = `<svg viewBox="0 0 24 24"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5z"/></svg>`;
const CHECK = `<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CROSS = `<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/></svg>`;
const CLIP = `<svg viewBox="0 0 24 24"><path d="M9 3.5h6a1 1 0 0 1 1 1V6h1.5A1.5 1.5 0 0 1 19 7.5v12a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-12A1.5 1.5 0 0 1 6.5 6H8V4.5a1 1 0 0 1 1-1zm.5 2V7h5V5.5zM8 11h8v1.8H8zm0 3.6h5.5v1.8H8z"/></svg>`;
const ARROW = `<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// a real Wobblo blob drawn on a small canvas (cssW x cssH)
export function blobCanvas(cvs, look, level, cssW, cssH, rot = -8) {
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  cvs.width = Math.round(cssW * dpr); cvs.height = Math.round(cssH * dpr);
  cvs.style.width = cssW + "px"; cvs.style.height = cssH + "px";
  try { drawPreview(cvs, look || {}, level, 1.2, rot); } catch (e) { /* decoration only */ }
  return cvs;
}
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ------------------------------------------------------------------ geometry
// the road is one smooth, gentle wave through the middle of the screen; levels sit on it at equal distances along the road.
// Kept soft on purpose: max slope ~50deg and wide round turns (geo: the old one zig-zagged in sharp V's).
function geometry(H) {
  const lo = Math.min(H * 0.22, 150), hi = H - Math.min(H * 0.16, 118);
  const mid = (lo + hi) / 2, amp = Math.max(30, (hi - lo) * 0.31);
  const lam = Math.max(520, Math.min(1100, 2 * Math.PI * amp / Math.tan(50 * Math.PI / 180))); // wavelength
  const k = 2 * Math.PI / lam;
  // a slow swell in the height so every chapter's curve looks a bit different (too slow to make bends sharper)
  const fy = (x) => mid + amp * Math.sin(k * x + 1.9) * (0.9 + 0.1 * Math.sin(k * 0.37 * x + 0.7));
  const samp = [];
  let x = -60, sLen = 0, px = x, py = fy(x);
  const want = [];
  let at = 230; // road before level 1 (room for the first chapter sign)
  for (let n = 1; n <= LV.COUNT; n++) {
    if (n > 1 && (n - 1) % LV.PER === 0) at += GAP;
    want.push(at);
    at += STEP;
  }
  const pts = [];
  const endLen = want[want.length - 1];
  let endX = null;
  while (endX == null || x < endX + PADR + 60) {
    const y = fy(x);
    sLen += Math.hypot(x - px, y - py);
    samp.push({ x, y, s: sLen });
    while (pts.length < want.length && sLen >= want[pts.length]) pts.push({ x, y, n: pts.length + 1, s: sLen });
    if (endX == null && sLen >= endLen) endX = x;
    px = x; py = y; x += 2;
  }
  const W = endX + PADR;
  return { pts, samp, W, H, mid, amp, lo, hi, fy };
}
// smooth curve (cubic beziers that follow the road's own slope) between two road lengths
function pathPart(G, s0, s1) {
  const dy = (x) => (G.fy(x + 0.5) - G.fy(x - 0.5));
  let d = "", prev = null;
  const S = G.samp, last = S.length - 1;
  for (let i = 0; i <= last; i++) {
    const p = S[i];
    if (p.s < s0 || p.s > s1) continue;
    const next = S[Math.min(last, i + 1)];
    // one point every ~14px of x, plus always the last one in range
    if (prev && i % 7 && next.s <= s1 && i < last) continue;
    if (!prev) d = "M" + p.x.toFixed(1) + "," + p.y.toFixed(1);
    else {
      const h = (p.x - prev.x) / 3;
      d += "C" + (prev.x + h).toFixed(1) + "," + (prev.y + dy(prev.x) * h).toFixed(1) + " " + (p.x - h).toFixed(1) + "," + (p.y - dy(p.x) * h).toFixed(1) + " " + p.x.toFixed(1) + "," + p.y.toFixed(1);
    }
    prev = p;
  }
  return d;
}
function atLen(G, s) {
  const S = G.samp;
  let lo = 0, hi = S.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m].s < s) lo = m; else hi = m; }
  return S[hi];
}
// road height at any x (for placing signs + scenery away from it)
const roadY = (G, x) => G.fy(x);

// ------------------------------------------------------------------ the map
let last = null; // last build options, for resizes
let rebuildT = 0;
window.addEventListener("resize", () => {
  clearTimeout(rebuildT);
  rebuildT = setTimeout(() => { if (last && last.root.isConnected && last.root.offsetParent) buildMap(last.root, { ...last, just: 0, keep: true }); }, 120);
});

export function buildMap(root, o) {
  const prevScroll = root.querySelector(".sgScroll");
  const prevFrac = prevScroll ? (prevScroll.scrollLeft + prevScroll.clientWidth / 2) / prevScroll.scrollWidth : null;
  last = { ...o, root };
  root.innerHTML = "";
  const palette = (o.look && o.look.colors && o.look.colors.palette) || C.COLORS;
  const done = o.done;
  const cur = Math.min(LV.COUNT, done + 1);

  // top bar
  const bar = el("div", "sgBar");
  const back = el("button", "sgBack", ARROW);
  back.setAttribute("aria-label", "back");
  back.addEventListener("click", (e) => { e.stopPropagation(); o.onBack(); });
  const title = el("div", "sgTitle", `<b></b><small></small>`);
  const tot = el("div", "sgTot", STAR + `<span></span>`);
  tot.querySelector("span").textContent = o.total + "/" + LV.COUNT * 3;
  const stats = el("button", "sgStats", CLIP + `<span>stats</span>`);
  stats.setAttribute("aria-label", "copy my stats");
  stats.addEventListener("click", (e) => { e.stopPropagation(); o.onStats && o.onStats(); });
  bar.append(back, title, stats, tot);

  const sc = el("div", "sgScroll");
  root.append(bar, sc);
  const H = Math.max(300, sc.clientHeight || root.clientHeight - 64);
  const G = geometry(H);
  const map = el("div", "sgMap");
  map.style.width = G.W + "px";
  map.style.height = H + "px";
  sc.appendChild(map);
  // a chest on the road right after every chapter's boss
  const chestAt = LV.CHAPTERS.map((ch, c) => atLen(G, G.pts[(c + 1) * LV.PER - 1].s + 118));

  // chapter areas. Every chapter is its own layer (only the ones near the screen are shown: 300 levels is a lot of map)
  const chX = LV.CHAPTERS.map((ch, c) => {
    const a = c === 0 ? 0 : (G.pts[c * LV.PER - 1].x + G.pts[c * LV.PER].x) / 2;
    const b = c === LV.CHAPTERS.length - 1 ? G.W : (G.pts[(c + 1) * LV.PER - 1].x + G.pts[(c + 1) * LV.PER].x) / 2;
    return [a, b];
  });
  const gateX = LV.CHAPTERS.map((ch, c) => c === 0 ? Math.max(92, G.pts[0].x - 70) : (G.pts[c * LV.PER - 1].x + G.pts[c * LV.PER].x) / 2);
  const chOf = (x) => { const c = chX.findIndex(([a, b]) => x >= a && x < b); return c < 0 ? (x < 0 ? 0 : LV.CHAPTERS.length - 1) : c; };
  const layers = LV.CHAPTERS.map((ch, c) => {
    const ly = el("div", "sgCh");
    ly.style.cssText = `width:${G.W}px;height:${H}px;--c:${ch.color}`;
    const far = el("div", "sgFar");
    far.style.cssText = `width:${G.W}px;height:${H}px`;
    ly.appendChild(far);
    ly.far = far;
    map.appendChild(ly);
    return ly;
  });
  LV.CHAPTERS.forEach((ch, c) => {
    const [a, b] = chX[c];
    const open = c * LV.PER + 1 <= cur;
    const zone = el("div", "sgZone" + (open ? "" : " off"));
    zone.style.cssText = `left:${a}px;width:${b - a}px;--c:${ch.color}`;
    layers[c].appendChild(zone);
    // light from above: soft beams in the chapter colour
    const r = rng(c * 131 + 5);
    for (let k = 0; k < 2; k++) {
      const beam = el("div", "beam" + (open ? "" : " off"));
      beam.style.cssText = `left:${a + (b - a) * (0.2 + 0.5 * k + r() * 0.15)}px;height:${Math.round(H * 0.9)}px;animation-delay:${(-r() * 9).toFixed(2)}s;rotate:${(12 + r() * 14).toFixed(1)}deg`;
      layers[c].appendChild(beam);
    }
    scenery(layers[c], G, c, a, b, palette, open, gateX);
    // light motes drifting up through the chapter
    for (let k = 0; k < Math.round((b - a) / 110); k++) {
      const m = el("div", "mote" + (open ? "" : " off"));
      const z = 3 + r() * 4;
      m.style.cssText = `left:${a + r() * (b - a)}px;top:${H * (0.15 + r() * 0.8)}px;width:${z}px;height:${z}px;animation-delay:${(-r() * 12).toFixed(2)}s;animation-duration:${(9 + r() * 8).toFixed(2)}s`;
      layers[c].appendChild(m);
    }
  });
  // far layer: huge faint blobs that drift slower than the road when you swipe (depth)
  {
    const r = rng(4242);
    for (let x = 60; x < G.W; x += 150 + r() * 120) {
      const lv = 6 + Math.floor(r() * 5), d = Math.round(C.RAD[lv] * 2 * (1.3 + r() * 0.8));
      const c = chOf(x);
      const e = el("div", "farb");
      e.style.cssText = `left:${x - d / 2}px;top:${(r() < 0.5 ? G.lo * 0.2 : H * 0.45) + r() * H * 0.3 - d / 2}px;width:${d}px;height:${d}px;--c:${LV.CHAPTERS[c].color};animation-delay:${(-r() * 8).toFixed(2)}s`;
      layers[c].far.appendChild(e);
    }
  }
  // goo ground along the bottom: overlapping blobs in the chapter colour
  {
    const r = rng(99);
    for (let x = -40; x < G.W + 60; x += 46 + r() * 40) {
      const c = chOf(x);
      const open = c * LV.PER + 1 <= cur;
      const rad = 44 + r() * 54;
      const e = el("div", "gb" + (open ? "" : " off"));
      e.style.cssText = `left:${x - rad}px;top:${H - rad * 0.62 - 6}px;width:${rad * 2}px;height:${rad * 2}px;--c:${LV.CHAPTERS[c].color};animation-delay:${(-r() * 5).toFixed(2)}s`;
      layers[c].appendChild(e);
    }
  }

  // the road: one svg per chapter (a single 30 000px wide one is too much for phones)
  const curS = G.pts[cur - 1].s;
  const sOf = (x) => { let i = 0; while (i < G.samp.length - 1 && G.samp[i].x < x) i++; return G.samp[i].s; };
  const svgs = LV.CHAPTERS.map((ch, c) => {
    const [a, b] = chX[c];
    // each chapter's svg covers exactly its own stretch (cut clean at the edges) so the roads join without a seam
    const x0 = Math.floor(a), w = Math.ceil(b) - x0;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "sgRoad");
    svg.setAttribute("width", w); svg.setAttribute("height", H);
    svg.setAttribute("viewBox", `${x0} 0 ${w} ${H}`);
    svg.style.left = x0 + "px";
    svg.style.overflow = "hidden";
    const s0 = sOf(x0 - 40), s1 = sOf(x0 + w + 40);
    const d = pathPart(G, s0, s1);
    const walk = curS > s0 ? `<path d="${pathPart(G, s0, Math.min(s1, curS))}" class="walk" style="stroke:${ch.color}"/>` : "";
    svg.innerHTML = `<path d="${d}" class="edge"/><path d="${d}" class="base"/>${walk}<path d="${d}" class="lane"/>`;
    layers[c].appendChild(svg);
    return svg;
  });
  // little stepping dots between levels
  const dotsBetween = (s0, s1, lit, col, c) => {
    const n = Math.max(1, Math.round((s1 - s0) / 30) - 1);
    for (let kk = 1; kk <= n; kk++) {
      const p = atLen(G, s0 + (s1 - s0) * kk / (n + 1));
      const cc = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      cc.setAttribute("cx", p.x.toFixed(1)); cc.setAttribute("cy", p.y.toFixed(1)); cc.setAttribute("r", 4.2);
      cc.setAttribute("class", lit ? "dot lit" : "dot");
      if (lit) { cc.style.fill = col; cc.style.color = col; }
      svgs[c != null ? c : chOf(p.x)].appendChild(cc);
    }
  };
  dotsBetween(30, G.pts[0].s - 20, true, LV.CHAPTERS[0].color, 0);
  for (let i = 0; i < G.pts.length - 1; i++) {
    const n = i + 1;
    dotsBetween(G.pts[i].s + 22, G.pts[i + 1].s - 22, n < cur, LV.CHAPTERS[Math.floor(i / LV.PER)].color);
  }

  // chapter signs, in the gap between chapters, above or below the road (whichever has room)
  LV.CHAPTERS.forEach((ch, c) => {
    const first = c * LV.PER + 1;
    const x = gateX[c];
    const sign = el("div", "sgSign" + (first <= cur ? "" : " off") + (H < 430 ? " mini" : ""));
    sign.style.cssText = `left:${x}px;--c:${ch.color}`;
    let got = 0;
    for (let i = 0; i < LV.PER; i++) got += o.stars(first + i);
    sign.innerHTML = `<small></small><b></b><p></p><i>${first <= cur ? STAR + "<span></span>" : LOCK + "<span></span>"}</i>`;
    sign.querySelector("small").textContent = "chapter " + (c + 1);
    sign.querySelector("b").textContent = ch.name;
    sign.querySelector("p").textContent = ch.desc;
    sign.querySelector("i span").textContent = first <= cur ? got + "/" + LV.PER * 3 : "beat level " + (first - 1);
    if (got === LV.PER * 3) sign.classList.add("full");
    if (o.reveal === c) sign.classList.add("fogged");
    layers[c].appendChild(sign);
    const h = sign.offsetHeight || 110, w = (sign.offsetWidth || 164) + 8;
    // find a free spot near the gate: not on the road, not on a level (or its stars / your blob)
    const free = (sx, top) => {
      if (top < 6 || top + h > H - 40 || sx - w / 2 < 4 || sx + w / 2 > G.W - 4) return false;
      for (const p of G.pts) if (Math.abs(p.x - sx) < w / 2 + 40 && p.y > top - 42 && p.y < top + h + 105) return false;
      for (const p of chestAt) if (Math.abs(p.x - sx) < w / 2 + 42 && p.y > top - 30 && p.y < top + h + 70) return false;
      for (let xx = sx - w / 2 - 14; xx <= sx + w / 2 + 14; xx += 8) { const ry = G.fy(xx); if (ry > top - 26 && ry < top + h + 26) return false; }
      return true;
    };
    let best = null;
    for (let k = 0; k <= 24 && !best; k++) {
      for (const dx of k ? [k * 14, -k * 14] : [0]) {
        const sx = x + dx;
        let mn = Infinity, mx = -Infinity;
        for (let xx = sx - w / 2 - 14; xx <= sx + w / 2 + 14; xx += 8) { const ry = G.fy(xx); mn = Math.min(mn, ry); mx = Math.max(mx, ry); }
        const tries = [[true, mn - 36 - h], [false, mx + 36]];
        for (const [up, top] of tries) if (free(sx, top)) { best = { sx, top, up }; break; }
        if (best) break;
      }
    }
    if (!best) { const up = G.fy(x) > G.mid; best = { sx: x, top: up ? 8 : H - h - 44, up }; }
    sign.style.left = best.sx + "px";
    sign.classList.add(best.up ? "up" : "down");
    sign.style.top = best.top + "px";
    const ry = G.fy(best.sx);
    const post = Math.max(0, (best.up ? ry - (best.top + h) : best.top - ry) - 17);
    sign.style.setProperty("--post", (post > 120 ? 0 : post) + "px");
  });
  // end of the road
  const endX = G.W - PADR / 2 + 10, endY = roadY(G, endX);
  const fin = el("div", "sgSign fin" + (done >= LV.COUNT ? "" : " off") + (endY > G.mid - 10 ? " up" : " down"));
  fin.style.cssText = `left:${endX}px;--c:#ffcf40;` + (endY > G.mid - 10 ? `bottom:${H - endY + 30}px` : `top:${endY + 30}px`);
  fin.innerHTML = `<img src="img/board_trophy.webp" alt=""><b>the summit</b><p>beat all ${LV.COUNT} levels</p>`;
  layers[layers.length - 1].appendChild(fin);

  // chapter chests (game.js says which are locked / ready to open / already opened)
  const chests = [];
  if (o.chest) LV.CHAPTERS.forEach((ch, c) => {
    const st = o.chest(c), p = chestAt[c];
    const b = CH.node(ch.color, st);
    b.style.left = p.x + "px"; b.style.top = p.y + "px";
    b.setAttribute("aria-label", "chapter " + (c + 1) + " chest");
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      if (sc.dataset.drag === "1") return;
      o.onChestTap && o.onChestTap(c, b.dataset.st, b);
    });
    b.dataset.st = st;
    layers[c].appendChild(b);
    chests[c] = b;
  });
  // a new area that's about to be revealed sits under fog until the reveal
  let fog = null;
  const rv = o.reveal;
  if (rv != null && rv < LV.CHAPTERS.length) {
    const [a, b] = chX[rv];
    fog = el("div", "sgFog");
    fog.style.cssText = `left:${a - 20}px;width:${b - a + 900}px;height:${H}px;--c:${LV.CHAPTERS[rv].color}`;
    const r = rng(rv * 7 + 3);
    for (let k = 0; k < 6; k++) {
      const z = 140 + r() * 200, fb = el("i", "fogb");
      fb.style.cssText = `left:${(b - a) * (k + r()) / 6 - z / 2}px;top:${H * (0.1 + r() * 0.7) - z / 2}px;width:${z}px;height:${z}px;animation-delay:${(-r() * 8).toFixed(2)}s`;
      fog.appendChild(fb);
    }
    map.appendChild(fog);
  }

  // level nodes (they pop in one after another, starting from where you are)
  const nodes = [];
  const startX = G.pts[(o.just && o.just < cur ? o.just : cur) - 1].x;
  for (const p of G.pts) {
    const n = p.n, dd = LV.get(n), ch = LV.CHAPTERS[dd.chapter];
    const st = o.stars(n);
    const open = n <= cur;
    const b = el("button", "sn" + (st ? " done" : "") + (n === cur && n > done ? " cur" : "") + (open ? "" : " locked") + (dd.boss ? " boss" : ""));
    b.style.cssText = `left:${p.x}px;top:${p.y}px;--c:${ch.color};--d:${Math.min(0.55, Math.abs(p.x - startX) / 900).toFixed(2)}s`;
    b.innerHTML = `<b></b>` + (open ? "" : `<i class="lk">${LOCK}</i>`) + (dd.boss ? `<i class="cr">${CROWN}</i>` : "") +
      (st ? `<span class="sst">${[0, 1, 2].map((i) => `<i class="${i < st ? "on" : ""}">${STAR}</i>`).join("")}</span>` : "");
    b.querySelector("b").textContent = n;
    b.setAttribute("aria-label", "level " + n + (open ? "" : " (locked)"));
    b.addEventListener("click", () => {
      if (sc.dataset.drag === "1") return;
      if (!o.onPick(n, open)) { b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); }
    });
    layers[dd.chapter].appendChild(b);
    nodes[n] = b;
    if (fog && dd.chapter === rv) b.classList.add("fogged");
    // done levels sit in a little pool of their chapter's light
    if (st) { const gl = el("div", "snGlow" + (st === 3 ? " full" : "")); gl.style.cssText = `left:${p.x}px;top:${p.y}px;--c:${ch.color}`; layers[dd.chapter].appendChild(gl); }
  }

  // "you are here": your own blob, bouncing over the next level
  const you = el("div", "sgYou");
  const cvs = document.createElement("canvas");
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  cvs.width = Math.round(54 * dpr); cvs.height = Math.round(44 * dpr);
  try { drawPreview(cvs, o.look || {}, Math.max(1, Math.min(10, o.best || 3)), 1.25, -6); } catch (e) { /* preview is just decoration */ }
  you.appendChild(cvs);
  you.appendChild(el("i", "", ""));
  const spot = el("div", "sgSpot");
  you.prepend(spot);
  map.appendChild(you);
  const at = (n) => { const p = G.pts[n - 1]; return [p.x, p.y]; };
  const place = (n) => { const [x, y] = at(n); you.style.transform = `translate(${x}px, ${y}px)`; };
  const youN = o.just && o.just < cur ? o.just : cur;
  place(youN);
  if (done >= LV.COUNT) you.style.display = "none";

  // title follows the chapter in the middle of the screen
  let shownC = -1;
  const setTitle = () => {
    const cx = sc.scrollLeft + sc.clientWidth / 2;
    let c = chX.findIndex(([a, b]) => cx >= a && cx < b);
    if (c < 0) c = cx < 0 ? 0 : LV.CHAPTERS.length - 1;
    if (c !== shownC) {
      shownC = c;
      const ch = LV.CHAPTERS[c];
      title.querySelector("b").textContent = ch.name;
      title.querySelector("b").style.color = ch.color;
      title.querySelector("small").textContent = "chapter " + (c + 1) + " of " + LV.CHAPTERS.length;
    }
    const [x] = at(cur);
    const off = x < sc.scrollLeft + 30 || x > sc.scrollLeft + sc.clientWidth - 30;
    goBtn.classList.toggle("show", off && done < LV.COUNT);
    goBtn.classList.toggle("left", x < sc.scrollLeft);
  };
  const goBtn = el("button", "sgGo", ARROW + `<span></span>`);
  goBtn.querySelector("span").textContent = "level " + cur;
  goBtn.addEventListener("click", (e) => { e.stopPropagation(); o.onTap && o.onTap(); sc.scrollTo({ left: at(cur)[0] - sc.clientWidth / 2, behavior: "smooth" }); });
  root.appendChild(goBtn);
  let shownSet = "";
  const parallax = () => {
    const l = sc.scrollLeft, r = l + sc.clientWidth;
    let key = "";
    layers.forEach((ly, c) => {
      // the far blobs drift at 45% speed, so they can come from up to ~0.8 screens away: show a margin
      const on = chX[c][1] > l - 700 && chX[c][0] < r + 700;
      key += on ? "1" : "0";
      if (on) ly.far.style.transform = `translateX(${((l + sc.clientWidth / 2 - (chX[c][0] + chX[c][1]) / 2) * 0.45).toFixed(1)}px)`;
    });
    if (key !== shownSet) { shownSet = key; layers.forEach((ly, c) => { ly.style.display = key[c] === "1" ? "" : "none"; }); }
  };
  sc.addEventListener("scroll", () => { setTitle(); parallax(); }, { passive: true });

  // mouse: drag to scroll + wheel scrolls sideways (phones just swipe)
  let drag = null;
  sc.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag = { x: e.clientX, s: sc.scrollLeft, moved: false };
    sc.dataset.drag = "0";
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 6) { drag.moved = true; sc.dataset.drag = "1"; sc.classList.add("grab"); }
    if (drag.moved) sc.scrollLeft = drag.s - dx;
  });
  window.addEventListener("pointerup", () => {
    if (!drag) return;
    drag = null; sc.classList.remove("grab");
    setTimeout(() => { sc.dataset.drag = "0"; }, 0);
  });
  sc.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { sc.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });

  // where to start
  if (o.keep && prevFrac != null) sc.scrollLeft = prevFrac * sc.scrollWidth - sc.clientWidth / 2;
  else sc.scrollLeft = at(youN)[0] - sc.clientWidth / 2;
  setTitle(); parallax();

  // just beat a level: stars pop on it, your blob hops to the next one, next level unlocks
  // the fog over a new area lifts (left to right), its levels + sign pop in as the light edge passes them
  const liftFog = (then) => {
    if (!fog) { then && then(); return; }
    const [a, b] = chX[rv];
    const dur = 1.7, dx = b - a + 280;
    sc.scrollTo({ left: a - sc.clientWidth * 0.3, behavior: "smooth" });
    fog.style.setProperty("--dur", dur + "s");
    fog.style.setProperty("--dx", dx + "px");
    requestAnimationFrame(() => fog.classList.add("go"));
    const lead = 260; // the soft edge is ahead of the fog box
    const when = (x) => Math.max(0, Math.min(dur, ((x - a + lead * 0.4) / dx) * dur));
    root.querySelectorAll(".fogged").forEach((e) => {
      const x = parseFloat(e.style.left) || a;
      e.style.setProperty("--rd", (when(x) * 0.9).toFixed(2) + "s");
      e.classList.remove("fogged");
      e.classList.add("rv");
    });
    const ch = LV.CHAPTERS[rv];
    o.onReveal && o.onReveal(rv);
    setTimeout(() => {
      const nw = el("div", "sgNew", `<small>new area unlocked</small><b></b><p></p>`);
      nw.style.setProperty("--c", ch.color);
      nw.querySelector("b").textContent = ch.name;
      nw.querySelector("p").textContent = ch.desc;
      root.appendChild(nw);
      setTimeout(() => { nw.classList.add("out"); setTimeout(() => nw.remove(), 420); }, 3000);
    }, 350);
    setTimeout(() => { fog.classList.add("done"); setTimeout(() => { fog.remove(); fog = null; }, 450); then && then(); }, dur * 1000 + 150);
  };
  // a chest opens right here (just beat a chapter's boss): scroll to it, let game.js run the big moment, then the reveal
  const chestSeq = (then) => {
    const cc = o.chestNow, cb = chests[cc];
    if (cc == null || !cb) { then(); return; }
    const p = chestAt[cc];
    sc.scrollTo({ left: p.x - sc.clientWidth / 2, behavior: "smooth" });
    setTimeout(() => {
      cb.classList.add("opened");
      o.onChestTap && o.onChestTap(cc, "ready", cb, () => liftFog(then));
    }, 650);
  };

  if (o.just && nodes[o.just]) {
    const jb = nodes[o.just];
    jb.querySelectorAll(".sst i").forEach((s, i) => { s.style.animationDelay = 0.25 + i * 0.18 + "s"; s.classList.add("pop"); });
    if (o.just < cur) {
      const nb = nodes[cur];
      nb.classList.add("pre");
      setTimeout(() => chestSeq(() => {
        const [x0, y0] = at(o.just), [x1, y1] = at(cur);
        sc.scrollTo({ left: x1 - sc.clientWidth / 2, behavior: "smooth" });
        const hop = you.animate([
          { transform: `translate(${x0}px, ${y0}px)` },
          { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 70}px)`, offset: 0.5 },
          { transform: `translate(${x1}px, ${y1}px)` },
        ], { duration: 650, easing: "cubic-bezier(.45,0,.55,1)" });
        place(cur);
        hop.onfinish = () => {
          nb.classList.remove("pre");
          nb.classList.add("unlock");
          o.onHop && o.onHop(nb);
        };
      }), 950);
    } else if (o.chestNow != null) setTimeout(() => chestSeq(() => o.onHop && o.onHop(null)), 950);
    else if (o.onHop) setTimeout(() => o.onHop(null), 900);
  }
  // turn a map chest into an opened one (after its reward is collected)
  const setChest = (c, st) => {
    const old = chests[c];
    if (!old) return;
    const nb = CH.node(LV.CHAPTERS[c].color, st);
    nb.style.cssText = old.style.cssText;
    nb.dataset.st = st;
    nb.setAttribute("aria-label", old.getAttribute("aria-label"));
    nb.addEventListener("click", (e) => { e.stopPropagation(); if (sc.dataset.drag === "1") return; o.onChestTap && o.onChestTap(c, nb.dataset.st, nb); });
    if (st === "open") nb.classList.add("opened");
    old.replaceWith(nb);
    chests[c] = nb;
  };
  return { scroller: sc, setChest };
}

// scenery per chapter, all made of faint blobs (same look as the game), kept away from the road.
// Each chapter's theme (LV.theme) picks the look: shapes, stones, ice, gold, bombs, gears, portals, night sky ...
function scenery(map, G, c, a, b, palette, open, gates) {
  const r = rng(c * 977 + 31);
  const H = G.H;
  const theme = LV.theme(c);
  const add = (x, y, lv, cls, extra) => {
    const d = Math.min(120, Math.round(C.RAD[lv] * 2 * (extra && extra.k || 1)));
    const e = el("div", "deco " + (cls || "") + (open ? "" : " dim"));
    e.textContent = C.NUMS[lv];
    e.style.cssText = `left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;background:${palette[lv % palette.length]};` +
      `font:900 ${Math.round(d * 0.36)}px ${FONT};animation-delay:${(-r() * 6).toFixed(2)}s;` + (extra && extra.css || "");
    map.appendChild(e);
    return e;
  };
  const fx = (cls, x, y, css) => {
    const e = el("div", cls + (open ? "" : " dim"));
    e.style.cssText = `left:${x}px;top:${y}px;animation-delay:${(-r() * 8).toFixed(2)}s;` + (css || "");
    map.appendChild(e);
    return e;
  };
  // spot in the empty band above or below the road
  const spot = (x, size, w = size) => {
    if (gates.some((g) => Math.abs(g - x) < 90 + w / 2)) return null;
    const ys = [roadY(G, x - w / 2), roadY(G, x), roadY(G, x + w / 2)];
    const top = Math.min(...ys), bot = Math.max(...ys);
    const upRoom = top - 70 - size, downRoom = H - bot - 70 - size;
    if (upRoom < 10 && downRoom < 10) return null;
    if (upRoom > downRoom) return 10 + size / 2 + r() * Math.max(0, upRoom - 10);
    return bot + 70 + size / 2 + r() * Math.max(0, downRoom - 10);
  };
  const LVS = { basic: [0, 1, 2, 3, 1, 2], floor: [1, 2, 3, 4], cup: [2, 3, 4, 5], shape: [3, 4, 5, 6], weather: [6, 7, 8, 9], stone: [5, 7, 9, 10, 11] }[theme] || [3, 4, 5, 6, 7, 8];
  const count = Math.round((b - a) / 120);
  const SH = (size, i) => ["border-radius:24%;", "border-radius:999px;width:" + Math.round(size * 1.7) + "px;margin-left:" + Math.round(-size * 0.35) + "px;", "border-radius:0;clip-path:polygon(50% 4%,98% 92%,2% 92%);"][i % 3];
  for (let i = 0; i < count; i++) {
    const x = a + 40 + (b - a - 80) * (i + r() * 0.8) / count;
    const lv = LVS[Math.floor(r() * LVS.length)];
    const size = C.RAD[lv] * 2;
    if (theme === "floor" && i % 2 === 0) {
      // pattern pile: little pyramids of blobs
      const y = spot(x, 90, 150);
      if (y == null) continue;
      const s = C.RAD[1] * 2 - 4;
      [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [1, 2]].forEach(([cx, cy], k) => add(x + (cx - 1) * s, y + 22 - cy * (s - 6), [3, 2, 3, 1, 1, 0][k], "still"));
      continue;
    }
    if (theme === "move" && i % 2 === 0) {
      // gears turning
      const z = 50 + r() * 50, y = spot(x, z);
      if (y == null) continue;
      fx("gear", x - z / 2, y - z / 2, `width:${z}px;height:${z}px;animation-duration:${(6 + r() * 6).toFixed(1)}s;animation-direction:${i % 4 ? "normal" : "reverse"}`);
      continue;
    }
    if (theme === "portal" && i % 2 === 0) {
      const z = 56 + r() * 40, y = spot(x, z);
      if (y == null) continue;
      fx("ring", x - z / 2, y - z / 2, `width:${z}px;height:${z}px;--rc:${i % 4 ? "#ff7af5" : "#5fd8ff"}`);
      continue;
    }
    const y = spot(x, size);
    if (y == null) continue;
    let cls = theme === "weather" ? "float" : theme === "stone" ? "big" : "wob";
    let css = "";
    if (theme === "shape") css = SH(size, i);
    if (theme === "stone" && i % 3 !== 1) css = "background:#5a5a6a;color:transparent;border-radius:38% 46% 42% 50%;";
    if (theme === "ice") { css = "background:rgba(170,230,255,.55);color:rgba(255,255,255,.95);box-shadow:inset 0 0 0 4px rgba(235,252,255,.8),0 0 24px rgba(140,220,255,.35);"; cls = "still"; }
    if (theme === "gold") { css = "background:radial-gradient(circle at 35% 30%,#fff3b0,#ffcf40 45%,#c98500);color:#7a4a00;box-shadow:0 0 26px rgba(255,210,64,.45);"; cls = "wob glint"; }
    if (theme === "bomb") css = `box-shadow:0 0 0 5px rgba(255,60,80,.55),0 0 22px rgba(255,60,80,.35);`;
    if (theme === "dark") { css = "filter:brightness(.55);box-shadow:0 0 30px color-mix(in srgb, var(--c) 40%, transparent);"; cls = "float"; }
    if (theme === "mix" || theme === "summit") css = i % 4 === 0 ? SH(size, i) : i % 4 === 2 ? "box-shadow:0 0 0 4px rgba(235,252,255,.7);" : "";
    const e = add(x, y, lv, cls, { css });
    if (theme === "bomb") { const f = el("i", "fuse"); e.appendChild(f); }
  }
  // weather: rain + bubbles
  if (theme === "weather") {
    for (let i = 0; i < Math.round((b - a) / 40); i++) fx("rain", a + r() * (b - a), -40, `animation-delay:${(-r() * 2).toFixed(2)}s;animation-duration:${(0.9 + r() * 0.7).toFixed(2)}s`);
    for (let i = 0; i < Math.round((b - a) / 70); i++) {
      const z = 6 + r() * 12;
      fx("bub", a + r() * (b - a), H + 20, `width:${z}px;height:${z}px;animation-delay:${(-r() * 9).toFixed(2)}s;animation-duration:${(7 + r() * 6).toFixed(2)}s;top:auto;bottom:-20px`);
    }
  }
  // snow for ice + the summit
  if (theme === "ice" || theme === "summit") {
    for (let i = 0; i < Math.round((b - a) / 30); i++) {
      const z = 3 + r() * 5;
      fx("snow", a + r() * (b - a), -20, `width:${z}px;height:${z}px;animation-duration:${(6 + r() * 7).toFixed(2)}s;--dx:${Math.round(-40 + r() * 80)}px`);
    }
  }
  // gold: twinkles
  if (theme === "gold") for (let i = 0; i < Math.round((b - a) / 60); i++) fx("twinkle", a + r() * (b - a), 20 + r() * (H - 120), `animation-duration:${(1.6 + r() * 2).toFixed(2)}s`);
  // night sky: stars + a moon + fireflies
  if (theme === "dark") {
    for (let i = 0; i < Math.round((b - a) / 26); i++) { const z = 1.5 + r() * 2.5; fx("star2", a + r() * (b - a), 10 + r() * H * 0.55, `width:${z}px;height:${z}px;animation-duration:${(2 + r() * 4).toFixed(2)}s`); }
    fx("moon", a + (b - a) * (0.25 + r() * 0.5), 26 + r() * 30);
    for (let i = 0; i < Math.round((b - a) / 90); i++) fx("fly", a + r() * (b - a), H * (0.25 + r() * 0.6), `animation-duration:${(6 + r() * 6).toFixed(2)}s`);
  }
  // bombs: sparks drifting up
  if (theme === "bomb") for (let i = 0; i < Math.round((b - a) / 80); i++) fx("ember", a + r() * (b - a), H - 40 - r() * 60, `animation-duration:${(4 + r() * 4).toFixed(2)}s`);
  // conveyor: moving belts
  if (theme === "belt") for (let i = 0; i < 3; i++) {
    const x = a + (b - a) * (0.15 + i * 0.3), y = spot(x, 30, 200);
    if (y != null) fx("beltDeco", x - 100, y - 12, `animation-direction:${i % 2 ? "reverse" : "normal"}`);
  }
}

// ------------------------------------------------------------------ level cards
let cardEl = null, cardT = 0;
export function closeCard() {
  if (!cardEl || !cardEl.classList.contains("show")) return;
  cardEl.classList.add("out");
  clearTimeout(cardT);
  cardT = setTimeout(() => { cardEl.className = ""; cardEl.innerHTML = ""; }, 200);
}
export function cardOpen() { return !!(cardEl && cardEl.classList.contains("show")); }

// o: { color, ribbon, ribbonColor, fail, stars (already had), starsAnim (pop in this many), onStar(i, el), rows:[{icon,text,side,mark}],
//      line, coins, coinsLabel, extra:[els], buttons:[el | [el, el]], onClose }
// stars pop in after the "level done" sound's big hit (~0.6s in), so they don't land on top of it
const STAR0 = 1000, STARGAP = 420;
export function openCard(o) {
  if (!cardEl) { cardEl = el("div"); cardEl.id = "card"; document.body.appendChild(cardEl); }
  clearTimeout(cardT);
  cardEl.innerHTML = "";
  cardEl.className = "show" + (o.fail ? " fail" : "") + (o.win ? " win" : "") + (o.cls ? " " + o.cls : "");
  const box = el("div", "cbox");
  box.style.setProperty("--c", o.ribbonColor || o.color);
  box.style.setProperty("--cc", o.color);
  cardEl.appendChild(box);
  cardEl.onclick = (e) => { if (e.target === cardEl && o.onClose) o.onClose(); };

  const rib = el("div", "ribbon");
  rib.appendChild(el("span")).textContent = o.ribbon;
  if (o.ribbon && o.ribbon.length >= 14) rib.classList.add("long");
  // two little blobs peeking out from behind the ribbon
  const ears = o.ears || [0, 1];
  const eL = el("div", "ear l"), eR = el("div", "ear r");
  eL.appendChild(blobCanvas(document.createElement("canvas"), o.look, ears[0], 64, 52, -14));
  eR.appendChild(blobCanvas(document.createElement("canvas"), o.look, ears[1], 64, 52, 14));
  rib.append(eL, eR);
  box.append(rib);
  if (o.onClose) {
    const x = el("button", "cx", CROSS);
    x.setAttribute("aria-label", "close");
    x.addEventListener("click", (e) => { e.stopPropagation(); o.onClose(); });
    box.appendChild(x);
  }
  if (o.sub) box.appendChild(el("div", "csub")).textContent = o.sub;

  const stars = el("div", "cstars");
  const sEls = [0, 1, 2].map((i) => {
    const s = el("span", i < (o.stars || 0) ? "on" : "", STAR);
    stars.appendChild(s);
    return s;
  });
  if (!o.noStars) box.appendChild(stars);
  if (o.starsAnim) sEls.forEach((s, i) => {
    if (i >= o.starsAnim) return;
    setTimeout(() => {
      if (!s.isConnected) return;
      s.classList.add("on", "pop");
      o.onStar && o.onStar(i, s);
    }, STAR0 + i * STARGAP);
  });

  // goal tiles: big + easy to read (goal | limit)
  if (o.tiles) {
    const tl = el("div", "ctiles");
    o.tiles.forEach((t, i) => {
      const tile = el("div", "ctile" + (t.mark ? " " + t.mark : ""));
      tile.appendChild(el("small")).textContent = t.label;
      const mid = el("div", "ctm");
      if (t.word) mid.appendChild(el("span")).textContent = t.word;
      if (t.blob != null) mid.appendChild(blobCanvas(document.createElement("canvas"), o.look, t.blob, 70, 56, -6));
      if (t.big != null) mid.appendChild(el("b")).textContent = t.big;
      tile.appendChild(mid);
      if (t.foot) tile.appendChild(el("em")).textContent = t.foot;
      if (t.mark) {
        const m = el("i", "mk " + t.mark, t.mark === "ok" ? CHECK : CROSS);
        m.style.animationDelay = 0.3 + i * 0.18 + "s";
        tile.appendChild(m);
      }
      tl.appendChild(tile);
    });
    box.appendChild(tl);
  }
  if (o.chips && o.chips.length) {
    const ch = el("div", "cchips");
    o.chips.forEach((c) => { ch.appendChild(el("span")).textContent = c; });
    box.appendChild(ch);
  }
  const rows = el("div", "crows");
  (o.rows || []).forEach((rw, i) => {
    const r = el("div", "crow");
    if (rw.icon) r.appendChild(el("img")).src = "img/" + rw.icon + ".webp";
    r.appendChild(el("span")).textContent = rw.text;
    if (rw.side) r.appendChild(el("small")).textContent = rw.side;
    if (rw.mark) {
      const m = el("i", "mk " + rw.mark, rw.mark === "ok" ? CHECK : CROSS);
      m.style.animationDelay = 0.25 + i * 0.18 + "s";
      r.appendChild(m);
    }
    rows.appendChild(r);
  });
  box.appendChild(rows);
  if (o.line) box.appendChild(el("div", "cline")).textContent = o.line;
  if (o.coins) {
    const c = el("div", "ccoins", `<img src="img/p_coins1.webp" alt=""><b>+0</b><small></small>`);
    c.querySelector("small").textContent = o.coinsLabel || "";
    box.appendChild(c);
    const b = c.querySelector("b");
    if (o.coinsAnim) {
      const t0 = performance.now() + STAR0 + (o.starsAnim || 0) * STARGAP;
      const tick = (now) => {
        if (!b.isConnected) return;
        const k = Math.max(0, Math.min(1, (now - t0) / 700));
        b.textContent = "+" + Math.round(o.coins * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } else b.textContent = "+" + o.coins;
  }
  (o.extra || []).forEach((e) => box.appendChild(e));
  const btns = el("div", "cbtns");
  (o.buttons || []).forEach((b) => {
    if (Array.isArray(b)) { const r2 = el("div", "row2"); r2.append(...b.filter(Boolean)); btns.appendChild(r2); }
    else if (b) btns.appendChild(b);
  });
  box.appendChild(btns);
  return { box, stars };
}
