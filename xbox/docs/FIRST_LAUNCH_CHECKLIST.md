# First launch checklist

Note first: console model, package version, how the app type was set. Mark each pass or fail; photograph failures.
Buttons are the defaults in `web/src/input/pad.ts`.

## Launch and graphics
- [ ] Splash, then the title screen, with no "as an app" message and no "How are you playing?" question
- [ ] The report box shows **GPU** (not SOFTWARE or UNKNOWN) and shell memory limit about 5000 MB. Photo
- [ ] After a minute in Hearthfen: photo again (frames a second, slowest 1%, worst frame)
- [ ] Both sticks held 1.5 s hides it, and brings it back
- [ ] Picture reaches the screen edges, nothing cut off (else Settings, Screen margin)
- [ ] Sound plays without touching anything but the controller

## Sign-in (player key; there is no password)
- [ ] **Play** connects and lists characters
- [ ] Settings > Player key: paste or type an existing key with the on-screen keyboard, **Use this key**; its characters appear
- [ ] **Show code to scan** opens the game on the phone with the key ready

## Character and world
- [ ] Create a character with the controller only
- [ ] Single Player: a world loads and you can walk in it
- [ ] Online: join a world with the phone as the second player; each sees the other move and hit

## Controller
- [ ] Left stick moves, right stick turns the camera, L3 sprints, R3 switches view, no drift at rest
- [ ] RT attack and mine, LT block, B dodge (and does **not** close the app), A target lock
- [ ] X interact and gather, Y switch weapon or tool, RB/LB hotbar
- [ ] LB+B heal, LB+X ember, LB+A steed, LB+Y build, LB+Down earthworks
- [ ] Menu, D-pad (bag, crafting, journal, map) and View (equipment) open; every menu can be left with the controller
- [ ] Vibration on a hit
- [ ] Controller off and on again: still works
- [ ] Xbox button, wait, return: nothing stuck held down, sound returns

## Saves
- [ ] Gather something, wait ten seconds, quit the app fully, start again: still there (Single Player and online)
- [ ] Press the Xbox button, launch another game, come back to Veyrmarch: progress kept
- [ ] Restart the console: character, settings and player key kept
- [ ] **Save to file** (Single Player, My Characters): does a `.veyrsave` appear anywhere you can reach? Record the answer
- [ ] Install the next build over this one: saves kept

## Send back
Two report photos, `renderer.json` ([how](DEVICE_PORTAL.md)), and every failed line.
