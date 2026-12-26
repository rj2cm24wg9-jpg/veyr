class_name OwnHands
extends Node3D
## Our own two hands and what they hold, in first person: the browser game's hands and moves (web/src/game/engine/firstPerson.ts,
## and the raised shield of combat/blocking.ts). They hang from the player's camera. Their material draws them at an angle of
## their own, whatever field of view is chosen, and nearer than they are, so that no wall cuts them. Nothing here decides
## anything: HeroFigure says what is worn, held and done, Player whether a blow was held off.

const ANGLE := 62.0
## How much nearer than they are, for the depth only: a blade is then never further off than the wall we stand against.
const NEARER := 0.4
## A guard below this part of our breath sinks.
const TIRED := 0.55
## what each suit (PersonCut.SUITS) is painted in, from art/heroes/*_base.webp: its gauntlets, their dark and their light, its sleeves
const WORN: Dictionary[String, Array] = {
	"l": [Color("422416"), Color("3b1f11"), Color("4c2b1a"), Color("2d291b")],
	"i": [Color("3d3634"), Color("2a1e16"), Color("4d4c4e"), Color("494546")],
	"s": [Color("67696d"), Color("221811"), Color("90949a"), Color("7a7e83")],
	"h": [Color("211b18"), Color("1a140f"), Color("2f2a28"), Color("3d3835")],
	"g": [Color("3e3c38"), Color("1a1412"), Color("635d4e"), Color("64625e")],
	"b": [Color("222326"), Color("0b0b0e"), Color("383c3f"), Color("3e3d37")],
	"z": [Color("734f2f"), Color("472413"), Color("9e7347"), Color("7d5732")],
	"v": [Color("808286"), Color("1e1511"), Color("c2c8cd"), Color("959ea0")],
	"o": [Color("857a6c"), Color("431a0f"), Color("c1c1b7"), Color("c3bfae")],
}
const BELT := Color("3c2a1c")
const BUCKLE := Color("916746")

static var _cloth: StandardMaterial3D
static var _near: Dictionary[Material, Material] = {}

var left := Node3D.new()
var right := Node3D.new()

var _player: Player
var _figure: HeroFigure
var _arm_l := _thing()
var _arm_r := _thing()
var _hand_l := _thing()
var _hand_r := _thing()
var _weapon := _thing()
var _shield := _thing()
var _made := "" ## what the hands and sleeves were last made for
var _main := ""
var _off := ""
var _family := ""
var _ready_by := 0.0
var _guard := 0.0
var _parry := 0.0
var _kick := 0.0
var _tired := 0.0
var _breath := 1.0
var _sway := 0.0
var _yaw := 0.0
var _stride := 0.0
var _phase := 0.0
var _acts := 0
var _at := 0.0 ## seconds into what the hands are doing


func _init(player: Player) -> void:
	name = "OwnHands"
	_player = player
	_figure = player.figure
	for n: Node3D in [left, right, _arm_l, _arm_r]:
		add_child(n)
	left.add_child(_hand_l)
	right.add_child(_hand_r)
	left.add_child(_shield)
	_shield.basis = Basis(Vector3.UP, PI - 0.45).scaled(Vector3.ONE * 0.83) # its face is for whoever stands before us
	right.add_child(_weapon)
	player.hurt.connect(func(_n: int, how: String) -> void:
		if how == "parry":
			_parry = 1.0
		elif how == "block": # a bigger blow costs more breath
			_kick = minf(1.6, 0.8 + maxf(0.0, _breath - _breath_now()) * 2.5))
	hide()


static func _thing() -> MeshInstance3D:
	var n := MeshInstance3D.new()
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	return n


func _process(dt: float) -> void:
	var seen := _player.first_person and _player.hp > 0.0 and _player.camera.current
	if seen != visible:
		visible = seen
		_ready_by = 0.0
		_guard = 0.0
		_parry = 0.0
		_kick = 0.0
		_sway = 0.0
		_yaw = global_rotation.y
	if seen:
		_equip()
		pose(dt)


func _equip() -> void:
	var now := str(_figure.look) + _figure.worn(&"chest") + _figure.worn(&"hands")
	if now != _made:
		_made = now
		var skin := PersonLook.skin(_figure.look)
		var coat := PersonLook.coat(_figure.look)
		_hand_r.mesh = _hand(skin, false)
		_hand_l.mesh = _hand(skin, true)
		_arm_l.mesh = _sleeve(skin, coat)
		_arm_r.mesh = _arm_l.mesh
	if _figure.main_held != _main:
		_main = _figure.main_held
		_family = str(GameData.item(_main).get("family", "")) if _main else ""
		_put(_weapon, _main)
		_weapon.reparent(left if _family == "bow" else right, false)
	if _figure.off_held != _off:
		_off = _figure.off_held
		_put(_shield, _off)
	_shield.visible = _family != "bow"


