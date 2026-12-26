class_name SecondBell
extends Node3D
## The Second Bell, by the live game's rules (web/src/game/world/second-bell.ts): the bell with no rope, the wife's second bowl,
## three knocks under the ore, the old digging, the lid of the tin, and one light over the next thing to do. `step` is the
## live game's own `update`, on the web's map; tests/story/test_second_bell.gd holds it against a walk the live code took.
## One thing differs: the beat "knocks" is lived when the ore gives and not when the bank slips, 5.6 s on, so that a save in
## between keeps it and the sounds, which hang on the beat, come in time. What it brings still waits for the bank.
## The picks, the knocks and the first toll are heard from audio/village_sound.gd; the later tolls and the pebble from here.

const WIFE := "miners_wife"
const FRIEND := 25.0 ## a friend's ore this near is answered for us as well
const WELL := Vector2(-3.6, -6)
const DRINK := 15.0
const DUST := Color("b8a78a", 0.5)
const RIPPLE := Color("d8c8a4")
const AMBER := Color("ffc14d")

var main: Main
## Seconds spent beside the bell that has not rung yet.
var near_bell := 0.0
var words := "" ## which of the light's lines is told now: "", "copper", "bank", "ruts" or "wife"
var copper := Vector2(GameData.story.copper.x, GameData.story.copper.z)

# what can be seen just now, on the web's map
var bowl_out := true
var hand_seen := false
var digging_seen := false
var ring_seen := false
var filled := 0 ## how much of the gold ring, in its own pieces
var light := {} ## {x, z, tall}, or empty
var lid := {} ## {at, turn, size}, or empty

var _play: Dictionary = GameData.table("world_places").second_bell
var _tale: Dictionary = GameData.story
var _hour := -1.0
var _since := INF
var _pulse := -1.0
var _knocking := -1.0
var _from := Vector2.ZERO
var _over := 0.0 ## how high above the ground the ore gave: the hill is no part of it
var _sought := 0.0
var _searching := false
var _held := 0.0
var _edged := 0.0
var _swing := 0.0
var _age := 0.0
var _rope_seen := false
var _stone := Vector2.ZERO

var _bell: Node3D
var _parts: Dictionary[String, Node3D] = {}
var _mound: StaticBody3D
var _ring: MultiMeshInstance3D


# ------------------------------------------------------------------ the live game's rules

static func tolls(from: float, to: float) -> bool:
	var by := fmod(to - from + 24.0, 24.0) # to the letter: a toll on the very edge is heard once and not twice
	return by > 0.0 and by <= 0.2 and GameData.story.tolls.any(func(h: float) -> bool:
		var off := fmod(h - from + 24.0, 24.0)
		return off > 0.0 and off <= by)


## Whether her second bowl is on the table: it is laid before a toll and taken off when the mine goes quiet.
static func bowl_laid(hour: float, since: float, first: bool) -> bool:
	if since < GameData.story.quiet:
		return true
	return first or since >= GameData.story.hush and GameData.story.tolls.any(func(h: float) -> bool: return h > hour and h - hour <= GameData.story.laid_for)


## Which of her talks she gives.
static func wife_says(beats: Array[String], cookie_down: bool) -> String:
	if beats.has("home") and (not cookie_down or beats.has("hand")):
		return "home"
	if cookie_down:
		return "hand" if beats.has("hand") else "print"
	for b: String in ["lunch", "knocks", "bowl"]:
		if beats.has(b):
			return b
	return "first"


## The first time ore gives, something answers.
func struck(at: Vector2, over := 0.0) -> void:
	if _knocking < 0.0 and not _lived("knocks"):
		_knocking = 0.0
		_from = at
		_over = over
		_live("knocks")


## The bank has come down: the digging is there to be found.
func slipped() -> bool:
	return _lived("knocks") and _knocking < 0.0


