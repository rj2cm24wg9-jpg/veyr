class_name Gathering
extends Node3D
## Trees to fell, stone, ore, flint, fibre and herbs, where the shipping game has them. One button works them: each blow
## is a swing that lands, and the realm says what came of it (vm_gather: one item a blow, back again in 75 seconds).

const REACH := 2.7
const HIT := 0.45 ## how far into a swing it lands
const PER_BLOW := 0.62
const RIPE := 8.0 ## the last seconds before a node is back, when it can be seen growing
const FALLERS := 3
const SOLID := {"tree": 0.3, "stone": 0.8, "copper": 0.6, "coal": 0.6, "iron": 1.0, "blackiron": 1.0}
const DUST := {"wood": Color("a58556"), "fibre": Color("a59a4e"), "copper": Color("c07a42"), "iron": Color("8a9098")}

var spots: Array[Dictionary] = []
var _many: Dictionary = {}
var _fallers: Array[MeshInstance3D] = []
var _falling: Array[Dictionary] = []
var _chips: GPUParticles3D
var _chip_paint: StandardMaterial3D
var _at: Dictionary = {}
var _clock := 0.0
var _asking := false


func _ready() -> void:
	_chips = _make_chips()
	add_child(_chips)
	for i in FALLERS:
		var n := MeshInstance3D.new()
		n.visible = false
		n.rotation_order = EULER_ORDER_YXZ
		add_child(n)
		_fallers.append(n)
	Events.zone_entered.connect(func(_z: String) -> void: build())
	Events.zone_left.connect(func(_z: String) -> void: clear())
	Tick.add(self, 4.0)


func clear() -> void:
	for s in spots:
		Game.withdraw(s.offer)
		if s.has("body"):
			s.body.queue_free()
	spots.clear()
	for k: String in _many:
		_many[k].queue_free()
	_many.clear()
	for f in _falling:
		f.node.visible = false
	_falling.clear()
	_at = {}


## Puts out everything this land has to gather. Done while the land is coming in, never in play.
func build() -> void:
	clear()
	var kinds: Dictionary = {}
	for row in Places.of("nodes", Game.zone):
		var s := row
		s.tree = s.kind == "wood" and not s.log
		s.shape = ("oak" if s.tier >= 2 else "tree") if s.tree else ("log" if s.kind == "wood" else s.kind)
		s.size = (1.9 if s.tier >= 4 else (1.5 if s.tier >= 2 else 1.0)) if s.tree else 1.0
		s.turn = float(hash(s.id) % 628) / 100.0
		var i := Interact.make(s.at, _words.bind(s), _work.bind(s), REACH + (0.6 if SOLID.has(s.kind) else 0.0))
		i.work = true
		i.owner = self
		s.offer = Game.offer(i)
		_solid(s)
		if not kinds.has(s.shape):
			kinds[s.shape] = []
		kinds[s.shape].append(s)
		spots.append(s)
	var felled: Array = spots.filter(func(s: Dictionary) -> bool: return s.tree)
	for k: String in kinds:
		_lay(k, kinds[k], "index")
	if not felled.is_empty():
		_lay("stump", felled, "stump")
	var kept: Dictionary = Game.view.get("nodes", {})
	for s in spots:
		s.left = s.max
		s.back = 0.0
		if kept.has(s.id) and float(kept[s.id].regrow_at) > _now():
			s.left = int(kept[s.id].left)
			s.back = float(kept[s.id].regrow_at)
		_show(s)


func _lay(shape: String, of: Array, key: String) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = NodeShapes.mesh(shape)
	mm.instance_count = of.size()
	for i in of.size():
		of[i][key] = i
	var n := MultiMeshInstance3D.new()
	n.name = shape.capitalize()
	n.multimesh = mm
	n.visibility_range_end = 120.0 if shape in ["tree", "oak"] else 70.0
	add_child(n)
	_many[shape] = n


func _solid(s: Dictionary) -> void:
	var r: float = SOLID.get("tree" if s.tree else s.kind, 0.0)
	if r <= 0.0:
		return
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	var c := CylinderShape3D.new()
	c.radius = r * s.size
	c.height = 3.0 if s.tree else 1.4
	shape.shape = c
	shape.position.y = c.height / 2.0
	body.add_child(shape)
	body.position = s.at
	add_child(body)
	s.body = body
	s.block = shape