## The same shape as in the third person, in materials of its own.
static func _put(on: MeshInstance3D, item: String) -> void:
	on.mesh = Held.shape(item) if item else null
	if on.mesh:
		for i in on.mesh.get_surface_count():
			on.set_surface_override_material(i, _nearer(on.mesh.surface_get_material(i)))


static func _nearer(m: Material) -> Material:
	if not _near.has(m):
		var own: BaseMaterial3D = m.duplicate()
		own.use_fov_override = true
		own.fov_override = ANGLE
		own.use_z_clip_scale = true
		own.z_clip_scale = NEARER
		_near[m] = own
	return _near[m]


func pose(dt: float) -> void:
	var size := get_viewport().get_visible_rect().size
	var aspect := size.x / maxf(size.y, 1.0)
	var k := 1.0 - exp(-dt * 18.0)
	var turn := wrapf(global_rotation.y - _yaw, -PI, PI)
	_yaw = global_rotation.y
	_sway = clampf((_sway + turn * 0.09) * (1.0 - k), -0.038, 0.038)
	_ready_by += (1.0 - _ready_by) * k
	_guard += (float(_player.blocking) - _guard) * k
	_parry = maxf(0.0, _parry - dt * 4.0)
	_kick = maxf(0.0, _kick - dt * 4.5)
	_breath = _breath_now()
	_tired += ((clampf(1.0 - _breath / TIRED, 0.0, 1.0) if _player.blocking else 0.0) - _tired) * (1.0 - exp(-dt * 6.0))
	var speed := Vector2(_player.velocity.x, _player.velocity.z).length()
	var running := speed > GameData.walk_speed * 1.1
	_stride += (minf(1.0, speed / GameData.walk_speed) - _stride) * (1.0 - exp(-dt * 10.0))
	_phase = wrapf(_phase + _cadence(speed, running) * PI * dt, 0.0, TAU)

	if _figure.acts != _acts:
		_acts = _figure.acts
		_at = 0.0
	_at += dt
	var act := _figure.act if _at < _figure.act_for else &""
	var t := minf(1.0, _at / maxf(0.01, _figure.act_for))
	var peak := clampf(_figure.act_lands / maxf(0.01, _figure.act_for), 0.22, 0.8)
	var contact := smoothstep(0.0, 1.0, (t / peak - 0.35) / 0.65) if t < peak else 1.0 - smoothstep(0.0, 1.0, (t - peak) / (1.0 - peak))
	var wind := sin(PI * minf(1.0, t / peak))
	var bow := _family == "bow"
	var tool := _family in ["axe", "pick"]
	var swing := act in [&"light1", &"light2", &"heavy", &"mine"]
	var cut := swing and not bow
	var thrust := _family in ["dagger", "spear", "fists", ""]
	var hit := contact if cut else 0.0
	var lift := wind if cut else 0.0
	var back := act == &"light2"
	var reach := contact if act == &"gather" else 0.0
	var left_hit := hit if back and _family in ["fists", ""] else 0.0
	var right_hit := hit - left_hit
	# the same centre of aim on a narrow screen, and room there for a long blade
	var narrow := 1.0 - smoothstep(0.0, 1.0, (aspect - 0.48) / 0.64)
	var side := minf(0.36, aspect * 0.205 + 0.078 * narrow)
	var run := _stride if running else 0.0
	var rock := _stride * (0.009 + 0.009 * run)
	var sway := _sway + sin(_phase) * rock
	var y := -0.195 - 0.125 * narrow - (1.0 - _ready_by) * 0.24 + cos(_phase * 2.0) * rock - run * 0.032
	if act in [&"dodge", &"hurt"]:
		y -= sin(t * PI) * 0.14
	var brace := 0.0 if bow else _guard
	var l := Vector3(-side * (1.0 - 0.66 * maxf(maxf(brace, reach), left_hit)) + sway,
			y + (0.046 if bow else -0.016) + brace * 0.112 + _parry * 0.062 + left_hit * 0.154 + reach * 0.075,
			-0.49 - reach * 0.25 - left_hit * 0.26 - _parry * 0.12)
	var l_turn := Vector3(-0.18, 0.0, 0.26) if bow else Vector3(-0.36 - reach * 0.55, -0.32, -0.28 - _parry * 0.44)
	var arc := not tool and not thrust and act != &"heavy"
	var r := Vector3(side * (1.0 - right_hit * (1.37 if arc else 0.74) - 0.48 * _guard) + sway,
			y + 0.13 * lift + (0.07 if tool else 0.14) * right_hit + _guard * 0.095,
			-0.51 - right_hit * 0.22 + 0.075 * lift)
	var r_turn := Vector3(-0.56 + lift * 0.48 - right_hit * (0.95 if thrust else 0.93) - reach * 0.45,
			0.2 - right_hit * 0.31 - 0.18 * narrow,
			0.18 - 0.115 * narrow + (-1.0 if back else 1.0) * (lift * -0.62 + (1.12 if arc else 0.22) * right_hit) + _guard * 0.67)
	if _off and not bow:
		# held low and to the left, so that whoever strikes shows over the rim; the sword waits on its own side
		var g := _guard
		var struck := _kick * _kick * g
		var swept := _parry * _parry
		l = l.lerp(Vector3(-0.36 * side, -0.41 - 0.08 * narrow, -0.56), g)
		l_turn = l_turn.lerp(Vector3(-0.3, 0.45, 0.3), g)
		r = r.lerp(Vector3(1.08 * side, -0.18 - 0.12 * narrow, -0.5), g)
		r_turn = r_turn.lerp(Vector3(-0.56, 0.2, -0.2), g)
		# a blow drives it back, a tired arm lets it sink, a parry throws it out and across
		l += Vector3(swept * side * 0.55, -struck * 0.035 - _tired * 0.13 * g + swept * 0.09, struck * 0.09 - swept * 0.14)
		l_turn += Vector3(struck * 0.2 - _tired * 0.12 * g, 0.0, -struck * 0.1 - _tired * 0.3 * g - swept * 0.55)
		_shield.position = Vector3(-0.06 + 0.03 * g, -0.035 + 0.22 * g, -0.075)
	left.transform = Transform3D(_turned(l_turn), l)
	right.transform = Transform3D(_turned(r_turn), r)
	_weapon.basis = _turned(Vector3(0.0 if bow else -0.32, PI if bow else -0.6 if tool else 0.28, 0.0))
	var back_by := 0.38 * narrow
	position.z = -back_by
	_reach(left, _arm_l, -minf(0.47, aspect * 0.32 + back_by * 0.42))
	_reach(right, _arm_r, minf(0.47, aspect * 0.32 + back_by * 0.42))


