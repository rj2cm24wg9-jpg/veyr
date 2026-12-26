# What changed, package by package

Newest first. Each lane adds its own lines under **Next** in plain words, as a player would say them.

## Next

- **Speed, playing together:** coming into a friend's world and going home again no longer stop the game for a third of a second,
  and digging, alone or two at once, no longer makes frames late. Counted on a desktop processor, not on a console yet.
- **Speed, digging:** rock is worked out about four times as fast. The rock looks the same.
- **Speed, over land:** walking into new land while the console is still loading no longer stops the game until it is done.
- **Speed, in the log:** once a minute the log says what the longest late frames were late with.
- **Your journey:** if the console does not let the game open the save for a moment, the game waits and tries again. If it stays shut,
  the save is left exactly as it is and you are told, instead of a new or older journey being written over it. Start again (in the
  menu) sets it aside if you want a new one.
- **Your journey:** if a save fails while you play, you can read it on the screen, and the game tries again after 15 seconds. A
  damaged save says that it was mended from its last good copy, and the damaged file is kept.
- **Start:** the game no longer asks the console for a graphics feature (a Direct3D pipeline library) that makes an Xbox take the
  graphics card away. A stand-in driver that does the same gives 0.2.7.0 exactly the error seen on the Series X, and this
  version starts there. Not proven on a console yet.
- **Start:** on a console the engine now draws and fills the card's memory through one queue, as programs known to run there do.
- **Start:** a title picture while Hearthfen is made ready. The first hit, ember and menu no longer stutter.
- **Start:** if the graphics card is lost all the same, `start.log` says why and what the card was doing.
- **Under the grass:** the pick goes into the ground anywhere outside the village, down and sideways, and what you dig stays dug.
  Roads, quest places and Cookie's ring stay whole and say so; that swing costs nothing.
- **A cave** to walk into: Moss Hollow, behind a wall of ore that wants a Copper Pick, with a hoard and a rune stone in it and names
  and warnings as you go in. Fernhollow Burrow and the Bramble Grotto are made as well but cannot be reached yet: they open with
  Hearthfen's real land.
- **Things to gather** are real models: a mossy fallen log, split flint, nettles.
- **Ore in the open:** thirteen seams of stone, copper and tin stand by the quarry road and beyond, where the web game has them. Work one
  with a pick (RT, or X beside it) until it breaks and pays; it grows back in two and a half minutes.
- **Dark caves:** down there it is dark but for lanterns, crystals and glow-caps; the evening sun no longer shines through the rock.
- **Credits:** Menu, Credits names whose models, sounds and programs are in the game.
- **Playing together:** two to four consoles on the same home network share a world: find it or type its address, see each other,
  fight the same foes and bosses, dig the same hill, go home with what you earned. `TOGETHER.md` has the two-console test.
- **Writing to friends:** LB + D-pad up. Nine ready lines, or a letter board made for a controller. On or off in Options, Sound.
- **Hearthfen's people** are real figures that stand, look at you, walk and talk; the camp's fire and shelters, the shrine and
  Penn's hives are models too.
- **Hearthfen:** ten people, five quests, the goblins' camp on stilts, the first loop from the noticeboard to the
  first made knife.
- **Television:** menus, HUD and letters keep inside the safe area at every text size; health, stamina and the step card at the
  left, the hotbar below, controller buttons drawn on every page.
- **Sound:** Hearthfen is heard. Your steps and the villagers' change with the ground; swings, shields, wounds and the pick in the
  rock sound from where they happen. Goblins shriek when they see you and snarl before they strike. Cookie rings and squeaks, his
  key ticks before he pecks, and his music box runs down as he does. Wind, birds, the forge and the fires, the bell with no rope,
  the picks and the three knocks from under the hill, and music for a calm and for a fight.
- **Sound:** in a game started the normal way most of the village stayed silent (0.2.29.0). It is heard now.
- **Sound with friends:** you hear a friend's steps, blows, digging, ember and fall from where they are.
- **Sounds in words:** a shriek, a snarl or a bell also shows at the right edge, with the side it came from. Options, Screen,
  Captions has three steps: Off, Speech, All sounds. New: Cookie's key ticking before he pecks, the knocks from below, the second
  bell, a parry, a block. A warning is never pushed off the screen by a bell or a bird.
- **Coming back from the Xbox home screen:** music, wind and birds wait while the game is put aside and go on from the same place,
  without a button press. A cry or a line half said is not finished on return.
- **Volumes:** the music, effects and surroundings sliders in Options, Sound now work in the village.
- **Sound:** the recordings made with ElevenLabs are left out until their licence is confirmed. Free recordings play in their
  place, chosen to sound like them: birds and wind are heard again, and swings, wounds, parries, the anvil and the quest horn are
  real sounds instead of made ones. Crickets, rain and the stream are ready for the night, the weather and the river.
- **Picture:** on a Series X the game is drawn at 2560 x 1440 again, as in the web game.
- **Picture:** if the console refuses some graphics programs, the land keeps its light instead of turning black.
- **Start:** if the console is short of graphics memory for a moment, what is loaded later still arrives.
- **Start:** after a crash in play the next start opens the report page by itself and shows what happened: a photo of it is enough.
- **Speed:** the picture's size and detail follow the console's own frame time.
- **Controller lost and back:** a button still held when the controller comes back does nothing until it is let go and pressed
  again. Before, a held B closed the "controller lost" page by itself and a held trigger struck. Lost inside a menu, the first press
  only says that you are there: it no longer makes, buys or closes whatever was lit. Not proven on a console yet.
- **The Xbox menu:** the press that closes it no longer dodges or chooses in the game, and a direction held as it opens no longer
  runs on through the page. Not proven on a console yet.
- **LB with another button:** pressed in the same moment they are LB and that button. Before, LB + B could be a dodge instead of
  healing, and step the hotbar as well.
- **Two controllers on one console:** one that switches off takes nothing from the other, and only the one in use shakes.

## 0.2.9.0 and before

0.2.9.0: the first package without the pipeline library.
0.2.8.0: the older, proven way of telling Direct3D about textures; a report screen that says why the graphics card went.
0.2.7.0: the first Godot package. It closed at its start on a Series X with 0x887a0005.
