// Game sounds: real recorded sound effects (Freesound + Kenney, all CC0 / public domain), played with WebAudio.
// See sfx/CREDITS.txt for where each one came from.
// The Roblox sound ids are licensed for Roblox only and can't be loaded outside it.
let ctx = null, master = null, wet = null;
let vol = 1;
const bufs = {};
const last = {};

// name: [file, base volume, echo amount]
const LIST = {
  merge: ["merge", 0.62, 1], merge2: ["merge", 0.55, 1], throw: ["throw", 0.5, 0.4], zip: ["zip", 0.28, 0],
  hold: ["hold", 0.5, 0.2], hover: ["hover", 0.4, 0], click: ["click", 0.55, 0], back: ["back", 0.5, 0],
  press: ["press", 0.8, 0.4], thud: ["thud", 0.8, 0.5], warn: ["warn", 0.35, 0.5], over: ["over", 0.8, 1],
  coin: ["coin", 0.45, 0.3], buy: ["buy", 0.6, 0.6], nope: ["nope", 0.5, 0], star: ["star", 0.7, 1], win: ["win", 0.75, 1],
};

async function load(name, file) {
  try {
    const r = await fetch("sfx/" + file + ".mp3");
    const ab = await r.arrayBuffer();
    bufs[name] = await new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no));
  } catch (e) { /* missing sound just stays silent */ }
}

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = vol;
    master.connect(ctx.destination);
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
    for (const k in LIST) load(k, LIST[k][0]);
  }
  if (ctx.state === "suspended") ctx.resume();
}
export function setVolume(v) {
  vol = v;
  if (master) master.gain.value = v;
}

// name, pitch (1 = normal), volume (1 = normal), delay in seconds
export function sfx(name, pitch = 1, v = 1, delay = 0) {
  if (!ctx || vol <= 0) return;
  if (name === "click" && pitch < 0.8) { name = "back"; pitch = 1; }
  const def = LIST[name], buf = bufs[name];
  if (!def || !buf) return;
  const now = ctx.currentTime;
  if (!delay && last[name] && now - last[name] < 0.03) return; // same sound twice in one frame = once
  last[name] = now;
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
}
