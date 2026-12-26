extends "res://tests/net/net_tests.gd"
## Falling with friends about, and being pulled up: three whole games over real sockets, as in net_tests.gd. What the rule
## itself says is in test_downed.gd.

const HERE := Vector3(-3, 0.1, 14)

## What a hero mends by itself within three seconds, once six have gone by since the last blow: a little over 2 a second.
const MENDS := 8.0


func _plain() -> void:
	pass


func _play() -> void:
	var c := start(["Ash", "Bea", "Cole"])
	c[0].ask(["open"])
	for guest: Console in [c[1], c[2]]:
		guest.ask(["join", "127.0.0.1:%d" % _port])
		let_in(c[0], guest.name)
		until(guest, guest.name + " is in", func(d: Dictionary) -> bool: return d.arrived)
	for part: Callable in [_helped, _half_done, _a_second_time, _the_host, _a_blink, _everybody, _nobody_comes, _in_the_ring, _who_fights, _a_hitch, _helper_leaves]:
		var t := Time.get_ticks_msec()
		part.callv(c)
		print("%s %s (%.1f s)" % ["FAIL" if _failed else "ok  ", part.get_method(), (Time.get_ticks_msec() - t) / 1000.0])
		if _failed:
			return


## Bea in the middle, Cole two steps from her, Ash further off; all well, and nobody has fallen lately.
func _together(ash: Console, bea: Console, cole: Console) -> void:
	ash.ask(["later", 100.0])
	for c: Array in [[ash, Vector3(0, 0, 9)], [bea, Vector3.ZERO], [cole, Vector3(-2, 0, 0)]]:
		c[0].ask(["hold", false])
		c[0].ask(["heal"])
		c[0].ask(["stand", HERE + c[1], Vector3.FORWARD])
	for c: Console in [ash, cole]:
		until(c, c.name + " sees Bea there", func(d: Dictionary) -> bool: return who(d, "Bea").pos.distance_to(HERE) < 0.3 and who(d, "Bea").hp > 90.0)


func _wakes(c: Console, what: String) -> void:
	until(c, what, func(d: Dictionary) -> bool: return not d.down and d.hp > 90.0 and d.pos.distance_to(d.home) < 1.0)


func _helped(ash: Console, bea: Console, cole: Console) -> void:
	_together(ash, bea, cole)
	bea.ask(["die"])
	until(bea, "a guest who falls lies there, with half a minute to be saved", func(d: Dictionary) -> bool: return d.down and d.whole == 30.0 and d.left > 28.0)
	until(bea, "and reads how long, and who is near", func(d: Dictionary) -> bool: return d.card.contains(" s ") and d.card.contains("Cole is 2 m away."))
	until(ash, "the others see that they need help", func(d: Dictionary) -> bool: return who(d, "Bea").tag == "Needs help" and who(d, "Bea").fares == "down")
	same(ash.see().offer, "", "but not from nine metres")
	until(cole, "whoever stands by them can", func(d: Dictionary) -> bool: return d.offer == "Revive Bea (hold)")
	OS.delay_msec(2700)
	var s := bea.see()
	ok(s.hp == 0.0 and s.pos.distance_to(HERE) < 0.5, "nobody is taken home meanwhile", [s.hp, s.pos])
	cole.ask(["hold", true])
	until(bea, "they read who has them", func(d: Dictionary) -> bool: return d.by == "Cole" and d.card.contains("Cole is pulling you up."))
	until(cole, "who reads it too", func(d: Dictionary) -> bool: return d.card == "Pulling Bea up. Hold still.")
	until(ash, "the others see the helper at it", func(d: Dictionary) -> bool: return who(d, "Cole").tag == "Tending")
	s = until(bea, "three seconds later they stand where they fell", func(d: Dictionary) -> bool: return d.hp > 0.0)
	same(bea.ask(["hurt", 50]), "dodge", "and nothing hurts for a moment")
	var third := roundf(bea.ask(["most"]) * 0.3)
	ok(s.hp >= third and s.hp < third + MENDS and s.pos.distance_to(HERE) < 0.5 and not s.down, "with a third of their health", [s.hp, s.pos])
	same(s.speech, "Cole pulls you to your feet.", "and read whom to thank")
	until(cole, "the helper reads it too", func(d: Dictionary) -> bool: return d.speech == "You pull Bea to their feet." and d.helping == 0)
	until(ash, "everybody sees them up again", func(d: Dictionary) -> bool: return who(d, "Bea").tag == "Up again" and who(d, "Bea").hp >= s.hp - 0.01 and who(d, "Bea").hp < s.hp + MENDS)
	OS.delay_msec(2100)
	same(bea.ask(["hurt", 1]), "hit", "after that they are hurt like anybody")


