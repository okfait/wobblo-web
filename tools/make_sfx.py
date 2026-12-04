# Rebuilds the edited sounds in sfx/ (needs ffmpeg with soxr + rubberband).
# Put the freesound previews (the -hq.mp3 files) next to this script as <id>.mp3 first:
#   339343 is already in sfx/merge.mp3; 462089, 404358, 446111, 732245 from cdn.freesound.org.
# usage: python tools/make_sfx.py <folder with the previews> <sfx folder>
import subprocess, sys
src, out = sys.argv[1], sys.argv[2]
def ff(args): subprocess.run(["ffmpeg", "-y", "-v", "error"] + args, check=True)

# merge sound per blob size. set SPEED and PITCH per blob separately (paste values from the tuner here):
#   SPEED = how fast it plays (1 = normal, 2 = twice as fast), PITCH = semitones up/down (0 = normal).
# when PITCH matches what SPEED does by itself (like a record sped up / slowed down, PITCH = 12*log2(SPEED))
# it's a clean resample with no artefacts. only the leftover pitch gets shifted separately (rubberband),
# which is what can sound a bit warbly, so keep them close for the cleanest sound.
# default: 1+1 = highest + quickest, a step lower every size; from 128 up big steps: slower, deeper, softer.
import math
#          1+1   4    8    16   32   64   128  256  512  1k   2k   4k   8k    16k  32k  65k  131k
PITCH = [0, 9, 7.5, 6, 4.5, 3, 1.5, -1, -3, -5, -7, -9, -11, -12.5, -14, -15, -16, -17]
SPEED = [1] + [round(2 ** (p / 12), 3) for p in PITCH[1:]]
for L in range(1, 18):
    speed, semis = SPEED[L], PITCH[L]
    af = f"asetrate={int(44100 * speed)},aresample=44100:resampler=soxr:precision=28"
    extra = semis - 12 * math.log2(speed)
    if abs(extra) > 0.05:
        af += f",rubberband=pitch={2 ** (extra / 12):.4f}:transients=smooth:pitchq=quality"
    if L >= 9: af += f",lowpass=f={int(9000 / (1 + 0.25 * (L - 8)))}"
    full = 1.54 / speed  # the original is 1.54s long; only the very slow big ones get cut + faded
    keep, fade = (3.2, 0.9) if full > 3.2 else (full, 0.08)
    af += f",atrim=0:{keep:.2f},afade=t=out:st={max(0, keep - fade):.2f}:d={fade}"
    ff(["-i", f"{out}/merge.mp3", "-af", af, "-ar", "44100", "-b:a", "160k", f"{out}/m{L}.mp3"])

# level done = woosh (quieter) + success, faded out
ff(["-i", f"{src}/462089.mp3", "-i", f"{src}/404358.mp3", "-filter_complex",
    "[0:a]volume=0.38[a];[1:a]volume=1.0[b];[a][b]amix=inputs=2:normalize=0:duration=longest,atrim=0:3.3,afade=t=out:st=2.0:d=1.3,alimiter=limit=0.95",
    "-ar", "44100", "-b:a", "128k", f"{out}/win.mp3"])
# star (played higher for each star in the game)
ff(["-i", f"{src}/446111.mp3", "-af", "afade=t=out:st=0.55:d=0.39", "-ar", "44100", "-b:a", "128k", f"{out}/star.mp3"])
# game over layer: cut at 0.908s with a fade
ff(["-i", f"{src}/732245.mp3", "-af", "atrim=0:0.908,afade=t=in:d=0.01,afade=t=out:st=0.58:d=0.328", "-ar", "44100", "-b:a", "128k", f"{out}/over2.mp3"])
