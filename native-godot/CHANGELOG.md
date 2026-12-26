# What changed, package by package

Newest first. Each lane adds its own lines under **Next** in plain words, as a player would say them.

## Next

- **Start:** the game no longer asks the console for a graphics feature (a Direct3D pipeline library) that makes an Xbox take the
  graphics card away. A stand-in driver that does the same gives 0.2.7.0 exactly the error seen on the Series X, and this
  version starts there. Not proven on a console yet.
- **Start:** on a console the engine now draws and fills the card's memory through one queue, as programs known to run there do.
- **Start:** a title picture while Hearthfen is made ready. The first hit, ember and menu no longer stutter.
- **Start:** if the graphics card is lost all the same, `start.log` says why and what the card was doing.
- **Things to gather** are real models: a mossy fallen log, split flint, nettles.
- **Credits:** Menu, Credits names whose models, sounds and programs are in the game.
- **Playing together:** two to four consoles on the same home network share a world: type its six-letter code or find it in the
  list, see each other, fight the same foes and bosses, dig the same hill, go home with what you earned. The host is asked before
  anybody comes in. Whoever loses the connection has forty seconds to come back to their place. `TOGETHER.md` has the two-console test.
- **Friends** look as they do on their own console: the same person, armour and weapon, with the web game's ring at their feet and
  its party list, with the world's name and code, at the top left.
- **Writing to friends:** LB + D-pad up. Nine ready lines, or a letter board made for a controller. On or off in Settings, Play together.
- **Settings** are the ones in the design, on five pages: Controller, Picture, Interface, Sound, Play together. The sound sliders now
  change the sound: before, they did nothing. A setting that does nothing yet is not shown.
- **Running:** press L3 once to run; it ends when the stick comes back. Settings, Controller, Hold to sprint brings the old way back.
- **Changing buttons:** the page says where each button went. Attack, block and sprint are held down, so they cannot go behind LB.
- **Letters and colours** of menus and HUD are the design's: Cinzel for titles and names, Alegreya Sans for the rest.
- **Saves:** every 45 seconds, and soon after a quest step, a boss, something made, or waking after a fall. A journey mended from its
  last good copy says so and from when it is; one that cannot be read is set aside and said to be, never silently replaced.
- **Hearthfen's people** are real figures that stand, look at you, walk and talk; the camp's fire and shelters, the shrine and
  Penn's hives are models too.
- **Hearthfen:** ten people, five quests, the goblins' camp on stilts, the first loop from the noticeboard to the
  first made knife.
- **Television:** menus, HUD and letters keep inside the safe area at every text size; health, stamina and the step card at the
  left, the hotbar below, controller buttons drawn on every page.
- **Sound:** the recordings made with ElevenLabs are left out until their licence is confirmed. The game's own synthesiser and the
  free recordings play in their place.
- **Speed:** the picture's size and detail follow the console's own frame time.
- **Speed, playing together:** coming into a friend's world and going home again no longer stop the game for half a second, and
  digging, alone or two at once, no longer makes frames late, also while the console is busy loading. The village is put together in
  less than half the time. Counted with two games on a desktop processor, not on a console yet (`tests/perf/measure`).
- **Speed, digging:** rock is worked out about four times as fast, in the hill, the caves and the deep. Where it takes longest the
  hole is there one thirtieth of a second after the blow instead of one fifteenth. The rock looks the same to the last corner.
- **Speed, first sight:** the first friend to come, and the first armour anybody puts on, no longer hold the picture still: what the
  graphics card needs for them is made behind the title picture. The same for the first time a busy card gets a smaller picture.
- **Speed, over land:** walking into new land while the console is still loading no longer stops the game until the loading is done.
- **Speed, in the log:** once a minute the log says what the longest late frames were late with: scripts, drawing, physics and
  network, a page opened, a save, new graphics programs. The meter's figure for scripts no longer holds the wait for the television.

## 0.2.9.0 and before

0.2.9.0: the first package without the pipeline library.
0.2.8.0: the older, proven way of telling Direct3D about textures; a report screen that says why the graphics card went.
0.2.7.0: the first Godot package. It closed at its start on a Series X with 0x887a0005.
