// Wobblo settings (ported 1:1 from the Roblox game's Config module, v1.8)
export const C = {};

C.VERSION = "v1.8 web";

C.SKIN_SLACK = 1;
C.SKIN_PUSH = 1;
C.FLY_SPRING = 45;
C.FLY_DAMP = 0.4;
C.FLY_KICK = 1.5;
C.TOP_MELT = true;
C.TOP_MELT_SQUEEZE = 140;
C.TOP_MORPH_RATE = 14;
C.TOP_MORPH_TIME = 0.28;
C.BOUNCE_MAX = 110;
C.SHOVE_TIME = 0.25;
C.SHOVE_GRIP = 5;
C.SHOVE_MIN_AGE = 0.4;
C.ROW_SETTLE = 0.8;
C.SHOVE_KICK = 0.5;
C.ROW_SQUEEZE = 500;
C.ROW_PERCH = 1.5;
C.SENSE_MAX_SPEED = 90;

C.CW = 524; C.CH = 582;
C.WL = 22; C.WR = 502; C.WT = 24; C.WB = 540;
C.CORNER_R = 90;
C.BAR_Y = 90;
C.HH = 21;
C.PORT_Y = 190;
// side sensors: round pads sunk into the wall (only B_OUT of the 38 radius pokes out).
// SENSE_OUT = where the sensing zone sits (the old, more exposed spot) so game length stays the same.
// PUSH_*: how hard the pad itself gets shoved into the wall: by contact (GAIN) and by how crowded it is (D)
C.BR = 38; C.B_OUT = 26; C.B_MAX = 26; C.SENSE_OUT = 38;
C.PUSH_GAIN = 120; C.PUSH_MAX = 20; C.PUSH_IN = 14; C.PUSH_D = 0.8;
C.BUMP_H = 0;

C.MAXL = 17;
C.BEAD = 5;
C.SPACING = 4.5;
C.SPACING_POW = 1;
C.SPACING_MAX = 9;
C.SPACING_SKIN = 1.3;
C.SPACING_AIR = 1;
C.RAD = []; C.NUMS = [];
for (let k = 0; k <= C.MAXL; k++) { C.RAD[k] = 24 * Math.pow(1.13, k); C.NUMS[k] = Math.pow(2, k); }

C.SUBSTEPS = 8;
C.GRAVITY = 80;
C.SQUISH = 0.35 / 400;
C.SKIN_SOFT = 0.0006;
C.BAR_SKIN = 0.000002;
C.TANGLE_AR = 0.55;
C.TANGLE_TIME = 0.35;
C.TANGLE_STEP = 5;
C.SKIN_SIZE_POW = 1.5;
C.FRICTION = 0.32;
C.WALL_FRICTION = 0.25;
C.INNER_DAMP = 3.2;
C.AIR_DAMP = 0.08;
C.MAX_SPEED = 1500;
C.BORN_CAP = 0.7;
C.MELT_SPEED = 5;
// shaped blobs (chapter 4): how hard they hold their shape, and how jelly they go
C.SHAPE_STIFF = 0.05;        // pull per small step when firm
C.SHAPE_SOFT_MIN = 0.05;     // fully soft = this much of the firm pull
C.SHAPE_SOFT_CAP = 1.2;      // max tug per bead per small step while soft (px)
C.SHAPE_MERGE_SOFT = 3;      // seconds a fresh merge stays soft
C.SHAPE_MERGE_SOFTNESS = 0.7; // how soft (0..1) a fresh merge starts
C.SHAPE_MERGE_ROUND = 1.4;   // seconds a fresh merge takes to grow from roundish into its shape
C.SHAPE_MERGE_ROUNDNESS = 1; // how round (0..1) a fresh merge starts
C.SHAPE_THROW_SOFT = 380;    // throws faster than this squish a bit
C.SHAPE_HIT_SOFT = 150;      // speed lost in one frame that counts as a hard hit
C.POP = 1.1;
C.POP_TIME = 0.14;

C.THROW_PER_PX = 3.4;
C.THROW_MAX_DRAG = 210;
C.THROW_MIN_DRAG = 24;

C.GAPFULL = 172;
C.BAR_CENTER = 0.25;
C.BAR_SPEED = 200;
C.BAR_GAIN = 4;
C.SPAWN_SPEED = 420;
C.BAR_DAMP = 5;
C.BAR_SLACK = 1;
C.SEL_GROW = 6;
C.SPAWN_UNLOCK = [0, 1, 1, 2, 2, 3, 4, 5];

C.MERGE_COOL_BASE = 0.3;
C.MERGE_COOL_PER = 0.15;
C.MERGE_COOL_MAX = 2.2;

C.FULL_AT = 0.97;
C.FULL_TIME = 0.8;
C.NEAR_CAP = 1;
C.SENSE_LOW = 0.3;
C.BUMP_GAIN = 26;
C.SENSE_RANGE = 22;

C.BARA = []; C.BARW = [];
for (let k = 0; k <= C.MAXL; k++) {
  const rr = C.RAD[k] - C.BEAD;
  const P = 2 * Math.PI * rr;
  const h = 2 * (C.HH - C.BEAD);
  const w = Math.max(0, (P - Math.PI * h) / 2);
  const A = w * h + Math.PI * (h / 2) ** 2;
  C.BARA[k] = Math.min(1, A / (Math.PI * rr * rr));
  C.BARW[k] = w + h + 2 * C.BEAD;
}
C.BARA_SEL = []; C.BARW_SEL = [];
for (let k = 0; k <= C.MAXL; k++) {
  const rr = C.RAD[k] - C.BEAD;
  const P = 2 * Math.PI * rr;
  const h = Math.min(2 * rr, 2 * (C.HH + C.SEL_GROW - C.BEAD));
  const w = Math.max(0, (P - Math.PI * h) / 2);
  const A = w * h + Math.PI * (h / 2) ** 2;
  C.BARA_SEL[k] = Math.min(1, A / (Math.PI * rr * rr));
  C.BARW_SEL[k] = w + h + 2 * C.BEAD;
}

C.COLORS = ["#ffd23f", "#ff5d8f", "#3ec5ff", "#ff9a3c", "#9b6bff", "#2ef0a0", "#ff3b4e", "#4d7bff",
  "#c6ff4a", "#ff4fd8", "#ffe9a8", "#45fff0", "#ff9ad5", "#b0ff9a", "#ff7b54", "#6c5ce7", "#00cec9", "#ffffff"];

C.OUTLINE = 1.8;
C.OUTLINE_SKIN = 0.9;
C.SEE_RING = 2.5;

// coins: 1 coin per this many points at game over
C.POINTS_PER_COIN = 100;
