// SAGA MAP: the levels as one long winding road you swipe through sideways (level 1 on the left).
// Plus the level cards (start / complete / failed) that pop up over the map or the cup.
// Pure DOM + inline SVG, Wobblo look (dark, blobs, chapter colours). game.js feeds it the save data.
import { C } from "./config.js";
import { LV } from "./levels.js";
import { drawPreview, FONT } from "./render.js";

const STEP = 96;       // space between two levels
const GAP = 260;       // extra room between chapters (for the chapter sign)
const PADR = 230;
const STAR = `<svg viewBox="0 0 24 24"><path d="M12 1.8l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.6l-6.2 3.3 1.2-6.9-5-4.9 6.9-1z"/></svg>`;
const LOCK = `<svg viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2h.5A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10zm2.5 0h5V8a2.5 2.5 0 0 0-5 0z"/></svg>`;
const CROWN = `<svg viewBox="0 0 24 24"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5z"/></svg>`;
const CHECK = `<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CROSS = `<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/></svg>`;
const ARROW = `<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ------------------------------------------------------------------ geometry
function geometry(H) {
  const mid = H * 0.52;
  const amp = Math.max(36, Math.min(H * 0.3, 250, (H - 250) / 2));
  const pts = [];
  let x = GAP;
  for (let n = 1; n <= LV.COUNT; n++) {
    const p = (n - 1) % LV.PER;
    if (p === 0 && n > 1) x += GAP - STEP;
    // wavy road: two sines so it doesn't look like a perfect zigzag
    const y = mid + amp * (0.74 * Math.sin(n * 0.92 + 0.4) + 0.26 * Math.sin(n * 0.37 + 1.3));
    pts.push({ x, y, n });
    x += STEP;
  }
  const W = x - STEP + PADR;
  // road runs a bit past both ends
  const all = [{ x: -40, y: mid + amp * 0.5 }, { x: GAP * 0.45, y: mid + amp * 0.35 }, ...pts, { x: W - PADR * 0.45, y: mid - amp * 0.1 }, { x: W + 40, y: mid }];
  return { pts, all, W, H, mid, amp };
}
// catmull-rom -> cubic beziers
function segs(P) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    out.push([p1, { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }, { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }, p2]);
  }
  return out;
}
function bez(s, t) {
  const u = 1 - t;
  return {
    x: u * u * u * s[0].x + 3 * u * u * t * s[1].x + 3 * u * t * t * s[2].x + t * t * t * s[3].x,
    y: u * u * u * s[0].y + 3 * u * u * t * s[1].y + 3 * u * t * t * s[2].y + t * t * t * s[3].y,
  };
}
const pathD = (S) => "M" + S[0][0].x.toFixed(1) + "," + S[0][0].y.toFixed(1) + S.map((s) => "C" + [s[1], s[2], s[3]].map((p) => p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ")).join("");

// road height at any x (for placing signs + scenery away from it)
function roadY(G, x) {
  const P = G.all;
  for (let i = 0; i < P.length - 1; i++) if (x <= P[i + 1].x) {
    const t = (x - P[i].x) / (P[i + 1].x - P[i].x || 1);
    return P[i].y + (P[i + 1].y - P[i].y) * (0.5 - Math.cos(Math.PI * Math.max(0, Math.min(1, t))) / 2);
  }
  return G.mid;
}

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
  bar.append(back, title, tot);

  const sc = el("div", "sgScroll");
  root.append(bar, sc);
  const H = Math.max(300, sc.clientHeight || root.clientHeight - 64);
  const G = geometry(H);
  const map = el("div", "sgMap");
  map.style.width = G.W + "px";
  map.style.height = H + "px";
  sc.appendChild(map);

  // chapter areas: soft colour glow + scenery made of blobs
  const chX = LV.CHAPTERS.map((ch, c) => {
    const a = c === 0 ? 0 : (G.pts[c * LV.PER - 1].x + G.pts[c * LV.PER].x) / 2;
    const b = c === LV.CHAPTERS.length - 1 ? G.W : (G.pts[(c + 1) * LV.PER - 1].x + G.pts[(c + 1) * LV.PER].x) / 2;
    return [a, b];
  });
  const gateX = LV.CHAPTERS.map((ch, c) => c === 0 ? G.pts[0].x - GAP / 2 - 6 : (G.pts[c * LV.PER - 1].x + G.pts[c * LV.PER].x) / 2);
  LV.CHAPTERS.forEach((ch, c) => {
    const [a, b] = chX[c];
    const open = c * LV.PER + 1 <= cur;
    const zone = el("div", "sgZone" + (open ? "" : " off"));
    zone.style.cssText = `left:${a}px;width:${b - a}px;--c:${ch.color}`;
    map.appendChild(zone);
    scenery(map, G, c, a, b, palette, open, gateX);
  });

  // the road
  const S = segs(G.all);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "sgRoad");
  svg.setAttribute("width", G.W); svg.setAttribute("height", H);
  svg.setAttribute("viewBox", `0 0 ${G.W} ${H}`);
  const d = pathD(S);
  // walked part of the road (start -> current level) gets the chapter colours
  const walkedEnd = 2 + cur - 1; // index in G.all of the current level
  const SW = S.slice(0, walkedEnd);
  let walked = "";
  if (SW.length) {
    const grad = `<linearGradient id="sgWalk" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${G.W}" y2="0">` +
      LV.CHAPTERS.map((ch, c) => `<stop offset="${(chX[c][0] / G.W).toFixed(4)}" stop-color="${ch.color}"/><stop offset="${(chX[c][1] / G.W).toFixed(4)}" stop-color="${ch.color}"/>`).join("") + `</linearGradient>`;
    walked = `<defs>${grad}</defs><path d="${pathD(SW)}" class="walk"/>`;
  }
  svg.innerHTML = `<path d="${d}" class="edge"/><path d="${d}" class="base"/>${walked}`;
  // little stepping dots between levels
  for (let i = 1; i < S.length - 1; i++) {
    const s = S[i];
    const from = i - 1; // level number at the start of this piece (0 = the start)
    const lit = from < cur && from >= 1 ? true : from === 0;
    const col = LV.CHAPTERS[Math.min(LV.CHAPTERS.length - 1, Math.floor(Math.max(0, from) / LV.PER))].color;
    const n = i === 1 || i === S.length - 2 || s[3].x - s[0].x > STEP * 1.5 ? 4 : 2;
    for (let k = 1; k <= n; k++) {
      const p = bez(s, k / (n + 1));
      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("cx", p.x.toFixed(1)); c.setAttribute("cy", p.y.toFixed(1)); c.setAttribute("r", 4.2);
      c.setAttribute("class", lit ? "dot lit" : "dot");
      if (lit) c.style.fill = col;
      svg.appendChild(c);
    }
  }
  map.appendChild(svg);

  // chapter signs, in the gap between chapters, above or below the road (whichever has room)
  LV.CHAPTERS.forEach((ch, c) => {
    const first = c * LV.PER + 1;
    const x = gateX[c];
    const ys = [roadY(G, x), roadY(G, x - 80), roadY(G, x + 80)];
    const hi = Math.min(...ys) - 34, lo = Math.max(...ys) + 34;
    const sign = el("div", "sgSign" + (first <= cur ? "" : " off") + (H < 430 ? " mini" : ""));
    sign.style.cssText = `left:${x}px;--c:${ch.color}`;
    let got = 0;
    for (let i = 0; i < LV.PER; i++) got += o.stars(first + i);
    sign.innerHTML = `<small></small><b></b><p></p><i>${first <= cur ? STAR + "<span></span>" : LOCK + "<span></span>"}</i>`;
    sign.querySelector("small").textContent = "chapter " + (c + 1);
    sign.querySelector("b").textContent = ch.name;
    sign.querySelector("p").textContent = ch.desc;
    sign.querySelector("i span").textContent = first <= cur ? got + "/" + LV.PER * 3 : "beat level " + (first - 1);
    map.appendChild(sign);
    const h = sign.offsetHeight || 110;
    const upRoom = hi - 6, downRoom = H - lo - 10;
    const up = upRoom >= h + 10 || upRoom >= downRoom;
    sign.classList.add(up ? "up" : "down");
    const top = up ? Math.max(4, hi - h - 10) : Math.min(H - h - 6, lo + 10);
    sign.style.top = top + "px";
    sign.style.setProperty("--post", Math.max(0, (up ? ys[0] - (top + h) : top - ys[0]) - 17) + "px");
  });
  // end of the road
  const endX = G.W - PADR / 2 + 10, endY = roadY(G, endX);
  const fin = el("div", "sgSign fin" + (done >= LV.COUNT ? "" : " off") + (endY > G.mid - 10 ? " up" : " down"));
  fin.style.cssText = `left:${endX}px;--c:#ffcf40;` + (endY > G.mid - 10 ? `bottom:${H - endY + 30}px` : `top:${endY + 30}px`);
  fin.innerHTML = `<img src="img/board_trophy.webp" alt=""><b>the end?</b><p>more levels coming soon</p>`;
  map.appendChild(fin);

  // level nodes
  const nodes = [];
  for (const p of G.pts) {
    const n = p.n, dd = LV.get(n), ch = LV.CHAPTERS[dd.chapter];
    const st = o.stars(n);
    const open = n <= cur;
    const b = el("button", "sn" + (st ? " done" : "") + (n === cur && n > done ? " cur" : "") + (open ? "" : " locked") + (dd.boss ? " boss" : ""));
    b.style.cssText = `left:${p.x}px;top:${p.y}px;--c:${ch.color}`;
    b.innerHTML = `<b></b>` + (open ? "" : `<i class="lk">${LOCK}</i>`) + (dd.boss ? `<i class="cr">${CROWN}</i>` : "") +
      (st ? `<span class="sst">${[0, 1, 2].map((i) => `<i class="${i < st ? "on" : ""}">${STAR}</i>`).join("")}</span>` : "");
    b.querySelector("b").textContent = n;
    b.setAttribute("aria-label", "level " + n + (open ? "" : " (locked)"));
    b.addEventListener("click", () => {
      if (sc.dataset.drag === "1") return;
      if (!o.onPick(n, open)) { b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); }
    });
    map.appendChild(b);
    nodes[n] = b;
  }

  // "you are here": your own blob, bouncing over the next level
  const you = el("div", "sgYou");
  const cvs = document.createElement("canvas");
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  cvs.width = Math.round(54 * dpr); cvs.height = Math.round(44 * dpr);
  try { drawPreview(cvs, o.look || {}, Math.max(1, Math.min(10, o.best || 3)), 1.25, -6); } catch (e) { /* preview is just decoration */ }
  you.appendChild(cvs);
  you.appendChild(el("i", "", ""));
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
  sc.addEventListener("scroll", setTitle, { passive: true });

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
  setTitle();

  // just beat a level: stars pop on it, your blob hops to the next one, next level unlocks
  if (o.just && nodes[o.just]) {
    const jb = nodes[o.just];
    jb.querySelectorAll(".sst i").forEach((s, i) => { s.style.animationDelay = 0.25 + i * 0.18 + "s"; s.classList.add("pop"); });
    if (o.just < cur) {
      const nb = nodes[cur];
      nb.classList.add("pre");
      setTimeout(() => {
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
      }, 950);
    } else if (o.onHop) setTimeout(() => o.onHop(null), 900);
  }
  return { scroller: sc };
}

