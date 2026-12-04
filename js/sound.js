// Game sounds: real recorded sound effects (Freesound + Kenney), played with WebAudio.
// See sfx/CREDITS.txt for where each one came from (one needs credit: CC BY 4.0).
// The Roblox sound ids are licensed for Roblox only and can't be loaded outside it.
//
// iPhone / Safari notes:
//  - audio can only start inside a real tap, so we unlock on pointerdown AND touchend/click/keydown
//    (older iOS ignores pointerdown/touchstart for this) and play a tiny silent sound to wake it up.
//  - the ring/silent switch mutes web audio by default. navigator.audioSession "playback" (iOS 17+)
//    or a silent <audio> element (older iOS) makes the game audible with the switch on silent.
//  - iOS can put the audio "interrupted" (calls, app switch); we resume on the next tap / when visible.
let ctx = null, master = null, wet = null;
let vol = 1;
const bufs = {};
const raw = {};
const last = {};

// name: [file, base volume, echo amount]
const LIST = {
  merge: ["merge", 0.55, 0.6], aim: ["aim", 0.32, 0],
  hold: ["hold", 0.5, 0.2], hover: ["hover", 0.4, 0], click: ["click", 0.5, 0], back: ["back", 0.5, 0],
  fold: ["fold", 0.42, 0.3], warn: ["warn", 0.35, 0.5], over: ["over", 0.6, 0.6], start: ["start", 0.55, 0.3],
  coin: ["coin", 0.45, 0.3], buy: ["buy", 0.6, 0.6], nope: ["nope", 0.5, 0], star: ["star", 0.42, 0.5], win: ["win", 0.85, 0.5],
  over2: ["over2", 0.55, 0.5],
};
// merge sound, one file per blob size (m1 = 1+1 ... m17), made from merge.mp3 by tools/make_sfx.py
// with geo's speed + pitch per size from the merge tuner. 1+1 = high + quick, 131k = 0.02x, very deep.
// speed per size (= SPEED in tools/make_sfx.py, keep them the same), also used by the vibration
export const MERGE_TEMPO = [1, 2.28, 1.54, 1.44, 1.28, 1.13, 1.00, 0.86, 0.74, 0.64, 0.50, 0.37, 0.26, 0.20, 0.15, 0.10, 0.05, 0.02];
// echo: the long slow ones (2k+) get less of the room echo, or they turn into mud
for (let L = 1; L <= 17; L++) LIST["m" + L] = ["m" + L, 0.55, L <= 11 ? 0.6 : 0.6 * 0.75 ** (L - 11)];

// merge sounds that are still ringing. big ones are 3-4.7s long, so they're managed:
//  - only one long tail (2k+) at a time: a new one fades the old one out
//  - max 4 merge sounds at once: the oldest fades out quick
//  - win / game over / level start fade the long tails out so they never cover those
const voices = [];
function fadeOut(vc, tc) {
  if (vc.dead) return;
  vc.dead = true;
  const now = ctx.currentTime;
  try {
    vc.g.gain.cancelScheduledValues(now);
    vc.g.gain.setValueAtTime(vc.g.gain.value, now);
    vc.g.gain.setTargetAtTime(0, now, tc);
    vc.src.stop(now + tc * 6);
  } catch (e) { /* */ }
}
function fadeTails(tc) { for (const vc of voices) if (vc.L >= 11 && ctx.currentTime - vc.t0 > 0.05) fadeOut(vc, tc); }

// merge sound for a blob size (played at its real speed: no extra resampling = cleanest sound)
export function mergeSfx(L, v = 1) {
  const k = Math.max(1, Math.min(17, L | 0));
  if (!ctx) return;
  if (k >= 11) fadeTails(0.12);
  const vc = sfx("m" + k, 1, v);
  if (!vc) return;
  vc.L = k;
  vc.t0 = ctx.currentTime;
  voices.push(vc);
  vc.src.onended = () => { const i = voices.indexOf(vc); if (i >= 0) voices.splice(i, 1); };
  const live = voices.filter((x) => !x.dead);
  if (live.length > 4) fadeOut(live[0], 0.05);
}

// download the files right away (no audio needed for that), decode once audio is unlocked
// SFXV: bump it when sound files change, so phones don't keep playing the old cached ones
const SFXV = "4";
const files = [...new Set(Object.values(LIST).map((d) => d[0]))];
for (const f of files) {
  raw[f] = fetch("sfx/" + f + ".mp3?v=" + SFXV).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
}
async function decode(file) {
  try {
    const ab = await raw[file];
    if (!ab) return;
    // callback style works on old Safari too; slice so the same bytes can be decoded again if needed
    const buf = await new Promise((ok, no) => ctx.decodeAudioData(ab.slice(0), ok, no));
    for (const k in LIST) if (LIST[k][0] === file) bufs[k] = buf;
  } catch (e) { /* missing sound just stays silent */ }
}

