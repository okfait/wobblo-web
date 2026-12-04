# Rebuilds the edited sounds in sfx/ (needs ffmpeg with soxr + rubberband).
# Put the freesound previews (the -hq.mp3 files) next to this script as <id>.mp3 first:
#   339343 is already in sfx/merge.mp3; 462089, 404358, 446111, 732245 from cdn.freesound.org.
# usage: python tools/make_sfx.py <folder with the previews> <sfx folder>
import subprocess, sys, os
src, out = sys.argv[1], sys.argv[2]
def ff(args): subprocess.run(["ffmpeg", "-y", "-v", "error"] + args, check=True)

# merge sound per blob size: SPEED + PITCH per blob, picked by geo in the merge tuner page (2026-12-04).
#   SPEED = how fast it plays (1 = normal, 0.5 = half speed = twice as long), PITCH = semitones up/down.
# how it's made: first "tape speed" (resample) straight to the wanted pitch = clean, no artefacts,
# then rubberband only stretches the length to the wanted speed (pitch stays put). the big ones get
# stretched a lot (131k = 0.02x = ~10x stretch on top), that's the smeary slow "hum" sound.
# 32 (L5) wasn't in geo's list: halfway between 16 and 64. 16k+ pitch: tuner bottomed out at -24,
# geo said go 1 lower per size from 16k, so -25 -26 -27 -28.
import math, re
#          1+1   4     8    16    32    64    128   256   512   1k    2k    4k    8k    16k   32k   65k   131k
SPEED = [1, 2.28, 1.54, 1.44, 1.28, 1.13, 1.00, 0.86, 0.74, 0.64, 0.50, 0.37, 0.26, 0.20, 0.15, 0.10, 0.05, 0.02]
PITCH = [0, 15.0, 13.5, 7.0, 2.5, 0.5, -1.5, -3.0, -5.0, -7.0, -12.0, -15.0, -18.0, -21.0, -25.0, -26.0, -27.0, -28.0]
# slow ones would be way too long (131k at 0.02x = 77s), so they get cut + a long smooth fade.
# bigger blob = a bit longer, but never more than ~4.7s so it can't drown the game.
def cut(L):
    if L <= 12: return 3.2, 0.9
    return 3.2 + 0.3 * (L - 12), 0.9 + 0.18 * (L - 12)  # L17: 4.7s with a 1.8s fade
def peak_db(path):
    r = subprocess.run(["ffmpeg", "-v", "info", "-i", path, "-af", "astats=measure_perchannel=none:measure_overall=Peak_level",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(re.findall(r"Peak level dB: (-?[\d.]+|-inf)", r)[-1])
for L in range(1, 18):
    speed, semis = SPEED[L], PITCH[L]
    ratio = 2 ** (semis / 12)                    # tape speed that gives exactly this pitch
    af = f"asetrate={round(44100 * ratio)},aresample=44100:resampler=soxr:precision=28"
    tempo = speed / ratio                        # leftover length change, done without touching pitch
    if abs(math.log2(tempo)) > 0.01:
        af += f",rubberband=tempo={tempo:.4f}:transients=smooth:pitchq=quality" + (":window=long" if tempo < 0.5 else "")
    if L >= 9: af += f",lowpass=f={int(9000 / (1 + 0.25 * (L - 8)))}"
    full = 1.54 / speed  # the original is 1.54s long
    keep, fade = cut(L)
    if full <= keep: keep, fade = full, 0.08
    af += f",atrim=0:{keep:.2f},afade=t=out:st={max(0, keep - fade):.2f}:d={fade}:curve=qsin"
    tmp = f"{out}/_m{L}.wav"
    ff(["-i", f"{out}/merge.mp3", "-af", af, "-ar", "44100", "-c:a", "pcm_f32le", tmp])
    # no clipping: if a file peaks above -1 dB, turn just that one down to -1 dB
    gain = min(0.0, -1.0 - peak_db(tmp))
    ff(["-i", tmp, "-af", f"volume={gain:.2f}dB", "-ar", "44100", "-b:a", "160k", f"{out}/m{L}.mp3"])
    os.remove(tmp)

# level done = woosh (quieter) + success, faded out
ff(["-i", f"{src}/462089.mp3", "-i", f"{src}/404358.mp3", "-filter_complex",
    "[0:a]volume=0.38[a];[1:a]volume=1.0[b];[a][b]amix=inputs=2:normalize=0:duration=longest,atrim=0:3.3,afade=t=out:st=2.0:d=1.3,alimiter=limit=0.95",
    "-ar", "44100", "-b:a", "128k", f"{out}/win.mp3"])
# star (played higher for each star in the game)
ff(["-i", f"{src}/446111.mp3", "-af", "afade=t=out:st=0.55:d=0.39", "-ar", "44100", "-b:a", "128k", f"{out}/star.mp3"])
# game over layer: cut at 0.908s with a fade
ff(["-i", f"{src}/732245.mp3", "-af", "atrim=0:0.908,afade=t=in:d=0.01,afade=t=out:st=0.58:d=0.328", "-ar", "44100", "-b:a", "128k", f"{out}/over2.mp3"])
