# Two consoles on a bad network

Whole Godot games, each in a process of its own, with a faulty network between them: late, lost, held back, cut, a console put aside or
switched off. Godot is the primary game, Xbox first. The game folder is copied, never changed. Headless Linux: it says nothing about an Xbox's
speed, graphics or real wireless network.

```sh
tools/two-console-rough/run.sh native-godot known                                     # the faults of Docs/xbox/READINESS.md
tools/two-console-rough/run.sh native-godot known tools/two-console-rough/cures/*.patch   # the same with the suggested changes
OLD=<folder of 0.2.18.0's game, imported> tools/two-console-rough/run.sh native-godot known   # adds the older version at the door
```

| Set | What it plays |
| --- | --- |
| `known` | One case for each fault in the gap list, except the camp (`camp_*` in `cookie`) and a wrong code |
| `network` | Joining, blows, digging and goodbyes on a good, busy and poor network; either side leaves, is cut, put aside or switched off; the router off for 15 s |
| `cookie` | Who is paid when Cookie falls while somebody is away, and the goblin camp. The cases `camp_*`, `hostnet`, `reopen` and `late` were made to test the changes |
| `falling` | Down, helped up, and every way to be interrupted. Only for a game with "down, not dead" |

What good, busy and poor mean is in `rig/`. The `blows_*` cases cut the network for 3.5 s and fail now and then when that breaks the connection
(gap list), and on a poor network one goodbye in eight may be lost in a game without the change for D1. In a game without "down, not dead" (`main`) the three `join_*` cases each fail one
check, "who sees the host down": that is the missing feature, not a fault. `rig/own_net.sh` gives a run a network of its own for cases that
block the port (needs root).

`cures/` holds suggestions for the sessions that own the code, made for `bb63735ae`: `multiplayer.patch`, `menus.patch`, `camp.patch`. They are
not applied anywhere.
