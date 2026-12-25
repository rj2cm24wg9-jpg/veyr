class_name Foe
extends CharacterBody3D
## Anything that fights the hero: common foes (Mob) and bosses (Boss) both extend this. It holds the health, the states,
## the walking, the shown blow and what a blow does to it. What it decides is think(), a few times a second; what moves
## and lands is act(), every physics frame. The base is a whole, simple fighter: it closes in, shows a blow, strikes, stands open.
##
## To build on it: give setup() a definition ({hp, run, speed, aggro, leash, radius, height, attacks: [...]} as in
## data/mobs.json), override build_body() and pose() for the looks, think() for the decisions, and any of the on_ words.

signal fell(foe: Foe)

enum { IDLE, CHASE, TELL, STRIKE, RECOVER, STAGGER, FLEE, RETURN, DEAD }

const THINK_HZ := 10.0
const PARRIED := 1.3 ## seconds a foe reels when its blow is parried

var kind := "goblin"
var boss_id := ""
## the spawn the realm knows it by ("w1"), or ""
var key := ""
var title := ""
var state := IDLE
var hp := 1.0
var max_hp := 1.0
var radius := 0.5
var height := 1.8
## who it is after. The host moves foes, so this may be another player's hero
var target: Node3D
var home := Vector3.ZERO
var yaw := 0.0
var def: Dictionary = {}
var attacks: Array = []
## the blow being shown or struck, and the spot it is aimed at
var attack: Dictionary = {}
var aim := Vector3.ZERO

var _clock := 0.0 ## seconds in this state
var _cool := 0.0 ## seconds until it may strike again
var _reel := 0.0
var _landed := false
var _go := Vector3.ZERO ## where its feet want to take it, m/s
var _shove := Vector3.ZERO ## knocked back, or thrown forward by its own lunge
var _turn := 7.0
var _heed := true ## it looks at its target as it moves
var _shape: CollisionShape3D
var _body: Node3D
var _mark: FoeMark


static func make(p_kind: String, at: Vector3, p_target: Node3D, p_boss := "") -> Foe:
	var f := Foe.new()
	f.kind = p_kind
	f.boss_id = p_boss
	f.target = p_target
	f.position = at
	return f


func _ready() -> void:
	collision_layer = 8
	collision_mask = 7
	_shape = CollisionShape3D.new()
	add_child(_shape)
	_mark = FoeMark.new()
	add_child(_mark)
	if def.is_empty():
		setup(definition())
	_body = build_body()
	add_child(_body)
	stand_up(global_position)
	tree_exiting.connect(leave)


## Its numbers. A boss answers with its own table.
func definition() -> Dictionary:
	var d: Dictionary = GameData.foes[kind].duplicate()
	d.attacks = [d.attack]
	if boss_id:
		d.hp = CombatRules.boss_hp(GameData.bosses[boss_id], 1 + Game.friends.size())
		title = GameData.bosses[boss_id].name
	return d


func setup(d: Dictionary) -> void:
	def = d
	attacks = d.get("attacks", [])
	max_hp = float(d.hp)
	hp = max_hp
	radius = float(d.radius)
	height = float(d.height)
	var c := CapsuleShape3D.new()
	c.radius = minf(radius, 0.8)
	c.height = maxf(height, c.radius * 2.0)
	_shape.shape = c
	_shape.position.y = c.height / 2.0
	for a: Dictionary in attacks:
		FoeMark.prepare(a)


## Alive and whole at a place, which becomes its home. A pooled foe comes back through here.
func stand_up(at: Vector3) -> void:
	home = at
	global_position = at
	velocity = Vector3.ZERO
	hp = max_hp
	_go = Vector3.ZERO
	_shove = Vector3.ZERO
	_cool = 0.0
	collision_layer = 8
	enter(IDLE)
	if not Game.foes.has(self):
		Game.foes.append(self)
	Tick.add(self, THINK_HZ)


## Out of the world's reach: no longer thinking and no longer something to fight.
func leave() -> void:
	Tick.drop(self)
	Game.foes.erase(self)
	_mark.visible = false


