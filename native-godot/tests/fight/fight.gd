extends Node3D
## The hero and the foes on flat ground: striking, being struck, blocking, parrying, rolling, falling, being paid.

var _checks := 0
var _failed := 0
var hero: Hero


func ok(what: String, good: bool, seen: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL ", what, "  ", seen)


func steps(n: int) -> void:
	for i in n:
		await get_tree().physics_frame


## Waits until something is so, or gives up after some steps.
func until(what: Callable, n := 600) -> bool:
	for i in n:
		if what.call():
			return true
		await get_tree().physics_frame
	return false


func calm() -> void:
	hero.stand_up()
	hero.action = ""
	hero._safe = 0.0
	hero._knock = Vector2.ZERO
	hero.velocity = Vector2.ZERO
	hero.lock_on = null
	hero.combat = 0.0


func foe(kind: String, at: Vector2) -> Foe:
	var f := Foes.add("t_%s_%d" % [kind, Foes.all.size()], kind, at)
	f.known = false
	f.respawns = false
	return f


func _ready() -> void:
	Game.folder = "user://fight_test"
	seed(7)
	Land.root = self
	Land._maker = null
	ok("a journey begins", Game.begin(0, "Wren", {}) == "")
	Land.zone = "over"
	hero = Hero.new()
	add_child(hero)
	hero.place_at(Vector3(40, 0, 60), 0.0)
	await steps(5)

	# walking and running
	Input.action_press("move_forward")
	await steps(60)
	ok("walks with the stick at its rim", absf(hero.velocity.length() - GameData.walk_speed) < 0.05, hero.velocity.length())
	Pad.send("sprint", true)
	await steps(60)
	ok("runs with L3", absf(hero.velocity.length() - GameData.sprint_speed) < 0.05, hero.velocity.length())
	Pad.send("sprint", false)
	ok("runs where it looks", hero.global_position.z > 64.0, hero.global_position)
	Input.action_release("move_forward")
	await steps(40)
	ok("stops", hero.velocity.length() < 0.05)

	# jumping
	hero.lock_or_jump()
	await steps(8)
	ok("jumps when nobody is there to lock", hero.global_position.y > 0.4, hero.global_position.y)
	await steps(50)
	ok("lands", hero.grounded and hero.global_position.y == 0.0)

	# a blow
	hero.place_at(Vector3(40, 0, 60), 0.0)
	calm()
	var g := foe("goblin", Vector2(40, 61.6))
	hero.lock_or_jump()
	ok("locks the foe in view", hero.lock_on == g)
	hero.attack(false)
	ok("a swing is under way", hero.action == "light1")
	await until(func() -> bool: return g.hp < g.max_hp, 40)
	ok("the blow lands", g.hp < g.max_hp, g.hp)
	ok("the foe is roused", g.state != Foe.IDLE)
	ok("a goblin reels from one blow", g.state == Foe.STAGGER, Foe.STATE_NAMES[g.state])
	var tired := hero.stamina
	ok("it cost breath", tired < hero.max_stamina)
	g.hp = 1
	hero.action = ""
	hero._press()
	hero._let_go()
	await until(func() -> bool: return not g.alive, 60)
	ok("the foe falls", not g.alive and g.state == Foe.DEAD)
	await steps(330)
	ok("one nobody knows is taken away", not is_instance_valid(g) or not g in Foes.all)

	# being struck
	calm()
	var w := foe("wolf", Vector2(40, 66))
	var full := Game.hp
	ok("a wolf comes and bites", await until(func() -> bool: return Game.hp < full, 900), w.state)
	var bite := full - Game.hp
	ok("the hero reels", hero.action == "hurt" or hero.combat > 3.0)

	# a block
	calm()
	hero.controls = true
	w.reset()
	w.stand(Vector2(40, 62))
	w.rouse(0.0)
	hero.yaw = 0.0
	full = Game.hp
	hero.blocking = true
	hero._block_t = 5.0
	var before := hero.stamina
	await until(func() -> bool:
		hero.yaw = atan2(w.global_position.x - hero.global_position.x, w.global_position.z - hero.global_position.z)
		hero._block_t = 5.0
		return hero.stamina < before - 2.0, 900)
	ok("a block costs breath", hero.stamina < before - 2.0)
	ok("and takes most of the blow", full - Game.hp < bite and Game.hp <= full, [full - Game.hp, bite])

	# a parry
	calm()
	w.reset()
	w.stand(Vector2(40, 62))
	w.rouse(0.0)
	hero.blocking = true
	full = Game.hp
	ok("a parry at the last moment staggers", await until(func() -> bool:
		hero.yaw = atan2(w.global_position.x - hero.global_position.x, w.global_position.z - hero.global_position.z)
		hero._block_t = 0.05
		return w.state == Foe.STAGGER, 900))
	ok("and costs nothing", Game.hp >= full)
	hero.blocking = false

	# a roll through a blow
	calm()
	hero.dodge()
	ok("a roll is safe", not hero.hurt(20, w.global_position, {}))
	await steps(40)
	ok("and ends", hero.action == "")
	ok("then a blow hurts", hero.hurt(5, w.global_position, {}))
	w.queue_free()
	Foes.all.erase(w)
	Foes._owed.resize(Foes.all.size())

	# taking turns: no more than two of a pack strike at once
	calm()
	for i in 6:
		foe("bandit", Vector2(36 + i * 1.6, 68)).rouse(0.0)
	var most := 0
	for i in 420:
		Game.hp = hero.max_hp
		var busy := 0
		for f in Foes.all:
			busy += 1 if f.state in [Foe.TELL, Foe.ACTIVE] else 0
		most = maxi(most, busy)
		await get_tree().physics_frame
	ok("a pack takes turns", most >= 1 and most <= 2, most)
	var near := INF
	for a in Foes.all:
		for b in Foes.all:
			if a != b:
				near = minf(near, a.global_position.distance_to(b.global_position))
	ok("and does not stand in one spot", near > 0.25, near)
	Foes.clear()
	await steps(2)

	# a foe the realm knows is paid for
	calm()
	var row: Dictionary = GameData.rows("mob_spawns").filter(func(r: Dictionary) -> bool: return r["zone"] == "over" and r["kind"] == "goblin")[0]
	# the realm lets a character first stand only where it wakes: the bedroll, then the road to the camp
	hero.place_at(Zones.here(Vector2(-7.4, -11.3)))
	await Game.beat()
	var post := Zones.here(Vector2(row["x"], row["z"]))
	hero.place_at(post - Vector3(0, 0, 1.5), 0.0)
	Game.realm._set_time = Game.realm.now() + 60000000
	await Game.beat()
	var known := Foes.add(row["key"], row["kind"], Vector2(post.x, post.z))
	var paid: Array[Dictionary] = []
	Game.paid.connect(func(r: Dictionary) -> void: paid.append(r))
	var xp: int = Game.sheet["xp"]
	known.hp = 25
	for i in 14:
		Game.realm._set_time = Game.realm.now() + 1500000
		if not known.alive:
			break
		hero.action = ""
		hero.stamina = 100.0
		hero.place_at(known.global_position - Vector3(0, 0, 1.3), 0.0)
		known.stagger(1.0)
		hero.attack(true)
		await steps(60)
	ok("the realm pays for the foe", paid.size() == 1 and int(Game.sheet["xp"]) > xp, [known.alive, known.hp, known.global_position, hero.global_position, hero.action, hero.controls, Land.barred(hero.global_position.x, hero.global_position.z), paid])
	ok("and counts it", int(Game.sheet["kill_counts"].get("goblin", 0)) == 1, Game.sheet["kill_counts"])
	Foes.clear()

	# falling
	calm()
	hero.hurt(9999, hero.global_position + Vector3(0, 0, 1), {"src": "wolf"})
	ok("falls", hero.dead and not hero.fair_game())
	hero.stand_up()
	ok("and stands up whole", Game.hp == hero.max_hp and hero.fair_game())

	# what a full fight costs a step
	for i in 60:
		foe(["wolf", "bandit", "skeleton", "goblin"][i % 4], hero.flat() + Vector2.from_angle(i * 0.7) * (4.0 + i * 0.5)).rouse(randf())
	await steps(10)
	hero.exposed = true
	var worst := 0.0
	var slow := 0
	var sum := 0.0
	for i in 180:
		Game.hp = hero.max_hp
		var t := Time.get_ticks_usec()
		Foes._physics_process(1.0 / 60.0)
		var ms := (Time.get_ticks_usec() - t) / 1000.0
		sum += ms
		worst = maxf(worst, ms)
		slow += 1 if ms > 5.0 else 0
		await get_tree().process_frame
	print("60 foes fighting: %.2f ms a step, worst %.2f, %d of 180 above 5 ms (this machine)" % [sum / 180.0, worst, slow])
	ok("sixty foes stay cheap", sum / 180.0 < 4.0, sum / 180.0)

	Game.leave()
	for name_ in DirAccess.get_files_at(Game.folder):
		DirAccess.remove_absolute(Game.folder + "/" + name_)
	print("fight: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")
	get_tree().quit(0 if _failed == 0 else 1)
