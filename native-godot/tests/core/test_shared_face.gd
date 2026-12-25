extends Suite
## What every lane builds on: the shared clock, the spares, what X does here, the mark on the ground and the tables.


class Counter:
	var n := 0
	var time := 0.0
	func think(dt: float) -> void:
		n += 1
		time += dt


func test_shared_clock() -> void:
	var all: Array[Counter] = []
	for i in 40:
		all.append(Counter.new())
		Tick.add(all[i], 10.0)
	await frames(120)
	var few := all.map(func(c: Counter) -> int: return c.n).min() as int
	var many := all.map(func(c: Counter) -> int: return c.n).max() as int
	check(few >= 17 and many <= 21, "each thinks about ten times a second (%d to %d in two)" % [few, many])
	near(all[0].time, 1.95, 0.12, "and is told how long it has been")
	for c in all:
		Tick.drop(c)
	same(Tick.size(), 0, "nobody is left on the clock")


func test_spares() -> void:
	Spare.stock("t", Node3D.new, 2)
	var a := Spare.take("t") as Node3D
	var b := Spare.take("t")
	check(a.visible and a != b, "two are lent")
	check(Spare.take("t") == a, "a third takes back the oldest")
	Spare.give(a)
	Spare.give(b)
	check(not a.visible and Spare.counts("t") == Vector2i(2, 0), "and all come home, asleep")


func test_what_the_button_does_here() -> void:
	var me := Fighter.new()
	add_child(me)
	Fighter.mine = me
	var did: Array[String] = []
	var bench := Play.offer(Interact.make(Vector3(0, 0, 1.5), "Bench", func() -> void: did.append("bench")))
	var smith := Interact.make(Vector3(0, 0, 2.2), func() -> String: return "" if did.has("smith") else "Talk", func() -> void: did.append("smith"))
	smith.rank = 1
	Play.offer(smith)
	Near.look()
	same(Play.prompt, "Talk", "a person comes before the bench they stand at")
	check(Play.interact(), "X does it")
	Near.look()
	same(Play.prompt, "Bench", "a thing with no words left gives way")
	me.global_position = Vector3(0, 0, -20)
	check(not Play.interact(), "too far for anything")
	same([Play.prompt, did], ["", ["smith"] as Array[String]], "and nothing was done")
	Play.withdraw(bench)
	Play.withdraw(smith)
	me.global_position = Vector3.ZERO
	Near.look()
	same(Play.prompt, "", "taken back")
	me.free()


func test_the_mark_on_the_ground() -> void:
	var m := FoeMark.new()
	add_child(m)
	check(not m.visible, "nothing is marked before a blow")
	m.begin({"shape": FoeMark.FAN, "size": 3.0, "half": 0.8})
	m.follow(Vector3(1, 0, 2), 0.5, 0.5)
	check(m.visible and m._fill.scale.is_equal_approx(Vector3(0.5, 1, 0.5)), "half way to the blow it is half full")
	same(m._edge.mesh.get_aabb().size.z, 3.0, "as far as the blow reaches")
	var n := FoeMark.new()
	add_child(n)
	n.begin({"shape": FoeMark.FAN, "size": 3.0, "half": 0.8})
	check(n._edge.mesh == m._edge.mesh, "foes share their shapes")
	m.free()
	n.free()


## The six tables the ported half reads. Where they name something the shared tables have, it must be there.
func test_tables() -> void:
	var mobs := GameData.table("mobs")
	check(mobs.kinds.has("goblin") and mobs.spawns.size() == 21, "foes and their places")
	var people := GameData.table("people")
	check(people.npcs.any(func(p: Dictionary) -> bool: return p.id == "tanic"), "Tanic is among the people")
	for q: Dictionary in people.quests:
		check(GameData.quest(q.id).size() > 0, q.id + " is a quest of the shared table")
	var world := GameData.table("world")
	check(world.zones.has("over"), "Hearthfen is among the lands")
	for n: Dictionary in world.nodes:
		check(GameData.items.has(n.item), "%s is a real item" % n.item)
	check(GameData.table("hero").has("ember") and GameData.table("boss_moves").has("cookie") and GameData.table("console").has("zones"), "the hero's, the bosses' and the screens' own")
