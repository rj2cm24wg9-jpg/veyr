class_name Lamplight
extends MultiMeshInstance3D
## The light round the village's lamps, windows and forge, as one draw: a halo for each, and for a lamp its flame, the pool it
## throws on the ground and the moths that come to it (web/src/game/world/hearthfen-lanterns.ts). The lamps are lit in turn
## (LanternRound), each with a light that flickers.

enum { HALO, FLAME, POOL, MOTH }
const POOLED := 4.6 ## metres across the light a lamp throws at its foot
const FAR := 45.0 ## past here nobody sees a light flicker

var lamps: LanternRound
var lights: Array[OmniLight3D] = []
var fires: Array[OmniLight3D] = [] ## the light of a fire, and the two of its own flame

var _of: Array[PackedInt32Array] = [] ## what is drawn for each lamp
var _data: Array[Color] = [] ## kind, when it is lit, how far, and whether it hangs before a lamp's glass
var _time := 0.0
var _burnt := PackedFloat32Array() ## how strongly each lamp burned when its light was last set


## Rows of art/world/village.json: lamps are [x, y, z, whether it hangs], glows [x, y, z, size, colour, its hour, its lamp].
func _init(places: Array, glows: Array, burning: Array) -> void:
	name = "Halos"
	lamps = LanternRound.new(places.size())
	_of.resize(places.size())
	_burnt.resize(places.size())
	var at: Array[Vector3] = []
	var tint: Array[Color] = []
	var add := func(p: Array, size: float, colour: Color, kind: int, hour: float, lamp: int, up := 0.0) -> void:
		if lamp >= 0:
			_of[lamp].append(at.size())
		at.append(Vector3(p[0], p[1] + up, p[2]))
		tint.append(Color(colour.r, colour.g, colour.b, size))
		_data.append(Color(kind, hour, 0.0 if lamp >= 0 else 1.0, 1.0 if lamp >= 0 else 0.0))
	for i in places.size():
		var p: Array = places[i]
		add.call(p, 0.3, Color(0.7, 0.4, 0.15), FLAME, -1.0, i)
		add.call([p[0], 0.05, p[2]], POOLED, Color(1.0, 0.5, 0.17), POOL, -1.0, i)
		if p[3]:
			for k in 2:
				add.call([p[0] - k * 0.04, p[1], p[2]], 0.055, Color(1.0, 0.86, 0.6), MOTH, -1.0, i, 0.05)
		var l := Kit.light(self, Vector3(p[0], p[1], p[2]), 0.0, 12.0)
		l.light_color = Color("ffb060")
		l.omni_attenuation = Kit.FALL
		l.visible = false
		lights.append(l)
	for g: Array in glows:
		add.call(g, g[3], Color(g[4]).srgb_to_linear(), HALO, g[5], int(g[6]))
		if g[5] == 0.0: # the noticeboard's lantern is not on the round, yet it is the evening's first light: it pools too
			add.call([g[0], 0.05, g[2]], POOLED, Color(1.0, 0.5, 0.17), POOL, 0.0, -1)
	for p: Array in burning:
		_fire(Vector3(p[0], p[1], p[2]))
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = true
	mm.mesh = _round()
	mm.instance_count = at.size()
	mm.custom_aabb = AABB(Vector3(-36, -4, -36), Vector3(72, 16, 72))
	for i in at.size():
		mm.set_instance_transform(i, Transform3D(Basis(), at[i]))
		mm.set_instance_color(i, tint[i])
		mm.set_instance_custom_data(i, _data[i])
	multimesh = mm
	material_override = Look.material("lamplight")
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	visibility_range_end = 220.0


func _process(dt: float) -> void:
	_time = fmod(_time + dt, 3600.0)
	if lamps.step(PaintedDusk.evening, dt):
		for i in lights.size():
			for k in _of[i]:
				if _data[k].b != lamps.level[i]:
					_data[k].b = lamps.level[i]
					multimesh.set_instance_custom_data(k, _data[k])
	if lamps.turned:
		Look.fabric().set_shader_parameter(&"lit", PackedFloat32Array(Array(lamps.lit)))
	_flicker()


func _flicker() -> void:
	var eye := get_viewport().get_camera_3d()
	var from := eye.global_position if eye else Vector3.ZERO
	var strong := PaintedDusk.burning(&"lamps")
	for i in lights.size():
		var l := lights[i]
		var burn := strong * lamps.level[i]
		if l.visible != (burn > 0.0):
			l.visible = burn > 0.0
		if burn != _burnt[i] or (burn > 0.0 and l.position.distance_squared_to(from) < FAR * FAR):
			_burnt[i] = burn
			l.light_energy = burn * _shiver(i)
	for i in fires.size():
		if fires[i].position.distance_squared_to(from) < FAR * FAR:
			fires[i].light_energy = PaintedDusk.burning(&"fires") * _shiver(i) if i % 3 == 0 else _flame()


func _shiver(k: int) -> float:
	return 0.85 + sin(_time * 11.0 + k * 3.0) * 0.08 + sin(_time * 23.0 + k) * 0.06


## A fire is lit twice there: by the pool of near lights (Game.ts, lightPool), and by its own flame low and high (updateFireFx,
## vendor/patch-fire). What it burns in goes by how high it stands.
func _fire(at: Vector3) -> void:
	fires.append(Kit.light(self, at, 3.0, 14.0, &"fires"))
	for up: Array in [[0.98, "ff8f45"], [1.4, "ff9a50"]]:
		var l := Kit.light(self, at + Vector3(0, -0.18 + up[0] * BRAZIER_HIGH * BRAZIER, 0), 0.8, 12.0)
		l.light_color = Color(up[1])
		l.omni_attenuation = 2.0
		fires.append(l)


const BRAZIER := 0.56 ## its size, and its flame's height in that
const BRAZIER_HIGH := 0.92


func _flame() -> float:
	var p := _time / 16.0 * TAU
	var fl := 1.0 + 0.075 * sin(5.0 * p + 0.6) + 0.06 * sin(13.0 * p + 2.1) + 0.04 * sin(29.0 * p + 4.4) + 0.025 * sin(47.0 * p + 1.3)
	return BRAZIER * BRAZIER * 1.5 * 5.5 * fl * fl / PI


## One triangle round the unit circle.
static func _round() -> ArrayMesh:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-sqrt(3.0), -1, 0), Vector3(sqrt(3.0), -1, 0), Vector3(0, 2, 0)])
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return m