## Straight after: the same two may not, and there is half the time.
func _a_second_time(ash: Console, bea: Console, cole: Console) -> void:
	_together(ash, bea, cole)
	bea.ask(["die"])
	until(cole, "there is a first time", func(d: Dictionary) -> bool: return d.offer == "Revive Bea (hold)")
	cole.ask(["hold_until_full"])
	until(bea, "that ends well, also for whoever lets go when the bar is full", func(d: Dictionary) -> bool: return d.hp > 0.0)
	until(cole, "and they read so", func(d: Dictionary) -> bool: return d.speech == "You pull Bea to their feet.")
	bea.ask(["die"])
	until(bea, "a second fall so soon leaves half the time", func(d: Dictionary) -> bool: return d.down and d.whole <= 15.0)
	until(cole, "the same helper is offered it", func(d: Dictionary) -> bool: return d.offer == "Revive Bea (hold)")
	cole.ask(["hold", true])
	until(cole, "but has only just done it", func(d: Dictionary) -> bool: return d.helping == 0 and d.speech == "You have only just pulled Bea up.")
	cole.ask(["hold", false])
	ash.ask(["stand", HERE + Vector3(2, 0, 0), Vector3.FORWARD])
	until(ash, "somebody else is offered it as well", func(d: Dictionary) -> bool: return d.offer == "Revive Bea (hold)")
	ash.ask(["hold", true])
	until(bea, "and may: the host helps like anybody", func(d: Dictionary) -> bool: return d.hp > 0.0 and d.speech == "Ash pulls you to your feet.")
	ash.ask(["hold", false])


## Let go, struck, walked off: nothing is done by halves.
func _half_done(ash: Console, bea: Console, cole: Console) -> void:
	_together(ash, bea, cole)
	bea.ask(["die"])
	until(cole, "somebody to help", func(d: Dictionary) -> bool: return d.offer == "Revive Bea (hold)")
	cole.ask(["hold", true])
	until(bea, "begun", func(d: Dictionary) -> bool: return d.by == "Cole")
	cole.ask(["hold", false])
	until(cole, "the button let go", func(d: Dictionary) -> bool: return d.helping == 0 and d.speech == "You let go.")
	until(bea, "is nobody helping", func(d: Dictionary) -> bool: return d.by == "" and d.down)
	cole.ask(["hold", true])
	until(cole, "again", func(d: Dictionary) -> bool: return d.done > 0.1)
	var had: float = cole.see().hp
	cole.ask(["hurt", 40])
	var s := until(cole, "a blow takes their hands off", func(d: Dictionary) -> bool: return d.helping == 0 and d.speech == "Your hands are knocked from them.")
	var knelt: float = had - s.hp
	cole.ask(["hold", false])
	had = cole.see().hp
	cole.ask(["hurt", 40])
	ok(knelt > had - cole.see().hp, "and lands harder on whoever kneels", [knelt, had - cole.see().hp])
	cole.ask(["hold", true])
	until(cole, "and again", func(d: Dictionary) -> bool: return d.done > 0.1)
	cole.ask(["stand", HERE + Vector3(-2, 0, 2.5), Vector3.FORWARD]) # the two blows have pushed them most of a metre that way
	until(cole, "a step too far is letting go as well", func(d: Dictionary) -> bool: return d.helping == 0 and d.speech == "You let go.")
	cole.ask(["hold", false])
	bea.ask(["wake"])
	_wakes(bea, "whoever does not want to wait wakes in the village")


func _the_host(ash: Console, bea: Console, cole: Console) -> void:
	_together(ash, bea, cole)
	ash.ask(["stand", HERE + Vector3(-2, 0, 2), Vector3.FORWARD])
	ash.ask(["die"])
	until(cole, "the host falls too", func(d: Dictionary) -> bool: return who(d, "Ash").tag == "Needs help")
	var kept: Dictionary = ash.ask(["saved"])
	ok(kept.hp > 90.0 and kept.pos.distance_to(ash.see().home) < 0.1, "what is saved meanwhile is somebody awake in the village", [kept.hp, kept.pos])
	until(cole, "and can be helped", func(d: Dictionary) -> bool: return d.offer == "Revive Ash (hold)")
	cole.ask(["hold", true])
	until(ash, "by a guest", func(d: Dictionary) -> bool: return d.hp > 0.0 and not d.down and d.speech == "Cole pulls you to your feet.")


