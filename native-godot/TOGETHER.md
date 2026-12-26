# Playing together on two Xbox consoles

Godot is the primary engine and Xbox the first target; this is that game's own co-op. The browser game in `web/` is the backup
and the reference, and its online realm is not used here.

Two to four consoles on **the same home network** share one world. One player opens their world, the others join it. The consoles
speak to each other directly (ENet, UDP): no server, no account, nothing to pay. The package is the Developer Mode app from
`xbox-native/`, which has no Xbox Live: no invites, no gamertags, no party.

## On the console

**Menu, Play together.** Everything there works with the D-pad or left stick, A and B.

| | |
| --- | --- |
| Open my world | The page shows your world's code, six letters and numbers. Friends type it, or find the world in their list within a few seconds. The code stays the same until you begin a new journey. |
| *Name*'s Realm | Knock at it. The host is asked. |
| Enter world code | Type the code a friend reads out, and knock. |
| Your name | Eighteen letters. Shown over your hero and beside what you write. |
| Advanced, Join by address | For a network that hides consoles from each other's search. Type the address the host's Advanced page shows. |
| Advanced, Connection details | What the network did, newest first, and how long the other console takes to answer. |

**The host lets people in.** When somebody knocks, "Bea wants to join" stands at the top of the host's screen: press Menu, then
*Let Bea in* or *Not now*. Without an answer in a minute it is a no. Whoever loses the connection has forty seconds to come back
to the same place without being asked about again; whoever leaves by themselves, or is sent away, has to knock again.

**LB + D-pad up** (Enter on a keyboard) opens Write to friends: nine ready lines, or the letter board. On the board A types, X
deletes, Y is a space, RB is capitals, LB is signs, Menu sends, B goes back. Settings, Play together, *Text chat* turns
it off, both ways.

## What is shared, and what is yours

- **Your friend looks as they do on their own console**: the same person, armour, weapon and shield, with a ring at their feet
  (red when they are down), and their name over them when you are near. The list at the top left has the world's name and code,
  and each friend's health and whether they are down or away.
- **The host's console decides** foes, their health, and the rock. Its boss order counts. Each console moves its own hero, and
  alone says whether a blow was dodged, parried or taken.
- **You keep what you earn** in a friend's world: experience, crowns, ore, story. A boss you have already beaten pays only once.
  A guest is paid for a boss they struck, or stood close to within the last minute; the host always.
- **Your own hill and the place you stood are put by** while you visit and are there when you come back. Nothing of the friend's
  world is written into your save.
- Flint, wood and Tanic's words are each console's own.
- A boss has more health for more heroes. Foes go for whoever is nearest.
- **With a friend about, 0 health is down, not dead.** You lie where you fell, for 30 seconds; for 20 in a boss's ring while it fights;
  for half of that when you fell within the last minute. A friend beside you holds X, 3 seconds or 4 in the ring, and you stand with
  30 or 25 of 100 health, and nothing hurts for a moment. Letting go, a blow or a step away ends it, and whoever kneels is hurt a
  quarter more. The same friend can help you again after 60 or 45 seconds. In one fight with a boss two can be pulled up, three when you
  are four. Out of time, by pressing A, or when nobody is left standing, you wake in Hearthfen. Alone, you fall as ever.
- Over a friend's name stands what they are at. When they are out of sight, an arrow near the middle says where, and how far.
- The world waits in a menu only while you are alone in it.
- A console that is put aside (Xbox button, Home) closes its connection and opens it again when the game comes back. A guest
  knocks again for about a minute, and so does everybody when the network itself goes away: the host's world opens again by
  itself. While the friend cannot be reached their rock gives nothing.

## Two-console test

You need two consoles in Developer Mode, a controller each, **the same package version on both**, and both on the same router.
About half an hour. Write down pass or fail for each step; at the first fail, read Connection details on both televisions.

**Before**

1. Dev Home on each console: note the IP address. The first three numbers should be the same on both (`192.168.1.x`).
2. Install the package on both through the Device Portal. View details: type **Game**. Start both and reach Hearthfen.
3. On each, Menu, Play together, Your name: `Ash` on console A, `Bea` on console B.

**Find and join**

4. A: Open my world. Expect: a code of six letters and numbers, "Here: Ash". Go back to the game with B, twice.
5. B: Menu, Play together. Expect: "Ash's Realm (1 of 4)" within 10 seconds. Do not press it: choose Enter world code, type A's
   code, Join. Expect: B reads "Waiting for the host to let you in..."; A reads "Bea wants to join".
   A: Menu, *Not now*. Expect: B reads "Ash did not let you in." B: press "Ash's Realm". A: Menu, *Let Bea in*.
   Expect: both televisions say "Bea joined the world."; B stands in Hearthfen beside A.
   *Not found?* B: Advanced, Join by address, type the address on A's Advanced page. If that works, only the search is blocked:
   note it and go on.

**See each other**

6. Walk, sprint and turn on each. Expect: the other hero follows smoothly, with the name above it, a ring at
   its feet, and at the left the world's name, its code and their health.
7. B: change between weapon and pick (Y). A new hero has only the pick: make the Stone Knife first. Expect: A sees it in B's hand. B: put on or take off a piece of armour if you have one.
   Expect: A sees that too.

**Fight**

8. Go to the goblins together. Both hit the same one. Expect: it falls once, both get the
   experience. Goblins have no health bar, and those that fell come back only when the host's game is started again.
9. B: let a goblin hit. Expect: only B loses health, and A sees B's health drop. B: dodge one, parry one. Expect: no loss.
10. Cookie together, and each of you strikes him. Expect: more health than alone, the fall and the reward on both.

