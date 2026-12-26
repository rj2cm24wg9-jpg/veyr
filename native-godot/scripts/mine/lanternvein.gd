extends Node3D
## The Lanternvein Mine, in play (web world/zones/mine.ts, world/seam-tub.ts, world/seam-ride.ts): going down and coming up,
## the seams, the tub that takes their spoil and carries whoever rides it, and the haul weighed in the Lantern Room. What
## is owed a weighing is the hero's own and in their save.
##
## The way down is at the quarry of Harrenvale, which this game does not have yet: until it does, a timbered adit by the
## copper hill leads there.

const DOOR := Vector2(33.5, 12.5) ## on the web's map
const DOOR_TURN := 0.9 ## which way out of it, from the web's north
const DOOR_REACH := 3.2
const MAKE_FROM := 25.0 ## metres from the door at which the rock below is made ready: not while the village itself is being made
const FALL := Vector3(70.0, 5.0, 4.8) ## where the deep roof is loose: past this z, and this near to this x
const FALL_AGAIN := 8.0
const FLARE := 5.0
const NAMES := {
	"mouth": ["Lanternvein Mine", "Copper in the old cut"], "galleries": ["The Lower Galleries", "Coal and iron below the quarry"],
	"deep": ["The Violet Lode", "Black iron and grave iron"], "lake": ["The Still Water", "No lamp was ever carried this far"],
	"hollow": ["The Amethyst Hollow", "The miners never found it"],
}
const ROOF := "The deep roof comes down around you. Move before the next crack."

var main: Main
var hero: Player
var tub := SpoilTub.new()
var ride := TubRide.new()
var boards: HaltBoards
var seams: Array[OreSeam] = []
var owed: Dictionary = {} ## ore -> seams of it broken and not yet weighed
var haul: Dictionary = {} ## the last one weighed, while the board tells of it
var inside := false

var _rock: MineRock
var _work := -1
var _stands := false
var _env := Environment.new()
var _own := Color.WHITE
var _fill := OmniLight3D.new()
var _door: Vector3
var _dressed := 0 ## how the hero came to be here: 0 not looked yet
var _flare := 0.0
var _look := 0.0
var _fall := 0.0
var _region := ""
var _named: Dictionary[String, int] = {}
var _best := 0 ## the best pick ever owned here
var _opened := -1 ## the hall a new pick opened, until its ore is broken
var _mates: Dictionary = {} ## Friend -> [tub, where they got on, which way, told]
var _table := {}


func _ready() -> void:
	main = get_parent()
	hero = main.player
	process_physics_priority = 5 # after the hero has moved
	transform = MineShape.place()
	for row: Dictionary in GameData.rows("portals"):
		if row.id in ["kingdom_mine", "mine_kingdom"]:
			_table[row.id] = row
	_door = GameData.from_web(DOOR.x, DOOR.y)
	_adit()
	_air()
	tub.name = "SpoilTub"
	add_child(tub)
	ride.hero = hero
	ride.tub = tub
	ride.mine = self
	ride.say = func(words: String) -> void: main.hud.say(words, 5.0)
	ride.tell = _tidings
	ride.owing = func() -> bool: return not owed.is_empty()
	ride.weigh = weigh
	tub.ridden = ride.up
	tub.light = func(at: Vector3) -> Vector3: return _rock.light_at(at) if _stands else MineRock.GLOOM
	hero.mined.connect(_on_mined)
	Settings.changed.connect(func(id: String) -> void:
		if id in ["brightness", "preset"]:
			_env.tonemap_exposure = 1.05 * Settings.part("brightness"))
	visible = false


func _exit_tree() -> void:
	if _work >= 0:
		WorkerThreadPool.wait_for_task_completion(_work)


# ------------------------------------------------------------------ the way down