## `a`: {x, z, cam_x, cam_z} on the web's map, the hour, whether the hero is being played (nobody talks, no page is open), whether
## the screen is quiet, and whether Cookie is down.
func step(dt: float, a: Dictionary) -> void:
	var here := Vector2(a.x, a.z)
	var eye := Vector2(a.cam_x, a.cam_z)
	var bell := Vector2(_tale.set.bell[0], _tale.set.bell[2])
	var was := _since
	_since += dt

	# by the world's clock, and once soon after somebody new comes to stand by it
	var first := not _lived("bell")
	var by_bell: bool = here.distance_to(bell) < _play.NEAR_BELL
	if first and by_bell and a.playing:
		near_bell += dt
	var due := _hour >= 0.0 and tolls(_hour, a.hour)
	_hour = a.hour
	if _since > _tale.hush if due else first and by_bell and a.playing and a.get("quiet", true) and near_bell > _tale.firstToll and _since > 20.0:
		_since = 0.0
		var far := here.distance_to(bell)
		_toll(maxf(0.0, 1.0 - far / 110.0) ** 1.5, first and far < _play.NEAR_BELL and a.playing)
		if far < _play.NEAR_BELL:
			_pulse = 0.0
			if a.playing:
				_say(_tale.words.toll)
				_live("bell")

	# no hand is on it: dust jumps off the bell and out of the ground below, three times
	if _pulse >= 0.0:
		var before := _pulse
		_pulse += dt
		for t: float in [0.05, 0.95, 1.85]:
			if before < t and _pulse >= t:
				_dust(9, bell, _tale.set.bell[1] - 0.6, 1.1, 0.16)
				_dust(14, bell, 0.1, 2.2, 0.26)
				_ripple(bell, 3.4)
		if _pulse > 2.0:
			_pulse = -1.0

	var bowl := Vector2(_tale.set.bowl[0], _tale.set.bowl[2])
	var laid := bowl_laid(a.hour, _since, first)
	if not first and was < _tale.quiet and _since >= _tale.quiet and eye.distance_to(bowl) < 30.0:
		_lift(true)
		if a.playing:
			_say(_tale.words.quiet)
	if was < _tale.quiet + 1.6 and _since >= _tale.quiet + 1.6:
		_lift(false)
	bowl_out = (laid or _since < _tale.quiet + 0.7) and eye.distance_to(bowl) < 32.0

	_knock(dt)
	hand_seen = a.cookie and eye.distance_to(Vector2(_tale.set.print[0], _tale.set.print[2])) < 45.0
	var digging := Vector2(_tale.digging.x, _tale.digging.z)
	digging_seen = slipped() and eye.distance_to(digging) < 90.0

	# Tanic's lead, noted a few seconds after the talk so that it does not talk over what was just learned
	if a.playing and not _lived("edge") and _heard("edge"):
		_edged += dt
		if _edged > 4.0:
			_live("edge")
			if not _lived("knocks"):
				_say(_remembered())
	_tin(dt, a, here, eye)
	_lead(a, here, eye, digging)


## Three knocks where the ore gave, then the bank slips.
func _knock(dt: float) -> void:
	if _knocking < 0.0:
		return
	var before := _knocking
	_knocking += dt
	for i: int in _play.KNOCKS.size():
		if before < _play.KNOCKS[i] and _knocking >= _play.KNOCKS[i]:
			_dust(16, _from, _over + 0.1, 2.4, 0.24)
			_ripple(_from, 2.6 + i * 0.5, _over)
			_shake(0.16)
			if i == 0:
				_say(_tale.words.knocks)
	if _knocking >= _play.SLIP:
		_knocking = -1.0
		_say(_tale.words.bank)
		_dust(40, Vector2(_tale.digging.x, _tale.digging.z), 0.9, 3.2, 0.5)


