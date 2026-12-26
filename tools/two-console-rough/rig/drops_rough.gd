extends RoughBase
## Coming and going at awkward moments: whole games that lose, leave, kill and put aside each other in the middle of a
## fight, a dig or a line. Started without arguments it checks what was found and cured. Longer ones by name:
##   ... res://tests/rough/drops_rough.tscn -- part=stall,goodbye net=poor

const NETS := {
	"good": {"delay": 2.0, "jitter": 3.0},
	"busy": {"delay": 6.0, "jitter": 15.0, "loss": 0.01, "hold": 120.0, "holds": 0.5},
	"poor": {"delay": 20.0, "jitter": 40.0, "loss": 0.04, "hold": 400.0, "holds": 0.3},
}
const STATES := ["ALONE", "HOST", "JOINING", "GUEST"]

## A console that keeps a diary of what its player sees and reads.
class DropsConsole:
	extends RoughConsole
	var diary: Array = []
	var _last := {}
	var _hitch := 0

	func begin(args: Dictionary) -> void:
		super(args)
		Net.said.connect(func(t: String) -> void: diary.append([now(), "reads", t]))
		Net.heard.connect(func(who: String, t: String) -> void: diary.append([now(), "chat", "%s: %s" % [who, t] if who else t]))

	static func now() -> float:
		return Time.get_unix_time_from_system()

	func _process(dt: float) -> void:
		super(dt)
		if main == null:
			return
		if _hitch > 0:
			OS.delay_msec(_hitch)
			_hitch = 0
		var seen := {
			"net": Net.state, "hp": roundi(main.player.hp), "roster": Net.roster.values().map(func(r: Dictionary) -> String: return r.name),
			"friends": main.coop.friends.values().map(func(f: Friend) -> String: return "%s%s%s" % [f.who, "" if f.visible else " unseen", (" " + str(f.call("fares"))).rstrip(" ") if f.has_method("fares") else ""]),
			"visiting": main.coop.visiting, "arrived": main.coop.arrived, "foes": main.coop.foes.size(),
		}
		for k: String in seen:
			if _last.get(k) != seen[k]:
				diary.append([now(), k, seen[k]])
		_last = seen

	func read_diary(since: float) -> Array:
		return diary.filter(func(e: Array) -> bool: return e[0] >= since)

	func foe_does(n: int, what: int, who: String) -> void:
		var f: SliceFoe = main.coop.foes[n]
		for friend: Friend in main.coop.friends.values():
			if friend.who == who:
				f.target = friend
				f._look = (friend.global_position - f.global_position).normalized()
		f._enter(what)

	## What see() leaves out.
	func more() -> Dictionary:
		var foes := {}
		for n: int in main.coop.foes:
			var f: SliceFoe = main.coop.foes[n]
			foes[n] = {"company": f.company.size(), "valid": is_instance_valid(f.target), "moves": f.is_physics_processing(), "post": f._post.distance_to(f.global_position)}
		return {"foes": foes, "friends": get_tree().root.find_children("*", "Friend", true, false).size() if false else main.get_children().filter(func(c: Node) -> bool: return c is Friend).size(),
			"bolts": main.get_children().filter(func(c: Node) -> bool: return c is EmberBolt).size(), "boss": main.boss.boss_id if is_instance_valid(main.boss) else "", "bar": main.hud._boss.visible if "_boss" in main.hud else null,
			"kept": (Net.get("_kept").size() if Net.get("_kept") != null else 0), "waiting": (Net.get("_waiting").size() if Net.get("_waiting") != null else 0), "peers": Net.multiplayer.get_peers().size() if Net._enet else 0, "lost": Net._lost, "may_dig": main.player.may_dig, "controls": main.player.controls, "company": main.world.wilds.also.size()}

	## This console's picture stands still for a moment, right after it has answered.
	func hitch(ms: int) -> void:
		_hitch = ms

	func give_xp(n: int) -> void:
		main.player.progress.gain(n)

	## Main asks the game to go on in a frozen process: nothing at all runs for so long.
	func freeze(ms: int) -> void:
		OS.delay_msec(ms)

	func press(a: String) -> void:
		main._on_action(a, true)

	func rows() -> Array:
		var out := []
		for c in main.hud._list.get_children():
			if c is TogetherPage:
				for b in (c as TogetherPage)._rows():
					out.append(b.text)
		return out

	func texts() -> Array:
		var out := []
		for c in main.hud._list.find_children("*", "Label", true, false):
			out.append((c as Label).text)
		return out

	func push(row: String) -> bool:
		for c in main.hud._list.get_children():
			if c is TogetherPage:
				for b in (c as TogetherPage)._rows():
					if b.text.begins_with(row):
						b.pressed.emit()
						return true
		return false


