class_name Foe
extends CharacterBody3D
## One fighter with one honest blow: it closes in, shows the blow for `tell` seconds, strikes where it was aiming, then
## stands open. Goblins and Cookie both run on this; only their numbers and shape differ.

signal fell(foe: Foe)

enum { IDLE, CHASE, TELL, STRIKE, RECOVER, DEAD }

var kind := "goblin"
var boss_id := ""
var state := IDLE
var hp := 1.0
var max_hp := 1.0
var radius := 0.5
var target: Hero

var _def: Dictionary
var _hit: Dictionary
var _clock := 0.0
var _cool := 0.0
var _landed := false
var _post := Vector3.ZERO
var _look := Vector3.BACK
var _body: Node3D
var _mark: MeshInstance3D


static func make(p_kind: String, at: Vector3, p_target: Hero, p_boss := "") -> Foe:
	var f := Foe.new()
	f.kind = p_kind
	f.boss_id = p_boss
	f.target = p_target
	f.position = at
	return f


func _ready() -> void:
	_def = GameData.foes[kind]
	_hit = _def.attack
	max_hp = CombatRules.boss_hp(GameData.bosses[boss_id], 1) if boss_id else int(_def.hp)
	hp = max_hp
	radius = _def.radius
	_post = global_position
	collision_layer = 8
	collision_mask = 7
	add_to_group("foes")
	Game.foes.append(self)
	tree_exiting.connect(func() -> void: Game.foes.erase(self))
	var shape := CollisionShape3D.new()
	var c := CapsuleShape3D.new()
	c.radius = radius
	c.height = maxf(float(_def.height), radius * 2.0)
	shape.shape = c
	shape.position.y = c.height / 2.0
	add_child(shape)
	_body = Node3D.new()
	var turned := Node3D.new()
	turned.rotation.y = PI # the greybox shapes face -Z; everything in the world faces +Z
	turned.add_child(_body)
	add_child(turned)
	if kind == "cookie":
		_cookie()
	else:
		_goblin()
	# where the blow will fall, on the ground
	_mark = MeshInstance3D.new()
	_mark.mesh = _fan(float(_hit.size), float(_hit.half))
	_mark.position.y = 0.08
	var paint := StandardMaterial3D.new()
	paint.albedo_color = Color(1.0, 0.36, 0.16, 0.5)
	paint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	paint.cull_mode = BaseMaterial3D.CULL_DISABLED
	_mark.material_override = paint
	_mark.visible = false
	add_child(_mark)


func alive() -> bool:
	return state != DEAD


func _physics_process(dt: float) -> void:
	if state == DEAD:
		return
	_cool = maxf(0.0, _cool - dt)
	_clock += dt
	var to := target.global_position - global_position
	to.y = 0.0
	var far := to.length()
	var go := Vector3.ZERO
	var astray := global_position.distance_to(_post) > float(_def.leash)
	match state:
		IDLE:
			var back := _post - global_position
			back.y = 0.0
			if target.hp > 0.0 and far < float(_def.aggro) and not astray:
				_enter(CHASE)
			elif back.length() > 1.0:
				go = back.normalized() * float(_def.run) * 0.6
				_look = back.normalized()
			else:
				hp = max_hp # it has settled: a fight left is a fight started over
		CHASE:
			if target.hp <= 0.0 or astray or far > float(_def.aggro) * 1.8:
				_enter(IDLE)
			else:
				_look = to.normalized() if far > 0.05 else _look
				if far > float(_hit.range) * 0.85:
					go = _look * float(_def.run)
				elif _cool <= 0.0:
					_enter(TELL)
		TELL:
			# it turns with you for the first half, then it is committed
			if _clock < float(_hit.tell) * 0.5 and far > 0.05:
				_look = to.normalized()
			if _clock >= float(_hit.tell):
				_enter(STRIKE)
		STRIKE:
			if not _landed:
				_landed = true
				if absf(target.global_position.y - global_position.y) < 2.0 and CombatRules.in_arc(global_position, _look, target.global_position, float(_hit.size), float(_hit.half)):
					if target.take_hit(int(_hit.dmg), global_position) == "parry":
						_cool = 1.2
						_enter(RECOVER)
						_clock = -1.0 # a parry leaves it open for a second longer
			elif _clock >= float(_hit.active):
				_enter(RECOVER)
		RECOVER:
			if _clock >= float(_hit.recover):
				_cool = maxf(_cool, float(_hit.cooldown))
				_enter(CHASE)
	velocity.x = go.x
	velocity.z = go.z
	velocity.y = 0.0 if is_on_floor() else velocity.y - 22.0 * dt
	move_and_slide()
	rotation.y = lerp_angle(rotation.y, atan2(_look.x, _look.z), 1.0 - exp(-12.0 * dt)) if state != STRIKE else atan2(_look.x, _look.z)
	_mark.visible = state == TELL
	_body.rotation.x = 0.35 * minf(1.0, _clock / float(_hit.tell)) if state == TELL else (-0.5 if state == STRIKE else 0.0)


