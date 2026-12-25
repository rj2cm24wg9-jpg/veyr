extends Node3D
## What a blow, a broken rock or a fall throws up: sparks, chips, dust, ash, and numbers over a struck foe. All of it is
## made while loading and lent out by Spare, so a fight builds nothing.

## colour, how many, seconds, speed, size, how hard it falls, how far it spreads (degrees)
const KINDS := {
	"spark": {"color": Color(3.0, 1.7, 0.7), "n": 14, "life": 0.32, "speed": 5.5, "size": 0.035, "fall": 9.0, "spread": 55.0, "glow": true},
	"parry": {"color": Color(4.0, 3.0, 1.6), "n": 30, "life": 0.45, "speed": 7.5, "size": 0.045, "fall": 7.0, "spread": 180.0, "glow": true},
	"ash": {"color": Color("4a3546"), "n": 12, "life": 0.55, "speed": 2.6, "size": 0.09, "fall": 4.0, "spread": 70.0, "glow": false},
	"fall": {"color": Color("6b5a6e"), "n": 40, "life": 1.3, "speed": 1.6, "size": 0.12, "fall": -0.8, "spread": 180.0, "glow": false},
	"chips": {"color": Color("8d8177"), "n": 18, "life": 0.6, "speed": 4.0, "size": 0.07, "fall": 12.0, "spread": 60.0, "glow": false},
	"copper": {"color": Color("d08a4c"), "n": 18, "life": 0.6, "speed": 4.2, "size": 0.06, "fall": 12.0, "spread": 60.0, "glow": false},
	"wood": {"color": Color("a5784a"), "n": 16, "life": 0.6, "speed": 3.6, "size": 0.07, "fall": 11.0, "spread": 60.0, "glow": false},
	"dust": {"color": Color(0.62, 0.52, 0.44, 0.5), "n": 14, "life": 0.7, "speed": 1.5, "size": 0.3, "fall": -0.3, "spread": 90.0, "glow": false},
	"rise": {"color": Color(2.4, 1.6, 0.7), "n": 46, "life": 1.6, "speed": 2.2, "size": 0.05, "fall": -1.5, "spread": 25.0, "glow": true},
}
const EACH := 4
const NUMBERS := 20
const NUMBER_LIFE := 0.8

var _numbers: Array[Label3D] = []
var _ages := PackedFloat32Array()
var _next := 0
var _soft: Texture2D


func _ready() -> void:
	_soft = _round_dot()
	for kind: String in KINDS:
		Spare.stock("fx_" + kind, _puff.bind(kind), EACH)
	for i in NUMBERS:
		var l := Label3D.new()
		l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		l.no_depth_test = true
		l.fixed_size = true
		l.pixel_size = 0.0011
		l.font_size = 48
		l.outline_size = 14
		l.outline_modulate = Color(0.06, 0.04, 0.08, 0.9)
		l.visible = false
		add_child(l)
		_numbers.append(l)
	_ages.resize(NUMBERS)
	_ages.fill(INF)
	Events.foe_struck.connect(_on_foe_struck)
	Events.foe_fell.connect(func(f: Node3D) -> void: burst("fall", f.global_position + Vector3(0, 0.7, 0)))
	Events.hero_struck.connect(_on_hero_struck)
	Events.mined.connect(_on_mined)
	Events.gathered.connect(func(id: String, _d: Dictionary) -> void:
		if Play.hero:
			burst("wood" if id.contains("tree") or id.contains("wood") else "chips", Play.hero.global_position + Play.hero.forward() * 1.2 + Vector3(0, 1.0, 0)))
	Events.impact.connect(func(weight: float, at: Vector3) -> void:
		if weight > 0.3:
			burst("dust", at))
	Events.levelled.connect(func(_l: int) -> void:
		if Play.hero:
			burst("rise", Play.hero.global_position))


## Throws one up. `way` is where most of it goes; up if left out.
func burst(kind: String, at: Vector3, way := Vector3.UP) -> void:
	var p := Spare.take("fx_" + kind) as GPUParticles3D
	p.global_position = at
	if way.length_squared() > 0.001 and absf(way.normalized().dot(Vector3.UP)) < 0.99:
		p.look_at(at + way, Vector3.UP)
		p.rotate_object_local(Vector3.RIGHT, -PI / 2)
	else:
		p.global_basis = Basis.IDENTITY
	p.restart()
	Spare.give_after(p, KINDS[kind].life + 0.1)