var _began := 0.0


func _ready() -> void:
	rough_scene = "res://tests/rough/drops_rough.tscn"
	for a in OS.get_cmdline_user_args():
		if a == "console":
			var args := {}
			for b in OS.get_cmdline_user_args():
				args[b.get_slice("=", 0)] = b.get_slice("=", 1)
			var c := DropsConsole.new()
			add_child(c)
			c.begin(args)
			return
	super()


func _rough(args: Dictionary) -> void:
	var on: String = args.get("net", "good")
	_net(on)
	print("network: ", on)
	for part: String in str(args.get("part", "check")).split(","):
		var t := Time.get_ticks_msec()
		var failed := _failed
		call("part_" + part, args)
		print("%s %s on %s (%.1f s)" % ["FAIL" if _failed > failed else "ok  ", part, on, (Time.get_ticks_msec() - t) / 1000.0])


func _net(on: String) -> void:
	net.calm()
	for k: String in NETS[on]:
		net.set(k, NETS[on][k])


func mark() -> void:
	_began = Time.get_unix_time_from_system()


## What each player saw and read since mark().
func tell(cs: Array, skip: Array = ["visiting", "arrived", "roster"]) -> void:
	for c: Console in cs:
		var d: Array = c.ask(["read_diary", _began])
		var out := []
		for e: Array in d:
			if not e[1] in skip:
				out.append("%.1f %s %s" % [e[0] - _began, e[1], STATES[e[2]] if e[1] == "net" else e[2]])
		print("    %s: %s" % [c.name, " | ".join(out)])


func since() -> float:
	return Time.get_unix_time_from_system() - _began


func rest(s: float) -> void:
	OS.delay_msec(int(s * 1000.0))


## Like until(), but only looks: how long it took, or -1.
func wait_for(c: Console, holds: Callable, patience: float) -> float:
	var t := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t < patience * 1000.0:
		var s := c.see()
		if s and holds.call(s):
			return (Time.get_ticks_msec() - t) / 1000.0
		OS.delay_msec(15)
	return -1.0


func boss_of(d: Dictionary) -> int:
	for n: int in d.foes:
		if d.foes[n].kind == "cookie":
			return n
	return -1


## Everybody in one world, once, under their own names, with the same rock and the same foes.
func whole(host: Console, guests: Array, why: String, patience := 15.0) -> bool:
	var names := [host.name]
	for g: Console in guests:
		names.append(g.name)
	names.sort()
	var good := true
	# whoever was cut off may still believe in the old connection when the host has already given them up: both sides count
	wait_for(host, func(d: Dictionary) -> bool:
		return d.friends.size() == guests.size() and guests.all(func(g: Console) -> bool:
			var s := g.see()
			return s.state == Net.GUEST and s.arrived and s.friends.size() == guests.size()), patience)
	for g: Console in guests:
		var t := wait_for(g, func(d: Dictionary) -> bool: return d.state == Net.GUEST and d.arrived and d.friends.size() == guests.size(), 1.0)
		if t < 0.0:
			good = false
			var s := g.see()
			ok(false, "%s: %s is back in the world" % [why, g.name], [STATES[s.state], s.roster, s.friends.keys(), s.said.slice(-3)])
	if not good:
		return false
	rest(0.4)
	var h := host.see()
	var r: Array = h.roster.duplicate()
	r.sort()
	same(r, names, why + ": the host has everybody once")
	same(h.friends.size(), guests.size(), why + ": and as many figures")
	same(host.ask(["more"]).friends, guests.size(), why + ": and no more in the scene")
	for g: Console in guests:
		var s := g.see()
		var q: Array = s.roster.duplicate()
		q.sort()
		same(q, names, "%s: %s has everybody once" % [why, g.name])
		same(s.rock, host.see().rock, "%s: %s has the same rock" % [why, g.name])
		var a: Array = s.foes.keys()
		var b: Array = host.see().foes.keys()
		a.sort()
		b.sort()
		same(a, b, "%s: %s has the same foes" % [why, g.name])
		same(s.group, s.foes.size(), "%s: %s has no foes besides" % [why, g.name])
		var seen := wait_for(g, func(d: Dictionary) -> bool: return d.friends.values().all(func(f: Dictionary) -> bool: return f.shown), 3.0)
		ok(seen >= 0.0, "%s: %s sees everybody" % [why, g.name], s.friends)
		if seen > 0.05:
			print("  %s: %s sees everybody only %.1f s after that" % [why, g.name, seen])
	return true