## The lid: searched for in the ruts by standing there, held up where it can be seen, and taken home.
func _tin(dt: float, a: Dictionary, here: Vector2, eye: Vector2) -> void:
	var ruts := Vector2(_tale.lid.x, _tale.lid.z)
	if _lived("lunch") and not _lived("lid"):
		# what has been turned over stays turned over, whatever carries one out of the ring
		if not a.playing or here.distance_to(ruts) >= 1.6:
			if a.playing:
				if _searching and _sought < _play.SEARCH:
					_say(_tale.words.keep)
				_searching = false
		else:
			var before := _sought
			_sought += dt
			if not _searching:
				_say(_tale.words.search)
			_searching = true
			if floori(before / 0.4) != floori(_sought / 0.4):
				_dust(10, ruts, 0.1, 1.2, 0.18)
			if _sought >= _play.SEARCH:
				_live("lid")
				_say(_tale.words.found)
				_held = _play.HELD
	if _lived("lid") and not _lived("home") and a.playing and here.distance_to(Vector2(_tale.wifeAt.x, _tale.wifeAt.z)) < 2.4:
		_live("home")
		_say(_tale.words.home)
		_held = 0.0
	ring_seen = _lived("lunch") and not _lived("lid") and eye.distance_to(ruts) < 14.0
	filled = floori(minf(1.0, _sought / _play.SEARCH) * _play.RING)
	_held = maxf(0.0, _held - dt)
	lid = {}
	if _held > 0.0:
		var t: float = _play.HELD - _held
		lid = {"at": Vector3(a.x, _high(here) + 0.5 + minf(1.0, t * 2.5) * 1.45, a.z), "turn": Vector3(1.1, t * 2.0, 0), "size": 2.2}
	elif _lived("home"):
		var stool := Vector2(_tale.set.stool[0], _tale.set.stool[2])
		if eye.distance_to(stool) < 32.0:
			lid = {"at": Vector3(stool.x, _high(stool) + _tale.set.stool[1], stool.y), "turn": Vector3(0, _tale.set.face + 0.3, 0), "size": 1.15}
	elif _lived("lunch") and not _lived("lid") and eye.distance_to(ruts) < 45.0:
		lid = {"at": Vector3(ruts.x, _high(ruts) + 0.32, ruts.y), "turn": Vector3(0.95, -0.6, 0.25), "size": 2.0}


## One light, over the next thing to do, and its line under the task once it is near enough to walk to.
func _lead(a: Dictionary, here: Vector2, eye: Vector2, digging: Vector2) -> void:
	var what := ""
	var at := Vector2.ZERO
	if not _lived("lunch"):
		if slipped():
			what = "bank"
			at = digging
		elif _knocking < 0.0 and _lived("edge") and _heard("pick"):
			what = "copper"
			at = copper
	elif not _lived("lid"):
		what = "ruts"
		at = Vector2(_tale.lid.x, _tale.lid.z)
	elif not _lived("home"):
		what = "wife"
		at = Vector2(_tale.wifeAt.x, _tale.wifeAt.z)
	# over the ring and the ore it goes as one steps up, so that who is there can see what they do
	var under: bool = what in ["ruts", "copper"] and a.playing and here.distance_to(at) < 2.2
	light = {}
	if what and eye.distance_to(at) < 90.0 and not under:
		light = {"x": at.x, "z": at.y, "tall": 2.0 if what == "copper" else 1.0}
	words = what if light and here.distance_to(at) < (40.0 if what == "copper" else 60.0) else ""


# ------------------------------------------------------------------ what it does to the game; a test listens here instead

func _lived(beat: String) -> bool:
	return main.player.progress.beats.has(beat)


func _live(beat: String) -> bool:
	return main.player.progress.live(beat)


func _heard(what: String) -> bool:
	if what == "edge":
		return main.player.progress.marks.has("ember")
	return main.player.bag.stacks.any(func(s: Dictionary) -> bool: return str(s.def).ends_with("_pick"))


func _say(text: String) -> void:
	main.hud.say(text, 6.0)


func _toll(loud: float, first: bool) -> void:
	_swing = 3.0
	if not first and loud > 0.0:
		Sound.play(&"second_bell", Sound.toward(main.world.bell + Vector3(0, 3, 0)), loud)


func _dust(n: int, at: Vector2, up: float, speed: float, size: float) -> void:
	Fx.burst(n, _spot(at, up), speed, DUST, 1.3, size, 0.7, 1.6)


func _ripple(at: Vector2, wide: float, up := 0.0) -> void:
	Fx.ring(_spot(at, up), wide, RIPPLE, 0.9)


func _shake(how: float) -> void:
	Fx.shake_by(how)
	Pad.rumble(0.35, 0.1, 0.18)


## Her arms as she lifts the bowl.
func _lift(on: bool) -> void:
	main.story.people[WIFE].gesture = on


func _high(at: Vector2) -> float:
	return _spot(at).y


static func _remembered() -> String:
	return Story.said("secondBellPrompts", 3)


# ------------------------------------------------------------------ in the game

