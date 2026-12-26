extends RoughBase
## Down, not dead, on a network that is not good. The lane's own tests (rescue_tests.gd) do it on a good one.
##   part=helps    n falls, the other pulls them up; host and guest by turns
##   part=runup    the helper runs there with the button held already
##   part=away     the connection breaks (how=cut), or the console is put aside (how=aside), while who= lies there or helps:
##                 who=down (the guest lies there), helper (the guest helps the host), host (the host lies there); gone=ms
##   part=both     both fall within a moment of each other
##   part=ends     the host closes the world, or the guest goes home, while the guest lies there; or while the host does
##   part=boss     the guest lies in the ring when the host fells Cookie; and the other way round
##   part=ring     how often somebody is pulled up in the ring while Cookie fights (metres from him: far=)
## net=good|busy|poor

const WAYS := {
	"good": {"delay": 2.0, "jitter": 3.0},
	"busy": {"delay": 6.0, "jitter": 15.0, "loss": 0.01, "hold": 120.0, "holds": 0.5},
	"poor": {"delay": 20.0, "jitter": 40.0, "loss": 0.04, "hold": 400.0, "holds": 0.3},
}
const HERE := Vector3(-3, 0.1, 14)

var ash: Console
var bea: Console


func _init() -> void:
	rough_scene = "res://tests/rough/fallen_rough.tscn"


func _rough(args: Dictionary) -> void:
	var c := start(["Ash", "Bea"])
	ash = c[0]
	bea = c[1]
	together(ash, bea)
	var way: Dictionary = WAYS[args.get("net", "good")]
	for k: String in way:
		net.set(k, way[k])
	print("network: ", args.get("net", "good"))
	call("_" + str(args.get("part", "helps")), args)
	for x: Console in [ash, bea]:
		var s := x.see()
		if s.down or s.hp <= 0.0:
			print("AT THE END %s: down %s, hp %.0f, state %d, visiting %s, pos %s, reads %s" % [x.name, s.down, s.hp, s.state, s.visiting, s.pos, s.speech])


func rest(s: float) -> void:
	OS.delay_msec(int(s * 1000.0))


## Both well and near each other; nobody has fallen lately.
func fresh(who_falls: Console, helper: Console, apart := 1.8) -> void:
	ash.ask(["later", 100.0])
	for x: Console in [ash, bea]:
		x.ask(["hold", false])
		x.ask(["heal"])
	who_falls.ask(["stand", HERE, Vector3.FORWARD])
	helper.ask(["stand", HERE + Vector3(-apart, 0, 0), Vector3.FORWARD])
	until(helper, "%s sees %s well" % [helper.name, who_falls.name], func(d: Dictionary) -> bool: return who(d, who_falls.name).hp > 90.0 and who(d, who_falls.name).pos.distance_to(HERE) < 0.4, 8.0)
	until(who_falls, "and the other way round", func(d: Dictionary) -> bool: return who(d, helper.name).pos.distance_to(HERE + Vector3(-apart, 0, 0)) < 0.4, 8.0)


func wait(c: Console, met: Callable, patience: float) -> float:
	var t := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t < patience * 1000.0:
		if met.call(c.see()):
			return (Time.get_ticks_msec() - t) / 1000.0
		OS.delay_msec(20)
	return -1.0


func _helps(args: Dictionary) -> void:
	var took := []
	var words := {}
	var lost := 0
	for i in int(args.get("n", "8")):
		var a := bea if i % 2 == 0 else ash
		var b := ash if i % 2 == 0 else bea
		fresh(a, b)
		a.ask(["die"])
		if wait(b, func(d: Dictionary) -> bool: return d.offer == "Revive %s (hold)" % a.name, 5.0) < 0.0:
			lost += 1
			print("  round %d: %s is offered nothing: %s" % [i, b.name, [b.see().offer, a.see().down, who(b.see(), a.name).fares]])
			continue
		b.ask(["hold_until_full"])
		var t := wait(a, func(d: Dictionary) -> bool: return d.hp > 0.0, 9.0)
		var s := a.see()
		if t < 0.0 or s.pos.distance_to(HERE) > 1.0:
			lost += 1
			print("  round %d: %s was not pulled up (%.1f s): %s reads '%s', %s reads '%s', at %s" % [i, a.name, t, b.name, b.see().speech, a.name, s.speech, s.pos])
		else:
			took.append(t)
		rest(0.3)
		var w: String = b.see().speech
		words[w] = int(words.get(w, 0)) + 1
	print("HELPS %d pulled up after %s s; helpers read %s" % [took.size(), took.map(func(x: float) -> String: return "%.1f" % x), words])
	same(lost, 0, "whoever is helped stands up")


