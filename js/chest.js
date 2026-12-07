// CHAPTER CHESTS: every chapter ends in a chest on the road. Beat the chapter's boss -> the chest opens
// (big jelly wobble, the lid pops, coins + little blobs spill out), then the fog over the next area lifts.
// The chest is drawn here as an svg in Wobblo's own look (flat chapter colour, thick dark outline, gold, a gloss spot).
// game.js pays the reward + saves; saga.js puts the chests on the map and runs the "new area" reveal.
import { C } from "./config.js";
import { sfx } from "./sound.js";
import { H } from "./haptics.js";
import { FONT } from "./render.js";
import { addRO } from "./i18n.js";

addRO({ "tap to open": "atinge ca să deschizi", "collect": "ia-le", "coins": "monede", "free extra": "extra gratis", "free extras": "extra gratis",
  "new area unlocked": "zonă nouă deblocată" },
[[/^chapter (\d+) complete$/, "capitolul $1 terminat"], [/^beat level (\d+) to open this chest$/, "termină nivelul $1 ca să deschizi cufărul"],
  [/^chapter (\d+) chest: already opened$/, "cufărul capitolului $1: deja deschis"]]);

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

export const CH = {};
// what a chapter's chest gives: coins that grow every chapter + a free "extra throws/time" ticket
CH.reward = (c) => ({ coins: 200 + c * 40 + (c % 5 === 4 ? 150 : 0), tickets: c % 3 === 2 ? 2 : 1 });

// ------------------------------------------------------------------ the chest itself
let uid = 0;
// state: "shut" | "open". the colour comes from the css var --c on the svg (or a parent)
CH.svg = (state) => {
  const u = "ch" + (++uid);
  const O = "#0b0b0b";
  const lidShut = `
    <g class="lidShut">
      <path d="M14,56 L14,43 C14,23 32,12 60,12 C88,12 106,23 106,43 L106,56 Z" fill="url(#${u}l)" stroke="${O}" stroke-width="5" stroke-linejoin="round"/>
      <g clip-path="url(#${u}c)">
        <rect x="27" y="8" width="12" height="50" fill="url(#${u}g)"/><rect x="81" y="8" width="12" height="50" fill="url(#${u}g)"/>
        <rect x="27" y="8" width="12" height="50" fill="none" stroke="${O}" stroke-width="3"/><rect x="81" y="8" width="12" height="50" fill="none" stroke="${O}" stroke-width="3"/>
      </g>
      <path d="M14,56 L14,43 C14,23 32,12 60,12 C88,12 106,23 106,43 L106,56 Z" fill="none" stroke="${O}" stroke-width="5" stroke-linejoin="round"/>
      <ellipse cx="44" cy="25" rx="15" ry="5.5" transform="rotate(-16 44 25)" fill="#fff" opacity=".55"/>
      <circle cx="64" cy="19.5" r="2.6" fill="#fff" opacity=".45"/>
    </g>`;
  const lidOpen = `
    <g class="lidOpen">
      <path d="M17,47 L21,19 C24,7 96,7 99,19 L103,47 Z" fill="url(#${u}l)" stroke="${O}" stroke-width="5" stroke-linejoin="round"/>
      <path d="M25,44 L28,22 C31,15 89,15 92,22 L95,44 Z" fill="color-mix(in srgb, var(--c) 30%, #000)"/>
      <rect x="27" y="5" width="12" height="9" rx="2" fill="url(#${u}g)" stroke="${O}" stroke-width="3"/><rect x="81" y="5" width="12" height="9" rx="2" fill="url(#${u}g)" stroke="${O}" stroke-width="3"/>
    </g>`;
  return `<svg class="chestSvg ${state}" viewBox="0 0 120 112" aria-hidden="true">
    <defs>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--c)"/><stop offset="1" style="stop-color:color-mix(in srgb, var(--c) 62%, #000)"/></linearGradient>
      <linearGradient id="${u}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:color-mix(in srgb, var(--c) 72%, #fff)"/><stop offset="1" style="stop-color:var(--c)"/></linearGradient>
      <linearGradient id="${u}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe58a"/><stop offset=".55" stop-color="#ffcf40"/><stop offset="1" stop-color="#d99200"/></linearGradient>
      <radialGradient id="${u}i" cx=".5" cy=".9" r=".8"><stop offset="0" stop-color="#fff6c8"/><stop offset=".45" stop-color="#ffcf40"/><stop offset="1" stop-color="#7a4a00"/></radialGradient>
      <clipPath id="${u}c"><path d="M14,56 L14,43 C14,23 32,12 60,12 C88,12 106,23 106,43 L106,56 Z"/></clipPath>
    </defs>
    <ellipse class="shadow" cx="60" cy="104" rx="46" ry="6.5" fill="#000" opacity=".5"/>
    ${state === "open" ? lidOpen : ""}
    <g class="body">
      ${state === "open" ? `<rect x="19" y="42" width="82" height="18" rx="8" fill="url(#${u}i)" stroke="${O}" stroke-width="5"/>
        <g class="heap" stroke="#8a5a00" stroke-width="2.5"><circle cx="38" cy="46" r="7" fill="#ffd95a"/><circle cx="52" cy="42" r="8" fill="#ffe27a"/><circle cx="68" cy="43" r="7.5" fill="#ffd24a"/><circle cx="82" cy="47" r="6.5" fill="#ffdf70"/></g>` : ""}
      <rect x="16" y="50" width="88" height="52" rx="14" fill="url(#${u}b)" stroke="${O}" stroke-width="5"/>
      <path d="M24,92 Q60,99 96,92" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round" opacity=".18"/>
      <rect x="27" y="52" width="12" height="48" fill="url(#${u}g)" stroke="${O}" stroke-width="3"/>
      <rect x="81" y="52" width="12" height="48" fill="url(#${u}g)" stroke="${O}" stroke-width="3"/>
      <rect x="16" y="50" width="88" height="52" rx="14" fill="none" stroke="${O}" stroke-width="5"/>
      <rect x="10" y="47" width="100" height="13" rx="6.5" fill="url(#${u}g)" stroke="${O}" stroke-width="4.5"/>
      <rect x="18" y="49.5" width="40" height="3" rx="1.5" fill="#fff" opacity=".5"/>
    </g>
    ${state === "open" ? "" : lidShut + `<rect x="10" y="47" width="100" height="13" rx="6.5" fill="url(#${u}g)" stroke="${O}" stroke-width="4.5"/><rect x="18" y="49.5" width="40" height="3" rx="1.5" fill="#fff" opacity=".5"/>`}
    <g class="clasp">
      <rect x="50" y="${state === "open" ? 55 : 51}" width="20" height="23" rx="7" fill="url(#${u}g)" stroke="${O}" stroke-width="4.5"/>
      ${state === "open" ? "" : `<circle cx="60" cy="61" r="3.4" fill="${O}"/><rect x="58.6" y="61" width="2.8" height="8" rx="1.4" fill="${O}"/>`}
    </g>
  </svg>`;
};