func take_hit(n: int, _from: Vector3) -> void:
	if state == DEAD:
		return
	hp = maxf(0.0, hp - n)
	if state == IDLE:
		_enter(CHASE)
	if hp <= 0.0:
		state = DEAD
		remove_from_group("foes")
		Game.foes.erase(self)
		collision_layer = 0
		_mark.visible = false
		fell.emit(self)
		Events.foe_fell.emit(self)
		var t := create_tween()
		t.tween_property(_body, "rotation:x", -PI / 2, 0.45)
		t.tween_interval(2.0)
		t.tween_callback(queue_free)


func _enter(s: int) -> void:
	state = s
	_clock = 0.0
	_landed = false


func _goblin() -> void:
	var skin := Color("7c8a4e")
	Kit.put(_body, Kit.tube(0.17, 0.3, 0.7, 8), Vector3(0, 0.6, 0), Color("6a4a38"))
	Kit.put(_body, Kit.ball(0.2), Vector3(0, 1.1, -0.03), skin)
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.tube(0.0, 0.07, 0.3, 5), Vector3(s * 0.27, 1.16, 0), skin, Vector3(0, 0, -s * 1.3))
		Kit.put(_body, Kit.ball(0.035), Vector3(s * 0.08, 1.13, -0.2), Kit.AMBER, Vector3.ZERO, 3.0)
	Kit.put(_body, Kit.box(Vector3(0.04, 0.06, 0.45)), Vector3(0.3, 0.72, -0.3), Kit.BONE)


## Evil Toy Penguin Caller Cookie, in the round: soot coat, bone belly, a gold winding key and a red bow.
func _cookie() -> void:
	Kit.put(_body, Kit.ball(0.9), Vector3(0, 0.95, 0), Kit.SOOT)
	Kit.put(_body, Kit.ball(0.72), Vector3(0, 0.9, -0.26), Kit.BONE)
	Kit.put(_body, Kit.ball(0.55), Vector3(0, 1.95, 0), Kit.SOOT)
	Kit.put(_body, Kit.tube(0.0, 0.17, 0.55, 6), Vector3(0, 1.88, -0.7), Kit.COPPER, Vector3(-PI / 2, 0, 0))
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.ball(0.1), Vector3(s * 0.2, 2.08, -0.45), Kit.AMBER, Vector3.ZERO, 6.0)
		Kit.put(_body, Kit.box(Vector3(0.14, 0.95, 0.42)), Vector3(s * 0.95, 1.05, 0), Kit.SOOT, Vector3(0, 0, s * 0.35))
		Kit.put(_body, Kit.box(Vector3(0.4, 0.12, 0.6)), Vector3(s * 0.35, 0.07, -0.25), Kit.COPPER)
		Kit.put(_body, Kit.tube(0.0, 0.17, 0.34, 6), Vector3(s * 0.18, 1.45, -0.62), Color("8e2f35"), Vector3(0, 0, s * PI / 2))
	Kit.put(_body, Kit.tube(0.05, 0.05, 0.5, 6), Vector3(0, 1.2, 1.0), Kit.GOLD, Vector3(PI / 2, 0, 0))
	Kit.put(_body, Kit.box(Vector3(0.75, 0.3, 0.08)), Vector3(0, 1.2, 1.28), Kit.GOLD)


static func _fan(reach: float, half: float) -> ArrayMesh:
	var v := PackedVector3Array()
	for i in 16:
		var a := lerpf(-half, half, i / 16.0)
		var b := lerpf(-half, half, (i + 1) / 16.0)
		v.append_array([Vector3.ZERO, Vector3(sin(a), 0, cos(a)) * reach, Vector3(sin(b), 0, cos(b)) * reach])
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = v
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return m