## Two props and a beam in a mound of stones, daylight behind the walker and dark ahead.
func _adit() -> void:
	var on := Node3D.new()
	on.name = "Adit"
	on.position = _door
	on.rotation.y = DOOR_TURN + PI
	main.world.add_child(on)
	for s: float in [-1.0, 1.0]:
		Kit.put(on, Kit.box(Vector3(0.4, 3.1, 0.5)), Vector3(s * 1.55, 1.55, 0), Kit.TIMBER)
		Kit.block(on, Vector3(1.6, 3.4, 3.4), Vector3(s * 2.3, 1.7, 1.6))
		Kit.put(on, Kit.box(Vector3(0.065, 0.08, 4.4)), Vector3(s * 0.52, 0.1, -1.0), Kit.STONE)
	for i in 4:
		Kit.put(on, Kit.box(Vector3(1.6, 0.1, 0.22)), Vector3(0, 0.05, 0.5 - 1.1 * i), Kit.TIMBER)
	Kit.put(on, Kit.box(Vector3(3.9, 0.4, 0.55)), Vector3(0, 3.2, 0), Kit.TIMBER)
	# nothing is to be seen in there, whatever the sun does
	var dark := StandardMaterial3D.new()
	dark.albedo_color = Color("07060a")
	dark.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	dark.disable_fog = true
	var pane := MeshInstance3D.new()
	pane.mesh = Kit.box(Vector3(3.0, 3.1, 0.1))
	pane.material_override = dark
	pane.position = Vector3(0, 1.55, 0.9)
	on.add_child(pane)
	Kit.block(on, Vector3(3.2, 3.4, 0.6), Vector3(0, 1.7, 1.3))
	var heap: Array[Transform3D] = []
	for g: Array in [[-2.5, 0.0, 0.7, 2.6], [2.6, 0.0, 0.6, 2.7], [-2.2, 1.3, 1.2, 2.3], [2.2, 1.5, 1.3, 2.2], [0.0, 2.6, 1.5, 2.6], [-1.3, 2.7, 1.3, 1.8],
		[1.4, 2.6, 1.4, 1.9], [-3.4, 0.0, 1.8, 2.0], [3.5, 0.0, 1.9, 2.1], [0.0, 0.0, 2.9, 3.2], [-1.9, 0.0, 2.7, 2.7], [1.9, 0.0, 2.8, 2.8], [-3.1, 0.0, -0.3, 0.9], [3.2, 0.0, -0.4, 1.1]]:
		heap.append(Transform3D(Basis.from_euler(Vector3(0.2 * sin(g[0] * 5.0), g[0] * 3.1 + g[2], 0.15 * cos(g[2] * 7.0))).scaled(Vector3(1.15, 1.0, 1.0) * g[3]), Vector3(g[0], g[1] - 0.12, g[2])))
	on.add_child(CaveKit.many(CaveKit.boulder(), CaveKit.stone(), heap, 130.0))
	Kit.lamp(on, Vector3(-2.3, 0, -1.3), 2.6)


func door() -> Vector3:
	return _door


func _begin_work() -> void:
	if _rock:
		return
	_rock = MineRock.new()
	_work = WorkerThreadPool.add_task(_rock.work, false, "the rock of the Lanternvein")


## The rock stands as soon as it is made; `now` waits for it.
func _raise(now := false) -> bool:
	if _stands:
		return true
	_begin_work()
	if not now and not WorkerThreadPool.is_task_completed(_work):
		return false
	WorkerThreadPool.wait_for_task_completion(_work)
	_work = -1
	_stands = true
	_rock.raise(self)
	hero.add_collision_exception_with(_rock.roof_body)
	hero.arm.add_excluded_object(tub.body.get_rid())
	tub.lay_line(self)
	tub._place()
	tub._show()
	boards = HaltBoards.make(_rock.light_at)
	add_child(boards)
	for row in MineShape.seams():
		var s := OreSeam.make(row)
		s.position = Vector3(row.x, MineShape.floor_at(row.x, row.z), row.z)
		add_child(s)
		seams.append(s)
	main.world.site.seams.append_array(seams)
	return true


func descend() -> void:
	_go(func() -> void:
		var to: Dictionary = _table.kingdom_mine
		hero.global_position = to_global(Vector3(to.tx, MineShape.floor_at(to.tx, to.tz) + 0.1, to.tz))
		hero.face(global_basis * Vector3.BACK))


func climb() -> void:
	_go(func() -> void:
		var out := Vector3(sin(DOOR_TURN + PI), 0, cos(DOOR_TURN + PI)) * -3.0
		hero.global_position = _door + out + Vector3(0, 0.1, 0)
		hero.face(out))


func _go(set_down: Callable) -> void:
	hero.velocity = Vector3.ZERO
	hero.lock_on = null
	_begin_work()
	set_down.call()
	Sound.play(&"step_wood")
	_look_round()
	if Main.saving and DisplayServer.get_name() != "headless":
		hero.controls = false
		var curtain := Curtain.before(NAMES.mouth[0] if inside else "Hearthfen", hero.camera, func() -> bool: return _stands or not inside)
		curtain.lifted.connect(func() -> void: hero.controls = main.hud.screen == "")
		add_child(curtain)