// small chest standing on the map road. state: lock | ready | open
CH.node = (color, state) => {
  const b = el("button", "sgChest " + state, CH.svg(state === "open" ? "open" : "shut"));
  b.style.setProperty("--c", color);
  if (state === "ready") {
    b.prepend(el("i", "glow"));
    for (let i = 0; i < 4; i++) { const s = el("i", "spark"); s.style.cssText = `--a:${i * 90 + 20}deg;animation-delay:${(i * 0.45).toFixed(2)}s`; b.appendChild(s); }
  }
  if (state === "lock") b.appendChild(el("i", "lk", `<svg viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2h.5A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10zm2.5 0h5V8a2.5 2.5 0 0 0-5 0z"/></svg>`));
  return b;
};

// ------------------------------------------------------------------ the big opening moment
// o: { c, name, color, palette, coins, tickets, onCollect(), onDone() }
let fxOn = false;
export function openChest(o) {
  if (fxOn) return;
  fxOn = true;
  const root = el("div", "", "");
  root.id = "chestFx";
  root.style.setProperty("--c", o.color);
  root.innerHTML = `
    <div class="cxBg"></div>
    <div class="cxTop"><small></small><b></b></div>
    <div class="cxStage">
      <div class="cxRays"></div>
      <div class="cxHalo"></div>
      <div class="cxChest">${CH.svg("shut")}</div>
      <div class="cxParts"></div>
    </div>
    <div class="cxHint">tap to open</div>
    <div class="cxLoot"></div>`;
  root.querySelector(".cxTop small").textContent = "chapter " + (o.c + 1) + " complete";
  root.querySelector(".cxTop b").textContent = o.name;
  document.body.appendChild(root);
  const stage = root.querySelector(".cxStage"), chest = root.querySelector(".cxChest"), parts = root.querySelector(".cxParts");
  const hint = root.querySelector(".cxHint"), loot = root.querySelector(".cxLoot");
  requestAnimationFrame(() => root.classList.add("in"));
  sfx("start", 0.8, 0.7);
  H.land();
  // drops in with a jelly landing, then waits for a tap (gets more and more restless)
  let opened = false, nag = 0;
  const wiggle = () => { if (opened) return; chest.classList.remove("wig"); void chest.offsetWidth; chest.classList.add("wig"); sfx("hold", 0.9 + nag * 0.08, 0.6); H.tap(); nag++; };
  const nagT = setInterval(wiggle, 1500);
  setTimeout(wiggle, 900);
  const tapOpen = (e) => {
    if (opened || !root.classList.contains("in")) return;
    e && e.stopPropagation();
    opened = true;
    clearInterval(nagT);
    open();
  };
  root.addEventListener("pointerdown", tapOpen);
  // auto-open if they just watch (so it never gets stuck)
  const autoT = setTimeout(() => tapOpen(), 6500);

  function open() {
    clearTimeout(autoT);
    hint.classList.add("gone");
    chest.classList.remove("wig");
    chest.classList.add("squash");
    sfx("m7", 1, 0.9); H.merge(8, 1);
    setTimeout(() => {
      chest.innerHTML = CH.svg("open");
      chest.classList.remove("squash");
      chest.classList.add("pop");
      root.classList.add("open");
      sfx("m9", 1, 0.8); sfx("win", 1.06, 0.55, 0.05); H.win();
      burst();
      setTimeout(showLoot, 650);
    }, 260);
  }

  // coins + tiny blobs flying out of the chest (real arcs with gravity, done with the web animations api)
  function burst() {
    const r = stage.getBoundingClientRect();
    const ox = r.width / 2, oy = r.height * 0.5;
    const n = window.innerWidth < 500 ? 26 : 34;
    for (let i = 0; i < n; i++) {
      const coin = i % 3 !== 0;
      const p = el("i", coin ? "cxCoin" : "cxBlob");
      let z;
      if (coin) z = 16 + Math.random() * 12;
      else {
        const lv = 1 + Math.floor(Math.random() * 4);
        z = Math.round(C.RAD[lv] * 2 * 0.55);
        p.textContent = C.NUMS[lv];
        p.style.background = o.palette[lv % o.palette.length];
        p.style.font = `900 ${Math.round(z * 0.42)}px ${FONT}`;
      }
      p.style.width = p.style.height = z + "px";
      p.style.left = ox - z / 2 + "px"; p.style.top = oy - z / 2 + "px";
      parts.appendChild(p);
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
      const sp = 380 + Math.random() * 420;
      const vx = Math.cos(ang) * sp, vy = Math.sin(ang) * sp, g = 1500;
      const T = 1.25 + Math.random() * 0.5, steps = 14, spin = (Math.random() - 0.5) * 720;
      const kf = [];
      for (let k = 0; k <= steps; k++) {
        const t = (T * k) / steps;
        const sc = k === 0 ? 0.3 : k === steps ? 0.6 : 1;
        kf.push({ transform: `translate(${(vx * t).toFixed(1)}px, ${(vy * t + (g * t * t) / 2).toFixed(1)}px) rotate(${(spin * t).toFixed(0)}deg) scale(${sc})`, opacity: k > steps * 0.8 ? 0 : 1 });
      }
      p.animate(kf, { duration: T * 1000, delay: i * 14, easing: "linear", fill: "both" }).onfinish = () => p.remove();
      if (i % 5 === 0) sfx("star", 1.4 + Math.random() * 0.6, 0.25, 0.05 + i * 0.03);
    }
  }

  function showLoot() {
    loot.innerHTML = "";
    const rowC = el("div", "cxPill", `<img src="img/coin_pile.webp" alt=""><b>+0</b><small>coins</small>`);
    loot.appendChild(rowC);
    if (o.tickets) {
      const rowT = el("div", "cxPill t", `<img src="img/p_cont_small.webp" alt=""><b></b><small></small>`);
      rowT.querySelector("b").textContent = "+" + o.tickets;
      rowT.querySelector("small").textContent = o.tickets === 1 ? "free extra" : "free extras";
      loot.appendChild(rowT);
    }
    const btn = el("button", "pill btn cxGo", `<span>collect</span>`);
    loot.appendChild(btn);
    loot.classList.add("show");
    // count the coins up
    const b = rowC.querySelector("b"), t0 = performance.now(), dur = 900;
    const tick = (now) => {
      const f = Math.min(1, (now - t0) / dur), v = Math.round(o.coins * (1 - Math.pow(1 - f, 3)));
      b.textContent = "+" + v.toLocaleString("en-US");
      if (f < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    sfx("coin", 1, 0.8, 0.1);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (btn.disabled) return;
      btn.disabled = true;
      sfx("buy"); H.buy();
      try { o.onCollect && o.onCollect(); } catch (err) { console.error(err); }
      root.classList.add("out");
      setTimeout(() => { root.remove(); fxOn = false; o.onDone && o.onDone(); }, 380);
    });
  }
}
export const chestFxOpen = () => fxOn;