## The host alone in their own world, nothing of a guest left.
func host_alone(host: Console, why: String) -> void:
	var h := host.see()
	var m: Dictionary = host.ask(["more"])
	same([h.roster, h.friends.size(), m.friends, m.company], [[host.name], 0, 0, 0], why + ": nothing of the guest is left")
	ok(m.foes.values().all(func(f: Dictionary) -> bool: return f.valid and f.company == 1), why + ": the foes know who is here", m.foes)
	ok(h.foes.values().all(func(f: Dictionary) -> bool: return f.target == "me"), why + ": and go for nobody else", h.foes)
	var b := boss_of(h)
	if b >= 0:
		same(h.foes[b].max, float(CombatRules.boss_hp(GameData.bosses.cookie, 1)), why + ": a boss for one")


## At home, where and as they were.
func home_right(g: Console, before: Dictionary, why: String, patience := 5.0) -> void:
	var t := wait_for(g, func(d: Dictionary) -> bool: return d.state == Net.ALONE and not d.visiting, patience)
	var s := g.see()
	ok(t >= 0.0, why + ": home", [STATES[s.state], s.said.slice(-2)])
	if t < 0.0:
		return
	s = g.see()
	var m: Dictionary = g.ask(["more"])
	same(s.rock, before.rock, why + ": their own hill")
	ok(s.pos.distance_to(before.pos) < 1.0, why + ": their own place", [s.pos, before.pos])
	ok(s.xp >= before.xp, why + ": their experience", [s.xp, before.xp])
	same(s.friends.size() + m.friends, 0, why + ": no ghosts")
	ok(s.foes.values().all(func(f: Dictionary) -> bool: return not f.puppet and f.target == "me"), why + ": foes of their own", s.foes)
	ok(s.hp > 0.0, why + ": awake", s.hp)
	same(s.party[0], false, why + ": no party list")
	ok(m.may_dig, why + ": their rock can be dug again")


# ------------------------------------------------------------------ c. the network stands still

func part_stall(args: Dictionary) -> void:
	var c := start(["Ash", "Bea"])
	var ash := c[0]
	var bea := c[1]
	together(ash, bea)
	whole(ash, [bea], "at first")
	for s: String in str(args.get("s", "1;2;4;6;8;10;12")).split(";"):
		var secs := float(s)
		rest(1.0)
		mark()
		net.cut = true
		rest(secs)
		net.cut = false
		var seat: int = bea.see().seat
		whole(ash, [bea], "after %s s" % s, 30.0)
		print("  stood still for %s s; whole again at %.1f s" % [s, since()])
		tell([ash, bea])


# ------------------------------------------------------------------ blows that wait for the network

func part_blows(args: Dictionary) -> void:
	var c := start(["Ash", "Bea"])
	var ash := c[0]
	var bea := c[1]
	together(ash, bea)
	var secs := float(args.get("s", "3.5"))
	var h := ash.see()
	var boss: int = boss_of(h)
	var goblins: Array = h.foes.keys().filter(func(n: int) -> bool: return h.foes[n].kind == "goblin")
	for i in int(args.get("n", "4")):
		bea.ask(["heal"])
		var at: Vector3 = ash.see().foes[boss].pos if i % 2 == 0 else ash.see().foes[goblins[0]].pos
		bea.ask(["stand", at + Vector3(0, 0.1, 2.6 if i % 2 == 0 else 1.8), Vector3.FORWARD])
		until(ash, "a foe strikes at the guest", func(d: Dictionary) -> bool: return d.foes.values().any(func(f: Dictionary) -> bool: return f.target == "Bea" and f.state != SliceFoe.IDLE))
		until(bea, "and hits", func(d: Dictionary) -> bool: return d.hp < 100.0)
		bea.ask(["heal"])
		rest(0.3)
		mark()
		net.cut = true
		rest(0.3)
		# the guest runs away at once, as anybody would
		bea.ask(["stand", Vector3(-1.5, 0.1, 20), Vector3.FORWARD])
		rest(secs - 0.3)
		var was: float = bea.see().hp
		net.cut = false
		rest(1.5)
		var now: float = bea.see().hp
		print("  %s: ran home %.1f s before the network was back; health %d, then %d; %s" % ["Cookie" if i % 2 == 0 else "goblins", secs - 0.3, was, now, bea.see().pos])
		tell([bea], ["visiting", "arrived", "roster", "friends", "foes"])
		whole(ash, [bea], "afterwards", 30.0)


# ------------------------------------------------------------------ the host's goodbye