func _ready() -> void:
	main = get_parent() as Main
	main.player.mined.connect(_on_dug)
	main.world.site.dug.connect(func(r: Dictionary, where: Vector3) -> void:
		if where.distance_to(main.player.global_position) < FRIEND:
			_on_dug(r, where))
	var turn: float = _tale.digging.face
	_stone = Vector2(_tale.set.stone[0], _tale.set.stone[1])
	var shapes: Node = (load("res://art/places/second_bell.glb") as PackedScene).instantiate()
	var bell := Vector2(_tale.set.bell[0], _tale.set.bell[2])
	var wife := Vector2(_tale.wifeAt.x, _tale.wifeAt.z)
	var ruts := Vector2(_tale.lid.x, _tale.lid.z)
	_part(shapes, "frame", bell, 0.0)
	_part(shapes, "laid", wife, 0.0)
	_part(shapes, "ruts", ruts, 0.0)
	_bell = Node3D.new()
	add_child(_bell)
	_bell.position = _spot(bell, _tale.set.bell[1])
	_bell.rotation.y = PI
	var ringing := _part(shapes, "bell", bell, 0.0)
	ringing.reparent(_bell, false)
	ringing.transform = Transform3D()
	var bronze := StandardMaterial3D.new()
	bronze.vertex_color_use_as_albedo = true
	bronze.vertex_color_is_srgb = true
	bronze.metallic = 0.9
	bronze.roughness = 0.36
	ringing.material_override = bronze
	# this house is a hand's breadth slimmer than the live one: the chalk lies on its post, and not in the air before it
	var print_ := Vector2(_tale.set.print[0], _tale.set.print[2]) - 0.12 * Vector2(sin(_tale.set.face), cos(_tale.set.face))
	_part(shapes, "hand", print_, _tale.set.face, _tale.set.print[1])
	_part(shapes, "digging", Vector2(_tale.digging.x, _tale.digging.z), turn)
	var beam := _part(shapes, "light", Vector2.ZERO, 0.0)
	beam.material_override = _glow()
	beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	shapes.free()
	_table()
	_gold(ruts)
	for p: Array in _tale.set.posts:
		_post(self, _spot(Vector2(p[0], p[1])), p[2], 4.4)
	var t: Array = _tale.set.table
	Kit.block(self, Vector3(t[2], 0.8, t[3]), _spot(Vector2(t[0], t[1]), 0.4), t[4] + PI)
	# the digging is solid once it is there
	_mound = StaticBody3D.new()
	add_child(_mound)
	_mound.position = _spot(Vector2(_tale.digging.x, _tale.digging.z))
	var way := Basis(Vector3.UP, turn + PI)
	_post(_mound, way * Vector3(0, 0, -0.9), 1.75, 2.0)
	_post(_mound, way * Vector3(0, 0, 1.95), 0.62, 0.4)
	_mound.process_mode = Node.PROCESS_MODE_DISABLED
	_mound.disable_mode = CollisionObject3D.DISABLE_MODE_REMOVE
	_show(0.0)


## A new journey, or another one: nothing of the last one's is left hanging.
func begin() -> void:
	near_bell = 0.0
	_hour = -1.0
	_since = INF
	_pulse = -1.0
	_knocking = -1.0
	_sought = 0.0
	_searching = false
	_held = 0.0
	_edged = 0.0
	_swing = 0.0
	_rope_seen = false
	_lift(false)


func _process(dt: float) -> void:
	var p: VillageHero = main.player
	var at := p.global_position
	var eye := p.camera.global_position
	var said := words
	step(dt, {"x": -at.x, "z": -at.z, "cam_x": -eye.x, "cam_z": -eye.z, "hour": Game.hour, "quiet": main.hud.quiet(),
		"playing": main._lines.is_empty() and main.hud.screen == "" and p.hp > 0.0, "cookie": p.progress.flags.has("cookie")})
	if words != said:
		main._objective()
	_show(dt)


