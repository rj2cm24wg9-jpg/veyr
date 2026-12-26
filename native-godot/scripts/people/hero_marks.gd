class_name HeroMarks
extends Node3D
## What our own hero's weapon and shield show from behind, as in the browser game: the light a blade leaves in the air
## (engine/fx.ts, Trail), a crack that spreads over a tired guard, bursts when it breaks, and an amber glint for as long as a
## parry's riposte is there to take (combat/stagger.ts), with the body's own part in each. OwnHands shows the same in first person. It hangs from the hero's
## figure and only reads: Player decides what a blow did. A friend's guard cracks and breaks before our eyes as well, which it
## does not in the browser game (Charlie, 26 Dec 2026): Friend tells `strain` and `breaks` as it hears them.

const CUTS: Array[StringName] = [&"light1", &"light2", &"light3", &"heavy", &"charge"]
## Trail in engine/fx.ts and updateTrail in Game.ts
const POINTS := 16
const LIFE := 0.2
const LIGHT := Color("fff0dc")
const HEAVY := Color("ffc890")
## the arc where a blow lands (Flashes.arc): how long it is seen, how strong, how far round it goes either way
const ARC_LIFE := 0.16
const ARC_LIGHT := 0.7
const ARC_ROUND := 1.2
const ARC := Color("ffe6b8")
const ARC_COOKIE := Color("ffb0a0")
## the marks' places beside the body: over the shield arm, and over the sword drawn back
const SHIELD := Vector3(0.5, 1.25, 0.25)
const SWORD := Vector3(-0.55, 1.75, 0)

static var _marks: Dictionary[int, ArrayMesh] = {}

## how near a guard is to breaking, 0 sound to 1
var strain := 0.0

var _player: Player ## null for a friend's hero
var _figure: HeroFigure
var _air := MeshInstance3D.new()
var _ribbon := ImmediateMesh.new()
var _swept: Array[Vector3] = [] ## foot and point of the blade, newest first
var _ages: Array[float] = []
var _shade := Color.BLACK
var _on: Skeleton3D
var _acts := 0
var _at := 0.0 ## seconds into the blow
var _dt := 0.0
var _held := ""
var _foot := Vector3.ZERO ## the blade as it lies in the hand
var _point := Vector3.ZERO
var _arc := MeshInstance3D.new()
var _arc_paint := _glow()
var _arc_left := 0.0
var _arc_from := Transform3D.IDENTITY
var _arc_size := Vector3.ONE
var _mark := MeshInstance3D.new()
var _paint := _flat()
var _broken := 0.0 ## seconds left of a broken guard's stagger
var _rules: Dictionary = GameData.table("guard").blocking
var _times: Dictionary = GameData.table("combat").riposte


func _init(figure: HeroFigure, player: Player = null) -> void:
	name = "HeroMarks"
	_player = player
	_figure = figure
	_air.mesh = _ribbon
	_air.top_level = true
	_air.material_override = _glow()
	_mark.material_override = _paint
	_arc.mesh = _sickle()
	_arc.top_level = true
	_arc.material_override = _arc_paint
	for m: MeshInstance3D in [_air, _arc, _mark]:
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		m.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		m.hide()
		add_child(m)
	if player:
		player.hurt.connect(_met)


func _met(_n: int, how: String) -> void:
	if how == "parry":
		_broken = 0.0
	elif how == "block" and _player.stamina <= 0.01 * _player.progress.max_stamina():
		breaks(not _player.first_person)


## The guard is gone: `reel`, and they stagger.
func breaks(reel := true) -> void:
	_broken = _times.GUARD_BREAK_STAGGER
	if reel:
		_figure.play_for(&"guard_break", _broken)


func broken() -> bool:
	return _broken > 0.0


## It lies on the ground, or stands up again: whatever was, is over.
func forget() -> void:
	_broken = 0.0
	strain = 0.0


func _process(dt: float) -> void:
	if _player and _on != _figure.person.skeleton:
		_on = _figure.person.skeleton
		# the hand is where it will be drawn only once the bones have moved
		_on.skeleton_updated.connect(_sweep)
	if _acts != _figure.acts:
		_acts = _figure.acts
		_at = 0.0
	else:
		var was := _at
		_at += dt
		if was < _figure.act_lands and _at >= _figure.act_lands and _cuts():
			_flash_arc()
	if _arc_left > 0.0:
		_arc_left -= dt
		_show_arc()
	_dt += dt
	_broken = maxf(0.0, _broken - dt)
	_show_guard()


