# Rebuilds the edited sounds in sfx/ (needs ffmpeg with rubberband).
# Put the freesound previews (the -hq.mp3 files) next to this script as <id>.mp3 first:
#   339343 is already in sfx/merge.mp3; 462089, 404358, 446111, 732245 from cdn.freesound.org.
# usage: python tools/make_sfx.py <folder with the previews> <sfx folder>
import subprocess, sys
src, out = sys.argv[1], sys.argv[2]
def ff(args): subprocess.run(["ffmpeg", "-y", "-v", "error"] + args, check=True)

# merge sound per blob size: small = quicker + a touch higher, from 128 up slower + deeper each size
for L in range(1, 18):
    if L <= 6: tempo, semis, lp = 1.45 - 0.07 * (L - 1), 2.0 - 0.3 * (L - 1), 0
    else:
        k = L - 6
        tempo, semis, lp = max(0.36, 0.86 ** k), max(-13, -1.5 * k), int(7000 / (1 + 0.32 * k))
    af = f"rubberband=tempo={tempo:.3f}:pitch={2 ** (semis / 12):.4f}:transients=smooth:pitchq=quality"
    if lp: af += f",lowpass=f={lp}"
    keep = min(1.54 / tempo, 2.6)
    af += f",atrim=0:{keep:.2f},afade=t=out:st={max(0, keep - 0.6):.2f}:d=0.6"
    ff(["-i", f"{out}/merge.mp3", "-af", af, "-ar", "44100", "-b:a", "96k", f"{out}/m{L}.mp3"])

# level done = woosh (quieter) + success, faded out
ff(["-i", f"{src}/462089.mp3", "-i", f"{src}/404358.mp3", "-filter_complex",
    "[0:a]volume=0.38[a];[1:a]volume=1.0[b];[a][b]amix=inputs=2:normalize=0:duration=longest,atrim=0:3.3,afade=t=out:st=2.0:d=1.3,alimiter=limit=0.95",
    "-ar", "44100", "-b:a", "128k", f"{out}/win.mp3"])
# star (played higher for each star in the game)
ff(["-i", f"{src}/446111.mp3", "-af", "afade=t=out:st=0.55:d=0.39", "-ar", "44100", "-b:a", "128k", f"{out}/star.mp3"])
# game over layer: cut at 0.908s with a fade
ff(["-i", f"{src}/732245.mp3", "-af", "atrim=0:0.908,afade=t=in:d=0.01,afade=t=out:st=0.58:d=0.328", "-ar", "44100", "-b:a", "128k", f"{out}/over2.mp3"])
