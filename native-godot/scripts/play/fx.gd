extends Node3D
## Autoload. Everything short-lived that is only to be seen: sparks, dust, numbers, rings, marks on the ground before a
## blow, the flash and the shake. All of it is made at the start and used again: nothing is created in a fight.

const SPARKS := 512
const NUMBERS := 24
const MARKS := 24
const RINGS := 10

const NUMBER_COLOR := {"dmg": Color("f4ead8"), "heavy": Color("ffd27a"), "crit": Color("ffb03a"), "hurt": Color("ff7a5c"), "info": Color("cfe0ff"),
	"heal": Color("a8e08a"), "guard": Color("a8a4b0"), "xp": Color("d7c07a")}

## How hard the view shakes, 0..; the hero's camera reads it and it dies away by itself.
var shake := 0.0
## Seconds the fight stands still for a blow that landed.
var stop := 0.0

var _sparks := MultiMeshInstance3D.new()
var _at := PackedVector3Array()
var _speed := PackedVector3Array()
var _life := PackedFloat32Array()
var _whole := PackedFloat32Array()
var _size := PackedFloat32Array()
var _drop := PackedFloat32Array()
var _next := 0
var _busy := 0
var _numbers: Array[Label3D] = []
var _number_t := PackedFloat32Array()
var _number_i := 0
var _marks: Array[MeshInstance3D] = []
var _rings: Array[MeshInstance3D] = []
var _ring_t := PackedFloat32Array()
var _ring_life := PackedFloat32Array()
var _ring_i := 0
var _screen := ColorRect.new()


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_at.resize(SPARKS)
	_speed.resize(SPARKS)
	for a: String in ["_life", "_whole", "_size", "_drop"]:
		var p: PackedFloat32Array = get(a)
		p.resize(SPARKS)
		set(a, p)
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE
	var paint := StandardMaterial3D.new()
	paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	paint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	paint.vertex_color_use_as_albedo = true
	paint.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	paint.billboard_keep_scale = true
	paint.albedo_texture = _soft_dot()
	paint.disable_receive_shadows = true
	quad.material = paint
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = quad
	mm.instance_count = SPARKS
	mm.visible_instance_count = 0
	mm.custom_aabb = AABB(Vector3(-500, -100, -500), Vector3(1000, 400, 1000))
	_sparks.multimesh = mm
	_sparks.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_sparks)
	for i in NUMBERS:
		var l := Label3D.new()
		l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		l.no_depth_test = true
		l.fixed_size = true
		l.pixel_size = 0.0011
		l.font_size = 40
		l.outline_size = 12
		l.outline_modulate = Color(0.08, 0.05, 0.1, 0.9)
		l.visible = false
		add_child(l)
		_numbers.append(l)
	_number_t.resize(NUMBERS)
	var mark := load("res://shaders/play/mark.gdshader") as Shader
	for i in MARKS:
		_marks.append(_flat(mark, 6))
	for i in RINGS:
		_rings.append(_flat(mark, 7))
	_ring_t.resize(RINGS)
	_ring_life.resize(RINGS)
	_ring_t.fill(9.0)
	var over := CanvasLayer.new()
	over.layer = 5
	add_child(over)
	_screen.set_anchors_preset(Control.PRESET_FULL_RECT)
	_screen.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_screen.color = Color(0, 0, 0, 0)
	_screen.visible = false
	over.add_child(_screen)


func _flat(shader: Shader, order: int) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(2, 2)
	m.mesh = plane
	var paint := ShaderMaterial.new()
	paint.shader = shader
	paint.render_priority = order
	m.material_override = paint
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	m.visible = false
	add_child(m)
	return m


static func _soft_dot() -> Texture2D:
	var g := Gradient.new()
	g.set_color(0, Color.WHITE)
	g.set_color(1, Color(1, 1, 1, 0))
	g.add_point(0.45, Color(1, 1, 1, 0.9))
	var t := GradientTexture2D.new()
	t.gradient = g
	t.width = 32
	t.height = 32
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(0.5, 0.0)
	return t


## `n` motes fly out of a place. `up` lifts them, `fall` is how fast they drop.
func burst(n: int, at: Vector3, speed: float, color: Color, life := 0.4, size := 0.16, up := 1.0, fall := 6.0) -> void:
	var mm := _sparks.multimesh
	for i in n:
		var k := _next
		_next = (_next + 1) % SPARKS
		var a := randf() * TAU
		var v := speed * randf_range(0.35, 1.0)
		_at[k] = at
		_speed[k] = Vector3(cos(a) * v, randf() * speed * 0.6 + up, sin(a) * v)
		_life[k] = life * randf_range(0.6, 1.0)
		_whole[k] = _life[k]
		_size[k] = size * randf_range(0.6, 1.2)
		_drop[k] = fall
		mm.set_instance_color(k, color)
	_busy = SPARKS
	mm.visible_instance_count = SPARKS