# ----------------------------------------------------------------------------------------------------------- blade

## Is the blade cutting now? From a little before the blow lands to a little after it.
func cutting() -> bool:
	var f := _figure
	if not _cuts():
		return false
	var lands := f.act_lands / f.act_for
	var t := _at / f.act_for
	return t > lands * 0.45 and t < minf(0.95, lands + 0.3)


## A blow with something that cuts the air, seen from outside.
func _cuts() -> bool:
	return _player and not _player.first_person and _player.hp > 0.0 and _figure.act_for > 0.0 and CUTS.has(_figure.act) and _measure()


## The blow lands: an arc of light over all it reaches, bright at the edge that leads. It stays where it was struck.
func _flash_arc() -> void:
	var it := GameData.item(_held)
	var down := _figure.act in [&"light3", &"heavy", &"charge"]
	var turned := Vector3(0.95, -PI / 2, PI / 4) if down else Vector3(-PI / 2, 0, -PI / 2)
	_arc_from = _figure.global_transform.orthonormalized() * Transform3D(Basis.from_euler(turned), Vector3(0, 1.15, 0))
	var wide := float(it.get("range", 2.0)) * 0.8
	_arc_size = Vector3(wide, -wide if down or _figure.act == &"light2" else wide, wide)
	_arc_paint.albedo_color = ARC_COOKIE if _held == "wpn_cookie_blade" else ARC
	_arc_left = ARC_LIFE
	_show_arc()


func _show_arc() -> void:
	_arc.visible = _arc_left > 0.0 and not _player.first_person
	var t := 1.0 - maxf(0.0, _arc_left) / ARC_LIFE
	_arc.global_transform = _arc_from.scaled_local(_arc_size * (1.0 + 0.15 * t / absf(_arc_size.x)))
	_arc_paint.albedo_color.a = (1.0 - t) * ARC_LIGHT


## A ring's piece, clear toward the hand and at its tail.
static func _sickle() -> ArrayMesh:
	var at := PackedVector3Array()
	var light := PackedColorArray()
	var order := PackedInt32Array()
	for i in 21:
		var along := i / 20.0
		for k in 4:
			var out := k / 3.0
			var way := Vector2.from_angle((along * 2.0 - 1.0) * ARC_ROUND) * lerpf(0.62, 1.0, out)
			at.append(Vector3(way.x, way.y, 0))
			light.append(Color(1, 1, 1, pow(out, 1.3) * pow(along, 1.2) * minf(1.0, (1.0 - along) * 9.0)))
			if i < 20 and k < 3:
				var n := i * 4 + k
				order.append_array([n, n + 1, n + 4, n + 1, n + 5, n + 4])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = at
	arrays[Mesh.ARRAY_COLOR] = light
	arrays[Mesh.ARRAY_INDEX] = order
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh


## The far end of what is held, and a third of the way to it. False for empty hands, and for a bow, which cuts nothing.
func _measure() -> bool:
	var it := _figure.person.in_hand()
	if it == null or GameData.item(it.name).get("family") == "bow":
		return false
	if _held == it.name:
		return true
	_held = it.name
	var box := AABB()
	for n: Node in it.get_children():
		if n is MeshInstance3D:
			var b := (n as MeshInstance3D).transform * (n as MeshInstance3D).mesh.get_aabb()
			box = b if box.size == Vector3.ZERO else box.merge(b)
	var along := box.size.max_axis_index()
	_point = box.get_center()
	_foot = _point
	var far := box.end[along] if absf(box.end[along]) > absf(box.position[along]) else box.position[along]
	_point[along] = far
	_foot[along] = far * 0.3
	return true


func _sweep() -> void:
	for i in _ages.size():
		_ages[i] += _dt
	_dt = 0.0
	while not _ages.is_empty() and (_ages[-1] > LIFE or _player.first_person):
		_drop()
	if cutting():
		var hand := _figure.person.in_hand().global_transform
		_swept.push_front(hand * _point)
		_swept.push_front(hand * _foot)
		_ages.push_front(0.0)
		if _ages.size() > POINTS:
			_drop()
		var heavy := _figure.act == &"heavy" or _figure.act == &"charge"
		_shade = HEAVY.srgb_to_linear() * 0.7 if heavy else LIGHT.srgb_to_linear() * 0.45
	_air.visible = _ages.size() > 1
	_ribbon.clear_surfaces()
	if not _air.visible:
		return
	_ribbon.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	for i in _ages.size():
		var a := pow(1.0 - _ages[i] / LIFE, 2.0)
		_ribbon.surface_set_color(Color(0, 0, 0, 0))
		_ribbon.surface_add_vertex(_swept[i * 2])
		_ribbon.surface_set_color(Color(_shade.r * a, _shade.g * a, _shade.b * a, a))
		_ribbon.surface_add_vertex(_swept[i * 2 + 1])
	_ribbon.surface_end()