func part_goodbye(args: Dictionary) -> void:
	var c := start(["Ash", "Bea"])
	var ash := c[0]
	var bea := c[1]
	var n := int(args.get("n", "12"))
	var missed := 0
	for i in n:
		together(ash, bea)
		var said: int = bea.see().said.size()
		mark()
		ash.ask(["leave"])
		var t := wait_for(bea, func(d: Dictionary) -> bool: return d.state == Net.ALONE, 2.0)
		if t < 0.0:
			missed += 1
			var s := bea.see()
			print("  closing %d: the guest does not know: %s, %s, party %s, reads %s" % [i, STATES[s.state], "still visiting" if s.visiting else "home", s.party, s.said.slice(said)])
			if args.has("tell"):
				tell([ash, bea])
			wait_for(bea, func(d: Dictionary) -> bool: return d.state == Net.JOINING, 12.0)
			tell([bea])
			bea.ask(["leave"])
		wait_for(bea, func(d: Dictionary) -> bool: return d.state == Net.ALONE, 5.0)
	print("  GOODBYE: %d of %d closings did not reach the guest" % [missed, n])
	same(missed, 0, "whoever closes the world is understood")


# ------------------------------------------------------------------ a. the guest goes, in the middle of something

## Puts the guest in the middle of it. {boss, goblin}
func _busy_with(what: String, ash: Console, bea: Console) -> void:
	var h := ash.see()
	var boss := boss_of(h)
	var goblin := 0
	for n: int in h.foes:
		if h.foes[n].kind == "goblin" and goblin == 0:
			goblin = n
	bea.ask(["heal"])
	match what:
		"goblin":
			bea.ask(["stand", h.foes[goblin].pos + Vector3(0, 0.1, 6), Vector3.FORWARD])
			until(ash, "a goblin is after the guest", func(d: Dictionary) -> bool: return d.foes.values().any(func(f: Dictionary) -> bool: return f.kind == "goblin" and f.target == "Bea" and f.state in [SliceFoe.CHASE, SliceFoe.TELL]))
		"cookie":
			bea.ask(["stand", h.foes[boss].pos + Vector3(0, 0.1, 2.6), Vector3.FORWARD])
			until(ash, "Cookie lifts his beak at the guest", func(d: Dictionary) -> bool: return foe(d, boss).state == SliceFoe.TELL and foe(d, boss).target == "Bea")
		"ember":
			bea.ask(["stand", h.foes[boss].pos + Vector3(0, 0.1, 13), Vector3.FORWARD])
			rest(0.3)
			bea.ask(["throw_ember"])
			rest(0.1)
		"dig":
			var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
			bea.ask(["swap"])
			bea.ask(["stand", hill + Vector3(12.5, 0.2, 1), Vector3.LEFT])
			rest(0.3)
			bea.ask(["dig", 4, 2.0])
		"write":
			bea.ask(["write", "I am about to"])


func part_guest_goes(args: Dictionary) -> void:
	var c := start(["Ash", "Bea"])
	var ash := c[0]
	var bea := c[1]
	bea.ask(["swap"])
	bea.ask(["dig", 3, 4.0])
	bea.ask(["swap"])
	bea.ask(["stand", Vector3(3, 0.1, 15), Vector3.FORWARD])
	rest(0.3)
	var before := bea.see()
	together(ash, bea)
	for how: String in str(args.get("how", "leave;cut;kill")).split(";"):
		for what: String in str(args.get("what", "goblin;cookie;ember;dig;write")).split(";"):
			var why := "%s during %s" % [how, what]
			_busy_with(what, ash, bea)
			mark()
			match how:
				"leave":
					bea.ask(["leave"])
				"cut":
					net.cut = true
				"kill":
					OS.kill(bea.pid)
			var t := wait_for(ash, func(d: Dictionary) -> bool: return d.friends.is_empty(), 20.0)
			ok(t >= 0.0, why + ": the host sees them go")
			rest(0.2)
			host_alone(ash, why)
			var hurt: float = ash.see().hp
			ok(hurt == 100.0, why + ": the host is unhurt", hurt)
			if what == "dig":
				bea.ask(["swap"]) if how != "kill" else null
			match how:
				"leave":
					home_right(bea, before, why)
					together(ash, bea) # unasked it is not: they left of their own will
				"cut":
					net.cut = false
				"kill":
					bea.line.stream_peer.disconnect_from_host()
					_all.erase(bea)
					bea = start_again("Bea")
					ash.ask(["forget_seats"]) # each start is another console to the host, and three in 40 s would fill the world
					together(ash, bea)
			whole(ash, [bea], why, 25.0)
			print("  %s: gone from the host's sight after %.1f s, whole again at %.1f s" % [why, t, since()])
			if args.has("tell"):
				tell([ash, bea])