## The mine has its own air: no sun, no sky, no village.
func _air() -> void:
	var e := _env
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("1c1a26")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("7d78a0")
	e.ambient_light_energy = 0.5
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.tonemap_exposure = 1.05 * Settings.part("brightness")
	e.fog_enabled = true
	e.fog_light_color = Color("1c1a26")
	e.fog_density = 0.018
	e.fog_sky_affect = 0.0
	e.glow_enabled = true
	e.glow_intensity = 0.6
	e.glow_bloom = 0.03
	# what the rock's own light does to whoever walks through it
	_fill.omni_range = 7.0
	_fill.light_cull_mask = 1
	_fill.visible = false
	add_child(_fill)


## Is the hero down here? They may have walked, been brought by a friend, woken in the village or been loaded so.
func _look_round() -> void:
	var now := MineShape.holds(hero.global_position)
	if now == inside and _dressed:
		return
	_dressed = 1
	inside = now
	visible = now
	_fill.visible = now
	main.world.visible = not now
	hero.camera.environment = _env if now else null
	if not now:
		ride.drop()
		_region = ""
		if hero.arm.spring_length > 0.0:
			hero.arm.position.x = 0.95


func _physics_process(dt: float) -> void:
	_look_round()
	if not inside:
		if not _rock and hero.global_position.distance_to(_door) < MAKE_FROM:
			_begin_work() # it is stood up behind the curtain, on the way down
		return
	if not _raise(DisplayServer.get_name() == "headless" or not Main.saving):
		# nobody is let fall through rock that is not there yet
		var p := to_local(hero.global_position)
		hero.global_position.y = to_global(Vector3(0, MineShape.floor_at(p.x, p.z) + 0.1, 0)).y
		hero.velocity = Vector3.ZERO
		return
	ride.push(dt)
	tub.move(dt)
	ride.carry(dt)
	_ride_mates()
	var at := to_local(hero.global_position)
	if at.y < MineShape.floor_at(at.x, at.z) - 6.0:
		hero.global_position = to_global(Vector3(0, 0.1, 4))
		hero.velocity = Vector3.ZERO
	_flare = maxf(0.0, _flare - dt)
	boards.light(ride.bound(), _flare > 0.0, _calling(), dt)
	_look -= dt
	if _look <= 0.0:
		_look = 1.0
		_notice_pick()
		if haul and tub.z > 16.0:
			haul = {}
		_write()
	_light(at, dt)
	_shoulder(dt)
	_name_region(at)
	_loose_roof(at, dt)


func _light(at: Vector3, dt: float) -> void:
	var l := _rock.light_at(at + Vector3(0, 1.2, 0))
	var most := maxf(0.01, maxf(l.x, maxf(l.y, l.z)))
	_own = _own.lerp(Color(l.x / most, l.y / most, l.z / most), 1.0 - exp(-4.0 * dt))
	_fill.light_color = _own.linear_to_srgb()
	_fill.light_energy = lerpf(_fill.light_energy, 0.5 + 1.1 * minf(most, 2.0), 1.0 - exp(-4.0 * dt))
	var brightest := Vector3(0, 1, 0)
	var best := 0.0
	for g in _rock.glows:
		var far := at.distance_to(g.at)
		if far < g.reach and g.power * (1.0 - far / g.reach) > best:
			best = g.power * (1.0 - far / g.reach)
			brightest = g.at - at
	_fill.position = _fill.position.lerp(at + Vector3(0, 2.2, 0) + (brightest * Vector3(1, 0, 1)).limit_length(1.8), 1.0 - exp(-4.0 * dt))


## The camera looks over a shoulder, which in the crawl and the lake pass would be inside the rock.
func _shoulder(dt: float) -> void:
	if hero.arm.spring_length == 0.0:
		return
	var out := 0.95
	while out > 0.0:
		var p := to_local(hero.yaw.to_global(Vector3(out + 0.3, 0, 0)))
		if _rock.is_open(p.x, p.z):
			break
		out -= 0.19
	out = maxf(0.0, out)
	hero.arm.position.x = out if out < hero.arm.position.x else move_toward(hero.arm.position.x, out, dt)


func _name_region(at: Vector3) -> void:
	var r := MineShape.region(at.x, at.z)
	if r == _region:
		return
	_region = r
	var now := Time.get_ticks_msec()
	if now - _named.get(r, -90000) >= 90000:
		_named[r] = now
		main.hud.finished(NAMES[r][0], NAMES[r][1], "", 4.0)


