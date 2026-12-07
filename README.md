# Wobblo (browser version)

Squishy blob merge game. Throw blobs from the top row, same numbers merge, don't let the pile push both side bumpers in.

Browser port of the Roblox game Wobblo (v1.8). Plays on phones and PCs, no install. Progress saves in your browser.

Play: open `index.html` through any web server (GitHub Pages serves it as-is, no build step).


Sounds: Freesound + Kenney. Merge sound "soft-blip-E Major" by newagesoup (CC BY 4.0, https://freesound.org/s/339343/), the rest CC0. Full list in `sfx/CREDITS.txt`. Level limits in `js/levels_tuned.js` come from a bot playing each level 8 times (real World physics, headless in node).

Font: Montserrat (SIL Open Font License 1.1), self-hosted in `fonts/`. Offline: `sw.js` keeps a copy of every file the game loaded (network first, saved copy when offline or slow).