## A connection that is gone for a moment is no way out, and no death either.
func _a_blink(ash: Console, bea: Console, cole: Console) -> void:
	_together(ash, bea, cole)
	bea.ask(["die"])
	until(cole, "down", func(d: Dictionary) -> bool: return d.offer == "Revive Bea (hold)")
	cole.ask(["hold", true])
	until(bea, "with somebody at it", func(d: Dictionary) -> bool: return d.by == "Cole")
	var left: float = bea.see().left
	bea.ask(["blink"])
	var s := bea.see()
	ok(s.down and s.by == "" and not s.card.contains("pulling"), "while the connection is gone nobody pulls them up", s.card)
	cole.ask(["hold", false])
	until(bea, "back after a blink of the network", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST and d.friends.size() == 2, 20.0)
	until(bea, "still down, with no more time than before", func(d: Dictionary) -> bool: return d.down and d.left < left)
	until(cole, "and can be helped as before", func(d: Dictionary) -> bool: return d.offer == "Revive Bea (hold)")
	cole.ask(["hold", true])
	until(bea, "they stand", func(d: Dictionary) -> bool: return d.hp > 0.0 and d.pos.distance_to(HERE) < 0.5)


func _everybody(ash: Console, bea: Console, cole: Console) -> void:
	_together(ash, bea, cole)
	for c: Console in [bea, cole]:
		c.ask(["die"])
		until(c, c.name + " falls while somebody still stands", func(d: Dictionary) -> bool: return d.down)
	ash.ask(["die"])
	for c: Console in [ash, bea, cole]:
		_wakes(c, c.name + " wakes in the village when nobody is left standing")
	until(ash, "and nobody is left lying there", func(d: Dictionary) -> bool: return d.friends.values().all(func(f: Dictionary) -> bool: return f.fares == ""))


func _nobody_comes(ash: Console, bea: Console, cole: Console) -> void:
	_together(ash, bea, cole)
	bea.ask(["die"])
	until(bea, "down once more, with all their time", func(d: Dictionary) -> bool: return d.down and d.whole == 30.0)
	ash.ask(["later", 31.0])
	_wakes(bea, "the time runs out: they wake in the village")
	cole.ask(["die"])
	until(cole, "or they do not want to wait", func(d: Dictionary) -> bool: return d.down)
	cole.ask(["press_a"])
	OS.delay_msec(200)
	ok(cole.see().down, "a button still pressed for the fight wakes nobody")
	OS.delay_msec(800)
	cole.ask(["press_a"])
	_wakes(cole, "A wakes them")
	for bad: Variant in [["down"], ["start", "x", 0.0], "nonsense", ["finish", 1, 0.0], ["start", 77, 0.0], ["rose", 0, INF], ["down", 0, NAN]]:
		cole.ask(["forge", &"aid", bad])
	OS.delay_msec(200)
	ok(ash.see().friends.size() == 2 and not ash.see().down, "nonsense changes nothing")


## In a boss's ring, while it fights, there is less time.
func _in_the_ring(ash: Console, bea: Console, cole: Console) -> void:
	_together(ash, bea, cole)
	var all: Dictionary = ash.see().foes
	var boss: int = all.keys().filter(func(n: int) -> bool: return all[n].kind == "cookie")[0]
	bea.ask(["stand", all[boss].pos + Vector3(0, 0.1, 3), Vector3.FORWARD])
	until(ash, "the boss wakes for a guest", func(d: Dictionary) -> bool: return foe(d, boss).state != SliceFoe.IDLE and foe(d, boss).target == "Bea")
	ash.ask(["blunt", boss, 50])
	bea.ask(["die"])
	until(bea, "who falls, with twenty seconds to be saved", func(d: Dictionary) -> bool: return d.down and d.whole == 20.0 and d.need == 4.0)
	cole.ask(["stand", all[boss].pos + Vector3(2, 0.1, 4), Vector3.FORWARD]) # so that it goes on fighting
	until(ash, "it turns to the next", func(d: Dictionary) -> bool: return foe(d, boss).target == "Cole")
	bea.ask(["blink"])
	until(bea, "after a blink of the network it is the same fall", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST and d.need > 0.0 and d.friends.size() == 2, 20.0)
	same(bea.see().need, 4.0, "in the ring, where it takes longer")
	cole.ask(["stand", HERE, Vector3.FORWARD])
	bea.ask(["wake"])
	_wakes(bea, "or wakes in the village")
	until(ash, "the boss goes back to its place and is whole again", func(d: Dictionary) -> bool: return foe(d, boss).state == SliceFoe.IDLE and foe(d, boss).hp == foe(d, boss).max)