## A number or a word over somebody's head.
func number(text: String, at: Vector3, what := "dmg") -> void:
	var l := _numbers[_number_i]
	_number_t[_number_i] = 0.0
	_number_i = (_number_i + 1) % NUMBERS
	l.text = text
	l.modulate = NUMBER_COLOR.get(what, Color.WHITE)
	l.font_size = 56 if what == "crit" else 34 if what == "info" else 44
	l.position = at + Vector3(randf_range(-0.2, 0.2), 0, randf_range(-0.2, 0.2))
	l.visible = true


## A ring that spreads over the ground and is gone.
func ring(at: Vector3, radius: float, color: Color, life := 0.4) -> void:
	var m := _rings[_ring_i]
	_ring_t[_ring_i] = 0.0
	_ring_life[_ring_i] = life
	_ring_i = (_ring_i + 1) % RINGS
	m.global_position = at + Vector3(0, 0.08, 0)
	m.scale = Vector3(radius, 1, radius)
	_look(m, 3, color, 0.0, PI, 1.0)
	m.visible = true


## The red on the ground before a blow. Take one with `mark()`, move it with `show_mark` as the tell fills, and give it
## back with `free_mark`. shape 0 a circle, 1 a wedge ahead, 2 a lane ahead.
func mark() -> MeshInstance3D:
	for m in _marks:
		if not m.has_meta(&"taken"):
			m.set_meta(&"taken", true)
			return m
	return null


## `size` is the reach, `half` half the wedge's angle or half the lane's width, `fill` 0..1 how near the blow is.
func show_mark(m: MeshInstance3D, shape: int, at: Vector3, yaw: float, size: float, half: float, fill: float, color := Color(0.85, 0.16, 0.1, 0.75)) -> void:
	if m == null:
		return
	m.global_position = at + Vector3(0, 0.06, 0)
	m.rotation = Vector3(0, yaw, 0)
	m.scale = Vector3(size, 1, size)
	_look(m, shape, color, fill, half / size if shape == 2 else half, 0.0)
	m.visible = true


func free_mark(m: MeshInstance3D) -> void:
	if m:
		m.visible = false
		m.remove_meta(&"taken")


func _look(m: MeshInstance3D, shape: int, color: Color, fill: float, half: float, fade: float) -> void:
	var p := m.material_override as ShaderMaterial
	p.set_shader_parameter(&"shape", shape)
	p.set_shader_parameter(&"color", color)
	p.set_shader_parameter(&"fill", fill)
	p.set_shader_parameter(&"half_width", half)
	p.set_shader_parameter(&"fade", fade)


func flash(color: Color, how_much: float) -> void:
	_screen.color = Color(color, maxf(how_much, _screen.color.a))
	_screen.visible = true


func shake_by(how_much: float) -> void:
	shake = maxf(shake, how_much * Settings.part("shake"))


## The fight holds its breath for a blow that landed, never longer than the shipped game's limit. Not in co-op, where
## one machine's clock may not stop for the others.
func hold(seconds: float) -> void:
	stop = minf(maxf(stop, seconds), 0.12)


func _process(dt: float) -> void:
	shake = maxf(0.0, shake - dt * 1.6)
	if stop > 0.0:
		# the pause slows the clock it is measured by: count it in real time
		stop -= dt / Engine.time_scale
		Engine.time_scale = 0.05 if stop > 0.0 and not Game.shared() else 1.0
	if _screen.visible:
		_screen.color.a -= dt * 0.9
		_screen.visible = _screen.color.a > 0.0
	if _busy > 0:
		_fly(dt)
	for i in NUMBERS:
		var l := _numbers[i]
		if l.visible:
			_number_t[i] += dt
			l.position.y += dt * (1.6 - _number_t[i])
			l.modulate.a = clampf((1.0 - _number_t[i]) * 3.0, 0.0, 1.0)
			l.outline_modulate.a = l.modulate.a * 0.9
			l.visible = _number_t[i] < 1.0
	for i in RINGS:
		var m := _rings[i]
		if m.visible:
			_ring_t[i] += dt
			var k := _ring_t[i] / _ring_life[i]
			(m.material_override as ShaderMaterial).set_shader_parameter(&"fill", k)
			m.visible = k < 1.0


func _fly(dt: float) -> void:
	var mm := _sparks.multimesh
	var alive := 0
	for i in SPARKS:
		if _life[i] <= 0.0:
			continue
		_life[i] -= dt
		var s := 0.0
		if _life[i] > 0.0:
			alive += 1
			var v := _speed[i]
			v.y -= _drop[i] * dt
			_speed[i] = v
			_at[i] += v * dt
			s = _size[i] * (_life[i] / _whole[i])
		mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3(s, s, s)), _at[i]))
	_busy = alive
	if alive == 0:
		mm.visible_instance_count = 0
