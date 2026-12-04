# Rebuilds the edited sounds in sfx/ (needs ffmpeg with soxr + rubberband).
# needs the rubberband command line tool too (v3+, for the R3 engine) and numpy.
# merge source is in tools/src/339343_4067257-hq.ogg (freesound 339343 by newagesoup, CC BY 4.0, 48k hq preview).
# for the rest put the freesound previews 462089, 404358, 446111, 732245 as <id>.mp3 in tools/src too.
# usage: python tools/make_sfx.py tools/src sfx
import subprocess, sys, os
src, out = sys.argv[1], sys.argv[2]
def ff(args): subprocess.run(["ffmpeg", "-y", "-v", "error"] + args, check=True)

# merge sound per blob size: SPEED + PITCH per blob, picked by geo in the merge tuner page (2026-12-04).
#   SPEED = how fast it plays (1 = normal, 0.5 = half speed = twice as long), PITCH = semitones up/down.
# 32 (L5) wasn't in geo's list: halfway between 16 and 64. 16k+ pitch: tuner bottomed out at -24,
# geo said go 1 lower per size from 16k, so -25 -26 -27 -28.
import math, re
import numpy as np
def load(p):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-f", "f32le", "-ac", "1", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)
#          1+1   4     8    16    32    64    128   256   512   1k    2k    4k    8k    16k   32k   65k   131k
SPEED = [1, 2.28, 1.54, 1.44, 1.28, 1.13, 1.00, 0.86, 0.74, 0.64, 0.50, 0.37, 0.26, 0.20, 0.15, 0.10, 0.05, 0.02]
PITCH = [0, 15.0, 13.5, 7.0, 2.5, 0.5, -1.5, -3.0, -5.0, -7.0, -12.0, -15.0, -18.0, -21.0, -25.0, -26.0, -27.0, -28.0]
# slow ones would be way too long (131k at 0.02x = 77s), so they get cut + a long smooth fade.
# bigger blob = a bit longer, but never more than ~4.7s so it can't drown the game.
def cut(L):
    if L <= 12: return 3.2, 0.9
    return 3.2 + 0.3 * (L - 12), 0.9 + 0.18 * (L - 12)  # L17: 4.7s with a 1.8s fade
# low ones on phone speakers: a phone can't play much under ~250 Hz, so 2k+ blobs (65-200 Hz) were
# almost silent / thin there. we add a quiet copy one octave up (made from the low part of the sound,
# same note) so you still hear the note on a phone. on headphones the real deep note is still there.
def octave_gain(L):
    if L < 10: return 0.0
    return 0.75 + (1.5 - 0.75) * (L - 10) / 7   # 2nd harmonic ~ -10 dB (1k) .. -4 dB (131k) under the note