func _runup(args: Dictionary) -> void:
	var took := []
	var lost := 0
	var words := {}
	for i in int(args.get("n", "6")):
		var a := bea if i % 2 == 0 else ash
		var b := ash if i % 2 == 0 else bea
		fresh(a, b, 7.0)
		b.ask(["stand", HERE + Vector3(0, 0, 7), Vector3.FORWARD])
		a.ask(["die"])
		wait(b, func(d: Dictionary) -> bool: return who(d, a.name).fares == "down", 4.0)
		b.ask(["walk", true])
		wait(b, func(d: Dictionary) -> bool: return str(d.offer).begins_with("Revive"), 5.0)
		b.ask(["walk", false])
		b.ask(["hold", true]) # as a thumb does: the moment it can be read
		var t := wait(a, func(d: Dictionary) -> bool: return d.hp > 0.0, 7.0)
		var w: String = b.see().speech
		words[w] = int(words.get(w, 0)) + 1
		b.ask(["hold", false])
		if t < 0.0 or a.see().pos.distance_to(HERE) > 1.0:
			lost += 1
			print("  round %d: not at the first try; %s reads '%s', %.1f m off" % [i, b.name, w, b.see().pos.distance_to(HERE)])
			a.ask(["wake"])
			wait(a, func(d: Dictionary) -> bool: return d.hp > 0.0, 5.0)
		else:
			took.append(t)
		rest(0.2)
	print("RUNUP %d of %d at the first press, after %s s; read %s" % [took.size(), took.size() + lost, took.map(func(x: float) -> String: return "%.1f" % x), words])
	same(lost, 0, "a held button is enough")


func _away(args: Dictionary) -> void:
	var how: String = args.get("how", "cut")
	var part: String = args.get("who", "down")
	for g: String in str(args.get("gone", "3000;9000")).split(";"):
		var gone := int(g)
		var a := bea if part == "down" else ash # who lies there
		var b := ash if part == "down" else bea
		var off := ash if part == "host" else bea # whose console it is
		fresh(a, b)
		a.ask(["die"])
		until(a, a.name + " lies there", func(d: Dictionary) -> bool: return d.down)
		var t0 := Time.get_ticks_msec()
		if part == "helper":
			until(b, "can be helped", func(d: Dictionary) -> bool: return d.offer == "Revive %s (hold)" % a.name)
			b.ask(["hold", true])
			until(a, "and is", func(d: Dictionary) -> bool: return d.by == b.name)
			rest(0.8)
		var why := "%s, %s for %.0f s" % [part, how, gone / 1000.0]
		if how == "aside":
			off.ask(["aside", true])
		else:
			net.cut = true
		OS.delay_msec(gone)
		if how == "aside":
			off.ask(["aside", false])
		net.cut = false
		b.ask(["hold", false])
		var back := wait(bea, func(d: Dictionary) -> bool: return d.state == Net.GUEST and d.arrived and d.friends.size() == 1 and ash.see().friends.size() == 1, 40.0)
		ok(back >= 0.0, why + ": both are together again", [ash.see().friends.keys(), bea.see().state])
		rest(0.6)
		var s := a.see()
		var lain := (Time.get_ticks_msec() - t0) / 1000.0
		print("  %s: together again %.1f s after it was back; %.1f s after the fall %s is %s; the other sees '%s'" % [why, back, lain, a.name, "still down, %.1f s left" % s.left if s.down else "up at %s with %.0f" % [s.pos, s.hp], who(b.see(), a.name).fares])
		if s.down:
			ok(s.left + lain < 32.0 and s.left + lain > 26.0, why + ": with the time that is right", s.left + lain)
			until(b, why + ": and can be helped still", func(d: Dictionary) -> bool: return d.offer == "Revive %s (hold)" % a.name or who(d, a.name).hp > 0.0, 4.0)
			var tries := 0
			var told := []
			while tries < 4 and a.see().hp <= 0.0 and a.see().down:
				tries += 1
				wait(b, func(d: Dictionary) -> bool: return d.offer == "Revive %s (hold)" % a.name, 5.0)
				b.ask(["hold", true])
				wait(b, func(d: Dictionary) -> bool: return d.helping != 0, 1.0)
				wait(b, func(d: Dictionary) -> bool: return d.helping == 0, 6.0)
				told.append(b.see().speech)
				b.ask(["hold", false])
				wait(a, func(d: Dictionary) -> bool: return d.hp > 0.0, 1.0)
			ok(a.see().hp > 0.0 and a.see().pos.distance_to(HERE) < 1.0, why + ": and stands", [a.see().hp, a.see().pos])
			print("  %s: pulled up at try %d; the helper read %s" % [why, tries, told])
		else:
			ok(s.hp > 0.0, why + ": or is up and well", s.hp)
		until(b, why + ": the other sees them up", func(d: Dictionary) -> bool: return who(d, a.name).hp > 0.0 and who(d, a.name).fares != "down", 6.0)


