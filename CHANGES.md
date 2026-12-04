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