## Three.js turns by x, then y, then z of its own axes.
static func _turned(by: Vector3) -> Basis:
	return Basis.from_euler(by, EULER_ORDER_XYZ)


func _breath_now() -> float:
	return _player.stamina / maxf(_player.progress.max_stamina(), 1.0)


## Steps a second.
static func _cadence(speed: float, running: bool) -> float:
	if speed < 0.05:
		return 0.0
	return 1.65 + clampf(speed / 1.7, 0.0, 1.0) * 0.8 + clampf((speed - 1.7) / 1.4, 0.0, 1.0) * 1.3 + (0.35 if running else 0.0)


static func _reach(hand: Node3D, arm: Node3D, elbow_x: float) -> void:
	var wrist := hand.transform * Vector3(0, 0, 0.078)
	var way := Vector3(elbow_x, -0.5, -0.01) - wrist
	arm.transform = Transform3D(Basis(Quaternion(Vector3.BACK, way.normalized())) * Basis.from_scale(Vector3(1, 1, maxf(1.0, way.length() / 0.5))), wrist)


func _hand(skin: Color, mirrored: bool) -> ArrayMesh:
	var on := Sweep.new(mirrored)
	var cuff: Array = WORN.get(_figure.worn(&"hands"), [])
	if cuff:
		skin = cuff[0]
	on.sweep(skin, [[.023, 0, -.039, .005, .03], [.035, 0, -.026, .017, .048], [.037, 0, .009, .019, .052],
			[.026, -.002, .042, .031, .049], [.012, -.005, .069, .035, .043], [0, 0, .1, .032, .036], [0, 0, .112, .012, .019]], 14)
	for i in 4:
		var y := .035 - i * .023
		var w := .0125 - maxi(0, i - 1) * .001
		on.sweep(skin, [[.037, y, .003, w, w], [.035, y, -.025, w * 1.3, w], [.022, y, -.04, w, w],
				[-.003, y, -.044, w * .95, w], [-.022, y, -.036, w, w * .96], [-.035, y, -.015, w * .9, w * .91],
				[-.035, y, .006 - i * .003, w * .82, w * .86], [-.032, y, .014 - i * .003, .003, .004]])
	on.sweep(skin, [[.018, .01, .076, .021, .018], [.01, .021, .053, .024, .026], [-.014, .031, .039, .02, .021],
			[-.035, .041, .022, .017, .017], [-.044, .036, 0, .014, .014], [-.045, .029, -.019, .012, .013], [-.043, .026, -.025, .004, .004]])
	if cuff:
		on.sweep(cuff[1], [[.046, 0, -.028, .006, .038], [.054, 0, -.015, .007, .047], [.055, 0, .015, .005, .04], [.045, 0, .04, .005, .029]])
	return on.done(_cloth_material())