## A loose roof at the bottom: one may cross under it, and not linger.
func _loose_roof(at: Vector3, dt: float) -> void:
	_fall = maxf(0.0, _fall - dt)
	if _fall > 0.0 or hero.hp <= 0.0 or at.z <= FALL.x or absf(at.x - FALL.y) >= FALL.z:
		return
	_fall = FALL_AGAIN
	hero.take_hit(10, hero.global_position + global_basis * Vector3(0, 0, -1))
	Fx.shake_by(0.32)
	Fx.burst(30, hero.global_position + Vector3(0, 2.6, 0), 2.5, Color("8a7f86"), 0.9, 0.3, -1.0, 9.0)
	Sound.play(&"thud", hero.global_position)
	Pad.rumble(0.7, 0.6, 0.35)
	main.hud.say(ROOF, 5.0)


# ------------------------------------------------------------------ what X does

func near(here: Vector3) -> Dictionary:
	if not inside:
		var before := _door - Vector3(sin(DOOR_TURN + PI), 0, cos(DOOR_TURN + PI)) * 0.6
		return {"label": _table.kingdom_mine.label, "act": descend} if here.distance_to(before) < DOOR_REACH else {}
	if not _stands:
		return {}
	if ride.up():
		return ride.offer()
	for s in seams: # the seam above all: what is in the hand is for that (Digging.near)
		if s.left > 0 and here.distance_to(s.global_position) < OreSeam.REACH:
			return {}
	var by := ride.offer()
	if by:
		return by
	var out: Dictionary = _table.mine_kingdom
	var at := to_local(here)
	return {"label": out.label, "act": climb} if Vector2(at.x - out.x, at.z - out.z).length() < out.r else {}


func _on_mined(r: Dictionary, where: Vector3) -> void:
	if not inside or r.get("why", ""):
		return
	for s in seams:
		var p := where - s.global_position
		if Vector2(p.x, p.z).length() > OreSeam.REACH or absf(p.y) > 3.0:
			continue
		if s.left == 0 and (r.broke as Array).is_empty():
			continue
		tub.come(s.position.z)
		if s.left == 0:
			owed[s.ore] = int(owed.get(s.ore, 0)) + 1
			if _opened >= 0 and Haul.near_halt(s.position.z) == _opened and s.tier == int(Haul.HALTS[_opened].tier):
				main.hud.say("Your %s has opened the %s. Weigh its ore in the Lantern Room." % [_pick_name(), Haul.HALTS[_opened].name], 6.0)
				_opened = -1
			tub.load(s.ore, s.position + Vector3(0, 1, 0))
			main._save_soon = true
		return


## Minutes until there is a seam of that ore by that stop again, or 0 with one standing.
func back_in(stop: int, ore: String) -> int:
	var least := INF
	for s in seams:
		if s.ore == ore and Haul.near_halt(s.position.z) == stop:
			least = minf(least, 0.0 if s.left > 0 else OreSeam.RESPAWN - s._spent)
	return 0 if is_inf(least) else ceili(least / 60.0)


func _tidings(stop: int) -> String:
	var h: Dictionary = Haul.HALTS[stop]
	var wait := 1000
	for o: String in h.ores:
		if Haul.tier_of(o) == int(h.tier):
			wait = mini(wait, back_in(stop, o))
	return Haul.tidings(stop, OreSeam.pick_tier(hero), wait)


# ------------------------------------------------------------------ the scales

func weigh() -> void:
	if not ride.at_scales():
		return
	haul = Haul.weigh(owed)
	owed = {}
	Haul.keep_back(haul, hero.bag)
	var has := Haul.has_of(hero.bag)
	var before := 0 # the ore of earlier hauls that is still in the bag
	for o: String in GameData.ores:
		before += Haul.worth(o) * hero.bag.count_of(GameData.ores[o].item)
	before = maxi(0, before - int(haul.crowns))
	main.hud.say(Haul.reckoning(haul, has.own, before, hero.progress.crowns, Haul.aim_of(has, hero.progress.level())), 9.0)
	var got := Haul.listed(haul.ores.map(func(one: Array) -> String: return "%d %s" % [one[1], Haul.called(one[0])]))
	main.hud.finished("Haul weighed", got, "Worth %s" % Haul.crowns(haul.crowns) if haul.crowns else "Keep it for the forge", 6.0)
	Sound.play(&"scales_iron", tub.global_position)
	Sound.play(&"scales_count", tub.global_position)
	Pad.rumble(0.15, 0.4, 0.2)
	_flare = FLARE
	_look = 0.0
	main._save_soon = true


func unweighed() -> int:
	var n := 0
	for o: String in owed:
		n += int(owed[o])
	return n


## The stop the lanterns point to, or -2: the scales with a tubful waiting, else the hall that a new pick opened.
func _calling() -> int:
	return 0 if unweighed() >= Haul.LOADS else -2 if _flare > 0.0 or _opened < 0 else _opened


