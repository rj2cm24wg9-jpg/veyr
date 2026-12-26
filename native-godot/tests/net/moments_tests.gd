extends "res://tests/net/net_tests.gd"
## The moments that go wrong on a bad line, and who has earned a boss: two whole games over real sockets, as in net_tests.gd.


func _plain() -> void:
	pass


func _play() -> void:
	var c := start(["Bea", "Cole"])
	_one_clock(c[0], c[1])
	_bad_moments(c[0], c[1])


## One day and one hour in a world, whoever's console it is; a guest finds their own again at home.
func _one_clock(bea: Console, cole: Console) -> void:
	bea.ask(["clock", [4, 21.5]])
	cole.ask(["clock", [2, 9.25]])
	bea.ask(["open"])
	cole.ask(["join", "127.0.0.1"])
	let_in(bea, "Cole")
	until(cole, "a guest comes at night", func(d: Dictionary) -> bool: return d.arrived)
	_same_hour(cole, [4, 21.5], "and it is night for them")
	bea.ask(["clock", [5, 6.0]])
	var end := Time.get_ticks_msec() + 7000
	while cole.ask(["clock"])[0] != 5 and Time.get_ticks_msec() < end:
		OS.delay_msec(50)
	_same_hour(cole, [5, 6.0], "a morning comes for both")
	cole.ask(["leave"])
	until(cole, "home", func(d: Dictionary) -> bool: return not d.visiting)
	_same_hour(cole, [2, 9.25], "to their own hour")
	_same_hour(bea, [5, 6.0], "and the host keeps theirs")
	bea.ask(["leave"])


## Within the half minute that the test itself may take, should the clock run.
func _same_hour(c: Console, want: Array, what: String) -> void:
	var got: Array = c.ask(["clock"])
	ok(got[0] == want[0] and absf(got[1] - want[1]) < 0.4, what, got)


func _bad_moments(bea: Console, cole: Console) -> void:
	var boss := func() -> int:
		var all: Dictionary = bea.see().foes
		return all.keys().filter(func(n: int) -> bool: return all[n].kind == "cookie")[0]
	var together := func(what: String) -> void:
		bea.ask(["begin_again"])
		bea.ask(["open"])
		cole.ask(["join", "127.0.0.1"])
		let_in(bea, "Cole")
		until(cole, what, func(d: Dictionary) -> bool: return d.arrived and d.foes.size() == bea.see().foes.size())
	# whoever is at home in the village while the other fells him has not earned him
	together.call("a world where Cookie stands")
	var n: int = boss.call()
	var had: int = cole.see().xp
	bea.ask(["fell_foe", n])
	var s := until(cole, "a boss falls far from the guest", func(d: Dictionary) -> bool: return not d.foes.has(n))
	ok(not s.flags.has("cookie") and s.xp == had, "who has not earned him", [s.flags, s.xp, had])
	ok(s.speech.contains("he still waits"), "and is told where he still is", s.speech)
	ok(bea.see().flags.has("cookie"), "the host has him behind them")
	# the line breaks in the ring, and he falls before it is back
	together.call("he stands again")
	n = boss.call()
	cole.ask(["stand", bea.see().foes[n].pos + Vector3(0, 0.1, 12), Vector3.FORWARD])
	OS.delay_msec(400)
	cole.ask(["cut"])
	until(bea, "a guest is cut off in the ring", func(d: Dictionary) -> bool: return d.friends.is_empty())
	bea.ask(["fell_foe", n])
	s = until(cole, "and has him all the same when they are back", func(d: Dictionary) -> bool: return d.arrived and d.flags.has("cookie"))
	var once: int = s.xp
	cole.ask(["blink"])
	until(cole, "gone once more", func(d: Dictionary) -> bool: return d.state == Net.JOINING)
	s = until(cole, "and back", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST)
	same(s.xp, once, "nobody is paid twice")
	# the host's console stands still for longer than a guest waits: they do not stand in a dead world until the engine notices
	bea.tell(["stall", 6000])
	var from := Time.get_ticks_msec()
	until(cole, "a silent host is noticed", func(d: Dictionary) -> bool: return d.state == Net.JOINING)
	ok(Time.get_ticks_msec() - from < 5500, "in about four seconds", Time.get_ticks_msec() - from)
	bea.told()
	from = Time.get_ticks_msec()
	until(cole, "and found again", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST)
	ok(Time.get_ticks_msec() - from < 4000, "as soon as they answer", Time.get_ticks_msec() - from)
	# the word that a world closes reaches a guest whose picture hitches just then
	cole.tell(["stall", 300])
	bea.ask(["leave"])
	cole.told()
	OS.delay_msec(300)
	s = cole.see()
	same([s.state, s.said.back()], [Net.ALONE, "The host has gone. Your character is safe."], "a world closed during a hitch is closed, and not knocked at")