## The same console once more, with its saves.
func start_again(name_: String) -> Console:
	var folder := "user://rough_%d_%s" % [OS.get_process_id(), name_]
	var c := Console.new()
	c.name = name_
	c.folder = folder
	var args := ["--headless", "--path", ProjectSettings.globalize_path("res://"), rough_scene, "--",
		"console", "name=" + name_, "folder=" + folder, "port=%d" % _port, "find=%d" % (_port + 1), "line=%d" % _server.get_local_port()]
	c.pid = OS.create_process(OS.get_executable_path(), args, false)
	var end := Time.get_ticks_msec() + 60000
	while not _server.is_connection_available() and Time.get_ticks_msec() < end:
		OS.delay_msec(10)
	c.line = PacketPeerStream.new()
	c.line.input_buffer_max_size = 1 << 22
	c.line.output_buffer_max_size = 1 << 22
	c.line.stream_peer = _server.take_connection()
	_all.append(c)
	return c


# ------------------------------------------------------------------ b. the host goes

func part_host_goes(args: Dictionary) -> void:
	var c := start(["Ash", "Bea"])
	var ash := c[0]
	var bea := c[1]
	bea.ask(["swap"])
	bea.ask(["dig", 3, 4.0])
	bea.ask(["swap"])
	bea.ask(["stand", Vector3(3, 0.1, 15), Vector3.FORWARD])
	rest(0.3)
	var before := bea.see()
	together(ash, bea)
	for how: String in str(args.get("how", "leave;cut;aside;kill")).split(";"):
		for what: String in str(args.get("what", "goblin;cookie;ember;dig;write")).split(";"):
			var why := "host's %s during %s" % [how, what]
			_busy_with(what, ash, bea)
			mark()
			match how:
				"leave":
					ash.ask(["leave"])
				"cut":
					net.cut = true
				"aside":
					ash.ask(["aside", true])
				"kill":
					OS.kill(ash.pid)
			if what == "dig":
				bea.ask(["swap"])
			if how == "leave":
				home_right(bea, before, why, 8.0)
				together(ash, bea)
			else:
				var t := wait_for(bea, func(d: Dictionary) -> bool: return d.state == Net.JOINING, 25.0)
				ok(t >= 0.0, why + ": the guest notices", bea.see().state)
				print("  %s: the guest notices after %.1f s" % [why, t])
				var s := bea.see()
				ok(s.friends.is_empty() and s.visiting, why + ": and waits, alone in the picture", s.friends)
				ok(s.party[2] == "Reconnecting…", why + ": and reads so", s.party)
				rest(float(args.get("away", "2")))
				match how:
					"cut":
						net.cut = false
					"aside":
						ash.ask(["aside", false])
					"kill":
						ash.line.stream_peer.disconnect_from_host()
						_all.erase(ash)
						ash = start_again("Ash")
						ash.ask(["open"])
						let_in(ash, "Bea")
			whole(ash, [bea], why, 25.0)
			print("  %s: whole again at %.1f s" % [why, since()])
			if args.has("tell"):
				tell([ash, bea])


# ------------------------------------------------------------------ e. the router restarts

func part_router(args: Dictionary) -> void:
	var names := ["Ash", "Bea", "Cole", "Dun"].slice(0, int(args.get("of", "2")))
	var c := start(names)
	var ash := c[0]
	for g in c.slice(1):
		together(ash, g)
	whole(ash, c.slice(1), "at first")
	for s: String in str(args.get("s", "15")).split(";"):
		mark()
		net.cut = true
		rest(float(s))
		net.cut = false
		var back := since()
		if float(s) < 60.0:
			var asked := wait_for(ash, func(d: Dictionary) -> bool: return not d.asking.is_empty() or d.roster.size() == names.size(), 30.0)
			var h := ash.see()
			print("  router off for %s s: %.1f s after it is back the host has %s and is asked about %s" % [s, asked, h.roster, h.asking])
			whole(ash, c.slice(1), "after %s s without the router" % s, 20.0)
		else:
			rest(3.0)
		print("  told of it from %.1f to %.1f s:" % [back, since()])
		tell(c)


# ------------------------------------------------------------------ g. put aside and brought back

func part_aside(args: Dictionary) -> void:
	var c := start(["Ash", "Bea"])
	var ash := c[0]
	var bea := c[1]
	together(ash, bea)
	var hill: int = bea.ask(["saved"]).rock
	var rounds: Array = [
		["the host three times quickly", [[ash, true], 0.3, [ash, false], 0.3, [ash, true], 0.3, [ash, false], 0.3, [ash, true], 0.3, [ash, false]]],
		["the guest three times quickly", [[bea, true], 0.3, [bea, false], 0.3, [bea, true], 0.3, [bea, false], 0.3, [bea, true], 0.3, [bea, false]]],
		["both, the host first back", [[ash, true], 0.1, [bea, true], 1.0, [ash, false], 0.5, [bea, false]]],
		["both, the guest first back", [[bea, true], 0.1, [ash, true], 1.0, [bea, false], 2.0, [ash, false]]],
		["both at the very same time", [[ash, true], 0.0, [bea, true], 0.5, [ash, false], 0.0, [bea, false]]],
		["the host while the guest comes back", [[bea, true], 1.0, [bea, false], 0.05, [ash, true], 1.0, [ash, false]]],
		["the guest while the host's world opens again", [[ash, true], 1.0, [ash, false], 0.05, [bea, true], 1.0, [bea, false]]],
	]
	for r: Array in rounds:
		mark()
		for step: Variant in r[1]:
			if step is float:
				rest(step)
			else:
				step[0].ask(["aside", step[1]])
		var good := whole(ash, [bea], r[0], 25.0)
		same(bea.ask(["saved"]).rock, hill, r[0] + ": the guest's own hill is safe")
		print("  %s: whole again at %.1f s" % [r[0], since()])
		if args.has("tell") or not good:
			tell([ash, bea])