func _pick_name() -> String:
	var name_ := ""
	var best := 0
	for s in hero.bag.stacks:
		var d := GameData.item(s.def)
		if d.get("family", "") == "pick" and int(d.tier) > best:
			best = int(d.tier)
			name_ = d.name
	return name_


## A better pick than any before opens a hall, and the boards point there until its ore is broken.
func _notice_pick() -> void:
	var own: int = Haul.has_of(hero.bag).own
	if own <= _best:
		return
	var stop := Haul.halls(_best, own) if _best else -1 # the first ever seen is no news
	_best = own
	if stop >= 0:
		_opened = stop
		main.hud.say(Haul.newly(stop, _pick_name(), OreSeam.pick_tier(hero) >= own), 7.0)


func _write() -> void:
	var aim := Haul.aim_of(Haul.has_of(hero.bag), hero.progress.level())
	var rows := []
	for i in Haul.HALTS.size():
		var h: Dictionary = Haul.HALTS[i]
		var foot: String = h.pick
		if aim and int(aim.stop) == i:
			foot = "%s: %d of %d crowns" % [aim.pick, mini(hero.progress.crowns, aim.price), aim.price] if aim.foot == aim.pick else aim.foot
		rows.append([h.name, h.ores.map(func(o: String) -> Array: return [o, Haul.called(o), back_in(i, o)]), foot])
	var to := _calling()
	var here := {}
	if to >= 0:
		here[to] = "Weigh haul here" if to == 0 else "Your pick opens this"
	if haul and to != 0:
		rows[0] = ["Haul weighed", haul.ores.slice(0, 5).map(func(one: Array) -> Array: return [one[0], "%d %s" % [one[1], Haul.called(one[0])], 0]),
			haul.get("keep", "Worth %s at %s" % [Haul.crowns(haul.crowns), Haul.BUYER.name] if haul.crowns else "Keep it for the forge")]
	boards.write(rows, "Weigh haul" if to <= 0 else str(Haul.HALTS[to].name), here)


# ------------------------------------------------------------------ friends

## The tubs under everybody else who rides. Nothing is sent about them: whoever stands a board's height over the rails is on one.
func _ride_mates() -> void:
	for f: Friend in _mates.keys():
		if not is_instance_valid(f):
			_mates[f][0].queue_free()
			_mates.erase(f)
	for f: Friend in main.coop.friends.values():
		var at := to_local(f.global_position)
		var on := f.live() and MineShape.holds(f.global_position) and at.y - MineShape.floor_at(at.x, at.z) > TubRide.BOARD / 2.0 and absf(at.x - MineShape.rail_x(at.z)) < 0.45
		if not on:
			if _mates.has(f):
				_mates[f][0].visible = false
			continue
		if not _mates.has(f):
			_mates[f] = [SpoilTub.looks(self), at.z, 1.0, false]
			_mates[f][0].visible = false
		var m: Array = _mates[f]
		if not m[0].visible:
			m[1] = at.z
			m[2] = -1.0 if (global_basis.inverse() * -f.global_basis.z).z < 0.0 else 1.0
			m[3] = false
		m[0].visible = true
		# it is ahead of them as they set out, whichever way it goes after that
		if not m[3] and absf(at.z - m[1]) > 0.3:
			m[3] = true
			m[2] = signf(at.z - m[1])
		var z: float = at.z + m[2] * TubRide.TAIL * cos(MineShape.rail_yaw(at.z))
		m[0].transform = MineShape.on_rails(z)
		var paint: ShaderMaterial = m[0].material_override
		paint.set_shader_parameter("tub", Vector4(z / float(SpoilTub.WORK.WHEEL), 0, 60, 0))
		paint.set_shader_parameter("baked", _rock.light_at(m[0].position + Vector3(0, 0.8, 0)))


# ------------------------------------------------------------------ what is kept (Main.snapshot)

func to_data() -> Dictionary:
	return {"tub": tub.to_data(), "owed": owed.duplicate(), "best": _best, "opened": _opened}


func from_data(d: Dictionary) -> void:
	ride.drop()
	tub.from_data(SaveGame.part(d, "tub", {}))
	owed = {}
	var kept: Dictionary = SaveGame.part(d, "owed", {})
	for o: Variant in kept:
		if GameData.ores.has(o) and int(kept[o]) > 0:
			owed[o] = int(kept[o])
	_best = int(SaveGame.part(d, "best", 0))
	_opened = clampi(int(SaveGame.part(d, "opened", -1)), -1, Haul.HALTS.size() - 1)
	haul = {}
	_flare = 0.0
	for s in seams:
		s.renew()
