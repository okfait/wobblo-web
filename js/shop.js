// Wobblo shop for the web version. Same items as the Roblox v1.8 shop, but there's no robux here:
// every robux / vip item now costs coins (about 25 coins per robux), unlocks stay unlocks.
export const S = {};

S.MAX_CONTINUES = 3;
// continue after game over: was robux, now coins. price goes up each time in the same game
S.CONTINUES = [
  { kind: "small", name: "pop small blobs", icon: "p_cont_small", coins: [150, 300, 600] },
  { kind: "shrink", name: "shake + shrink", icon: "p_cont_shrink", coins: [250, 500, 1000] },
  { kind: "half", name: "pop top half", icon: "p_cont_half", coins: [400, 800, 1600] },
];
// play streak: coins for the first real game (15+ merges) of each day in a row. day 8 = day 1 again
S.STREAK = [25, 40, 60, 80, 100, 150, 300];

const giant = ["#ff7b54", "#6c5ce7", "#00cec9", "#ffffff"];

S.ITEMS = [
  // ---------------- blob colours
  { id: "col_classic", kind: "colors", name: "classic", free: true, colors: ["#ffd23f", "#ff5d8f", "#3ec5ff", "#ff9a3c", "#9b6bff", "#2ef0a0", "#ff3b4e", "#4d7bff", "#c6ff4a", "#ff4fd8", "#ffe9a8", "#45fff0", "#ff9ad5", "#b0ff9a"] },
  { id: "col_mint", kind: "colors", name: "mint", coins: 400, colors: ["#e9fff4", "#c6f7e2", "#9ff0d0", "#6fe3b8", "#3fd39f", "#22b88a", "#178f6e", "#f6ffd9", "#d8f7a8", "#b4ec7e", "#8fdc8a", "#5cc9a7", "#2fa39a", "#1d7f7a"] },
  { id: "col_pastel", kind: "colors", name: "pastel", coins: 600, colors: ["#ff9aa2", "#ffe39a", "#b5f5a0", "#9af5dc", "#9ac4ff", "#c9a6ff", "#ffb0e0", "#ffc09a", "#e8ffa6", "#a6ffb0", "#a6fffd", "#a6b0ff", "#eaa6ff", "#ffa6c2"] },
  { id: "col_ocean", kind: "colors", name: "ocean", unlock: 8, colors: ["#e8fbff", "#bff3ff", "#8be8ff", "#4fd6ff", "#21b7f2", "#1590d8", "#126cbd", "#14b8a6", "#2dd4bf", "#5eead4", "#99f6e4", "#0ea5e9", "#38bdf8", "#7dd3fc"] },
  { id: "col_mono", kind: "colors", name: "mono", coins: 900, colors: ["#ffffff", "#ededed", "#d9d9d9", "#c4c4c4", "#b0b0b0", "#9c9c9c", "#888888", "#f5f5f5", "#e0e0e0", "#cccccc", "#b8b8b8", "#a3a3a3", "#8f8f8f", "#7a7a7a"] },
  { id: "col_sunset", kind: "colors", name: "sunset", coins: 1200, colors: ["#fff1a8", "#ffd166", "#ffb347", "#ff8c42", "#ff6b4a", "#f2445e", "#d63384", "#a83279", "#ff9e80", "#ffcc80", "#ffe082", "#f48fb1", "#ce93d8", "#ff5252"] },
  { id: "col_arcade", kind: "colors", name: "arcade", coins: 1300, colors: ["#ff2e97", "#ffd319", "#00e5ff", "#8c1eff", "#ff901f", "#39ff88", "#f222ff", "#ff2975", "#29f0ff", "#fffb96", "#b967ff", "#05ffa1", "#01cdfe", "#ff71ce"] },
  { id: "col_berry", kind: "colors", name: "berry", coins: 1500, colors: ["#f9c5d1", "#f78fb3", "#e84393", "#c2185b", "#9c27b0", "#6a1b9a", "#ad1457", "#ff80ab", "#ce93d8", "#f06292", "#ba68c8", "#e1bee7", "#880e4f", "#4a148c"] },
  { id: "col_autumn", kind: "colors", name: "autumn", coins: 1800, colors: ["#ffe0b2", "#ffcc80", "#ffb74d", "#ff9800", "#f57c00", "#e65100", "#bf360c", "#d84315", "#8d6e63", "#a1887f", "#c0ca33", "#9e9d24", "#795548", "#ff7043"] },
  { id: "col_neon", kind: "colors", name: "neon", coins: 2500, colors: ["#39ff14", "#ff073a", "#00f0ff", "#ffea00", "#ff00e6", "#7d00ff", "#00ff9f", "#ff6a00", "#0aff6c", "#ff2fa0", "#00b3ff", "#fffb00", "#bc13fe", "#ff3131"] },
  { id: "col_candy", kind: "colors", name: "candy", coins: 2500, colors: ["#ff4d8d", "#ffe14d", "#4dff88", "#4de1ff", "#8d4dff", "#ff4dd2", "#ff8d4d", "#c6ff4d", "#4dffd2", "#4d8dff", "#d24dff", "#ff4d4d", "#4dff4d", "#ffd24d"] },
  { id: "col_aurora", kind: "colors", name: "aurora", coins: 2500, colors: ["#b9fbc0", "#98f5e1", "#8eecf5", "#90dbf4", "#a3c4f3", "#cfbaf0", "#f1c0e8", "#7ae582", "#25a18e", "#00a5cf", "#00f5d4", "#9b5de5", "#f15bb5", "#fee440"] },
  { id: "col_blackhole", kind: "colors", name: "black hole", coins: 2500, colors: ["#fff1d6", "#ffc46b", "#ff8c2a", "#ff5a1f", "#e8364a", "#c2185b", "#9b30d9", "#5b3fd6", "#2f6bff", "#19b5ff", "#7af0ff", "#ffe08a", "#ffb199", "#d6c2ff"] },
  { id: "col_glass", kind: "colors", name: "prism", coins: 2500, colors: ["#f2fbff", "#ffd6f1", "#d4f1ff", "#fff3c4", "#d9ffe8", "#e5dcff", "#ffc9c9", "#bfefff", "#ffb8e8", "#c9ffd9", "#fff0a8", "#c8d4ff", "#9ff3ff", "#ffd9b3"] },
  { id: "col_gold", kind: "colors", name: "gold rush", coins: 3000, colors: ["#fff6d5", "#ffe89a", "#ffd95c", "#ffc832", "#f5b100", "#e09a00", "#c98500", "#ffdf80", "#ffcf40", "#ffbf00", "#e6ac00", "#cc9900", "#b38600", "#ffe8a3"] },
  { id: "col_frost", kind: "colors", name: "frostbite", coins: 4000, colors: ["#ffffff", "#eaf7ff", "#cdeeff", "#a8e0ff", "#7ccbff", "#57b0ff", "#3d8bff", "#6d6bff", "#9a7bff", "#c7a8ff", "#e6d4ff", "#bff6ff", "#8ff0ff", "#5fe0ff"] },

  // ---------------- skins
  { id: "skin_classic", kind: "skin", name: "classic", free: true },
  { id: "skin_marble", kind: "skin", name: "marble", coins: 500, spots: "#ffffff", grad: ["#ffffff", 0.2] },
  { id: "skin_cute", kind: "skin", name: "cute face", unlock: 7, eyes: true },
  { id: "skin_ink", kind: "skin", name: "ink", coins: 800, outline: "#ffffff", label: "#ffffff" },
  { id: "skin_pearl", kind: "skin", name: "pearl", coins: 900, grad: ["#fff7f0", 0.5], shine: true, ring2: "#ffffff" },
  { id: "skin_jelly", kind: "skin", name: "jelly", coins: 1500, see: 0.35, outline: "#ffffff" },
  { id: "skin_spotty", kind: "skin", name: "spotty", coins: 2000, spots: true },
  { id: "skin_bubble", kind: "skin", name: "bubble", coins: 2500, grad: ["#ffffff", 0.45], shine: true },
  { id: "skin_frosted", kind: "skin", name: "frosted", coins: 2800, see: 0.45, grad: ["#ffffff", 0.55], outline: "#eaf6ff", shine: true },
  { id: "skin_royal", kind: "skin", name: "royal", coins: 3000, outline: "#ffcf40", eyes: true },
  { id: "skin_lava", kind: "skin", name: "lava", coins: 3500, grad: ["#fff06a", 0.95], glow: "#ff5a1f", spots: "#3a0c00" },
  { id: "skin_ghost", kind: "skin", name: "ghost", coins: 3700, see: 0.6, outline: "#e6e6ea", eyes: true },
  { id: "skin_galaxy", kind: "skin", name: "galaxy", coins: 3700, see: 0.82, grad: ["#3a1e6b", 0.7], stars: true, outline: "#d9ccff", label: "#ffffff" },
  { id: "skin_glass", kind: "skin", name: "glass", coins: 3700, see: 0.88, grad: ["#ffffff", 0.15], outline: "#ffffff", ring2: "#bfefff", shine: true, label: "#ffffff" },
  { id: "skin_crystal", kind: "skin", name: "crystal", coins: 5000, grad: ["#ffffff", 0.35], facets: true, shine: true, outline: "#ffffff" },
  { id: "skin_neon", kind: "skin", name: "neon", coins: 5000, see: 0.9, glow: true, ring2: true, label: "#ffffff" },

  // ---------------- cup themes
  { id: "cup_classic", kind: "cup", name: "classic", free: true, page: "#0e0e0e", plate: "#2c2c35", inside: "#000000", rim: "#1c1c24" },
  { id: "cup_mint", kind: "cup", name: "mint", coins: 450, page: "#0d1a16", plate: "#5fbf9f", inside: "#04100c", rim: "#2f7a63" },
  { id: "cup_midnight", kind: "cup", name: "midnight", coins: 700, page: "#0b1020", plate: "#25305a", inside: "#05070f", rim: "#141b33" },
  { id: "cup_forest", kind: "cup", name: "forest", unlock: 9, page: "#0e1a12", plate: "#2f4a35", inside: "#06100a", rim: "#16261a" },
  { id: "cup_candy", kind: "cup", name: "bubblegum", coins: 1400, page: "#2a1020", plate: "#a8467a", inside: "#1a0712", rim: "#5c2343" },
  { id: "cup_ocean", kind: "cup", name: "ocean", coins: 1800, page: "#06141f", plate: "#1d4e6b", inside: "#020a10", rim: "#0f2f42" },
  { id: "cup_ice", kind: "cup", name: "ice", coins: 2200, page: "#0f1a22", plate: "#9fd3e8", inside: "#06121a", rim: "#4f8aa3" },
  { id: "cup_lava", kind: "cup", name: "lava", coins: 3000, page: "#1a0702", plate: "#8a2a0e", inside: "#0d0300", rim: "#ff5a1f" },
  { id: "cup_gold", kind: "cup", name: "gold cup", coins: 3000, page: "#15110a", plate: "#a07a1e", inside: "#0a0803", rim: "#4d3a0d" },
  { id: "cup_space", kind: "cup", name: "deep space", coins: 3200, page: "#07030f", plate: "#3a1e6b", inside: "#000000", rim: "#1c0f36" },
  { id: "cup_neon", kind: "cup", name: "neon", coins: 3200, page: "#050008", plate: "#141018", inside: "#000000", rim: "#ff2fa0" },
  { id: "cup_glass", kind: "cup", name: "glass", coins: 3200, page: "#101820", plate: "#cfe8f2", inside: "#05090c", rim: "#ffffff", track: "#1b2a33" },
  { id: "cup_blackhole", kind: "cup", name: "event horizon", coins: 3200, page: "#020205", plate: "#120d0a", inside: "#000000", rim: "#ff8a2a", track: "#1e140c", art: "blackhole" },
  { id: "cup_sunset", kind: "cup", name: "sunset", unlock: 11, page: "#1f0d14", plate: "#e0704a", inside: "#120509", rim: "#8f2f4a", track: "#2a1018" },
  { id: "cup_arcade", kind: "cup", name: "arcade", coins: 4500, page: "#0d0221", plate: "#2b0f54", inside: "#05010d", rim: "#00e5ff", track: "#1a0638" },

  // ---------------- merge effects (looks only)
  { id: "fx_classic", kind: "fx", name: "pop", free: true, fx: "classic" },
  { id: "fx_bubbles", kind: "fx", name: "bubbles", coins: 500, fx: "bubbles" },
  { id: "fx_rings", kind: "fx", name: "rings", coins: 800, fx: "rings" },
  { id: "fx_splash", kind: "fx", name: "splash", coins: 1400, fx: "splash" },
  { id: "fx_sparkle", kind: "fx", name: "sparkle", coins: 1600, fx: "sparkle" },
  { id: "fx_confetti", kind: "fx", name: "confetti", coins: 2400, fx: "confetti" },
  { id: "fx_fireworks", kind: "fx", name: "fireworks", coins: 2500, fx: "fireworks" },
  { id: "fx_gold", kind: "fx", name: "gold rush", coins: 3000, fx: "gold" },
  { id: "fx_hearts", kind: "fx", name: "hearts", coins: 3200, fx: "hearts" },
  { id: "fx_shatter", kind: "fx", name: "glass shatter", coins: 3200, fx: "shatter" },
  { id: "fx_lightning", kind: "fx", name: "lightning", coins: 3200, fx: "lightning" },
  { id: "fx_stars", kind: "fx", name: "shooting stars", unlock: 10, fx: "stars" },
  { id: "fx_blackhole", kind: "fx", name: "black hole", coins: 3700, fx: "blackhole" },
  { id: "fx_glasswave", kind: "fx", name: "glass shockwave", coins: 3700, fx: "glasswave" },

  // ---------------- throw trails (looks only): what a blob leaves behind while it flies
  { id: "trail_none", kind: "trail", name: "no trail", free: true, trail: "none" },
  { id: "trail_streak", kind: "trail", name: "streak", coins: 400, trail: "streak" },
  { id: "trail_dust", kind: "trail", name: "star dust", coins: 900, trail: "dust" },
  { id: "trail_bubbles", kind: "trail", name: "bubbles", coins: 1200, trail: "bubbles" },
  { id: "trail_goo", kind: "trail", name: "goo drip", coins: 1800, trail: "goo" },
  { id: "trail_hearts", kind: "trail", name: "hearts", coins: 2400, trail: "hearts" },
  { id: "trail_rainbow", kind: "trail", name: "rainbow", coins: 3000, trail: "rainbow" },
  { id: "trail_stars", kind: "trail", name: "shooting star", unlock: 10, trail: "stars" },
  { id: "trail_comet", kind: "trail", name: "comet", coins: 4000, trail: "comet" },
];

