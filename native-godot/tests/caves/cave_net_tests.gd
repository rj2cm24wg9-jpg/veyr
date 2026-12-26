extends "res://tests/net/net_tests.gd"
## Two whole games on this machine, over real sockets, in the ground and the caves: the same holes, the same walls, and
## each keeps what they earned and the ground they left at home.

const SCENE := "res://tests/caves/cave_net_tests.tscn"
const PIT := Vector3(-152, 0, 20) ## open grass, far from any foe


class CaveConsole:
	extends TestConsole

	func land() -> Dictionary:
		var f: LandField = main.world.site.land.of_land()
		return {"arrived": main.coop.arrived, "visiting": main.coop.visiting, "state": Net.state, "sum": f.sum, "edits": f.edits.size(), "walls": f.walls.size(),
			"ready": main.world.site.land.ready_at(main.player.global_position) and main.world.wilds.is_settled, "quartz": main.player.bag.count_of("mat_dusk_quartz"), "pos": main.player.global_position}

	func grip(id: String) -> void:
		var bag := main.player.bag
		if bag.count_of(id) == 0:
			bag.add(id, 1, true)
		for i in bag.stacks.size():
			if bag.stacks[i].def == id:
				bag.equip(i)
				return

	func go(at: Vector3) -> void:
		at.y = main.world.site.land.land.height(at.x, at.z) + 0.1
		stand(at, Vector3.FORWARD)

	## Swings straight down beside where they stand.
	func delve(times: int, aside: float) -> void:
		for i in times:
			main.player.mine(main.player.global_position + Vector3(aside, -0.3 * i, 0), Vector3.UP)

	func at_wall() -> void:
		var m: Transform3D = main.world.site.land.of_land().rock().net.live.filter(func(l: CaveNet.Live) -> bool: return l.id == "cave_mosshollow")[0].mouth.frame()
		go(m * Vector3(0, 0, -2.4))

	func press_x() -> void:
		var there := main._near()
		if there.has("act"):
			there.act.call()

	func look_down(stones: int) -> void:
		var bag: Inventory = main.player.bag
		bag.take("mat_stone", bag.count_of("mat_stone"))
		bag.add("mat_stone", stones, true)
		main.player.set_first_person(true)
		main.player.face(Vector3(1, 0, 0))
		main.player.look(0, 9.0) # as far up as it goes, and down from there
		main.player.look(0, -2.5 / Settings.part("look_speed"))

	func lay_one() -> Array:
		main.player.controls = true
		var field: LandField = main.world.site.land.of_land()
		for i in 24: # somewhere in the hole where there is room for one
			var hit := main.player.rock_ahead()
			if hit and field.room_for(hit.position + hit.normal * 0.35).size() > 9:
				break
			main.player.look(0, 0.06 / Settings.part("look_speed"))
		var laid: bool = main.systems["earthworks"].lay()
		main.player.controls = false
		return [laid, stones_left(), main.hud._line.text]

	func stones_left() -> int:
		return main.player.bag.count_of("mat_stone")

	## As a console would that asks for what is not allowed: a stone far away.
	func cheat() -> void:
		main.player.bag.add("mat_stone", 1, true)
		main.player.bag.take("mat_stone", 1)
		main.systems["earthworks"]._sent += 1
		Net.send(&"lay", [Vector3(0, -8, 60), PackedInt32Array([0, -16, 120])])

	## The creature that lives in the open caves, and where one stands to be seen by it; "" if none does.
	func den() -> Array:
		for l in main.world.site.land.of_land().rock().net.live:
			for s in l.spawns:
				if s.kind == "cave_spider":
					return [s.key, s.at + Vector3(0, 0.2, 0) + ((l.room_at(s.at).at - s.at) * Vector3(1, 0, 1)).limit_length(3.0)]
		return ["", Vector3.ZERO]

	func beast(key: String) -> Dictionary:
		var f := Foes.by_key(key)
		return {} if f == null else {"pos": f.global_position, "alive": f.alive, "state": f.state, "puppet": f.puppet, "hp": f.hp, "many": Foes.all.filter(func(o: Foe) -> bool: return o.key == key).size(), "kills": int(main.player.progress.kills.get(f.kind, 0))}

	func end(key: String) -> void:
		Foes.by_key(key).die()

	## As if a swing had been lost on the way.
	func lose() -> void:
		main.world.site.dig_for_friend(main.player.global_position + Vector3(-2, 0, 0), 0.95, 1)


func _ready() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	if args.has("console"):
		var c := CaveConsole.new()
		add_child(c)
		c.begin(args)
		return
	super()


func scene() -> String:
	return SCENE


func _plain() -> void:
	pass


func land(c: Console) -> Dictionary:
	return c.ask(["land"])


func settle(c: Console, what: String, holds: Callable, patience := PATIENCE) -> Dictionary:
	var end := Time.get_ticks_msec() + int(patience * 1000.0)
	var d := land(c)
	while not holds.call(d) and Time.get_ticks_msec() < end:
		OS.delay_msec(50)
		d = land(c)
	ok(holds.call(d), what, d)
	return d


func sees(c: Console, key: String, what: String, holds: Callable) -> void:
	var end := Time.get_ticks_msec() + int(PATIENCE * 1000.0)
	var d: Dictionary = c.ask(["beast", key])
	while not (d and holds.call(d)) and Time.get_ticks_msec() < end:
		OS.delay_msec(50)
		d = c.ask(["beast", key])
	ok(d and holds.call(d), what, d)