func alive() -> bool:
	return state != DEAD


func fighting() -> bool:
	return state != DEAD and state != IDLE and state != RETURN


func forward() -> Vector3:
	return Vector3(sin(yaw), 0.0, cos(yaw))


# ------------------------------------------------------------------ deciding

## About ten times a second. Sets where the feet go (go_to, stay) and begins blows (begin).
func think(_dt: float) -> void:
	if target == null or not is_instance_valid(target):
		target = Game.hero
		return
	var far := flat_to(target).length()
	var astray := flat(home - global_position).length() > float(def.leash)
	match state:
		IDLE:
			stay()
			if can_fight(target) and far < float(def.aggro) and not astray:
				notice()
		CHASE:
			if not can_fight(target) or astray or far > float(def.aggro) * 1.8:
				enter(RETURN)
				return
			var a: Dictionary = attacks[0]
			if far > float(a.range) * 0.85:
				go_to(target.global_position, float(def.run))
			else:
				stay()
				if _cool <= 0.0:
					begin(a)
		RETURN:
			head_home()


func notice() -> void:
	enter(CHASE)


func head_home() -> void:
	var back := flat(home - global_position)
	if back.length() < 1.2 or _clock > 25.0:
		hp = max_hp # a fight left is a fight started over
		stay()
		enter(IDLE)
	else:
		go_to(home, float(def.run) * 0.8)


func go_to(at: Vector3, speed: float) -> void:
	head(at - global_position, speed)


## Walks some way at some speed, unless water or the edge of the land is there.
func head(way: Vector3, speed: float) -> void:
	way.y = 0.0
	var l := way.length()
	_go = way * (speed / l) if l > 0.05 else Vector3.ZERO
	if _go != Vector3.ZERO and not open_ground(global_position + _go * 0.35):
		_go = Vector3.ZERO


func stay() -> void:
	_go = Vector3.ZERO


## Dry land inside the zone.
func open_ground(at: Vector3) -> bool:
	return Game.world == null or (Game.world.bounds().has_point(Vector2(at.x, at.z)) and Game.world.water_at(at.x, at.z) - Game.world.height_at(at.x, at.z) < 0.6)


func can_fight(who: Node3D) -> bool:
	return who != null and is_instance_valid(who) and float(who.get("hp")) > 0.0


static func flat(v: Vector3) -> Vector3:
	return Vector3(v.x, 0.0, v.z)


func flat_to(who: Node3D) -> Vector3:
	return flat(who.global_position - global_position)


# ------------------------------------------------------------------ blows

## Shows a blow. It turns with its target at first, then it is committed.
func begin(a: Dictionary) -> void:
	attack = a
	aim = target.global_position
	stay()
	enter(TELL)
	_mark.begin(a)
	_follow_mark(0.0)
	on_tell()


## Is a place inside the blow now being struck?
func in_blow(at: Vector3) -> bool:
	if absf(at.y - global_position.y) > 2.2 and not attack.get("target", false):
		return false
	if not attack.has("shape"):
		return CombatRules.in_arc(global_position, forward(), at, float(attack.size), float(attack.half))
	var to := flat(at - _blow_from())
	var d := to.length()
	match int(attack.shape):
		FoeMark.CIRCLE:
			return d < float(attack.size) + 0.3
		FoeMark.FAN:
			return d < float(attack.size) * 0.85 + 0.3 and (d < 0.05 or absf(angle_difference(yaw, atan2(to.x, to.z))) < float(attack.half) + 0.3)
	if attack.get("body", false):
		return d < radius + 0.75
	var f := forward()
	var along := to.dot(f)
	return along > -0.3 and along < float(attack.size) * 0.9 and absf(to.x * f.z - to.z * f.x) < float(attack.get("width", 0.7)) + 0.35


func _blow_from() -> Vector3:
	if attack.get("target", false):
		return aim
	return global_position + (forward() * 1.4 if attack.get("ground", false) else Vector3.ZERO)