func _both(args: Dictionary) -> void:
	for gap: int in [0, 40, 150, 500]:
		for first: Console in [ash, bea]:
			var second := bea if first == ash else ash
			fresh(first, second)
			first.ask(["die"])
			OS.delay_msec(gap)
			second.ask(["die"])
			var why := "%s falls %d ms after %s" % [second.name, gap, first.name]
			for c: Console in [ash, bea]:
				until(c, "%s: %s wakes" % [why, c.name], func(d: Dictionary) -> bool: return not d.down and d.hp > 90.0, 8.0)
			until(ash, why + ": nobody is left lying there", func(d: Dictionary) -> bool: return who(d, "Bea").fares == "" and who(d, "Bea").hp > 0.0, 6.0)


func _ends(args: Dictionary) -> void:
	for it: Array in [[bea, ash, "the host closes the world over a guest who lies there"], [bea, bea, "the guest goes home from the ground"],
			[ash, bea, "the only helper goes home"], [ash, ash, "the host closes the world from the ground"]]:
		var a: Console = it[0]
		var b := bea if a == ash else ash
		fresh(a, b)
		a.ask(["die"])
		until(a, a.name + " lies there", func(d: Dictionary) -> bool: return d.down)
		rest(0.4)
		(it[1] as Console).ask(["leave"])
		for c: Console in [ash, bea]:
			until(c, "%s: %s is well" % [it[2], c.name], func(d: Dictionary) -> bool: return not d.down and d.hp > 0.0 and not d.visiting, 9.0)
			var kept: Dictionary = c.ask(["saved"])
			ok(kept.hp > 0.0 and kept.pos.is_finite(), "%s: and so in the save of %s" % [it[2], c.name], kept)
		if ash.see().state != Net.ALONE:
			ash.ask(["leave"])
		rest(0.3)
		together(ash, bea)