func _sleeve(skin: Color, coat: Color) -> ArrayMesh:
	var on := Sweep.new(false)
	var cuff: Array = WORN.get(_figure.worn(&"hands"), [])
	if cuff:
		skin = cuff[0]
	var suit: Array = WORN.get(_figure.worn(&"chest"), [])
	if suit:
		coat = suit[3]
	on.sweep(skin, [[0, 0, -.04, .02, .031], [0, 0, 0, .034, .041], [0, 0, .06, .042, .046], [0, 0, .16, .056, .056]])
	on.sweep(coat, [[0, 0, .065, .039, .044], [0, 0, .075, .05, .053], [0, 0, .11, .056, .054], [0, 0, .138, .053, .057],
			[0, 0, .15, .061, .065], [0, 0, .22, .068, .07], [0, 0, .27, .065, .067], [0, 0, .30, .072, .075], [0, 0, .58, .08, .084]], 14)
	on.band(cuff[1] if cuff else BELT, .047, .044, .051)
	on.band(cuff[2] if cuff else BUCKLE, .053, .006, .053)
	if cuff:
		on.band(cuff[0], .091, .112, .069)
		on.band(cuff[1], .1, .008, .071)
		on.band(cuff[2], .185, .013, .071)
	return on.done(_cloth_material())


static func _cloth_material() -> Material:
	if _cloth == null:
		var m := StandardMaterial3D.new()
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = true
		m.roughness = 0.72
		_cloth = _nearer(m)
	return _cloth


## Rings of [x, y, z, half width, half height] drawn out into one skin.
class Sweep:
	var _at := PackedVector3Array()
	var _tint := PackedColorArray()
	var _face := PackedInt32Array()
	var _mirrored: bool

	func _init(mirrored: bool) -> void:
		_mirrored = mirrored

	func sweep(colour: Color, path: Array, sides := 10) -> void:
		for i in path.size():
			var ring: Array = path[i]
			var along := (_mid(path[mini(i + 1, path.size() - 1)]) - _mid(path[maxi(0, i - 1)])).normalized()
			var u := Vector3.UP.cross(along).normalized()
			var v := along.cross(u)
			var first := _at.size()
			# the open ends lie in shadow
			var c := colour.srgb_to_linear() * (0.65 if i == 0 or i == path.size() - 1 else 1.0)
			c.a = 1.0
			c = c.linear_to_srgb()
			for j in sides:
				var a := j * TAU / sides
				var p: Vector3 = _mid(ring) + u * cos(a) * ring[3] + v * sin(a) * ring[4]
				_at.append(p * Vector3(-1, 1, 1) if _mirrored else p)
				_tint.append(c)
				if i:
					var b := first + j
					var n := first + (j + 1) % sides
					# Godot's faces run the other way round from three.js's, and a mirror turns them once more
					_face.append_array([b - sides, n - sides, b, n - sides, n, b] if _mirrored else [b - sides, b, n - sides, n - sides, b, n])

	func band(colour: Color, z: float, length: float, r: float) -> void:
		sweep(colour, [[0, 0, z, r - .005, r], [0, 0, z + .003, r, r + .005], [0, 0, z + length, r, r + .005], [0, 0, z + length + .003, r - .006, r - .002]], 14)

	func done(m: Material) -> ArrayMesh:
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = _at
		a[Mesh.ARRAY_COLOR] = _tint
		a[Mesh.ARRAY_INDEX] = _face
		var st := SurfaceTool.new()
		st.create_from_arrays(a)
		st.generate_normals()
		st.set_material(m)
		return st.commit()

	static func _mid(r: Array) -> Vector3:
		return Vector3(r[0], r[1], r[2])