func _show(dt: float) -> void:
	_age += dt
	_swing = maxf(0.0, _swing - dt)
	_bell.rotation.x = sin(_age * 7.0) * 0.45 * _swing / 3.0 if _swing > 0.0 else sin(_age * 0.6) * 0.02
	_parts.bowl.visible = bowl_out
	_parts.hand.visible = hand_seen
	_parts.digging.visible = digging_seen
	_mound.process_mode = Node.PROCESS_MODE_INHERIT if slipped() else Node.PROCESS_MODE_DISABLED
	_parts.light.visible = not light.is_empty()
	if light:
		_parts.light.position = _spot(Vector2(light.x, light.z), 0.4)
		_parts.light.scale.y = light.tall
		_parts.light.rotation.y = fmod(_age / 2.6, TAU)
	_parts.lid.visible = not lid.is_empty()
	if lid:
		var web: Vector3 = lid.at
		_parts.lid.transform = Transform3D(Basis(Vector3.UP, PI) * Basis.from_euler(lid.turn, EULER_ORDER_XYZ).scaled(Vector3.ONE * lid.size), Vector3(-web.x, web.y, -web.z))
	_parts.ring.visible = ring_seen
	_ring.visible = ring_seen and filled > 0
	_ring.multimesh.visible_instance_count = filled
	# the ground shakes under the eye while it knocks
	if _knocking >= 0.0 or main.player.camera.h_offset != 0.0:
		var k := Fx.shake * 0.6 if _knocking >= 0.0 else 0.0
		main.player.camera.h_offset = (randf() - 0.5) * k
		main.player.camera.v_offset = (randf() - 0.5) * k


## Ore that gives in the hill, under our own pick or a friend's beside us.
func _on_dug(r: Dictionary, where: Vector3) -> void:
	if r.broke.has(DigField.COPPER) or r.broke.has(DigField.IRON):
		var at := Vector2(-where.x, -where.z)
		struck(at, where.y - _high(at))


## What X would do here, for Main._in_reach: {at, label, act} and its size, or {}.
func near(here: Vector3) -> Dictionary:
	var stone := _spot(_stone)
	var door := _spot(Vector2(_tale.set.door[0], _tale.set.door[2]))
	var well := _spot(WELL)
	if slipped() and here.distance_to(stone) < 2.4:
		return {"at": stone, "tall": 0.4, "wide": 0.8, "label": Story.said("secondBellPrompts", 0),
			"act": _read.bind(1, stone, _tale.words.lunch, "lunch")}
	if main.player.progress.flags.has("cookie") and here.distance_to(door) < 1.9:
		return {"at": door, "tall": 2.6, "wide": 0.9, "label": Story.said("secondBellPrompts", 4),
			"act": _read.bind(5, door, [_tale.words.hand], "hand")}
	if here.distance_to(main.world.bell) < 2.6:
		return {"at": main.world.bell, "label": Story.said("buildInteracts", 20 if _rope_seen else 21), "act": _at_the_bell}
	if here.distance_to(well) < 2.0:
		return {"at": well, "label": Story.said("buildInteracts", 23), "act": _drink}
	return {}


func _read(who: int, at: Vector3, lines: Array, beat: String) -> void:
	main._talk(Story.said("secondBellPrompts", who), at, lines, func() -> void:
		if _live(beat):
			_say(_remembered()))


## The rope first; after that a pebble.
func _at_the_bell() -> void:
	if _rope_seen:
		_swing = 3.0
		Sound.bell(0.3, 330.0, main.world.bell + Vector3(0, 3, 0))
		return
	_rope_seen = true
	var rope: Array = _tale.words.rope
	main._talk(Story.said("buildInteracts", 22), main.world.bell, rope if _lived("bell") else rope.slice(0, 1))


func _drink() -> void:
	var p: VillageHero = main.player
	var more := minf(DRINK, p.progress.max_hp() - p.hp)
	p.hp += more
	_say(Story.said("buildInteracts", 24) + str(roundi(more)) if more > 0.0 else Story.said("buildInteracts", 25))


## The miner's wife says what she knows of so far, and has shown her bowls.
func talk() -> void:
	var p: Progress = main.player.progress
	main._talk(GameData.npc(WIFE).name, main.story.people[WIFE].global_position, _tale.wife_says[wife_says(p.beats, p.flags.has("cookie"))], func() -> void: _live("bowl"))


# ------------------------------------------------------------------ the pieces

func _spot(web: Vector2, up := 0.0) -> Vector3:
	return main.story.places.ground(web) + Vector3(0, up, 0)