func _drop() -> void:
	_ages.pop_back()
	_swept.resize(_ages.size() * 2)


static func _glow() -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.vertex_color_use_as_albedo = true
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.disable_fog = true
	return m


# ----------------------------------------------------------------------------------------------------------- guard

func _show_guard() -> void:
	var broke := _broken > 0.0
	var answer := _player._answer / float(_times.RIPOSTE_WINDOW) if _player else 0.0
	if _player:
		strain = clampf(1.0 - _player.stamina / _player.progress.max_stamina() / float(_rules.CRACKS), 0.0, 1.0) if _player.blocking else 0.0
	var most: int = _rules.CRACK.size()
	var grown := most if broke else ceili(sqrt(strain) * most)
	var since := float(_times.RIPOSTE_WINDOW) - _player._answer if answer > 0.0 and not broke else 9.0
	var reeled := 1.0 - _broken / float(_times.GUARD_BREAK_STAGGER)
	_figure.person.brace(0.0 if broke else strain,
		minf(1.0, since / 0.04) * (1.0 - smoothstep(0.14, 0.4, since)),
		smoothstep(0.05, 0.2, since) if since < 9.0 else 0.0,
		minf(1.0, reeled / 0.1) * (1.0 - smoothstep(0.55, 1.0, reeled)) if broke else 0.0)
	_mark.visible = (not _player or not _player.first_person and _player.hp > 0.0) and (grown > 0 or answer > 0.0)
	if not _mark.visible:
		return
	_paint.albedo_color.a = 1.0
	if answer > 0.0 and not broke:
		_mark.mesh = _drawn(0)
		_mark.position = SWORD
		_mark.scale = Vector3.ONE * 0.4 * (0.4 + 0.6 * answer)
		return
	# it grows in place while the guard holds, then bursts
	_mark.mesh = _drawn(grown)
	_mark.position = SHIELD
	_mark.scale = Vector3.ONE * 0.75
	if broke:
		_mark.scale = Vector3.ONE * 0.78 * (1.0 + 0.3 * (1.0 - pow(1.0 - reeled, 3.0)))
		_paint.albedo_color.a = 1.0 - smoothstep(0.5, 1.0, reeled)


## The crack's first `n` slivers, soot under ember; for 0 the four-pointed glint, amber on soot.
func _drawn(n: int) -> ArrayMesh:
	if _marks.has(n):
		return _marks[n]
	var s: Dictionary = GameData.table("guard").stagger
	var at := PackedVector3Array()
	var colours := PackedColorArray()
	for coat: int in 2:
		var under := coat == 0
		if n == 0:
			var grow := 0.045 if under else 0.0
			for i in 4:
				var way := Vector2.from_angle(i * PI / 2 + 0.3)
				var side := way.orthogonal() * (0.1 + grow * 0.7)
				var far := way * ((0.62 if i % 2 else 1.0) + grow * 1.6)
				for v: Vector2 in [far, side, -side]:
					at.append(Vector3(v.x, v.y, 0))
		else:
			var over := 0.07 if under else 0.0
			var wide := 0.085 if under else 0.042
			for i: int in s.SPREAD.slice(0, n):
				var c: Array = _rules.CRACK[i]
				var a := Vector2(c[0], c[1])
				var b := Vector2(c[2], c[3])
				var way := (b - a).normalized()
				var side := way.orthogonal() * wide
				var middle := (a + b) / 2.0
				a -= way * over
				b += way * over
				for v: Vector2 in [a, middle - side, middle + side, middle + side, middle - side, b]:
					at.append(Vector3(v.x, v.y, 0))
		var colour := Color(_rules.SOOT if under else s.AMBER if n == 0 else _rules.EMBER)
		while colours.size() < at.size():
			colours.append(colour)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = at
	arrays[Mesh.ARRAY_COLOR] = colours
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	_marks[n] = mesh
	return mesh


static func _flat() -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	m.billboard_keep_scale = true
	m.no_depth_test = true
	m.disable_fog = true
	m.render_priority = 9
	return m