# ------------------------------------------------------------------ what the button says and does

func _words(s: Dictionary) -> String:
	if s.left <= 0:
		return ""
	var thing := str(GameData.item(s.item).get("name", s.item))
	if s.tier >= 2 and tool_tier(s.tool) < s.tier:
		return "%s · needs a tier %d %s" % [thing, s.tier, s.tool]
	if not s.tree:
		return "Gather " + thing
	return "Chop %s · %d/%d" % ["tree" if s.tier < 2 else thing, s.left, s.max]


## The best axe or pick in the bag: it need not be in the hand.
static func tool_tier(family: String) -> int:
	var t := 0
	for i: Dictionary in Game.items():
		var d := GameData.item(i.def)
		if d.get("family", "") == family:
			t = maxi(t, int(d.tier))
	return t


## Why this cannot be worked, or "".
static func refusal(s: Dictionary) -> String:
	if s.seal != null and not Game.has_flag("cookie"):
		return "The vein rings too green. A seal still holds this iron. Something must answer for it first."
	if s.tier < 2 or tool_tier(s.tool) >= s.tier:
		return ""
	if s.tool == "axe":
		return "Ironwood. It wants an Iron Axe or better." if s.tier >= 4 else "Seasoned oak wants an axe. Make a Stone Hatchet at the workbench."
	return "Iron. No pick you own will bite it." if s.tier >= 4 else "Copper wants a pick. Craft a Stone Pick at the workbench."


## Seconds for one blow: a better axe fells faster.
static func blow_seconds(s: Dictionary) -> float:
	if not s.tree:
		return PER_BLOW
	var t := tool_tier("axe")
	return 0.68 if t >= 7 else (0.9 if t >= 4 else 1.2)


func _work(s: Dictionary) -> void:
	if not _at.is_empty() or _asking or s.left <= 0 or Game.hero.hp <= 0.0:
		return
	var why := refusal(s)
	if why:
		Game.say(why, "bad")
		return
	_at = {"spot": s, "t": 0.0, "for": blow_seconds(s), "landed": false}
	Game.hero.face(s.at - Game.hero.global_position)
	_swing()


## The hero's own swing, with nothing to hit but the work.
func _swing() -> void:
	if Game.hero.has_method(&"work_swing"):
		Game.hero.call(&"work_swing", float(_at.for))
	else:
		Game.hero.set(&"_landed", true)
		Game.hero.set(&"_swing", Hero.SWING_TIME)


func _process(dt: float) -> void:
	if not _falling.is_empty():
		_fall(dt)
	if _at.is_empty():
		return
	_at.t += dt
	var s: Dictionary = _at.spot
	if not _at.landed and _at.t >= _at.for * HIT:
		_at.landed = true
		if Game.hero.global_position.distance_to(s.at) < s.offer.r + 1.0 and Game.hero.hp > 0.0:
			_strike(s)
	if _at.t >= _at.for:
		_at = {}
		# the button held down goes on working
		if Pad.held("interact") and s.left > 0 and Game.nearest == s.offer:
			_work(s)


func _strike(s: Dictionary) -> void:
	_asking = true
	var r := await Game.ask("gather", {"node": s.id})
	_asking = false
	if not is_inside_tree():
		return
	if r.has("error"):
		Game.say(r.error, "bad")
		return
	var from: Vector3 = Game.hero.global_position
	var at: Vector3 = s.at + (from - s.at).normalized() * 0.4 * s.size + Vector3(0, 1.0 if s.tree else 0.5, 0)
	_chip_paint.albedo_color = DUST.get(s.kind, Color("9a948a"))
	_chips.global_position = at
	_chips.restart()
	Events.impact.emit(0.16, at)
	Pad.rumble(0.3, 0.15, 0.09)
	Events.gathered.emit(s.id, r.get("got", {}))
	s.left = int(r.node.left)
	s.back = float(r.node.regrow_at)
	if s.left <= 0:
		if s.tree:
			_fell(s, from)
		Game.say(str(GameData.item(s.item).name) + " · the node is spent for now")
	_show(s)


# ------------------------------------------------------------------ what stands, falls and grows