## A guest goes down to the spiders by themselves, while the host stands on the grass far off.
func _creatures(ash: Console, bea: Console) -> void:
	var at: Array = ash.ask(["den"])
	if at[0] == "":
		return # the open caves of this land are peaceful
	var key: String = at[0]
	sees(ash, key, "the host's console moves the spider", func(d: Dictionary) -> bool: return not d.puppet and d.many == 1)
	sees(bea, key, "the guest's only draws it, once", func(d: Dictionary) -> bool: return d.puppet and d.many == 1)
	bea.ask(["stand", at[1], Vector3.FORWARD])
	sees(ash, key, "it goes for the guest, though the host is far away", func(d: Dictionary) -> bool: return d.state != Foe.IDLE)
	var end := Time.get_ticks_msec() + int(PATIENCE * 1000.0)
	var least := 1000.0
	while least > 95.0 and Time.get_ticks_msec() < end:
		least = minf(least, bea.see().hp)
		OS.delay_msec(50)
	ok(least <= 95.0, "and strikes them", least)
	var a: Dictionary = ash.ask(["beast", key])
	sees(bea, key, "both see it in one place, down in the cave", func(d: Dictionary) -> bool:
		a = ash.ask(["beast", key])
		return d.pos.distance_to(a.pos) < 1.5 and absf(d.pos.y - at[1].y) < 3.0)
	var had: int = bea.ask(["beast", key]).kills
	ash.ask(["end", key])
	sees(bea, key, "it falls on both, and counts for the guest who was there", func(d: Dictionary) -> bool: return not d.alive and d.kills == had + 1)
	bea.ask(["heal"])


func _play() -> void:
	var two := start(["Ash", "Bea"])
	var ash := two[0]
	var bea := two[1]
	var is_ready := func(d: Dictionary) -> bool: return d.ready
	for c in two:
		c.ask(["grip", "wpn_stone_pick"])
		c.ask(["go", PIT + Vector3(0 if c == ash else 3, 0, 0)])
		settle(c, c.name + " stands on the grass", is_ready)
		c.ask(["delve", 3 if c == ash else 1, 0.0])
	var home := land(bea)
	ok(land(ash).edits > 0 and home.edits > 0 and home.sum != land(ash).sum, "each has dug at home", [land(ash), home])
	ash.ask(["open"])
	same(bea.ask(["join", "127.0.0.1:%d" % _port]), "", "knocks")
	let_in(ash, "Bea")
	settle(bea, "and arrives", func(d: Dictionary) -> bool: return d.arrived)
	same(land(bea).sum, land(ash).sum, "in the host's own ground, holes and all")
	for c in two:
		c.ask(["go", PIT + Vector3(8 if c == ash else 12, 0, 0)])
		settle(c, c.name + " is there", is_ready)
	OS.delay_msec(500)
	var was: int = land(ash).sum
	bea.ask(["delve", 3, 1.0])
	settle(ash, "a guest's hole is the host's too", func(d: Dictionary) -> bool: return d.sum != was and d.sum == land(bea).sum)
	was = land(ash).sum
	ash.ask(["delve", 3, 0.0])
	settle(bea, "and the host's the guest's", func(d: Dictionary) -> bool: return d.sum != was and d.sum == land(ash).sum)
	for c in two:
		var other := bea if c == ash else ash
		was = land(other).sum
		c.ask(["go", PIT + Vector3(8 if c == ash else 12, 0, 8)])
		settle(c, c.name + " is on whole ground", is_ready)
		OS.delay_msec(500)
		c.ask(["delve", 1, 1.3])
		settle(other, "both have the hole", func(d: Dictionary) -> bool: return d.sum == land(c).sum)
		was = land(other).sum
		c.ask(["look_down", 3])
		OS.delay_msec(300)
		var laid: Array = c.ask(["lay_one"])
		ok(laid[0] and laid[1] == 2, c.name + " lays a stone in the hole", laid)
		settle(other, "and the other has it too", func(d: Dictionary) -> bool: return d.sum != was and d.sum == land(c).sum)
	was = land(ash).sum
	var stones: int = bea.ask(["stones_left"])
	bea.ask(["cheat"])
	var end := Time.get_ticks_msec() + 5000
	while bea.ask(["stones_left"]) == stones and Time.get_ticks_msec() < end:
		OS.delay_msec(50)
	same(bea.ask(["stones_left"]), stones + 1, "a stone the host refuses goes back into the bag")
	same(land(ash).sum, was, "and lies nowhere")
	bea.ask(["lose"])
	ok(land(bea).sum != land(ash).sum, "a lost swing leaves two grounds")
	settle(bea, "and they are mended", func(d: Dictionary) -> bool: return d.sum == land(ash).sum)
	_creatures(ash, bea)
	bea.ask(["grip", "wpn_copper_pick"])
	bea.ask(["at_wall"])
	settle(bea, "the guest stands before Moss Hollow", is_ready)
	OS.delay_msec(500)
	var had := [land(ash).quartz, land(bea).quartz]
	bea.ask(["press_x"])
	settle(ash, "the wall falls for both", func(d: Dictionary) -> bool: return d.walls == 0 and land(bea).walls == 0)
	ok(land(bea).quartz == had[1] + 2 and land(ash).quartz == had[0], "and pays the one who broke it", [land(ash).quartz, land(bea).quartz, had])
	bea.ask(["leave"])
	settle(bea, "home again, to the ground they left", func(d: Dictionary) -> bool: return not d.visiting and d.sum == home.sum and d.walls == 1)