## One of the live game's shapes, with its colours in its corners. `turn` is the web's.
func _part(from: Node, what: String, at: Vector2, turn: float, up := 0.0) -> MeshInstance3D:
	var n := MeshInstance3D.new()
	n.mesh = (from.find_child(what, true, false) as MeshInstance3D).mesh
	n.material_override = Still.plain()
	n.position = _spot(at, up)
	n.rotation.y = turn + PI
	n.visibility_range_end = QuestPlaces.SEEN
	add_child(n)
	_parts[what] = n
	return n


## Her table with the bowl that stays and his stool; the bowl that goes; and the lid.
func _table() -> void:
	var coat := StandardMaterial3D.new()
	coat.albedo_texture = load("res://art/places/laid_table_coat.webp")
	coat.roughness = 0.92
	var tin := StandardMaterial3D.new()
	tin.vertex_color_use_as_albedo = true
	tin.metallic = 0.25
	tin.roughness = 0.55
	tin.cull_mode = BaseMaterial3D.CULL_DISABLED
	var t: Array = _tale.set.table
	for row: Array in [["laid_table", Vector2(t[0], t[1]), 0.0, coat], ["bowl", Vector2(_tale.set.bowl[0], _tale.set.bowl[2]), _tale.set.bowl[1], coat], ["lid", Vector2.ZERO, 0.0, tin]]:
		var n := MeshInstance3D.new()
		n.mesh = Models.mesh("places/" + row[0])
		n.material_override = row[3]
		n.position = _spot(row[1], row[2])
		n.rotation.y = t[4] + PI
		n.visibility_range_end = 60.0
		add_child(n)
		_parts[row[0]] = n


## Where to stand in the ruts: a faint ring on the ground, and a bright one that fills as the spoil is turned over.
func _gold(at: Vector2) -> void:
	var pieces: int = _play.RING
	for bright: bool in [false, true]:
		var inner := 1.38 if bright else 1.5
		var half := TAU / pieces / 2.0
		var quad := SurfaceTool.new()
		quad.begin(Mesh.PRIMITIVE_TRIANGLES)
		var mid := (inner + 1.62) / 2.0
		for p: Vector2 in [Vector2(-half, inner), Vector2(-half, 1.62), Vector2(half, 1.62), Vector2(-half, inner), Vector2(half, 1.62), Vector2(half, inner)]:
			quad.add_vertex(Vector3(sin(p.x) * p.y, 0, cos(p.x) * p.y - mid))
		var copies := MultiMesh.new()
		copies.transform_format = MultiMesh.TRANSFORM_3D
		copies.mesh = quad.commit()
		copies.instance_count = pieces
		for i in pieces:
			# each piece lies on the ground it covers, so that a slope never swallows half of the ring
			var way := Vector2.from_angle(TAU * i / pieces)
			var on := func(p: Vector2) -> Vector3: return _spot(at + p, 0.07) - _spot(at)
			var out: Vector3 = (on.call(way * 1.62) - on.call(way * inner)).normalized()
			var along: Vector3 = (on.call(way * mid + way.orthogonal() * 0.1) - on.call(way * mid - way.orthogonal() * 0.1)).normalized()
			var up := out.cross(along).normalized()
			copies.set_instance_transform(i, Transform3D(Basis(up.cross(out), up, out), on.call(way * mid)))
		var paint := _bare(Color(AMBER, 0.95 if bright else 0.3))
		paint.cull_mode = BaseMaterial3D.CULL_DISABLED
		var n := MultiMeshInstance3D.new()
		n.multimesh = copies
		n.material_override = paint
		n.position = _spot(at)
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(n)
		if bright:
			_ring = n
		else:
			_parts.ring = n


static func _bare(color: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	m.disable_fog = true
	m.albedo_color = color
	return m


static func _glow() -> StandardMaterial3D:
	var m := _bare(Color.WHITE)
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	return m


static func _post(to: Node3D, at: Vector3, wide: float, tall: float) -> void:
	var body: StaticBody3D = to if to is StaticBody3D else StaticBody3D.new()
	var shape := CollisionShape3D.new()
	var round_ := CylinderShape3D.new()
	round_.radius = wide
	round_.height = tall
	shape.shape = round_
	shape.position = at + Vector3(0, tall / 2.0, 0)
	body.add_child(shape)
	if body != to:
		to.add_child(body)
