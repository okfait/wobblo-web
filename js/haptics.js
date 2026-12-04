// Phone vibration ("haptics").
//
// Android (Chrome etc): navigator.vibrate(pattern) works properly, so every effect is a real pattern.
// iPhone: Safari has NO vibration API. The only trick that exists: a hidden iOS switch
// (<input type=checkbox switch>) gives a tiny system "tick" when it gets toggled. We click it on purpose.
// That tick always has the same strength, so on iPhone "stronger" = more ticks, "slower" = more space
// between them. Apple can (and did, around iOS 26.5) block this, and it may only fire inside a real tap.
// So on iPhone this is best effort: buttons are the most likely to work, merges may not.

let on = true;
export function setHaptics(v) { on = v !== false; }

const canVibrate = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

let label = null;
function iosTick() {
  try {
    if (!label) {
      label = document.createElement("label");
      label.setAttribute("aria-hidden", "true");
      label.style.cssText = "position:fixed;left:-200px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
      const inp = document.createElement("input");
      inp.type = "checkbox";
      inp.setAttribute("switch", "");
      inp.tabIndex = -1;
      label.appendChild(inp);
      document.body.appendChild(label);
    }
    label.click();
  } catch (e) { /* */ }
}

let timers = [];
function clearTimers() { for (const t of timers) clearTimeout(t); timers = []; }

// pattern = [on, off, on, off, ...] in ms (same as navigator.vibrate)
function play(pattern, iosTicks) {
  if (!on) return;
  if (canVibrate) {
    try { navigator.vibrate(pattern); } catch (e) { /* */ }
    return;
  }
  if (!isIOS) return;
  // iPhone: one tick per "on" pulse, at the same rhythm
  clearTimers();
  const ticks = iosTicks || pattern;
  let t = 0;
  for (let i = 0; i < ticks.length; i += 2) {
    if (t === 0) iosTick();
    else timers.push(setTimeout(iosTick, t));
    t += (ticks[i] || 0) + (ticks[i + 1] || 0);
  }
}

let lastTap = 0;
export const H = {
  // buttons in menus
  tap() { const n = performance.now(); if (n - lastTap < 40) return; lastTap = n; play([7]); },
  // grabbing a blob on the row
  grab() { play([12]); },
  // letting go = throw
  throw(p) { play([Math.round(8 + 10 * (p || 0))]); },
  // a "nope" (not enough coins etc): two short buzzes
  nope() { play([18, 60, 18]); },
  buy() { play([12, 50, 28]); },
  // cup landing at the start of a level
  land() { play([28, 70, 10]); },
  win() { play([20, 80, 20, 80, 45]); },
  lose() { play([140, 60, 90, 70, 50, 80, 30]); },
  // side sensor getting pushed in
  fold(st) { play([6 + st * 4]); },
  // merge: matched to the merge sound. small blobs = one quick light buzz,
  // big blobs = stronger and slower, with the "echo" bumps the sound has, spaced like the sound
  // (the sound plays slower/lower for big blobs, so the buzzes get slower too).
  merge(L, pitch) {
    const s = Math.max(0, Math.min(1, (L - 1) / 10));       // 0 for a 2/4, 1 at 2048
    const slow = (1 / Math.max(0.5, pitch || 1)) * (1 + s * 0.9); // bigger = slower rhythm
    const main = Math.round(6 + 34 * s * s + 6 * s);         // first hit: 6ms (tiny) .. 46ms (big thump)
    const echoes = L <= 2 ? 0 : L <= 4 ? 1 : L <= 7 ? 2 : 3;
    const pat = [main];
    let len = main;
    for (let i = 1; i <= echoes; i++) {
      pat.push(Math.round((55 + 25 * i) * slow));            // gap, longer each time
      len = Math.max(4, Math.round(len * 0.55));
      pat.push(len);                                         // echo, weaker each time
    }
    // iPhone ticks can't be weaker or stronger: big merges get a double tick as the "thump"
    play(pat, s >= 0.45 ? [1, 34, main].concat(pat.slice(1)) : pat);
  },
};