func _boss(args: Dictionary) -> void:
	for a: Console in [bea, ash]:
		var b := ash if a == bea else bea
		ash.ask(["later", 100.0])
		for x: Console in [ash, bea]:
			x.ask(["heal"])
		var all: Dictionary = ash.see().foes
		var there := all.keys().filter(func(n: int) -> bool: return all[n].kind == "cookie")
		if there.is_empty():
			ok(false, "Cookie is there")
			return
		var n: int = there[0]
		a.ask(["stand", all[n].pos + Vector3(0, 0.1, 3), Vector3.FORWARD])
		b.ask(["stand", all[n].pos + Vector3(0, 0.1, 9), Vector3.FORWARD])
		until(ash, "Cookie wakes", func(d: Dictionary) -> bool: return foe(d, n).state != SliceFoe.IDLE, 8.0)
		ash.ask(["blunt", n, 50])
		var had: Dictionary = a.see()
		a.ask(["die"])
		until(a, a.name + " lies in the ring", func(d: Dictionary) -> bool: return d.down and d.whole == 20.0, 5.0)
		rest(0.5)
		ash.ask(["fell_foe", n])
		until(a, a.name + " is paid for him, lying there", func(d: Dictionary) -> bool: return d.flags.has("cookie"), 6.0)
		rest(0.4)
		var s := a.see()
		print("  %s: xp %d more, down %s, %.1f s left, reads '%s'" % [a.name, s.xp - had.xp, s.down, s.left, s.speech])
		b.ask(["stand", s.pos + Vector3(-1.5, 0.1, 0), Vector3.FORWARD])
		until(b, "and can be helped now that it is quiet", func(d: Dictionary) -> bool: return d.offer == "Revive %s (hold)" % a.name, 5.0)
		b.ask(["hold_until_full"])
		until(a, "and stands", func(d: Dictionary) -> bool: return d.hp > 0.0 and d.pos.distance_to(s.pos) < 1.0, 9.0)
		same(a.see().flags.count("cookie"), 1, "once")
		return # there is only one Cookie


func _ring(args: Dictionary) -> void:
	var won := 0
	var tries := 0
	var words := {}
	for round_ in int(args.get("n", "4")):
		var a := bea if round_ % 2 == 0 else ash
		var b := ash if round_ % 2 == 0 else bea
		ash.ask(["later", 100.0])
		for x: Console in [ash, bea]:
			x.ask(["hold", false])
			x.ask(["heal"])
		var all: Dictionary = ash.see().foes
		var n: int = all.keys().filter(func(k: int) -> bool: return all[k].kind == "cookie")[0]
		var far := float(args.get("far", "3"))
		var ring: Vector3 = all[n].pos
		a.ask(["stand", ring + Vector3(0, 0.1, far), Vector3.FORWARD])
		b.ask(["stand", ring + Vector3(-1.6, 0.1, far + 0.6), Vector3.FORWARD])
		until(ash, "Cookie fights", func(d: Dictionary) -> bool: return foe(d, n).state != SliceFoe.IDLE, 8.0)
		ash.ask(["blunt", n, 5])
		a.ask(["die"])
		until(a, "somebody lies in the ring", func(d: Dictionary) -> bool: return d.down, 4.0)
		var end := Time.get_ticks_msec() + 19000
		var up := false
		var at: Vector3 = a.see().pos
		while Time.get_ticks_msec() < end and not up:
			b.ask(["heal"]) # whoever helps is as strong as can be: only the time is looked at
			var s := b.see()
			if s.pos.distance_to(at) > 2.2:
				b.ask(["stand", at + Vector3(-1.5, 0.1, 0.4), Vector3.FORWARD])
			if s.helping == 0:
				b.ask(["hold", false])
				b.ask(["hold", true])
				tries += 1
				OS.delay_msec(120)
				var w: String = b.see().speech
				words[w] = int(words.get(w, 0)) + 1
			OS.delay_msec(60)
			var d := a.see()
			up = d.hp > 0.0 and d.pos.distance_to(at) < 2.0
			if not d.down and not up:
				break
		b.ask(["hold", false])
		won += int(up)
		print("  round %d: %s %s" % [round_, a.name, "is pulled up beside Cookie" if up else "is not"])
		a.ask(["wake"])
		for x: Console in [ash, bea]:
			x.ask(["stand", Vector3(0, 0.1, 40), Vector3.FORWARD])
		wait(ash, func(d: Dictionary) -> bool: return foe(d, n).state == SliceFoe.IDLE and foe(d, n).hp == foe(d, n).max, 25.0)
	print("RING at %s m: %d of %s rounds, %d starts; helpers read %s" % [args.get("far", "3"), won, args.get("n", "4"), tries, words])
