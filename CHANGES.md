# What's different from the Roblox version

## Changed
- Robux / VIP shop items now cost coins (about 25 coins per robux). Unlock items (make a 256 etc) stay the same.
- Continues ("keep going?" after the cup fills) cost coins instead of robux: pop small blobs 150/300/600, shake + shrink 250/500/1000, pop top half 400/800/1600. Still max 3 per game, still none in the daily cup.
- Saving = this browser on this device (localStorage), not a Roblox account.
- Daily cup + quests reset at the player's local midnight. The daily cup schedule uses its own dice, so it's not the same cup as Roblox on the same day.
- Sounds are made by the browser (Roblox sound ids can't play outside Roblox).
- Font: Montserrat Black (closest free font to Gotham).
- Quest rerolls were robux-only -> removed.

## Removed (needs Roblox servers / other players / real money)
- Multiplayer, quick play, ranked 1v1 + elo, rooms, invites, bots, troll powers, power pass
- Leaderboards, friends tab, players list, profile cards, chat, badges
- VIP pass, coin packs, starter pack, 2x coin boost, robux sets/bundles, the "party" coin event
- Streak notifications, /sandbox, owner mode, update news popup

## Kept
- The full physics (ported line by line from the Roblox World module), all blob sizes up to 131072
- Start with blobs / start empty, daily cup (patterns + twists, one try a day)
- Shop: all colours, skins, cup themes, merge effects (incl. glass shockwave)
- Daily / weekly / monthly quests + bonus, play streak coins, records, settings (sound, performance mode, effects, cup shake, fps)

## Update 2 (web only)

- **Menu background is solid now.** The game no longer shows through the menu; slow floating blobs drift behind it instead.
- **Real sounds.** The synth beeps are gone. The game now uses real recorded sounds from Kenney (CC0 / free to use), pitched per blob size like before. Roblox's own sounds can't be used: they're licensed for Roblox only and the Roblox servers won't hand them out to a website.
- **Levels mode (new, not in Roblox).** 60 levels in 6 chapters (squishy start, pattern pile, floaty town, heavy rain, big league, the gauntlet). Each level has a goal (make a blob, get points, do merges, make several blobs) and a limit (throws or time). 1 to 3 stars depending on how much you have left. Every 10th level is a boss. Coins for the first clear and for each new star. Out of throws/time = buy +5 throws / +30 s with coins (max 3 times, only 1 star then). Limits were tuned by a bot that played every level.
- Desktop: the cup sits a bit lower so the level / daily banner never covers it.

## update 3 (map + darker menu)
- **Levels map is now a saga-style road** you swipe sideways (level 1 on the left). Levels are blobs on a winding road, stars above the ones you beat, bosses get a crown, locked ones are grey. Each chapter has its own sign and its own scenery made of faint blobs (floating ones in floaty town, rain in heavy rain, little pattern piles in pattern pile). Your own blob (equipped skin) bounces over your next level. A "level N" button brings you back to it if you scroll away. Mouse: drag or scroll wheel.
- **Level cards**: tapping a level opens a card (goal checklist, stars you have, coins for first clear, big play button). Finishing a level shows a "level done!" card where the stars pop in one by one, the goals get ticked, coins count up, and "next" takes you back to the map where your blob hops to the next level and opens it. Failing shows a red card with your progress, the buy-more-throws option, retry and map.
- **Darker background**: menus are now near-black so the buttons stand out; the classic cup page is darker too.


## polish pass (map, cards, hud, animations, language)
- level map: the road now swings top-to-bottom so it fills a phone screen; levels evenly spaced on it, goo ground, slow "far" blobs for depth, chapter signs placed where they don't cover anything
- level cards: real blobs peek out next to the ribbon (were green boxes), big goal / throws tiles, twist shown as chips, cards animate out
- in-game level hud: two big tiles (goal blob | throws left), throws number bumps + turns red at 3; cup leaves room for it
- top-left button says "back" now, brighter + bigger, shown on every screen size
- squishy button presses + blob droplets on click, menu screens slide in row by row, old screen fades out, map nodes pop in
- language: settings > language (english / română). page also works with safari / chrome "translate page" (lang set, real text)

## Chapters play differently (2026-12-04)
- **Every chapter has its own mechanic now** (was mostly "make an X in N throws" with gravity changes):
  1. squishy start: the basics, plus a first "clear the floor" level
  2. floor puzzles: the cup starts with a layout (stairs, castle, pyramid, fortress...). Goal: merge away every glowing starting blob
  3. weird cups: a big peg, shelves, a wall in the middle, a funnel, pins, a hump, a tilted bar, pockets, zigzag shelves
  4. shape shifters: square blobs, long blobs, triangle blobs, and "every number its own shape"
  5. wild weather: low gravity, heavy gravity, gusts of wind that switch sides, slippery ice, and combos
  6. rock bottom: grey stones that never merge; a merge right next to one cracks it (1-3 hits). Goal: break every stone
- New goal kinds: clear the starting blobs, break the stones (plus make / make several / points / merges)
- Level cards list what's special as chips (cup, shapes, weather, stones). Map scenery matches the new chapters
- Limits re-tuned: a bot played every level 8 times; limit = 75th percentile x a factor that gets tighter each chapter (bosses tighter)


## Web-only extras (Dec 2026)
- First-time tutorial (js/tutorial.js): finger shows drag-to-aim / let go, then a 2 + 2 = 4 merge demo, then a paused spotlight on the side sensors, then the level goal. Skippable, shown once, replay from "how to play".
- Daily spin (js/spin.js): one free wheel spin per local day. Spinning on days in a row = the streak (the old "streak coins" are now the spin's streak bonus, no longer paid for the first game of the day). Every 7th day = golden wheel. Prizes: coins, free continues (work on continues and on extra throws/time in levels), or a random shop item you don't own.
- Squishy shaped blobs (chapter 4): square/long/triangle blobs go a little jelly on hard throws and hard hits, and a merge melts the two into one round goo that grows into its new shape over ~1.4s and stays soft for ~3s, so it settles gently instead of snapping (js/world.js soften/roundOut, C.SHAPE_* in config.js).

## Story mode v2: harder, 300 levels, more light (2026-12-05)
- **Copy my stats**: clipboard button on the map bar copies stars + per-level stats (plays, wins, fails, quits, time, tries to first win, best used) to paste to Claude. Saves stay compatible (same save key, new `lvs` field).
- **Harder**: every hand made level 1-60 got a bigger goal; limits are now the bot's median x 1.3 (chapter 1) down to x 1.0 (chapter 30), bosses x0.92. Old stars are kept.
- **24 new chapters (61-300)**, each 10 levels built from the chapter's recipe (seeded, same every time):
  tick tock (bombs: fuse = throws, merge next to them or merge them), deep freeze (frozen blobs, merge next to them to thaw),
  gold rush (golden blobs in the row), moving parts (spinners, sliders, elevator, windmill...), lights out (dark cup, light from throws/merges, pitch black later),
  warp zone (portals for flying blobs), conveyor (moving floor, flips later), then remixes: frozen fuses, night shift, golden storm, landslide, warp speed,
  haunted cup, the factory, treasure vault, blizzard, demolition, party mix, blackout, rush hour, the gauntlet, nightmare, the abyss, wobblo summit.
- New goals: defuse bombs, thaw frozen blobs, golden merges. New fail: kaboom! (no buying extra throws after a kaboom).
- If the bot wins fewer than 60% of its runs, the level's goal is eased a step (EASE in levels_tuned.js).
- Map: one layer per chapter (only near ones are shown), road split per chapter, light beams, drifting motes, light pools under beaten levels, a spotlight on your blob, vignette, themed scenery (ice + snow, gold + twinkles, bombs + embers, gears, portal rings, night sky + moon + fireflies, belts).
- Levels: the chapter's colour glows behind the cup with light motes drifting up, soft tinted light inside the cup.

## Story round 2 (2026-12-05, after geo's stats)
- Romanian chapter names redone (no more "fund"): primii pași, puzzle-uri pe podea, forme trăsnite, printre pietre, îngheț total, mecanisme, pe întuneric, zona portalurilor ...
- Each level floats its own things behind the cup (cup bars + pegs, shapes, rocks, bombs, snowflakes, coins, gears, portal rings, fireflies, conveyor arrows), fading in and out.
- Calibration from geo's old-version stars: they dropped stars mostly on floor-clearing and clock levels, so those get 10% more room. Map v3.
