// Game sounds, made right in the browser (the Roblox sound ids can't be played outside Roblox).
let ctx = null, master = null, wet = null;
let vol = 1;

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
    delay.delayTime.value = 0.18;
    const fb = ctx.createGain();
    fb.gain.value = 0.3;
    wet = ctx.createGain();
    wet.gain.value = 0.22;
    wet.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(master);
  }
  if (ctx.state === "suspended") ctx.resume();
}
export function setVolume(v) {
  vol = v;
  if (master) master.gain.value = v;
}

function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function tone(type, f0, f1, dur, peak, echo = true, attack = 0.005) {
  if (!ctx || vol <= 0) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, attack, peak, dur);
  o.connect(g);
  g.connect(master);
  if (echo && wet) g.connect(wet);
  o.start(t);
  o.stop(t + attack + dur + 0.05);
}
let noiseBuf = null;
function noise(dur, f0, f1, q, peak) {
  if (!ctx || vol <= 0) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  env(g, t, 0.01, peak, dur);
  s.connect(f); f.connect(g); g.connect(master);
  if (wet) g.connect(wet);
  s.start(t);
  s.stop(t + dur + 0.05);
}

// name, pitch (1 = normal), volume (1 = normal)
export function sfx(name, pitch = 1, v = 1) {
  if (!ctx) return;
  switch (name) {
    case "merge": // bubble pop, lower for bigger blobs
      tone("sine", 520 * pitch, 220 * pitch, 0.13, 0.5 * v);
      tone("triangle", 900 * pitch, 400 * pitch, 0.06, 0.18 * v);
      break;
    case "throw":
      noise(0.2, 600 * pitch, 2600 * pitch, 1.2, 0.35 * v);
      break;
    case "zip":
      tone("square", 700 * pitch, 700 * pitch, 0.025, 0.05 * v, false);
      break;
    case "hold":
      tone("sine", 330 * pitch, 440 * pitch, 0.08, 0.3 * v);
      break;
    case "hover":
      tone("sine", 900 * pitch, 1100 * pitch, 0.04, 0.12 * v, false);
      break;
    case "click":
      tone("triangle", 600 * pitch, 380 * pitch, 0.06, 0.3 * v, false);
      break;
    case "press": // side bumper pressed
      tone("sine", 140 * pitch, 90 * pitch, 0.15, 0.45 * v);
      break;
    case "warn":
      tone("sine", 1250 * pitch, 1250 * pitch, 0.12, 0.12 * v);
      break;
    case "over":
      tone("triangle", 440, 110, 0.9, 0.35 * v);
      tone("sine", 330, 82, 1.0, 0.3 * v);
      break;
    case "coin":
      tone("square", 990 * pitch, 990 * pitch, 0.05, 0.08 * v, false);
      setTimeout(() => tone("square", 1320 * pitch, 1320 * pitch, 0.12, 0.08 * v, false), 60);
      break;
    case "buy":
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone("triangle", f, f, 0.12, 0.2 * v), i * 70));
      break;
    case "nope":
      tone("square", 220, 180, 0.15, 0.08 * v, false);
      break;
  }
}
