# Two consoles in the lab

Godot is the primary game, Xbox first. This folder plays the whole game on two pretend consoles, each with an address, a switch, a
router and a line of its own, and says what holds between them. `tests/net/net_tests.gd` proves the rules on one address
(127.0.0.1); this proves the network: another address, a search nobody passes on, a cable pulled, a router between two homes.

```sh
sudo -E native-godot/tests/net/lab/lab.sh                 # every case, about half an hour
sudo -E native-godot/tests/net/lab/lab.sh cable moved     # these
LAB_GAME=/other/checkout/native-godot sudo -E native-godot/tests/net/lab/lab.sh forward     # another branch, nothing merged
```

It needs Linux and root, makes its own networks (`homes.sh`), sends nothing out of the machine, and takes them down again. What the
consoles printed is kept in `LAB_OUT`. It is no part of `tests/run.sh`. A FAIL is a finding about the game, not a broken test.

| Case | What happens |
| --- | --- |
| `home` | Two consoles in one home: open, find, join by code, see, write, dig, strike |
| `deaf` | An access point that passes on no search for everybody |
| `apart` | A guest network: each console reaches the router, neither the other |
| `silence` | Nothing gets through for 1 to 55 seconds, and nobody is told |
| `cable` | The cable is pulled, at the friend's and at the host's |
| `moved` | The router restarts and hands out another address |
| `crash` | The friend's game ends without a word, then the host's; both are started again |
| `far` | Two homes, and nobody has touched a router |
| `forward` | Two homes, and the host's router passes UDP 28765 on to the console |
| `strangers` | Noise from the internet at that open port, then a flood |
| `line` | Five lines, from a home network to a bad one across the world: what each sees of the other, blows, rock, a foe's warning |
| `tunnel` | Both dig one tunnel with trigger and stick for a minute; then the ground goes from under the friend's feet |
| `homestead` | Both have a home: out of sight while they play together, whole and on its own ground when they part |
| `seams` | Both work the same ore in the open land: each their own, paid the same |
| `bosses` | Cookie and Bram, both in the ring, both strike, the friend strikes last; on a good line and a poor one |
| `fights` | Both bosses from the first blow to the last, between two homes; takes minutes |
| `rescue` | Each pulls the other up, on three lines; and twice the friend's line is out for 3 s, before a rescue and under one |
| `dug` | Joining a hill that has been dug for many evenings |
| `long` | Two players who do whatever comes to mind, with bad moments, for `LAB_SECONDS` |
| `patience` | By name only: the silences again with other numbers in the game, to see which would help |

What it cannot show: a console's own firewall, its sleep, its Wi-Fi, a television, and how it feels in the hand. Those are the steps in
`native-godot/TOGETHER.md`. No result here is a claim about an Xbox.