# ------------------------------------------------------------------ d. at the door

func part_door(args: Dictionary) -> void:
	var c := start(["Ash", "Bea", "Cole"])
	var ash := c[0]
	var bea := c[1]
	var cole := c[2]
	var at := "127.0.0.1:%d" % door
	ash.ask(["open"])
	# goes away again, and the host answers then
	bea.ask(["join", at])
	until(ash, "a knock", func(d: Dictionary) -> bool: return d.asking == ["Bea"])
	mark()
	net.cut = true # the word that they go is lost with everything else
	bea.ask(["leave"])
	rest(0.5)
	same(ash.see().asking, ["Bea"], "the host still thinks that somebody waits")
	ash.ask(["press", "pause"])
	print("  the page: ", ash.ask(["rows"]))
	ok(ash.ask(["push", "Let Bea in"]), "and lets them in")
	rest(0.3)
	net.cut = false
	var s := ash.see()
	print("  let in somebody who is not there: roster %s, paused %s, screen '%s'" % [s.roster, s.paused, s.screen])
	var t := wait_for(ash, func(d: Dictionary) -> bool: return d.roster == ["Ash"] and d.friends.is_empty(), 15.0)
	ok(t >= 0.0, "the ghost goes", ash.see().roster)
	print("  the ghost was there for %.1f s" % t)
	tell([ash, bea])
	host_alone(ash, "after the ghost")
	home_ok(bea, "who gave up")
	# back at once, in the seat that was theirs for a moment
	bea.ask(["join", at])
	rest(0.7)
	s = ash.see()
	print("  knocks again: roster %s, asking %s" % [s.roster, s.asking])
	if s.asking.size():
		ash.ask(["allow", true])
	whole(ash, [bea], "in the end")
	bea.ask(["leave"])
	until(ash, "gone", func(d: Dictionary) -> bool: return d.roster == ["Ash"])
	# two at once
	bea.ask(["join", at])
	cole.ask(["join", at])
	until(ash, "two at the door", func(d: Dictionary) -> bool: return d.asking.size() == 2)
	ash.ask(["press", "pause"])
	print("  the page: ", ash.ask(["rows"]))
	ok(ash.ask(["push", "Let Cole in"]), "the second first")
	rest(0.3)
	same(ash.see().asking, ["Bea"], "one is left")
	print("  the page: ", ash.ask(["rows"]), " screen ", ash.see().screen)
	ok(ash.ask(["push", "Let Bea in"]), "then the first")
	rest(0.3)
	same(ash.see().screen, "", "and it is back to the game")
	whole(ash, [bea, cole], "two at once")
	for g: Console in [bea, cole]:
		g.ask(["leave"])
	until(ash, "gone", func(d: Dictionary) -> bool: return d.roster == ["Ash"])
	# while the host is down
	bea.ask(["join", at])
	until(ash, "a knock", func(d: Dictionary) -> bool: return d.asking == ["Bea"])
	ash.ask(["die"])
	ash.ask(["press", "pause"])
	ok(ash.ask(["push", "Let Bea in"]), "answered while down")
	until(bea, "in, and the host lies there", func(d: Dictionary) -> bool: return d.arrived and who(d, "Ash").get("fares", "") == "down")
	until(ash, "the host wakes", func(d: Dictionary) -> bool: return d.hp > 0.0)
	whole(ash, [bea], "after the host was down")
	bea.ask(["leave"])
	until(ash, "gone", func(d: Dictionary) -> bool: return d.roster == ["Ash"])
	# while the host speaks with Tanic
	ash.ask(["talk"])
	bea.ask(["join", at])
	until(ash, "a knock", func(d: Dictionary) -> bool: return d.asking == ["Bea"])
	ash.ask(["press", "pause"])
	ok(ash.ask(["push", "Let Bea in"]), "answered while talking")
	whole(ash, [bea], "while the host was talking")
	ok(ash.see().speech.length() > 0, "and the talk goes on", ash.see().speech)