## Struck once by each blow, whenever in its active moment it is touched.
func _land() -> void:
	if can_fight(target) and in_blow(target.global_position):
		_landed = true
		if target.take_hit(int(attack.dmg), global_position) == "parry":
			on_parried()


func _follow_mark(k: float) -> void:
	var at := _blow_from()
	if attack.get("target", false):
		at.y = Game.world.height_at(at.x, at.z) if Game.world else at.y
	_mark.follow(at, yaw, k, int(attack.get("shape", 1)) == FoeMark.LANE)


## A blow taken. `how`: "cut" (light), "heavy", "blunt" (heavy, mace), "fire", "shot", "ember". Answers what it cost.
func take_hit(amount: float, from: Vector3, how := "cut") -> int:
	if state == DEAD:
		return 0
	var n := maxi(1, roundi(amount * weakness(how, from)))
	var heavy := how in ["heavy", "blunt"]
	hp = maxf(0.0, hp - n)
	var away := flat(global_position - from).normalized()
	_shove += away * (5.0 if heavy else 2.5) * float(def.get("mass", 1.0))
	var word := "crit" if heavy else "hit"
	if hp <= 0.0:
		die()
	elif reels(how):
		word = "break"
		stagger(0.7)
	elif state == IDLE or state == RETURN:
		notice()
	if weakness(how, from) < 1.0:
		word = "block"
	var at := global_position + Vector3(0, minf(1.7, height * 0.8), 0) - away * radius * 0.8
	Events.foe_struck.emit(self, n, word, at)
	Events.impact.emit(0.75 if state == DEAD else (0.55 if heavy else 0.25), at)
	on_struck(how)
	return n


## How much of a blow gets through: a shield from the front, a fear of fire.
func weakness(how: String, _from: Vector3) -> float:
	return float(def.get("fireWeak", 1.0)) if how in ["fire", "ember"] else 1.0


## Does this blow put it off its feet? Not in the middle of its own if it is too set on it (hyper).
func reels(how: String) -> bool:
	return how in ["heavy", "blunt"] and not armoured()


func armoured() -> bool:
	var hyper: String = def.get("hyper", "")
	return (hyper != "" and state == STRIKE) or (hyper == "attack" and state == TELL)


func stagger(seconds: float) -> void:
	if state == DEAD:
		return
	_reel = seconds * float(def.get("reel", 1.0))
	stay()
	enter(STAGGER)


func die() -> void:
	hp = 0.0
	stay()
	enter(DEAD)
	collision_layer = 0
	Tick.drop(self)
	Game.foes.erase(self)
	fell.emit(self)
	Events.foe_fell.emit(self)
	on_fell()


# what a kind may add
func on_tell() -> void:
	pass


func on_strike() -> void:
	pass


func on_struck(_how: String) -> void:
	pass


func on_parried() -> void:
	stagger(PARRIED)


## A foe that is not from a pool lies a while and is gone.
func on_fell() -> void:
	var t := create_tween()
	t.tween_interval(2.5)
	t.tween_callback(queue_free)


# ------------------------------------------------------------------ every frame

func _physics_process(dt: float) -> void:
	act(dt)


func act(dt: float) -> void:
	_clock += dt
	_cool -= dt
	match state:
		TELL:
			var tell := float(attack.tell)
			var k := _clock / tell
			if k < (0.3 if attack.get("target", false) else 0.7) and is_instance_valid(target):
				face(target.global_position - global_position, 5.0, dt)
				_take_aim()
			_follow_mark(minf(k, 1.0))
			if k >= 1.0:
				enter(STRIKE)
				on_strike()
		STRIKE:
			var lunge := float(attack.get("lunge", 0.0))
			if lunge > 0.0:
				_shove = (_shove + forward() * lunge * dt * 8.0).limit_length(lunge)
			if not _landed:
				_land()
			if state == STRIKE and _clock >= float(attack.active):
				enter(RECOVER)
				_cool = float(attack.cooldown) + randf() * 0.6
		RECOVER:
			if _clock >= float(attack.recover):
				enter(CHASE)
		STAGGER:
			if _clock >= _reel:
				enter(CHASE)
		CHASE:
			if _heed and is_instance_valid(target):
				face(target.global_position - global_position, _turn, dt)
		IDLE, FLEE, RETURN:
			if _go != Vector3.ZERO:
				face(_go, 5.0, dt)
	_move(dt)
	pose(dt)