## Embers are seen to be thrown on every console, whoever throws them.
func _who_fights(ash: Console, bea: Console, cole: Console) -> void:
	_together(ash, bea, cole)
	for c: Console in [ash, bea]:
		c.ask(["meet_tanic"]) # who gives the ember
	until(cole, "nobody fights", func(d: Dictionary) -> bool: return who(d, "Bea").tag == "" and who(d, "Ash").tag == "")
	bea.ask(["throw_ember"])
	until(cole, "a guest throws an ember, and another guest sees who", func(d: Dictionary) -> bool: return who(d, "Bea").tag == "Fighting" and who(d, "Ash").tag == "")
	ash.ask(["throw_ember"])
	until(cole, "then the host", func(d: Dictionary) -> bool: return who(d, "Ash").tag == "Fighting")


## The host's console stands still for a moment in the middle of it, and its clock with it. The helper lets go when the bar
## is full, as anybody would, and kneels on until it is done.
func _a_hitch(ash: Console, bea: Console, cole: Console) -> void:
	_together(ash, bea, cole)
	bea.ask(["die"])
	until(cole, "somebody to help", func(d: Dictionary) -> bool: return d.offer == "Revive Bea (hold)")
	cole.ask(["hold_until_full"])
	until(cole, "begun", func(d: Dictionary) -> bool: return d.done > 0.5)
	ash.ask(["stall", 1500])
	until(cole, "the bar is all but full, and the host is not there yet", func(d: Dictionary) -> bool: return d.done > 0.9)
	OS.delay_msec(300)
	ok(cole.see().helping == 0 or cole.see().swing > 0.0, "their hands are bound as long as they kneel")
	until(bea, "done all the same", func(d: Dictionary) -> bool: return d.hp > 0.0 and d.speech == "Cole pulls you to your feet.")
	var asked: int = (ash.ask(["report"]) as String).count("too_soon")
	ok(asked > 0 and asked < 12, "asked for now and then, not every frame", asked)


func _helper_leaves(ash: Console, bea: Console, cole: Console) -> void:
	_together(ash, bea, cole)
	bea.ask(["die"])
	until(cole, "somebody to help", func(d: Dictionary) -> bool: return d.offer == "Revive Bea (hold)")
	cole.ask(["hold", true])
	until(bea, "begun", func(d: Dictionary) -> bool: return d.by == "Cole")
	cole.ask(["leave"])
	var s := until(bea, "the helper is gone in the middle of it: the clock goes on", func(d: Dictionary) -> bool: return d.down and d.by == "" and d.friends.size() == 1)
	ok(s.left < 30.0 and s.left > 20.0, "from where it was", s.left)
	bea.ask(["wake"])
	_wakes(bea, "up")
	ash.ask(["die"])
	until(ash, "the host lies there with one friend about", func(d: Dictionary) -> bool: return d.down)
	bea.ask(["blink"])
	until(bea, "whose connection is gone for a moment", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST and d.friends.size() == 1, 20.0)
	until(ash, "and who is back", func(d: Dictionary) -> bool: return who(d, "Bea").hp > 0.0)
	OS.delay_msec(300)
	ok(ash.see().down, "the host lies there still, and can be helped")
	bea.ask(["leave"])
	_wakes(ash, "who goes home: nobody is left to come, so the host wakes")
	until(bea, "the friend is home, and well", func(d: Dictionary) -> bool: return not d.visiting and d.hp > 90.0)
	ash.ask(["die"])
	ok(not ash.see().down, "alone, a fall is a fall as ever")
	_wakes(ash, "and ends in the village")