SR = 48000
def peak_db(path):
    r = subprocess.run(["ffmpeg", "-v", "info", "-i", path, "-af", "astats=measure_perchannel=none:measure_overall=Peak_level",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(re.findall(r"Peak level dB: (-?[\d.]+|-inf)", r)[-1])
# quality (2026-12-04 fix): the old files were made from sfx/merge.mp3, a 44.1k 128k mp3 that was already a
# re-encode of freesound's preview. now: freesound's 48k hq ogg preview (339343_4067257-hq.ogg, best file you can
# get without a login), mono (the sound is mono anyway, and stretching L/R apart made them cancel each other out
# on phone speakers = hollow/phasey), 48k all the way (= iPhone's own rate, no resampling), rubberband's newer
# R3 engine in offline mode (way cleaner stretch than the realtime R2 one ffmpeg uses), no extra muffling.
# same cut as merge.mp3 (1.54s long, linear fade from 1.0s), but starting right at the hit (0.132s) so the slow
# ones don't wait before they start (at 0.02x even 12 ms of lead-in = 0.6s of nothing).
base = f"{out}/_merge_base.wav"
ff(["-i", f"{src}/339343_4067257-hq.ogg", "-af",
    f"aresample={SR}:resampler=soxr:precision=28,pan=mono|c0=0.5*c0+0.5*c1,atrim=0.132:1.672,asetpts=N/SR/TB,"
    "afade=t=out:st=1.0:d=0.54", "-c:a", "pcm_f32le", base])
for L in range(1, 18):
    speed, semis = SPEED[L], PITCH[L]
    ratio = 2 ** (semis / 12)                    # tape speed that gives exactly this pitch
    tempo = speed / ratio                        # leftover length change, done without touching pitch
    a, b = f"{out}/_a{L}.wav", f"{out}/_b{L}.wav"
    # 1) "tape speed" straight to the wanted pitch (clean, like a sped up / slowed down record)
    ff(["-i", base, "-af", f"asetrate={round(SR * ratio)},aresample={SR}:resampler=soxr:precision=28",
        "-c:a", "pcm_f32le", a])
    # 2) rubberband R3 (offline, finer engine) fixes the length to the wanted speed, pitch stays put
    #    the hit itself (first few ms) is NOT stretched (time map), only what comes after: otherwise at 0.02x
    #    the attack would take 0.4s to fade in and the merge would feel late.
    if abs(math.log2(tempo)) > 0.01:
        x = load(a)
        h = np.abs(x[: int(SR * 0.3)])
        k0 = int(np.argmax(h > 0.5 * h.max()))                 # the first hit...
        k = k0 + int(np.argmax(h[k0 : k0 + SR // 100]))         # ...and its loudest point
        n = len(x)
        with open(f"{out}/_map.txt", "w") as fm:
            fm.write(f"{k} {k}\n{n} {k + round((n - k) / tempo)}\n")
        subprocess.run(["rubberband", "-q", "-3", "-M", f"{out}/_map.txt", "-D", f"{(k + (n - k) / tempo) / SR:.6f}",
                        a, b], check=True)
        os.replace(b, a); os.remove(f"{out}/_map.txt")
    # 3) octave layer for phone speakers (low ones only) + cut + smooth fade
    full = 1.54 / speed  # the original is 1.54s long
    keep, fade = cut(L)
    if full <= keep: keep, fade = full, 0.08
    tail = f"atrim=0:{keep:.3f},afade=t=out:st={max(0, keep - fade):.3f}:d={fade}:curve=qsin"
    g = octave_gain(L)
    if g:
        f0 = 330 * ratio  # the note's root (E4 = 330 Hz in the original)
        fc = ["-filter_complex",
              f"[0:a]asplit[x][y];[y]lowpass=f={f0 * 1.5:.0f}:p=2,lowpass=f={f0 * 1.5:.0f}:p=2,aeval=abs(val(0)),"
              f"highpass=f={f0 * 1.5:.0f}:p=2,highpass=f={f0 * 1.5:.0f}:p=2,lowpass=f=4000,volume={g:.3f}[h];"
              f"[x][h]amix=inputs=2:normalize=0,{tail}"]
    else:
        fc = ["-af", tail]
    ff(["-i", a] + fc + ["-c:a", "pcm_f32le", b])
    # no clipping: if a file peaks above -1 dB, turn just that one down to -1 dB
    gain = min(0.0, -1.0 - peak_db(b))
    ff(["-i", b, "-af", f"volume={gain:.2f}dB", "-ar", str(SR), "-ac", "1", "-c:a", "libmp3lame", "-b:a", "160k",
        f"{out}/m{L}.mp3"])
    os.remove(a); os.remove(b)
# sfx/merge.mp3 itself (still used for the "new best" pop) = the same clean base
ff(["-i", base, "-af", "volume=2dB", "-ar", str(SR), "-ac", "1", "-c:a", "libmp3lame", "-b:a", "160k", f"{out}/merge.mp3"])
os.remove(base)

# level done = woosh (quieter) + success, faded out
ff(["-i", f"{src}/462089.mp3", "-i", f"{src}/404358.mp3", "-filter_complex",
    "[0:a]volume=0.38[a];[1:a]volume=1.0[b];[a][b]amix=inputs=2:normalize=0:duration=longest,atrim=0:3.3,afade=t=out:st=2.0:d=1.3,alimiter=limit=0.95",
    "-ar", "44100", "-b:a", "128k", f"{out}/win.mp3"])
# star (played higher for each star in the game)
ff(["-i", f"{src}/446111.mp3", "-af", "afade=t=out:st=0.55:d=0.39", "-ar", "44100", "-b:a", "128k", f"{out}/star.mp3"])
# game over layer: cut at 0.908s with a fade
ff(["-i", f"{src}/732245.mp3", "-af", "atrim=0:0.908,afade=t=in:d=0.01,afade=t=out:st=0.58:d=0.328", "-ar", "44100", "-b:a", "128k", f"{out}/over2.mp3"])