func home_ok(g: Console, why: String) -> void:
	var s := g.see()
	ok(s.state == Net.ALONE and not s.visiting and s.friends.is_empty() and s.foes.values().all(func(f: Dictionary) -> bool: return not f.puppet), why + ": in their own world", [STATES[s.state], s.visiting])


## Nobody answers for a minute; somebody waits while the host closes, goes aside, or is cut off.
func part_unanswered(_args: Dictionary) -> void:
	var c := start(["Ash", "Bea"])
	var ash := c[0]
	var bea := c[1]
	ash.ask(["open"])
	bea.ask(["join", "127.0.0.1:%d" % door])
	until(ash, "a knock", func(d: Dictionary) -> bool: return d.asking == ["Bea"])
	mark()
	var t := wait_for(bea, func(d: Dictionary) -> bool: return d.state == Net.ALONE, 75.0)
	print("  nobody answers: over after %.1f s, reads %s" % [t, bea.see().said])
	same(ash.see().asking, [], "and nobody is at the door any more")
	home_ok(bea, "not let in")


# ------------------------------------------------------------------ f. joining at awkward moments

func part_join(_args: Dictionary) -> void:
	var c := start(["Ash", "Bea"])
	var ash := c[0]
	var bea := c[1]
	ash.ask(["open"])
	var boss: int = boss_of(ash.see())
	var ring: Vector3 = ash.see().foes[boss].pos
	# in the middle of the fight with Cookie
	ash.ask(["stand", ring + Vector3(0, 0.1, 2.4), Vector3.FORWARD])
	until(ash, "Cookie fights", func(d: Dictionary) -> bool: return foe(d, boss).state != SliceFoe.IDLE)
	for i in 6:
		ash.ask(["heal"])
		ash.ask(["strike"])
		rest(0.45)
	var h := ash.see()
	var part: float = h.foes[boss].hp / h.foes[boss].max
	together(ash, bea)
	h = ash.see()
	print("  Cookie had %.2f of his health for one, and has %.2f of it for two (%d of %d)" % [part, h.foes[boss].hp / h.foes[boss].max, h.foes[boss].hp, h.foes[boss].max])
	ok(absf(h.foes[boss].hp / h.foes[boss].max - part) < 0.15, "what he had lost he has still lost", [part, h.foes[boss]])
	same(h.foes[boss].max, float(CombatRules.boss_hp(GameData.bosses.cookie, 2)), "a boss for two")
	whole(ash, [bea], "joined in the fight")
	# the host goes down while the guest fights on
	bea.ask(["heal"])
	bea.ask(["stand", ring + Vector3(1.0, 0.1, 2.4), Vector3.FORWARD])
	rest(0.5)
	ash.ask(["die"])
	until(ash, "Cookie turns to the guest", func(d: Dictionary) -> bool: return foe(d, boss).target == "Bea" and foe(d, boss).state != SliceFoe.IDLE)
	until(bea, "who sees the host down", func(d: Dictionary) -> bool: return who(d, "Ash").get("fares", "") == "down")
	until(bea, "and is struck", func(d: Dictionary) -> bool: return d.hp < 100.0)
	# both down at once
	bea.ask(["die"])
	h = ash.see()
	print("  both down: ", h.hp, " ", bea.see().hp)
	until(ash, "the host wakes", func(d: Dictionary) -> bool: return d.hp > 0.0)
	until(bea, "and the guest", func(d: Dictionary) -> bool: return d.hp > 0.0)
	until(ash, "each sees the other up", func(d: Dictionary) -> bool: return who(d, "Bea").get("fares", "") == "")
	until(bea, "each sees the other up", func(d: Dictionary) -> bool: return who(d, "Ash").get("fares", "") == "")
	until(ash, "Cookie goes back and settles", func(d: Dictionary) -> bool: return foe(d, boss).state == SliceFoe.IDLE and foe(d, boss).hp == foe(d, boss).max, 25.0)
	whole(ash, [bea], "after both were down")
	bea.ask(["leave"])
	until(ash, "gone", func(d: Dictionary) -> bool: return d.roster == ["Ash"])
	host_alone(ash, "after all that")


# ------------------------------------------------------------------ c. a hiccup, three guests at once, each with a network of their own

