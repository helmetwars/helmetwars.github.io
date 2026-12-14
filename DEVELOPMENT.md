# Development log

Last updated 2026-11-28. Phase 1 and the start of Phase 2 (Scrapyard environment).

## Done and checked

- Shared simulation: movement (sprint, jump, double jump, slide, ramps, jump pads, shot-through railings), weapons, combat, match, grenades, shop rules. 291 tests pass.
- Scrapyard rebuilt at 80 x 80 m from the owner's references (`references/maps/`): crane deck with passage underneath, two warehouses, 14 containers, three wall walkways, a container top, two jump pads, cover and scenery.
- Practice movement settings in the menu: gravity, jump strengths, extra jumps, speeds, slide boost, air control, with Standard and Low gravity presets.
- Items from the owner's items sheet (practice mode): 15 pickups, three stations, six breakable crates, four explosive barrels, two ziplines, four jump pads and two bounce pads, with health, shield, ammo and timed boosts. Rules in `shared/game-config/items.ts`.
- Temporary test blaster (click or F, R reloads) so items can be broken. It is not one of the planned weapons.
- The forklift is parked scenery (owner's request). The driving code in `shared/sim/vehicle.ts` remains but no map uses it.
- Detail pass: scrap piles, shelving, cones, A/B signs, roof helipad, wall lamps, gates, pipes, hazard stripes, drains, extra ground markings.
- Lighting: day and evening (L key), three real lamps plus drawn light pools, contact shading, optional glow. 60 fps on foot and about 53 while driving in the desktop Browser pane.
- Blender environment models plus the helmet characters and blaster. All pass `npm run assets:validate`.
- Sky, clouds, mountains, painted ground, warm sun with cool shade, lamp glow.
- Movement client loads the models. Checked in the browser by scripted input.
- 32 Meshy prompts. Nothing generated, no credits spent.

- Detail pass: bolts, plates, vents, windows, pipes and hazard stripes on the models; painted bays, arrows, tracks and cracks on the ground; wall pipes, vents, signs, cable spools and workbenches. Background buildings and far cranes removed at the owner's request.
- Code changes now reload the whole page in development, because hot-swapping the 3D scene left it half updated.

- Visual pass toward the references: rounded two-step bevels, soft sky reflections, warmer sun with blue shade, bevelled ground slabs, colour grade, redesigned pickups with pedestals and light columns, cleaner models (small dots and stickers removed), framed stair and ramp sides.
- `tests/collision.test.ts` fails if any model can be walked through (0.42 m tolerance, ankle height to 7 m).
- Optional ambient occlusion ("Extra soft shading"), off by default because it was too slow.
- 60 fps at 1280 x 800 in the desktop Browser pane (about 380k triangles, 305-330 draw calls, evening lighting).

### Map update (owner's improvement list)

- Containers and warehouses remodelled (ridged walls, framed doors, pillars, roof lip, windows).
- Three doors per warehouse; three walk-through containers; an indoor stair to the east warehouse roof with a hatch, parapet and rooftop cover; a third zipline from the crane deck to that roof.
- Added barriers and crates in open lanes and on the crane deck. Longer-than-30 m ground views fell from 10.3% to 8.7% of rays; spawn pairs that see each other rose from 6 to 8 of 66 (not yet addressed).
- Floor markings and patches, hazier sky with a sun, distant tanks, silos, chimneys, cranes, pylons and container stacks (no buildings).
- Name tags on pickups. Calmer light and glow, with a brightness slider.
- Yard car and scrap piles deleted at the owner's request.
- `tests/routes.test.ts` walks every ramp both ways, every jump pad, both directions of every zipline, every warehouse door, the open containers and the rooftop route.

### Characters and shooting (owner's character sheet V1)

- Six floating helmet characters (Striker, Titan, Phantom, Volt, Jet, Overlord) and a matching blaster with gloved hands, built in `tools/blender/characters.py`. Choose one in the menu; T shows it in third person; a live portrait sits in the corner.
- Idle float, movement tilt and bob, jump stretch and landing squash. No dash animation.
- Weapons use their configured fire rate, spread, bloom and recoil; muzzle flash, tracers, impact marks, hit marker, damage numbers and a spreading crosshair.
- Ziplines can be joined at either end or part-way (jump near the cable and press E; you travel the way you face).
- The owner chose to keep the 0.9 m shot hitbox although the helmets are drawn 1.4 m wide.
- On-screen map (M enlarges it), kept simple: buildings, containers, decks, jump pads, ziplines, health, shield, ammo, Overlord, you, and whoever holds the Overlord helmet with a pulsing ring, timer and a gold beam in the world. Only you can hold it until multiplayer exists.
- Environment models now have square, lightly chamfered edges (owner's request); characters stay rounded, as on the sheet.
- The Overlord pickup gives +25% speed and damage for 15 s. The other five abilities are not built.

- Crates rebuilt with separate boards, raised braces and corner plates; container doors and blaster sights redrawn.

## Update plan, built locally on 2026-12-12 (not committed or published)

Built from `UPDATE_PLAN.md`. Tests and type check pass; browser checks were at 1600x900 against bots.

- **Damage (0e):** 100 health, 35 shield; weapon damage raised so automatic guns take a player down in about 0.8 s. Boss health ratio is unchanged, so the boss now dies faster.
- **Hitbox and lag (0):** a sphere on the drawn helmet (`HITBOX`), 25 ticks of rewind, blended history, ping on screen. `NET.version` is 6.
- **Fair bots (0f part 1):** slower, miss warning shots, at most two on one player, ease off after repeated deaths offline.
- **Server (0g part):** origin check, per-address limits, idle close, name ownership in memory, shutdown warning. Restart the dev server to load it.
- **Play screen (0e):** block health bar with drain, portrait cracks, ammo ticks, stacked damage numbers, HUD size setting.
- **Saves and settings:** save codes, daily claims ignore a clock set back, tab mute, reduce motion covers camera sway and hit effects.
- **Input and feel (0d part):** raw mouse, keyboard lock in fullscreen, close-tab question in matches, mouse buttons, controller and rumble, heartbeat and muffle, music dip on death, visor crack, dry click, fire cancels reload.
- **Loading:** other helmets load after the menu (25.0 MB of models and pictures, 12.4 MB before the menu with the Striker helmet); only the chosen map is built at start.
- **Install:** web manifest.
- **Helmet Heist (phase 1):** `shared/sim/heist.ts`, numbers in `HEIST`. Stacks, scatter on elimination, compactor, banking (own helmet counts 2), burn (G), Warlord beam, bots gather and bank. Quick play starts it. `NET.version` is 7. Seen in one browser match against easy bots (compactor, a bot's stack, Warlord line); banking by a person, burning, and online Heist were not played. No burn button on touch screens. Rounds use your match length, not a fixed 8 minutes.

**Not tested:** a real controller or rumble, touch screens with the new screen, 1280x720 and 1920x1080, fullscreen keyboard lock, installing the app, online play between two devices since these changes.

**Still missing from 0d/0g:** recap card with damage dealt, loadout drawer, replay setting, payback icon, victim helmet on the kill banner, weapon icons in the feed, per-weapon shake, view transitions, gamepad menu navigation, smaller helmet files (needs a tool to be installed), touch layout editor, colour blind palettes, on-screen sound markers. Bots with rocket launchers still do no damage with them offline (older behaviour).

## Current game (2026-11-28)

- Modes: Free for all (first to 20), Team battle (30), King of the Hill, Capture the Helmet, Boss battle, Sharpshooters (teams, Longshot only), Tool brawl (no guns), and a custom room. The game picks your side (or the one you prefer on the Play page) and you can switch from the pause or elimination screen; the button shows only when the sides stay even or a bot can trade places. Easy, Normal, Hard bots. `shared/game-config/match.ts`.
- Online play with room codes and invite links (`server/`, `shared/sim/arena.ts`, `docs/ONLINE.md`): server-run matches with up to eight people and bots, client prediction, and lag compensation. Tested with two headless browsers on one computer and automated tests. A public server is deployed on Render (see the milestones below). Accounts do not exist; friends are added by friend code (see the Friends milestone).
- Connections (2026-11-28): WebSocket, falling back by itself to ordinary web requests where WebSockets are blocked, and automatic reconnect to the same place within 25 s. Tested with automated tests and two local browsers (blocking and an offline spell simulated). Still no public server: playing over the internet needs one (owner's account and approval).
- Loadout: a primary (key 1) and a sidearm (key 2), wheel to swap. All free. Body hits to eliminate (125 health): Ripper 16, Zipper 21, Boomstick 5, Longshot 3, Tagger 16, Stinger 16, Hauler 16, Eagle 6, Whisper 18, Thumper 8, Buzzsaw 25; sidearms Sidekick 7, Cannon 4.
- Gun names are made up for this game (owner's choice, 2026-11-27, replacing the real firearm names in the armory picture).
- Eagle (scoped marksman rifle), Whisper (suppressed SMG, red dot), Thumper (drum shotgun), Buzzsaw (minigun) and Cannon (revolver) added 2026-11-28; models in `tools/blender/characters.py`. Tagger, Stinger, Hauler and the new five have first-guess numbers, not balance-tested. The Whisper's shot sounds suppressed.
- Reload animations in first person: magazines drop and are replaced, shotgun pump, Longshot bolt, Sidekick slide, Cannon cylinder swing-out, Buzzsaw barrels spin. Moving parts are cut from the baked models at load (`client/src/game/weapons/parts.ts`); after changing a gun model, check its part box. Other players' guns do not animate.
- Armory page: all thirteen weapons, class filters, click to equip either slot. Stat bars are calculated from the weapon config.
- Aim: Shift or right click. Moving forward runs unless aiming. Sniper scope with two zooms (wheel), sway, hold breath (C), range readout.
- Grenades (frag, impulse, smoke) are map pickups; Q throws.
- Elimination screen: killer, weapon, sidearm and helmet choice, watch other players, switch team, leave match, respawn when you like. Results screen after a match.
- Kill feed: small lines with who, which weapon (or Tool / Blast) and whom.
- Menus follow the owner's mockups: Home, Play, Custom room, Armory, Locker, Shop, Battle pass, Career, Settings. A simpler redesign was tried and reverted at the owner's request (2026-11-27).
- The owner rejected a second simpler redesign (the written UI brief, 2026-11-28) the same day: it was fully reverted, including its room rules, public rooms, Quick match and weapon preview. Keep the mockup design and keep bots as Quick play unless the owner asks otherwise.
- Shop (Elite Pack, skins, weapon skins, emotes, daily shop; four bundles) and a 25-tier battle pass with a free and a premium track. Premium costs 750 gems, which are only earned by playing; it adds 50% XP and gives instant rewards. Prices are far above the earlier scale; the earning rate was not changed. Everything shown can be used: eight melee tool shapes in fifteen variants, bullet trails, elimination effects, seven packs, and a coins and gems page that only swaps in-game currency (plus a free daily gift). There is still no way to pay real money.
- Helmets fall apart as their wearer loses health: sixteen real holes open through the shell, growing as they go, with scraps falling off; whole again on healing. Shown on other helmets, your portrait and third-person view; nothing covers your screen. `client/src/game/player/breakage.ts`.
- Bots wear random skins, wraps, tools, bullet trails and elimination effects.
- Bots do reduced damage to people (owner's request): 20% on Easy, 30% on Normal, 45% on Hard (`DIFFICULTIES.damageToPeople`), and since 2026-11-28 they also react later, aim worse, fire shorter bursts and go for the helmet less (`BOT_EASY`/`NORMAL`/`HARD`). Bot against bot damage is unchanged. Not yet judged by a person.
- Helmet abilities on key X: Dash, Shield, Cloak, Shock and Boost (`shared/game-config/abilities.ts`). Each is on one free starting helmet, so a bought helmet gives nothing extra. Bots use them. Numbers are first guesses.
- Twenty-four helmets to choose from, plus the Overlord. Remodelled on 2026-11-28 at the owner's request (`tools/blender/helmets.py`): each has its own shell shape, visor and eyes, with curved smooth parts; 15 to 33 thousand triangles each. Removed as repetitive: Pilot, Ninja, Firefighter, Panda, Goalie, Imp, Head Chef, Tiger, Penguin, Patrol, Stinger Bee, Rhino (the Pilot pass reward is now Alley Cat). The Trooper and older concept sheets no longer describe these models. Frame rate with eight of the new helmets is not measured on low-end hardware.
- Second polish pass the same day: soft contact shading baked into helmet vertex colours (`shade` in `helmets.py`, used by `loadModel`), eyes with a deeper halo (repainted eye skins recolour it too), glass reflections on the visor, accent trims and small details; the menu weapon floats lower so the face stays clear.
- Third pass (owner: still too geometric): every helmet is reshaped by `sculpt` (brow overhang, jutting chin, tapered jaw, swept-back crown) and painted with edge highlights (`paint`, both in `helmets.py`). Striker is now one seamless sculpted skin (`tools/blender/striker_sculpt.py`). The owner approved this look (2026-11-28): do not restyle helmets unless asked.
- Each weapon has its own crosshair shape. Shotgun crosshairs are compact (owner's request, 2026-11-28): the ring shows less than the real pellet cone; the spread itself is unchanged.
- The owner's logo (`references/interface/helmet-wars-logo.webp`) is in the menu header and, helmet only, the browser tab (`client/public/ui/`). The in-game Striker helmet differs from the logo's.
- Admin mode removed (owner's request, 2026-11-29): no code box, Admin tab, offline cheats or unlock code. Browsers that used the old code keep what it unlocked, since progress is saved in the browser. 340 tests pass.
- Online rooms also run inside the development server, so `npm run dev` alone is enough on one computer.
- The yard was thinned out at the owner's request (2026-11-28): scenery props, most loose crates and barrels, wall pipes and vents, bounce pads, most painted markings and about half the pickups (11 left, healing station only) are gone; pickup names show only up close. Structures, routes, ladders, ziplines and jump pads are unchanged. Sightlines are longer than before and not re-balanced.
- Simpler game screen: health colored green above 60%, amber above 30%, red below; grenades always shown with their count; one-line score; smaller map and helmet picture.
- Melee (V): 35 damage, about 2.4 m, every tool hits the same (`shared/game-config/melee.ts`). Bots use it too, and sometimes rush to. The map overview moved from V to O.
- Eliminations take more hits (owner's request); the counts are in the loadout line above.
- Jump pads throw you the way you are moving, in any direction, at 11 m/s or your own speed if faster; stand still to go straight up (owner's request, 2026-11-28). Their arrows point all four ways.
- Five ladders (`ladders` in `scrapyard.ts`): both warehouse roofs and three containers. Forward climbs, back goes down, jump leaps off. Bots climb them (nav nodes at each foot and top; `npm run nav`). The north warehouse roof is newly reachable and its sightlines are not reviewed.
- Emotes are spoken lines (GG, You lose!, Too easy, Well played, ...) in a bubble over the helmet with a motion; key B. Seen by others online (server passes on only real emote ids). Bots sometimes taunt after an elimination.
- Rarity: Common, Uncommon, Rare, Epic, Legendary, Mythic. Priced items take their rarity from the price; Rare opens at level 3, Epic 6, Legendary 10, Mythic 15 (`RARITIES` in `cosmetics.ts`). The level check runs in the browser only until accounts exist. Shop lists are grouped by rarity; a purchase shows a celebration with Equip or Not now.
- Coins, gems, challenges, career and achievements work from offline play, saved in the browser only. No payments. The online game must move this to the server and not import these balances.
- An elimination restores the attacker to full health, for you and for bots. It is applied after all hits in a tick, so two lethal shots still trade.
- Helmets and the six guns remodelled with more detail (rims, ear pods, jaw slots, rails, screws, vents, triggers). Striker is yellow with orange stripes; the earlier orange look is the free "Classic Orange" skin. Guns are 3-4k triangles; budgets in `validate-assets.mjs` were raised to match. Frame rate with several detailed bots on low-end hardware is not measured.
- Home screen follows the owner's latest picture: slow aerial view of the yard in soft focus, helmet facing left, mode cards, party, daily quests, and battle pass, shop and locker panels.
- Not built: key rebinding, colorblind mode, effects and banners, helmet abilities except the Overlord pickup.
- Not tested by a person: the new balance, bot difficulty feel, scope feel, reload feel, narrow-window layout of the new screens.

### Added 2026-11-28 (the owner's "yes do all of that" list and follow-ups)

- Harder to eliminate: everyone has 125 health.
- Sound and music, all made by the game's own code (`client/src/game/audio/`: `synth.ts` gunfire, blasts and reloads; `foley.ts` everything else; `music.ts` an eight-bar action score rendered in a worker). Volume sliders in Settings and the pause menu. The owner has twice called sounds too robotic; this is the second rewrite and **has not been judged by ear**. Previews: `docs/audio/`. Truly natural sound would need licensed recordings, which needs the owner's approval.
- Elimination banner with streaks, hit sound, and a short replay of who got you (Skip button).
- Helmet stealing (walk over a fallen helmet to take its ability) and weapon evolution (every two eliminations in a life, twice).
- New modes: King of the Hill, Capture the Helmet, Boss battle. Modes without teams list everyone's kills under the map (points too on the hill).
- Locked crates: four on the map, each opened only by one family of tools with two swings of V. Wrench, Crowbar, Fire Axe and Pickaxe are free (the last three used to be sold), so nothing paid opens anything extra. Tool choice is on the respawn screen too. Bots ignore crates. The Builder Pack now holds Hammer, Gold Wrench and Toxic Bar.
- Match setup uses game-styled dropdowns and a bots On/Off switch with a count (custom room and play with friends). A team mode alone with a bot keeps at least one.
- Tutorial (Play page): twelve steps in practice, N skips one.
- Second map **Frostbite** (`frostbite.ts`, snow theme, same from both ends): built, bot-tested and seen in the browser, then **switched off at the owner's request**. To release it, add `'frostbite'` to `MAP_IDS` in `shared/game-config/maps/index.ts`; the map pickers appear by themselves.
- Network protocol version 2: pages and server must be from the same build.

### Added later on 2026-11-28 (owner's requests)

- Ammo is limited: each weapon starts a life with a magazine and a set of spares (`reserve` in `weapons.ts`), refilled by ammo packs (six on Scrapyard), the ammo station or a crate drop. Empty shows "Out of ammo". Bots obey the same rules, go looking for packs and use their tool meanwhile. First-guess amounts, not playtested.
- Both shotguns hold two shells, also when evolved. Their damage and reload times are unchanged, so the Boomstick (5 hits) cannot finish a full-health player in one load: awaiting the owner's decision.
- The home screen and menus are silent; sound and music play in matches only.
- Gun Game removed at the owner's request; its home card is now King of the Hill.
- Home screen restyled with nothing removed (end of `styles.css`), plus a Season tag and a name plate under the helmet. The owner found the first rich version too crowded the same day: it is now a calm grid (one left column, helmet in the middle, one right column, three equal panels) without looping animations. Keep it calm.
- Network protocol version 3.

### Added the same evening (owner's requests)

- Boomstick damage 3 to 8 per pellet: two close blasts eliminate (owner approved). The Thumper is unchanged (8 hits, 2 shells).
- Tool swing redrawn as a smooth wind-up, strike and follow-through, alternating sides (`swingPose.ts`).
- Online: friends can join a running match with the code or link (a bot makes way if full); the pause menu shows the code with Copy code and Copy link. The link uses this computer's address, so it only works where the server can be reached.
- Camera views on T: first person, over right or left shoulder, far behind (`views.ts`; also in Settings). Shots still leave from your eyes toward the crosshair.
- Emotes: new moves and floating symbols, shown over your portrait without changing your view.
- Shop: one small "Do you want to buy this?" box with Yes and No replaces the two-click Confirm.
- Pausing in a match, offline or online, eliminates you and shows the respawn screen (owner's rule): a death, no point to anyone. This includes the pause from switching away from the window. Practice and the tutorial still just stop. The respawn screen has Settings and, online, the room code. Network protocol version 4.

### Sunscorch, hosting and loading (2026-11-28)

- Second playable map **Sunscorch** (`shared/game-config/maps/dunes.ts`, desert theme, same from both ends): a temple with crossing tunnels and an open shaft, two tunnelled mesas, rope bridges, a gatehouse, a village with walkable roofs, two watchtowers with ladders and ziplines, oases, pyramids beyond the walls. Sixteen new Blender models (`tools/blender/desert_assets.py`, `assets/environments/dunes/`); long surfaces repeat a model instead of stretching it (`tiled` in `kit.ts`). Keep real lights to four or fewer (each one costs frame rate): 53 to 56 fps against 60 on Scrapyard in the same headless test. Routes, ladders, ziplines, art-against-collision and bot matches are tested. Not played by a person; balance and sightlines unreviewed. `npm run nav` after any change.
- Loading screen (`index.html`, `preload.ts`): every model and picture is fetched and both maps built before the menu appears.
- Live at https://helmet-wars.vercel.app (owner's Vercel account, static build only). Deploy: `npm run build`, copy `client/dist/` into `deploy/helmet-wars/`, then `npx vercel deploy --prod` from there. Vercel hosts the page only; online rooms run on the Render server (`docs/ONLINE.md`).
- Code: private GitHub repository `helmetwars/helmet-wars` (moved from `rb1-com` on 2026-11-28 at the owner's request).

### Phone controls (owner's request, 2026-11-28)

- On touch screens: a stick under the left thumb (push far forward to run), drag the right side to look, buttons for Fire (drag to keep turning; a second Fire at the left), Jump, Aim, Slide, Reload, Swap gun, Tool, Grenade, ability, zipline, scope zoom, Emote, View, Map and Pause (`TouchControls.tsx`, `touch.ts`). `?touch=1` shows them on a computer.
- The match display shrinks and moves out from under the thumbs; menus use the scrolling layout; portrait shows a turn-sideways notice; phones start on medium graphics without shadows.
- No aim assist (it would change fairness: ask the owner). Tested only with an emulated 844 x 390 touch screen in headless Chrome: **not on a real phone**, so feel, button sizes, frame rate, iPhone full screen and sound are unconfirmed.

- Quick play (home and Play page) first asks which map, with the last one highlighted and a Surprise me choice (owner's request, 2026-11-28). Mode cards and the custom room keep using the saved map.

### Slow computers (owner's request, 2026-11-30)

- **Low start for weak devices.** The first time a browser opens the game, a Chromebook, a machine with four or fewer cores, or one with four gigabytes of memory or less starts on the Low preset (`client/src/game/core/perf.ts`, applied in `settings.ts`). It is saved, and the player can change it in Settings. It does not run again.
- Low turns off shadows, glow, extra shading and dusk, and draws at three quarters resolution.
- **Not measured on a Chromebook.** The cause of the lag is not confirmed. If Low still lags, the next step is a profile on that machine, not a guess.

### Join game (owner's request, 2026-11-30)

- **Join game** button on the home page: asks the server for open rooms (`list` message, `server/src/rooms.ts` `openRooms()`) and joins the fullest one with more than one person in it. If none, it says so. Players who have dropped their line don't count.
- **Protocol:** the `list` message is additive and does not change `NET.version`. An older server ignores it, so the button then reports that no server answered after about six seconds.
- **Needs a Render update.** Until the server is redeployed, Join game can't find games. The change is on its own branch and has not been deployed.

### Leaderboard (owner's request, 2026-11-30)

- **Leaderboard tab** in the menu (`client/src/ui/menu/LeaderboardPage.tsx`): the best 100 players by wins, then kills, reading the Supabase table `leaderboard` with the publishable key (`client/.env.production`). Shows "not connected yet" without those settings.
- **Bot and offline matches count too (owner's choice, 2026-11-30).** The browser reports each finished match (`client/src/game/core/leaderboard.ts`), with kills and deaths capped at 60 per match. These results can be faked; CLAUDE.md records the exception. The Leaderboard tab also shows this device's own record.
- **Online results are checked by the server.** When an online match ends, `server/src/rooms.ts` (`report()`) sends each human player's name, win, kills and deaths to `server/src/leaderboard.ts`, which calls the `record_result` function in Supabase with a secret key. Offline practice is not recorded.
- **Setup:** Supabase project `qccwbnvioyaybjbvmfdj` (free). The table and function are in the Supabase SQL editor (`leaderboard` table, read-only for anonymous users, `record_result` function). The server needs two environment variables on Render: `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Without them nothing is recorded.
- **Names are not accounts.** Two people with the same name share one row; the name is the key. Nothing filters rude names yet.
- Types: `@types/node` added as a dev dependency so the server code type-checks.
- **Not tested against the live database.** The table is confirmed readable and not writable with the publishable key; the server path needs a real online match to check.
### Update plan Phase 0a: audit fixes (2026-12-12)

The plan is `UPDATE_PLAN.md` (kept out of git because it lists security holes). Branch `phase-0a-audit`, not merged, not deployed.

- **No 3D:** a card explains it, play buttons say "3D is blocked", and Home, Locker and Play show a flat helmet.
- **Numbers and layout:** launchers no longer read "Infinity hits" (the rocket reads "2 blasts", its real damage), reused item names are unique, the Armory no longer overlaps, the third map is uncovered, and the FPS bar is off by default.
- **Menus:** Skins tab in the Locker, one redeem box (Shop), one premium button, player patch notes on Versions (edit `client/src/data/versions.json` by hand).
- **Checked:** type check, 449 tests, a client build, and a look at the menus at 1600 x 900 in the desktop app's browser (3D blocked was faked). Not looked at: a match, the pause menu, the room pages, phones. That look found and fixed: Public play hidden behind the top bar, and the Locker tabs covering the Helmets heading.
- **Item pictures:** 174 rendered into `client/public/thumbs` with `npm run thumbs` (needs `npm run dev` running; uses Google Chrome). Run it again after adding or recolouring an item.
- **Owner to decide:** an Online and a Practice leaderboard (audit design item 17); which slur spellings to add to `shared/names.ts`; whether Custom should also leave the Home screen.

### Leaderboard lock (Phase 0g, 2026-12-12)

- `supabase/lock-leaderboard.sql` (owner's SQL): `submit_result` caps numbers, refuses rude names and takes one result per name every 60 s; `ensure_player` is server-only; row level security makes the table read-only for the public key.
- **Owner action:** run it once in the Supabase SQL editor, after `leaderboard.sql`. It has not been run or tested against a database; `tests/lock-leaderboard.test.ts` only checks its copied words and caps.
- The function also refuses default names ("Player 12") and bot names, and the board censors flagged names when it shows them.
- **Still open:** the public key can still call `submit_result` with any new name, so junk rows are still possible, and can add to or delay another player's row. The database name check does not catch scrambles or near misses.

### Ridgeline, a sniper map (owner's request, 2026-11-30)

- New map **Ridgeline** (`shared/game-config/maps/ridgeline.ts`, desert look, same from both ends): a dry valley 80 x 80 m with two six-metre rock ridges along the north and south edges (each reached by a ramp), a three-metre knoll in the middle with a ramp each side, and open lanes between them. Cover is two boulders and a few crates on the valley floor. Released in `MAP_IDS` and listed in the map menu. Bot navigation generated by `npm run nav` (`tools/map/gen-nav.mjs`, ridge and knoll waypoints written by hand).
- Tested: the map tests (spawns, nav, chests, bot matches in every mode) pass, and a bot match runs on it in the browser. Overview checked with the enlarged map (M).
- **Not playtested for sniping.** Sightlines, ridge heights and whether the ramps feel right need a person with a sniper rifle.
- **Placeholder picture:** `client/public/ui/ridgeline.jpg` is a cropped first-person screenshot from a match, not a designed overview. Replace it with a proper picture.

### Fresh start, names, spread, recommendations (owner's request, 2026-11-30)

- **Everyone starts again.** `client/src/game/core/reset.ts` clears every saved `helmet-wars.*` key (progress, settings, friends, friend code) once per `RESET_ID`. Bump that id to repeat the reset; it runs before the app loads (`main.tsx`).
- **Name on first visit.** A new browser shows "Choose your name" (`client/src/ui/NameFirst.tsx`); the name is kept in settings on that device and the prompt does not return.
- **No moving spread penalty.** `movementSpread` is zero for every weapon (`shared/game-config/weapons.ts`), so moving no longer widens the shot cone. Standing still and bloom from firing are unchanged. Not playtested.
- **Recommended panel** on the home page: up to three tips from the player's own matches, daily quests and friends (`client/src/game/core/recommend.ts`, tested in `tests/recommend.test.ts`). Nothing is sent anywhere.
- **Not done:** the overall leaderboard of every player name. It needs a shared store on the server (the server keeps nothing between restarts), so it waits for the owner's decision.

### Ammo only (owner's request, 2026-11-28)

- The only pickups are ammo packs: health, shield, speed, jump, damage, armor, the Overlord pickup, grenades and the healing station are gone from every map as played (`PICKUPS` in `maps/index.ts`; the map files still place them). Crates and locked chests drop ammo. Bots have no grenades. The Overlord remains only as the Boss battle's boss.
- Health now recovers by default (5 s without being hit); the other choice is "Eliminations only". **A balance change, not playtested.**
- Overlapping faces in the Sunscorch models were removed (they flickered), and two walls and a crate that sat inside other objects were moved.

- **Friends (2026-11-29, network protocol version 5):** no accounts. Each browser makes a friend code (six letters or numbers, kept in `localStorage`); friends type it to add each other. The friend list and names are saved in that browser only, and never leave it except as the code sent to the server. While a friend is in a room, the Friends panel on the home page shows the room code with a Join button; it checks every 15 seconds while the menu is open. The server answers a `who` request (`server/src/rooms.ts`, `presence()`) with only the asked-for codes that are in a room now; the friend code is never sent to the room. Code: `client/src/game/networking/friends.ts`, `client/src/ui/menu/Friends.tsx`, `tests/friends.test.ts`. Tested by automated tests and in the browser against a local server, with a second client in Node. **Not run against the live Render server yet: it is still on version 4, so friends and Join show "out of date" until it is redeployed.** Friends only show if they are in a room: a player on the menu is not visible to friends.
- **Online play is live** (2026-11-29): the game server runs on the owner's Render account at https://helmet-wars.onrender.com (free plan, set up by the owner from `render.yaml`). The Vercel page connects to it (`client/.env.production`) and wakes it if asleep. Tested from the live page with a scripted second player: create, join by code, start, running match. Not tried by two real people, or after the server has slept. `autoDeploy` is off: **after any change to `shared/` or `server/`, redeploy in the Render dashboard (Manual Deploy) as well as Vercel**; a different `NET.version` makes the page and server refuse each other.

## How the map is built

`shared/game-config/maps/scrapyard.ts` places collision and model together. `scrapyard-structures.json` holds sizes used by both the map and Blender (warehouses, crane deck). After a map change: `npm run check`, `npm run blueprint`, then `npm run screenshots` (dev server running).

Models are built windowless:

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python tools/blender/scrapyard_assets.py
```

## Differences from the references

- Layout follows the clean top-down view in `scrapyard-views-and-props.webp`, scaled by eye. It is not a pixel copy.
- Not built: underground tunnel, curved ramp.
- From the items sheet, not built: grenades (explosive, impulse, smoke), weapon pickups, golden helmet abilities (replaced by the Overlord in the character sheet). The ability refresh can be collected but does nothing yet; the damage boost only affects the test blaster against crates and barrels; the weapon station is decoration.
- The items sheet was shared in chat and is not saved in `references/`; ask the owner to add it as `references/gameplay/scrapyard-items.png`.
- Real-time lighting has no bounced light, ambient occlusion or bloom beyond simple stand-ins.
- Crane and forklift are Blender stand-ins for planned Meshy models.

## Next

1. Deploy the server to a public host so any Wi-Fi can connect (needs the owner's account and approval).
2. Playtest online with real people over the internet.
3. Reconnecting, joining mid-match, accounts and server-kept progress.
4. Weapon pickups and helmet abilities; `README.md` and `LICENSES.md`.

## Not started

Vehicle collisions with players, vehicle damage and server-side vehicle validation. Bounties, server-kept progression.

## Known issues and debt

- The owner reported glitching in the browser. Live updates during editing were one likely cause (fixed); not confirmed with the owner. Several models exceed the first triangle budgets after the detail pass.

- The map is no longer mirrored, so sides are not guaranteed to be balanced.
- Some ground sightlines reach about 90 m (see `docs/scrapyard-analysis.md`).
- Frame rate measured only in the desktop Browser pane (figures above). Low-end hardware untested. The container, crane and platform exceed the first triangle budgets.
- Mouse look and pointer lock are untested by a person. Controls are rebindable in code only. Item and vehicle state is local; the server will need to own it.
- The old open Blender window froze on a Desktop permission; quit it before using Blender MCP again. The add-on reported data collection on although the server config disables it.

## Decisions awaiting the owner

- The Meshy list still names the old Trooper, Knight and Astro helmets and a universal body; it should be rewritten for the new sheet before any generation.
- Which abilities to build; Meshy generation and plan.

## Open work list (handover, 2026-12-01)

Done and merged: free-for-all score bar, codes off the minimap, FPS counter, real and decoy admin codes, friend codes removed (create/join room), Low-quality 30 fps cap and 60% resolution, leaderboard sort and layout, bots about 30% less accurate, redeem codes and admin panel, hidden codes on the ground, map collision fixes, unlimited kills in free-for-all, Sharpshooters and Custom, bad-name filter, flash grenade (offline), sniper one-shot on a critical hit.

Still to do, in this order (one PR each, merged in turn):
1. **Two RPG types**: a rocket that explodes on impact with splash damage, and a cluster that splits in the air. Needs a new weapon type, a projectile, a placeholder model and a display.
   Done in the rpg-types PR: Rocket (explodes on impact, 90 splash) and Cluster (splits into 6 bomblets after 0.9 s or on impact) are primary weapons in `shared/game-config/weapons.ts`; shots live in `shared/game-config/projectiles.ts` and `shared/sim/grenades.ts`. Placeholder models and sounds reuse the Longshot, Thumper and grenade models, marked in code. Numbers are placeholders for the owner to tune. Offline and online; bots do not carry RPGs.
2. **Other guns more fun**: owner to name the guns and what should change.
3. **Bots in team battle, hill and capture**: bots play the real objectives, not free-for-all.
   Done in the bots-objectives PR. Cause: a bot in a fight dropped its route every tick (`fight()` cleared it), so it stood and shot instead of heading for the circle or flag. Now, in hill and capture, an engaged bot keeps running its route while it shoots, and a bot inside the hill circle holds it. Measured over 120 s with six bots: time on the hill went from about 4% to about 35% of bot-ticks; bots now take the other side's helmet in capture. Team battle has no map objective, so a bot on a side hunts the other side instead of wandering; that changed team scores little. Regression tests: `tests/bot-objectives.test.ts`.
4. **Climbing ladders that don't go up**: owner to name the map and spot.
5. **Esc counts as a death in all modes**: reproduce in a real match first.
   Decision (owner, 2026-12-01): pausing never costs a life. Removed the pause-as-forfeit path (client, server message, arena and match `forfeit`). Pausing offline freezes the match; online the match keeps running while the menu is open, so your body can still be hit. The Redeploy screen no longer has a 'Paused' variant. The old forfeit test was removed.
6. **Keep stats on rename**: needs one Supabase function (SQL for the owner to run).
   Done in the rename-keeps-stats PR: `supabase/leaderboard.sql` (run it once in the Supabase SQL editor) adds minutes played (`seconds` column) and the `rename_player(old, new)` function. It moves a row and never overwrites another name. Only the service role can call it, so the game server must do the rename; wiring that call (and how the server knows a device owns the old name) is still open. The leaderboard now records minutes per match. Owner runs the SQL and redeploys Render.
   Also (owner's request, 2026-12-01): each leaderboard name opens a career panel with matches, wins, win rate, kills, deaths, kills per death, minutes played and minutes per match. Minutes need the new `seconds` column: the browser and the server now send each match's length (capped at 3600 s). Old rows show 0 minutes until they play again.
7. **End-of-match damage stats**: a results screen with damage dealt and taken.
   Done in the damage-stats PR: each player's `damageDealt` and `damageTaken` (health and guard, never self-damage or protected hits) are counted in `shared/sim/match.ts` and sent in the arena snapshot. The results screen (`client/src/ui/Results.tsx`) shows each row's damage and yours in the summary. Offline and online alike. Tests: `tests/damage-stats.test.ts`.
8. **Gun balance**: owner to name the guns that feel the same.

Also pending: Render needs a manual deploy for the unlimited kills and the sniper change to apply online.

## G key (2026-12-01)

G swapped the finished art for grey blockout boxes (`toggleGreybox` in `client/src/game/core/Game.ts`), which looked like bad graphics to the owner. Now G works only in dev builds and for admins.

## Gun balance (owner approved, 2026-12-01)

Changed in `shared/game-config/weapons.ts`. Ripper unchanged.
- Stinger: damage 8 to 9; falloff now 10 to 30 m (was 18 to 44), so it is a close-range SMG.
- Tagger: fire interval 0.08 to 0.13 s; aimed spread 0.3 to 0.2 degrees; falloff now 28 to 70 m (was 28 to 60), a mid-range precision rifle.
- Hauler: magazine 75 to 50; reload 3.8 to 3.0 s.
Hits to kill: Stinger 16 to 14. Tests updated in `tests/shop.test.ts`. Balance of these guns has not been playtested.

## Ladders from the side (2026-12-01)

Owner: ladders fail when approached from the side of the wall. Cause: a ladder only took hold within 0.75 m of its centre line, so walking at it from an angle ran into the wall. Now, beside a ladder (up to 2.5 m along the wall), walking toward it walks you along the wall to the front, then into the wall to climb. Airborne players on a ladder keep climbing. Only in front of the wall: on the roof, walking away from the wall does not count as walking at it. Changed in `shared/sim/movement.ts` (`ladderAlong`) and `shared/game-config/movement.ts` (`ladderAssistSide`). Test: `tests/ladder-approach.test.ts` (every 15 degrees within 60 degrees of the front, from 1.8 m). Left: starts about 1 m out at 70 to 75 degrees, right against a corner, still do not climb. Ridgeline has no ladders.


## Season 2 "Cold Front", phones and menu polish (2026-12-13, localhost only, not committed)

- Seasons live in `SEASONS` (`shared/game-config/cosmetics.ts`); the last one is running. A save from an older season is rolled over on load (`startSeason`): earned, uncollected tiers are collected, the season is filed in `wallet.past`, and pass tiers restart from `seasonStart`. Player level does not reset. No end date is set.
- 24 new paint-only items, all Season 2 pass rewards. Season 1 pass-only items now show as past rewards in the Locker.
- New abilities Mend, Rush and Leap, free on every helmet, chosen in the Armory. A stolen helmet still brings its own ability. Bots keep their helmet's ability. Values in `shared/game-config/abilities.ts` are first guesses and need play testing.
- Protocol version 8: the server must be redeployed together with the client.
- Phone layouts (`.stage.phone`), simplified after owner feedback: five tabs (Home, Play, Locker, Battle pass, More), a home screen with just the helmet and Quick play (quests appear when a reward is waiting), and less text elsewhere. Small desktop menu fixes.
- Checked: tests, build, headless Chrome screenshots on desktop and emulated phones. Not checked: a real phone, an online match between two people with the new abilities, how the abilities feel.

## Release (2026-12-13)

The owner asked for the update to be released. The countdown to 2026-12-14 was removed first.

## Christmas decorations and "what's new" card (2026-12-13)

- `client/src/game/maps/festive.ts` puts lights, wreaths and little trees on the boundary walls of each map (visual only, no collision). Remove its call in `environment.ts` after the holidays.
- `client/src/ui/WhatsNew.tsx` shows once per browser on the home page; change `NEWS` to show it again.