// scenery per chapter, all made of faint blobs (same look as the game), kept away from the road
function scenery(map, G, c, a, b, palette, open, gates) {
  const r = rng(c * 977 + 31);
  const H = G.H;
  const add = (x, y, lv, cls, extra) => {
    const d = Math.round(C.RAD[lv] * 2 * (extra && extra.k || 1));
    const e = el("div", "deco " + (cls || "") + (open ? "" : " dim"));
    e.textContent = C.NUMS[lv];
    e.style.cssText = `left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;background:${palette[lv % palette.length]};` +
      `font:900 ${Math.round(d * 0.36)}px ${FONT};animation-delay:${(-r() * 6).toFixed(2)}s;` + (extra && extra.css || "");
    map.appendChild(e);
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
  const LVS = [[0, 1, 2, 3, 1, 2], [1, 2, 3, 4], [2, 3, 4, 5], [3, 4, 5, 6], [6, 7, 8, 9], [5, 7, 9, 10, 11]][c];
  const count = Math.round((b - a) / 120);
  for (let i = 0; i < count; i++) {
    const x = a + 40 + (b - a - 80) * (i + r() * 0.8) / count;
    const lv = LVS[Math.floor(r() * LVS.length)];
    const size = C.RAD[lv] * 2;
    if (c === 1 && i % 2 === 0) {
      // pattern pile: little pyramids of blobs
      const y = spot(x, 90, 150);
      if (y == null) continue;
      const s = C.RAD[1] * 2 - 4;
      [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [1, 2]].forEach(([cx, cy], k) => add(x + (cx - 1) * s, y + 22 - cy * (s - 6), [3, 2, 3, 1, 1, 0][k], "still"));
      continue;
    }
    const y = spot(x, size);
    if (y == null) continue;
    const cls = c === 2 ? "float" : c === 3 ? "heavy" : c === 4 ? "big" : "wob";
    add(x, y, lv, cls);
  }
  if (c === 3) {
    // heavy rain: falling streaks
    for (let i = 0; i < Math.round((b - a) / 40); i++) {
      const s = el("div", "rain");
      s.style.cssText = `left:${a + r() * (b - a)}px;animation-delay:${(-r() * 2).toFixed(2)}s;animation-duration:${(0.9 + r() * 0.7).toFixed(2)}s`;
      map.appendChild(s);
    }
  }
  if (c === 2) {
    for (let i = 0; i < Math.round((b - a) / 70); i++) {
      const s = el("div", "bub");
      const z = 6 + r() * 12;
      s.style.cssText = `left:${a + r() * (b - a)}px;width:${z}px;height:${z}px;animation-delay:${(-r() * 9).toFixed(2)}s;animation-duration:${(7 + r() * 6).toFixed(2)}s`;
      map.appendChild(s);
    }
  }
}

// ------------------------------------------------------------------ level cards
let cardEl = null;
export function closeCard() { if (cardEl) { cardEl.className = ""; cardEl.innerHTML = ""; } }
export function cardOpen() { return !!(cardEl && cardEl.classList.contains("show")); }

// o: { color, ribbon, ribbonColor, fail, stars (already had), starsAnim (pop in this many), onStar(i, el), rows:[{icon,text,side,mark}],
//      line, coins, coinsLabel, extra:[els], buttons:[el | [el, el]], onClose }
export function openCard(o) {
  if (!cardEl) { cardEl = el("div"); cardEl.id = "card"; document.body.appendChild(cardEl); }
  cardEl.innerHTML = "";
  cardEl.className = "show" + (o.fail ? " fail" : "") + (o.win ? " win" : "");
  const box = el("div", "cbox");
  box.style.setProperty("--c", o.ribbonColor || o.color);
  box.style.setProperty("--cc", o.color);
  cardEl.appendChild(box);
  cardEl.onclick = (e) => { if (e.target === cardEl && o.onClose) o.onClose(); };

  const rib = el("div", "ribbon");
  rib.appendChild(el("span")).textContent = o.ribbon;
  box.append(el("i", "tail l"), el("i", "tail r"), rib);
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
  box.appendChild(stars);
  if (o.starsAnim) sEls.forEach((s, i) => {
    if (i >= o.starsAnim) return;
    setTimeout(() => {
      if (!s.isConnected) return;
      s.classList.add("on", "pop");
      o.onStar && o.onStar(i, s);
    }, 650 + i * 380);
  });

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
      const t0 = performance.now() + 650 + (o.starsAnim || 0) * 380;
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