// iOS ring/silent switch: ask for "playback" so sounds play even on silent
let sessionDone = false, keepAlive = null;
function audioSession() {
  if (sessionDone) return;
  sessionDone = true;
  try {
    if (navigator.audioSession) { navigator.audioSession.type = "playback"; return; }
  } catch (e) { /* */ }
  // older iOS: a playing (silent) media element switches the page to the playback channel
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!isIOS) return;
  try {
    keepAlive = document.createElement("audio");
    keepAlive.setAttribute("x-webkit-airplay", "deny");
    keepAlive.setAttribute("playsinline", "");
    keepAlive.preload = "auto";
    keepAlive.loop = true;
    keepAlive.src = silentWav();
    const p = keepAlive.play();
    if (p && p.catch) p.catch(() => { sessionDone = false; });
  } catch (e) { sessionDone = false; }
}
function silentWav() {
  // 0.5s of silence, 8kHz mono 8-bit
  const n = 4000, b = new Uint8Array(44 + n);
  const s = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  const u32 = (o, v) => { b[o] = v & 255; b[o + 1] = (v >> 8) & 255; b[o + 2] = (v >> 16) & 255; b[o + 3] = (v >> 24) & 255; };
  s(0, "RIFF"); u32(4, 36 + n); s(8, "WAVEfmt "); u32(16, 16); b[20] = 1; b[22] = 1;
  u32(24, 8000); u32(28, 8000); b[32] = 1; b[34] = 8; s(36, "data"); u32(40, n);
  b.fill(128, 44);
  let bin = "";
  for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
  return "data:audio/wav;base64," + btoa(bin);
}

function poke() {
  // a 1-sample silent sound, started inside the tap, fully wakes iOS audio
  try {
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1, 1, 22050);
    s.connect(ctx.destination);
    s.start(0);
  } catch (e) { /* */ }
}

export function unlockAudio() {
  audioSession();
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC({ latencyHint: "interactive" }); } catch (e) { ctx = new AC(); }
    master = ctx.createGain();
    master.gain.value = vol;
    // safety limiter: only kicks in when lots of sounds stack up and would clip / crackle
    let out = ctx.destination;
    try {
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -4; lim.knee.value = 4; lim.ratio.value = 20;
      lim.attack.value = 0.002; lim.release.value = 0.2;
      lim.connect(ctx.destination);
      out = lim;
    } catch (e) { /* old browser: no limiter */ }
    master.connect(out);
    // a little room echo, like the Roblox version
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.16;
    const fb = ctx.createGain();
    fb.gain.value = 0.25;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2400;
    wet = ctx.createGain();
    wet.gain.value = 0.18;
    wet.connect(delay);
    delay.connect(lp);
    lp.connect(fb);
    fb.connect(delay);
    lp.connect(master);
    for (const f of files) decode(f);
  }
  if (ctx.state !== "running") {
    poke();
    try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* */ }
  }
}

// every kind of tap counts: iOS only accepts some of them as "the user started audio"
for (const ev of ["pointerdown", "touchend", "click", "keydown"]) {
  document.addEventListener(ev, unlockAudio, { capture: true, passive: true });
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && ctx && ctx.state !== "running") { try { ctx.resume(); } catch (e) { /* */ } }
});

export function setVolume(v) {
  vol = v;
  if (master) master.gain.value = v;
}

// name, pitch (1 = normal), volume (1 = normal), delay in seconds
export function sfx(name, pitch = 1, v = 1, delay = 0) {
  if (!ctx || vol <= 0) return;
  if (ctx.state !== "running") { try { ctx.resume(); } catch (e) { /* */ } }
  if (name === "click" && pitch < 0.8) { name = "back"; pitch = 1; }
  const def = LIST[name], buf = bufs[name];
  if (!def || !buf) return;
  const now = ctx.currentTime;
  if (!delay && last[name] && now - last[name] < 0.03) return; // same sound twice in one frame = once
  last[name] = now;
  if (name === "win" || name === "over" || name === "start") fadeTails(0.08);
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = Math.max(0.25, Math.min(4, pitch));
  const g = ctx.createGain();
  g.gain.value = def[1] * v;
  s.connect(g);
  g.connect(master);
  if (def[2] && wet) {
    const e = ctx.createGain();
    e.gain.value = def[2];
    g.connect(e);
    e.connect(wet);
  }
  s.start(now + delay);
  return { src: s, g };
}