**Fall and help**

11. Away from Cookie, B: let the goblins that are left hit until B falls. Expect: B reads "You fell", a bar with the seconds,
    and how far away A is, and can look round with the right stick; A sees "Needs help" over B. A: turn the camera away for a
    moment. Expect: an arrow with B's name and the distance.
12. A: put the goblins down first, because a blow breaks the hold. Then go to B. Expect: "Revive Bea (hold)" beside X. Hold X
    and let go at once. Expect: "You let go.", and B still lies there. Hold X again. Expect: A kneels, a bar on both, and
    after 3 seconds B stands with about a third of their health. *No time left?* B wakes in Hearthfen after 30 seconds: do it
    once more.
13. Wait a minute. Go to the goblins' camp on stilts, in the forest past the north stakes. A stays well back; B falls there
    and presses A on the card. Expect: B wakes in Hearthfen with full health. B comes back, both stand side by side and let
    the goblins hit until both have fallen. Expect: both wake in Hearthfen as soon as the second is down.

**Dig**

14. Both dig the same hill, then each walks into the other's hole. Expect: the same hole on both. Wait 10 seconds;
    B, Connection details: no line "our rock is not the host's", or one and then no more.

**Write**

15. A: LB + D-pad up, "Hello!". Expect: it shows on both. B: Write a message, type `Go left!`, Menu.
    Expect: "Bea: Go left!" on both, and the hero did not move or swing while typing.
16. B: Settings, Play together, Text chat off. A writes. Expect: B sees nothing. Turn it on again.

**Come and go**

17. A: open the menu and leave it open. Expect: B plays on.
18. B: press the Xbox button, go Home, wait 20 seconds, come back. Expect: "Bea left the world.", then B is
    back in by itself, and A is not asked.
19. A: the same. Expect: B says the connection was lost, tries again, and is back in once A is.
20. A: pull the network cable, or turn the router off and on. Expect: A reads "Your world opens again when it is back"; once the
    network is there, "Your world is open again." and B comes back in by itself, once, under the same name.
21. B: Menu, Play together, Go back to my own world. Expect: B's own hill and place, with what B earned still in the bag.
22. B knocks again, A lets them in. A: Close my world, twice. Expect: B reads "The host has gone. Your character is safe." and
    stands at home.
23. A opens the world once more. Expect: the same code as in step 4. Restart both games. Expect: both journeys load; B's hill is B's.
24. Change places: B opens, A joins, steps 5 to 16 once more, without step 10: whoever has beaten Cookie does not meet her again.

Send back: which steps failed, a photo of Connection details on **both** televisions, and from both consoles
`start.log` and `start-1.log`: step 23 starts the games again, and what came before is then in the second.

## When two consoles do not meet

| You see | Likely | Do |
| --- | --- | --- |
| "Looking for open worlds" for longer than 15 s, or "No world has that code." | The router keeps wireless devices apart (guest network, "AP isolation"), or two networks | Compare the code. Then Advanced, Join by address. If that fails too, put both on the same network, best by cable. |
| "No world answered at ..." | Wrong address, the world is closed, or the router blocks it | Compare the address with the host's Advanced page. |
| "Both consoles need the same version of the game." | Two packages | Install the same one on both. |
| "would not give the game its network port" | Another copy still holds UDP 28765 | Quit the game fully (Menu on its tile, Quit) and start it again. |
| "this console has no network address" | Not connected | Dev Home, network settings. |

Everything the network did is also in the console's log, each line beginning `net:`. Device Portal, File explorer,
`LocalState\logs\start.log` (the start before it is `start-1.log`).

The game uses UDP 28765 to play and 28766 to search. Both lie in the range Microsoft leaves to such apps, and the package
already asks for the network rights it needs.

## Without a console

```sh
godot --headless --fixed-fps 60 --path native-godot res://tests/net/net_tests.tscn     # up to five whole games over real sockets
godot --headless --fixed-fps 60 --path native-godot res://tests/net/rescue_tests.tscn  # falling and being pulled up, three games
godot --headless --fixed-fps 60 --path native-godot res://tests/net/page_tests.tscn    # every page, by controller buttons only
```

The first starts whole games as processes of their own and plays them: find, knock, join, fight, parry, boss, ember, dig, write, be
put aside, lose the network, vanish, swap places. Add `-- loud` to read what each console prints. Two windows on one computer also find each other.

**What that proves:** the game's own rules, over real UDP on one machine. **What only two consoles prove:** the router, the
console's own firewall and sleep, the controller in the hand, and how it feels.

## Limits

- The same home network only. Playing over the internet needs either Xbox Live (Microsoft's ID@Xbox programme and its console
  kit) or a relay server somebody pays for. Neither is here.
- No voice chat. The package asks for no microphone.
- Friends only: a guest's console is trusted with its own hero's health and place. The host checks reach, rate and strength of
  what guests do to foes and rock.
- The world lives on the host's console. When the host goes, everybody goes home.

## For whoever changes it

`scripts/net/net.gd` (autoload `Net`) is the connection and knows nothing of the game; `coop.gd` is what the game says through it.
`rescue.gd` is falling and helping, by the host's rule in `downed.gd`; `friend_hud.gd` draws what the screen shows of it.
Raise `Net.PROTO` whenever what is sent changes: two versions must refuse each other, not misread each other. A new kind of foe
needs `number`, `puppet`, `report()`, `hear()` and `meet()` as in `scripts/combat/foe.gd`, and damage to a hero must go through
its `_strike()`. Something new that hits harder than a light blow must raise what the host allows in `Coop._hit`.