func part_hiccup(args: Dictionary) -> void:
	var c := start(["Ash", "Bea", "Cole", "Dun"])
	var ash := c[0]
	var nets: Array[RoughNet] = [net]
	for i in 2:
		var more := RoughNet.new()
		more.start(_port + 4 + i, _port, 5 + i)
		for k: String in NETS[args.get("net", "good")]:
			more.set(k, NETS[args.get("net", "good")][k])
		nets.append(more)
	ash.ask(["open"])
	for i in 3:
		c[i + 1].ask(["join", "127.0.0.1:%d" % (_port + 3 + i)])
		let_in(ash, c[i + 1].name)
		until(c[i + 1], "in", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST, 30.0)
	rest(3.0)
	var dropped := 0
	for s: String in str(args.get("s", "3;4;5;6;8")).split(";"):
		var secs := float(s)
		mark()
		for i in 3: # not all at the same moment of their connections
			nets[i].cut = true
			rest(0.17)
		rest(secs - 0.51)
		for i in 3:
			nets[i].cut = false
			if not args.has("quiet"): # a line that is answered also tells the engine that all is well again
				c[i + 1].ask(["write", "line %s" % s])
			rest(0.17)
		rest(1.0)
		var t := Time.get_ticks_msec()
		var all := wait_for(ash, func(d: Dictionary) -> bool: return d.roster.size() == 4 and d.friends.values().all(func(f: Dictionary) -> bool: return f.shown and f.get("fares", "") == ""), 20.0)
		rest(maxf(0.0, secs + 3.0 - (Time.get_ticks_msec() - t) / 1000.0)) # what was dropped late has shown by now
		wait_for(ash, func(d: Dictionary) -> bool: return d.roster.size() == 4 and d.friends.values().all(func(f: Dictionary) -> bool: return f.shown and f.get("fares", "") == ""), 20.0)
		rest(0.5)
		var diary: Array = ash.ask(["read_diary", _began])
		for i in 3:
			var g := c[i + 1]
			var off := 0.17 * i # when their own stall began
			var out := []
			for e: Array in diary:
				if e[1] == "chat" and str(e[2]).begins_with(g.name):
					out.append("%.1f %s" % [e[0] - _began - off, str(e[2]).trim_prefix(g.name).strip_edges()])
					dropped += int(str(e[2]).ends_with("left the world."))
			var mine := []
			for e: Array in g.ask(["read_diary", _began]):
				if e[1] == "net":
					mine.append("%.1f %s" % [e[0] - _began - off, STATES[e[2]]])
			print("  HICCUP %4.1f s, %-4s: host reads [%s] guest is [%s]" % [secs, g.name, " | ".join(out), " | ".join(mine)])
	print("  HICCUPS: %d dropped" % dropped)
	for m in nets.slice(1):
		m.stop()


# ------------------------------------------------------------------ e. the network itself is gone: every send fails

## Needs a network of its own: unshare -n tests/rough/own_net.sh godot ... -- part=unplugged s=15;45
func part_unplugged(args: Dictionary) -> void:
	var names: Array = ["Ash", "Bea", "Cole", "Dun"].slice(0, int(args.get("of", "2")))
	var c := start(names)
	var ash := c[0]
	for g in c.slice(1):
		together(ash, g)
	whole(ash, c.slice(1), "at first")
	for s: String in str(args.get("s", "15")).split(";"):
		mark()
		same(OS.execute("iptables", ["-I", "OUTPUT", "-p", "udp", "-j", "DROP"]), 0, "the network goes")
		rest(float(s))
		same(OS.execute("iptables", ["-D", "OUTPUT", "-p", "udp", "-j", "DROP"]), 0, "and comes back")
		var asked := wait_for(ash, func(d: Dictionary) -> bool: return not d.asking.is_empty() or d.roster.size() == names.size(), 14.0)
		var h := ash.see()
		print("  no network for %s s: %.1f s after it is back the host has %s and is asked about %s" % [s, asked, h.roster, h.asking])
		if h.asking.is_empty() and float(s) < 60.0:
			whole(ash, c.slice(1), "after %s s without a network" % s, 12.0)
		tell(c)
		while not ash.see().asking.is_empty():
			ash.ask(["allow", true])
			rest(1.0)


## The guest's picture hitches for a moment just as the host closes the world.
func part_goodbye_hitch(args: Dictionary) -> void:
	var c := start(["Ash", "Bea"])
	var missed := 0
	var n := int(args.get("n", "6"))
	for i in n:
		together(c[0], c[1])
		var ms := int(args.get("ms", "150"))
		c[1].ask(["hitch", ms])
		c[0].ask(["leave"])
		var t := wait_for(c[1], func(d: Dictionary) -> bool: return d.state == Net.ALONE, 1.5)
		var s := c[1].see()
		if t < 0.0:
			missed += 1
			c[1].ask(["leave"])
		if i == 0:
			print("  the guest is %s and reads %s" % [STATES[s.state], s.said.slice(-1)])
	print("  GOODBYE with a hitch of %s ms: %d of %d did not reach the guest" % [args.get("ms", "150"), missed, n])
	same(missed, 0, "whoever closes the world is understood, though the other's picture hitches")