func _show(s: Dictionary) -> void:
	var on: float = 1.0
	if s.left <= 0:
		on = 0.0
		var wait: float = s.back - _now()
		if wait < RIPE:
			on = clampf(1.0 - wait / RIPE, 0.05, 1.0) * 0.9
	elif not s.tree:
		on = 0.7 + 0.3 * float(s.left) / float(s.max)
	var size: Vector3 = Vector3.ONE * maxf(0.001, on * s.size)
	if s.left <= 0 and on == 0.0 and not s.tree and SOLID.has(s.kind):
		size = Vector3(0.75, 0.18, 0.75) # what is left of a rock
	(_many[s.shape] as MultiMeshInstance3D).multimesh.set_instance_transform(s.index, Transform3D(Basis(Vector3.UP, s.turn).scaled(size), s.at))
	if s.tree:
		var stump: float = s.size if s.left <= 0 else 0.001
		(_many.stump as MultiMeshInstance3D).multimesh.set_instance_transform(s.stump, Transform3D(Basis(Vector3.UP, s.turn).scaled(Vector3.ONE * stump), s.at))
	if s.has("block"):
		(s.block as CollisionShape3D).set_deferred(&"disabled", s.left <= 0)


## A few times a second: what is spent comes back when the realm says so.
func think(_dt: float) -> void:
	for s in spots:
		if s.back > 0.0 and s.left < s.max:
			var wait: float = s.back - _now()
			if wait <= 0.0:
				s.left = s.max
				s.back = 0.0
				_show(s)
			elif s.left <= 0 and wait < RIPE:
				_show(s)


## The tree goes over away from the axe, faster and faster, thumps down, lies a moment and sinks into the moss.
func _fell(s: Dictionary, from: Vector3) -> void:
	var n: MeshInstance3D = _fallers.pop_front()
	_fallers.append(n)
	for k in range(_falling.size() - 1, -1, -1):
		if _falling[k].node == n:
			_falling.remove_at(k)
	var away: Vector3 = s.at - from
	n.mesh = NodeShapes.mesh(s.shape)
	n.global_transform = Transform3D(Basis(), s.at + Vector3(0, 0.3, 0))
	n.scale = Vector3.ONE * s.size
	n.rotation = Vector3(0.0, atan2(away.x, away.z), 0.0)
	n.visible = true
	_falling.append({"node": n, "lean": 0.03, "speed": 0.0, "down": 0.0, "y": s.at.y, "reach": 3.4 * s.size})


func _fall(dt: float) -> void:
	for k in range(_falling.size() - 1, -1, -1):
		var f := _falling[k]
		var n: MeshInstance3D = f.node
		if f.down <= 0.0:
			f.speed += 5.2 * sin(f.lean + 0.05) * dt
			f.lean += f.speed * dt
			if f.lean >= 1.5:
				f.lean = 1.5
				if f.speed > 0.7:
					var at: Vector3 = n.global_position + n.global_basis.z.normalized() * f.reach
					Events.impact.emit(0.45, at)
					Pad.rumble(0.6, 0.3, 0.18)
					_chip_paint.albedo_color = Color("7d7a4a")
					_chips.global_position = at
					_chips.restart()
					f.speed *= -0.16
				else:
					f.down = 0.01
			n.rotation.x = f.lean
		else:
			f.down += dt
			if f.down > 1.4:
				n.position.y -= dt * 0.9
			if f.down > 3.4:
				n.visible = false
				_falling.remove_at(k)


func _make_chips() -> GPUParticles3D:
	_chip_paint = StandardMaterial3D.new()
	_chip_paint.roughness = 1.0
	var bit := Kit.box(Vector3(0.07, 0.03, 0.05))
	bit.material = _chip_paint
	var how := ParticleProcessMaterial.new()
	how.direction = Vector3.UP
	how.spread = 65.0
	how.initial_velocity_min = 1.5
	how.initial_velocity_max = 4.0
	how.gravity = Vector3(0, -11, 0)
	how.angular_velocity_min = -400.0
	how.angular_velocity_max = 400.0
	how.scale_min = 0.6
	how.scale_max = 1.6
	how.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_SPHERE
	how.emission_sphere_radius = 0.2
	var p := GPUParticles3D.new()
	p.amount = 18
	p.lifetime = 0.7
	p.one_shot = true
	p.explosiveness = 1.0
	p.emitting = false
	p.process_material = how
	p.draw_pass_1 = bit
	p.visibility_aabb = AABB(Vector3(-4, -3, -4), Vector3(8, 7, 8))
	return p


static func _now() -> float:
	return WorldRules.now()