func number(text: String, at: Vector3, color: Color, big := false) -> void:
	if not Settings.on("damage_numbers"):
		return
	var l := _numbers[_next]
	_ages[_next] = 0.0
	_next = (_next + 1) % NUMBERS
	l.text = text
	l.modulate = color
	l.font_size = 72 if big else 48
	l.global_position = at + Vector3(randf_range(-0.25, 0.25), 0.2, randf_range(-0.25, 0.25))
	l.visible = true


func _process(dt: float) -> void:
	for i in NUMBERS:
		if _ages[i] >= NUMBER_LIFE:
			continue
		_ages[i] += dt
		var l := _numbers[i]
		l.global_position.y += dt * (1.6 - _ages[i])
		l.modulate.a = clampf((NUMBER_LIFE - _ages[i]) * 3.0, 0.0, 1.0)
		l.outline_modulate.a = l.modulate.a * 0.9
		if _ages[i] >= NUMBER_LIFE:
			l.visible = false


func _on_foe_struck(f: Node3D, amount: int, how: String, at: Vector3) -> void:
	var from := Play.hero.global_position if Play.hero else at
	var away := (at - from) * Vector3(1, 0, 1) + Vector3(0, 0.6, 0)
	burst("spark" if how in ["heavy", "blocked", "riposte"] else "ash", at, away)
	if amount > 0:
		var strong := how in ["heavy", "riposte", "crit", "backstab"]
		number(str(amount), at + Vector3(0, 0.35, 0), Color("ffd27a") if strong else Color("f3e6cf"), strong)


func _on_hero_struck(amount: int, how: String, from: Vector3) -> void:
	if Play.hero == null:
		return
	var h := Play.hero.global_position
	var to := (from - h) * Vector3(1, 0, 1)
	var at := h + Vector3(0, 1.15, 0) + to.normalized() * 0.6
	match how:
		"parry": burst("parry", at, to)
		"block": burst("spark", at, to)
		"hit": burst("ash", h + Vector3(0, 1.0, 0), -to)
	if amount > 0:
		number(str(amount), h + Vector3(0, 1.9, 0), Color("e06a55"))


func _on_mined(r: Dictionary, at: Vector3) -> void:
	var broke: Array = r.get("broke", [])
	burst("copper" if broke.has(DigField.COPPER) or broke.has(DigField.IRON) else "chips", at, (Play.hero.global_position + Vector3(0, 1.4, 0) - at) if Play.hero else Vector3.UP)


func _puff(kind: String) -> GPUParticles3D:
	var k: Dictionary = KINDS[kind]
	var m := ParticleProcessMaterial.new()
	m.direction = Vector3.UP
	m.spread = k.spread
	m.initial_velocity_min = k.speed * 0.4
	m.initial_velocity_max = k.speed
	m.gravity = Vector3(0, -k.fall, 0)
	m.damping_min = 0.6
	m.damping_max = 1.6
	m.angle_min = 0.0
	m.angle_max = 360.0
	m.scale_min = 0.5
	m.scale_max = 1.3
	m.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_SPHERE
	m.emission_sphere_radius = 0.6 if kind in ["fall", "rise"] else 0.08
	var fade := Curve.new()
	fade.add_point(Vector2(0, 1))
	fade.add_point(Vector2(0.6, 0.8))
	fade.add_point(Vector2(1, 0))
	var shrink := CurveTexture.new()
	shrink.curve = fade
	m.scale_curve = shrink
	var look := StandardMaterial3D.new()
	look.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED if k.glow else BaseMaterial3D.SHADING_MODE_PER_VERTEX
	look.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	look.albedo_color = k.color
	if kind in ["dust", "ash", "fall", "spark", "parry", "rise"]:
		look.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		look.albedo_texture = _soft
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE * k.size * 2.0
	quad.material = look
	var p := GPUParticles3D.new()
	p.amount = k.n
	p.lifetime = k.life
	p.one_shot = true
	p.explosiveness = 0.95
	p.emitting = false
	p.process_material = m
	p.draw_pass_1 = quad
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.visibility_aabb = AABB(Vector3(-4, -3, -4), Vector3(8, 8, 8))
	return p


func _round_dot() -> Texture2D:
	var g := GradientTexture2D.new()
	g.width = 32
	g.height = 32
	g.fill = GradientTexture2D.FILL_RADIAL
	g.fill_from = Vector2(0.5, 0.5)
	g.fill_to = Vector2(1.0, 0.5)
	var c := Gradient.new()
	c.set_color(0, Color.WHITE)
	c.set_color(1, Color(1, 1, 1, 0))
	c.add_point(0.55, Color(1, 1, 1, 0.85))
	g.gradient = c
	return g
