extends "res://tests/net/net_tests.gd"
## The moments that go wrong on a bad line, and who has earned a boss: two whole games over real sockets, as in net_tests.gd.


func _plain() -> void:
	pass


func _play() -> void:
	var c := start(["Bea", "Cole"])
	_one_clock(c[0], c[1])
	_one_sky(c[0], c[1])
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


## Rain, storm, fog and snow are over both at once. The hours are looked for in the rules, so it is weather the game really has.
func _one_sky(bea: Console, cole: Console) -> void:
	bea.ask(["clock", [1, 12.0]])
	cole.ask(["clock", [2, 9.25]])
	bea.ask(["open"])
	cole.ask(["join", "127.0.0.1"])
	let_in(bea, "Cole")
	until(cole, "a guest under the host's sky", func(d: Dictionary) -> bool: return d.arrived)
	var hours := _weathers()
	for kind: String in ["rain", "storm", "fog", "snow"]:
		if not hours.has(kind):
			ok(false, kind + " comes within a year", hours)
			continue
		var when: float = hours[kind]
		bea.ask(["clock", [int(when / 24.0), fmod(when, 24.0)]])
		var end := Time.get_ticks_msec() + 7000
		while absf(cole.ask(["sky"]).at - when) > 1.0 and Time.get_ticks_msec() < end:
			OS.delay_msec(50)
		OS.delay_msec(1500) # and it goes on over both
		var a: Dictionary = bea.ask(["sky"])
		var b: Dictionary = cole.ask(["sky"])
		print("sky, %s: host %s" % [kind, a])
		print("sky, %s: guest %s" % [kind, b])
		ok(absf(a.at - b.at) < 0.02 and a.at > when, kind + ": one clock, and it runs", [when, a.at, b.at])
		ok(_is(kind, a) and _is(kind, b), kind + ": over both", [a.now, b.now])
		var off := 0.0
		for part: String in a.now:
			off = maxf(off, maxf(absf(a.now[part] - b.now[part]), absf(a.target[part] - b.target[part])))
		ok(off < 0.05 and a.cold == b.cold, kind + ": the same sky", [off, a.now, b.now])
		ok(absf(a.wet - b.wet) < 0.05 and absf(a.lying - b.lying) < 0.05, kind + ": the same ground under it", [a.wet, b.wet, a.lying, b.lying])
	cole.ask(["leave"])
	until(cole, "home from it", func(d: Dictionary) -> bool: return not d.visiting)
	bea.ask(["leave"])


## The first hour in the year in which it is well and truly each of them.
func _weathers() -> Dictionary:
	var land: Dictionary = GameData.table("world").climate.get("over", {})
	var seed_of := WeatherRules.seed_of("solo")
	var out := {}
	for i in range(48, 365 * 48):
		var t := i / 2.0
		var s := {"now": WeatherRules.at(seed_of, t, land), "cold": WeatherRules.freezing(seed_of, t, land)}
		for kind: String in ["rain", "storm", "fog", "snow"]:
			if not out.has(kind) and _is(kind, s, 0.4):
				out[kind] = t
		if out.size() == 4:
			break
	return out


static func _is(kind: String, s: Dictionary, least := 0.3) -> bool:
	match kind:
		"rain": return not s.cold and s.now.precip > least and s.now.storm < 0.1
		"storm": return s.now.storm > least
		"fog": return s.now.fog > least
	return s.cold and s.now.precip > least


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