S.BY_ID = {};
for (const it of S.ITEMS) {
  if (it.colors) {
    const t = it.colors.slice();
    for (let k = 14; k <= 17; k++) t[k] = t[k] || (it.id === "col_classic" ? giant[k - 14] : t[(k - 14) * 3]);
    it.palette = t;
  }
  S.BY_ID[it.id] = it;
}
S.DEFAULT = { colors: "col_classic", skin: "skin_classic", cup: "cup_classic", fx: "fx_classic", trail: "trail_none" };
S.KINDS = ["colors", "skin", "cup", "fx", "trail"];
S.KIND_NAMES = { colors: "blob colours", skin: "skins", cup: "cup themes", fx: "merge effects", trail: "throw trails" };

S.has = (it, save) => !!(it.free || save.owned[it.id] || (it.unlock != null && save.bestLevel >= it.unlock));
// page order: free, unlocks, then coins cheapest first
S.order = (kind) => S.ITEMS.filter((i) => i.kind === kind).sort((a, b) => {
  const r = (i) => i.free ? 0 : i.unlock != null ? 1 : 2;
  if (r(a) !== r(b)) return r(a) - r(b);
  if (a.unlock != null && b.unlock != null) return a.unlock - b.unlock;
  return (a.coins || 0) - (b.coins || 0);
});