## An aimed blow never falls farther off than it can reach.
func _take_aim() -> void:
	aim = target.global_position
	if attack.get("target", false):
		aim = global_position + flat(aim - global_position).limit_length(float(attack.range))
		aim.y = target.global_position.y


func face(way: Vector3, rate: float, dt: float) -> void:
	if absf(way.x) + absf(way.z) > 0.02:
		yaw = rotate_toward(yaw, atan2(way.x, way.z), rate * dt)


func _move(dt: float) -> void:
	rotation.y = yaw
	# one that stands still on the ground costs the physics nothing
	if _go == Vector3.ZERO and _shove.length_squared() < 0.01 and is_on_floor():
		velocity = Vector3.ZERO
		return
	velocity = Vector3(_go.x + _shove.x, 0.0 if is_on_floor() else velocity.y - 22.0 * dt, _go.z + _shove.z)
	_shove *= exp(-dt * (2.0 if state == STRIKE else 7.0))
	move_and_slide()


func enter(s: int) -> void:
	state = s
	_clock = 0.0
	_landed = false
	if _mark:
		_mark.visible = false


# ------------------------------------------------------------------ looks

## What it looks like, facing +Z. Made once.
func build_body() -> Node3D:
	var turned := Node3D.new()
	var shapes := Node3D.new()
	shapes.rotation.y = PI # the greybox shapes face -Z; everything in the world faces +Z
	turned.add_child(shapes)
	_cookie(shapes)
	return turned


## Moves the body to fit the state, every frame.
func pose(_dt: float) -> void:
	match state:
		TELL: _body.rotation.x = -0.35 * minf(1.0, _clock / float(attack.tell))
		STRIKE: _body.rotation.x = 0.5
		STAGGER: _body.rotation.x = -0.25
		DEAD: _body.rotation.x = -PI / 2 * minf(1.0, _clock / 0.45)
		_: _body.rotation.x = 0.0


## Evil Toy Penguin Caller Cookie, in the round: soot coat, bone belly, a gold winding key and a red bow.
func _cookie(b: Node3D) -> void:
	Kit.put(b, Kit.ball(0.9), Vector3(0, 0.95, 0), Kit.SOOT)
	Kit.put(b, Kit.ball(0.72), Vector3(0, 0.9, -0.26), Kit.BONE)
	Kit.put(b, Kit.ball(0.55), Vector3(0, 1.95, 0), Kit.SOOT)
	Kit.put(b, Kit.tube(0.0, 0.17, 0.55, 6), Vector3(0, 1.88, -0.7), Kit.COPPER, Vector3(-PI / 2, 0, 0))
	for s: float in [-1.0, 1.0]:
		Kit.put(b, Kit.ball(0.1), Vector3(s * 0.2, 2.08, -0.45), Kit.AMBER, Vector3.ZERO, 6.0)
		Kit.put(b, Kit.box(Vector3(0.14, 0.95, 0.42)), Vector3(s * 0.95, 1.05, 0), Kit.SOOT, Vector3(0, 0, s * 0.35))
		Kit.put(b, Kit.box(Vector3(0.4, 0.12, 0.6)), Vector3(s * 0.35, 0.07, -0.25), Kit.COPPER)
		Kit.put(b, Kit.tube(0.0, 0.17, 0.34, 6), Vector3(s * 0.18, 1.45, -0.62), Color("8e2f35"), Vector3(0, 0, s * PI / 2))
	Kit.put(b, Kit.tube(0.05, 0.05, 0.5, 6), Vector3(0, 1.2, 1.0), Kit.GOLD, Vector3(PI / 2, 0, 0))
	Kit.put(b, Kit.box(Vector3(0.75, 0.3, 0.08)), Vector3(0, 1.2, 1.28), Kit.GOLD)
