class_name SliceFoe
extends CharacterBody3D
## One fighter with one honest blow: it closes in, shows the blow for `tell` seconds, strikes where it was aiming, then
## stands open. Goblins and Cookie both run on this; only their numbers and shape differ. Bram (bram.gd) has moves of his own.

signal fell(foe: SliceFoe)
## A puppet was struck: its host has to say what that did.
signal asked(foe: SliceFoe, damage: int, from: Vector3)

enum { IDLE, CHASE, TELL, STRIKE, RECOVER, DEAD }

## The warg's howl (web mobs.ts NIGHT-01): it stands still for the notice, every hound within earshot
## joins the hunt, and the frenzy runs the pack a quarter faster with shorter waits between blows.
const NOTICE_T := 1.1
const HOWL_RANGE := 20.0
const FRENZY_T := 8.0
## The wraith's blink (web mobs.ts NIGHT-01): chosen for a blow from beyond this, it may fade out and
## come back at your flank this far off, and the tell still runs in full after it.
const BLINK_FAR := 2.5
const BLINK_CHANCE := 0.6
const BLINK_AT := 2.6

var kind := "goblin"
var boss_id := ""
var state := IDLE
var hp := 1.0
var max_hp := 1.0
var radius := 0.5
var target: Node3D ## the Player, or a Friend on the host's console
## Everybody it may go for. Empty when we are alone: then it is `target` and nobody else.
var company: Array[Node3D] = []
## Its number between consoles, 0 while nobody else needs one.
var number := 0
## On a guest's console: the host moves it, and here it is only drawn.
var puppet := false
var trail := NetTrail.new()

var _def: Dictionary
var _hit: Dictionary
var _base_hit: Dictionary ## the one honest blow, restored after a spat web
var _clock := 0.0
var _cool := 0.0
## Seconds of notice display left (the howl stood still for), and of a howl's frenzy.
var notice_left := 0.0
var frenzy_left := 0.0
## This tell was come to by blinking: the wail is FoeSound's, and the host tells a guest so its
## puppet snaps to the flank and wails there too, never sliding across the ground between.
var blinked := false
var _blink_rolled := false
var _landed := false
var _post := Vector3.ZERO
var _look := Vector3.FORWARD
var _body: Node3D
var _mark: MeshInstance3D
## Where a shot blow is aimed (the archer's arrow, web target attacks): the spot you stand,
## tracked for the first part of the tell, then committed. And which way a keeper circles.
var _aim := Vector3.ZERO
var _strafe := 1.0
var _shot: MeshInstance3D
var _aim_mark: MeshInstance3D


static func make(p_kind: String, at: Vector3, p_target: Player, p_boss := "") -> SliceFoe:
	var own := "res://scripts/combat/%s_foe.gd" % p_boss
	var f: SliceFoe
	if p_kind == "bram":
		f = Bram.new()
	elif p_boss and ResourceLoader.exists(own):
		f = (load(own) as GDScript).new()
	else:
		f = SliceFoe.new()
	f.kind = p_kind
	f.boss_id = p_boss
	f.target = p_target
	f.position = at
	return f


func _ready() -> void:
	_def = GameData.foes[kind]
	_hit = _def.attack
	_base_hit = _hit
	max_hp = CombatRules.boss_hp(GameData.bosses[boss_id], 1) if boss_id else int(_def.hp)
	hp = max_hp
	radius = _def.radius
	_post = global_position
	collision_layer = 8
	collision_mask = 7
	add_to_group("foes")
	var shape := CollisionShape3D.new()
	var c := CapsuleShape3D.new()
	c.radius = radius
	c.height = maxf(float(_def.height), radius * 2.0)
	shape.shape = c
	shape.position.y = c.height / 2.0
	add_child(shape)
	_body = Node3D.new()
	add_child(_body)
	_build()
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
	# a shot blow flies as a thin shaft from the hand to the aimed spot, as the web beam draws it
	if _hit.get("target", false) or not (_def.get("web", {}) as Dictionary).is_empty():
		_shot = Kit.put(self, Kit.tube(1.0, 1.0, 1.0, 6), Vector3.ZERO, Kit.BONE)
		_shot.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_shot.hide()


func alive() -> bool:
	return state != DEAD


func _physics_process(dt: float) -> void:
	if state == DEAD:
		return
	_clock += dt
	if puppet:
		_follow()
		return
	_cool = maxf(0.0, _cool - dt)
	if frenzy_left > 0.0:
		frenzy_left = maxf(0.0, frenzy_left - dt)
		if state == CHASE:
			_cool = maxf(0.0, _cool - dt * 0.35) # a frenzy shortens the wait, as in the web game
	if state in [IDLE, CHASE]:
		_choose()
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
				_notice()
			elif back.length() > 1.0:
				go = back.normalized() * float(_def.run) * 0.6
				_look = back.normalized()
			else:
				hp = max_hp # it has settled: a fight left is a fight started over
		CHASE:
			# a hound roused by a howl keeps coming from beyond its own sight while the frenzy lasts;
			# its leash from home still calls it back, as in the web game
			if target.hp <= 0.0 or astray or (far > float(_def.aggro) * 1.8 and frenzy_left <= 0.0):
				_enter(IDLE)
			elif notice_left > 0.0:
				notice_left = maxf(0.0, notice_left - dt) # the howl is stood still for: strike first
				_look = to.normalized() if far > 0.05 else _look
			else:
				_look = to.normalized() if far > 0.05 else _look
				var keep := float(_def.get("keep", 0.0))
				if _def.get("trait", "") == "blink" and not _blink_rolled and _cool <= 0.0 \
						and far > BLINK_FAR and far <= float(_def.get("reach", 0.0)):
					# chosen for a blow from beyond arm's length (web mobs.ts): once a blow cycle it
					# may blink to your flank instead of closing, and the tell runs in full after it
					_blink_rolled = true
					if randf() < BLINK_CHANCE:
						_blink()
						_enter(TELL)
						_aim = _aimed()
					else:
						go = _look * float(_def.run)
				elif keep > 0.0:
					# a keeper holds its range (web mobs.ts): the archer looses from where it stands,
					# the bat circles at its distance; pressed, either steps back, and far off it closes
					if _cool <= 0.0 and far <= float(_hit.range) and far >= float(_hit.get("min", 0.0)):
						_enter(TELL)
						_aim = _aimed()
					elif far < keep * 0.6:
						go = -_look * float(_def.run) * 0.8
					elif far > keep:
						go = _look * (float(_def.run) if far > 12.0 else float(_def.get("speed", _def.run)) * 1.2)
					else:
						if randf() < dt * 0.3:
							_strafe *= -1.0
						go = Vector3(-to.z, 0.0, to.x).normalized() * _strafe \
							* float(_def.get("speed", _def.run)) * 0.7
				elif _def.get("trait", "") == "web" and _cool <= 0.0 \
						and far >= float(_def.web.min) and far <= float(_def.web.range):
					# it spits web at the spot you stand (web mobs.ts): the tell tracks, then commits,
					# so stepping off the spot makes it land empty; close in, the bite is its blow
					_hit = _def.web
					_enter(TELL)
					_aim = _aimed()
				elif far > float(_hit.range) * 0.85:
					go = _look * float(_def.run) * (1.25 if frenzy_left > 0.0 else 1.0)
				elif _cool <= 0.0:
					_enter(TELL)
					_aim = _aimed()
		TELL:
			# it turns with you for the first half, then it is committed; a shot blow tracks the
			# spot you stand for only the first part of its tell (web target attacks), then lets go
			if _hit.get("target", false):
				if _clock < float(_hit.tell) * 0.3 and far > 0.05:
					_look = to.normalized()
					_aim = _aimed()
			elif _clock < float(_hit.tell) * 0.5 and far > 0.05:
				_look = to.normalized()
			if _clock >= float(_hit.tell):
				_enter(STRIKE)
		STRIKE:
			if not _landed:
				_landed = true
				for hero: Node3D in company if company else [target] as Array[Node3D]:
					if absf(hero.global_position.y - global_position.y) >= 2.0:
						continue
					if _hit.get("target", false):
						# the arrow lands on the aimed spot, whoever still stands there
						if Vector2(hero.global_position.x - _aim.x, hero.global_position.z - _aim.z).length() \
								< float(_hit.size) + 0.3:
							_strike(hero)
					elif CombatRules.in_arc(global_position, _look, hero.global_position, float(_hit.size), float(_hit.half)):
						_strike(hero)
				if _hit.get("target", false):
					Fx.ring(_aim, float(_hit.size), Color("c8a0ff"), 0.4)
					if _hit.name == "web": # pale strands where it lands, as the web game bursts it
						Fx.burst(10, _aim + Vector3.UP * 0.3, 1.4, Color("e8e8f0"), 0.8, 0.2, 1.0)
					else:
						Fx.burst(12, _aim + Vector3.UP * 0.2, 3.0, Color("4a3a5a"), 0.6, 0.3, 1.0)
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
	rotation.y = lerp_angle(rotation.y, atan2(-_look.x, -_look.z), 1.0 - exp(-12.0 * dt)) if state != STRIKE else atan2(-_look.x, -_look.z)
	_pose()


## The moment it notices somebody (web mobs.ts onNotice): a howling kind stands for its notice and
## every hound-family foe within earshot answers — it joins the hunt and runs hot. The cry itself and
## the "Howl" over it are FoeSound's, heard the same on a guest's console from the state change.
func _notice() -> void:
	if _def.get("trait", "") != "howl":
		return
	notice_left = NOTICE_T
	frenzy_left = FRENZY_T
	for o: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if o == self or not o.alive() or o.puppet or o._def.get("family", "") != "hound":
			continue
		if global_position.distance_to(o.global_position) > HOWL_RANGE:
			continue
		o.frenzy_left = FRENZY_T
		if o.state == IDLE:
			o._enter(CHASE)
			o._cool = 0.6 + randf() * 0.8


## Fade out and come back at the target's flank (web mobs.ts blink): a turn of the compass to one
## side or the other of where it stood, at BLINK_AT, facing the target, dust where it left and where
## it lands. The web game asks whether the landing is blocked; no such asking stands here, so it
## lands at the target's own height beside them. The wail is FoeSound's, from `blinked`.
func _blink() -> void:
	Fx.burst(18, global_position + Vector3.UP, 2.0, Color("5a6890"), 0.9, 0.25, 1.0)
	var side := -1.0 if randf() < 0.5 else 1.0
	var from := global_position - target.global_position
	var a := atan2(from.x, from.z) + side * (1.2 + randf() * 0.6)
	var at := target.global_position + Vector3(sin(a), 0.0, cos(a)) * BLINK_AT
	at.y = target.global_position.y
	global_position = at
	_look = (target.global_position - at).normalized()
	rotation.y = atan2(-_look.x, -_look.z)
	blinked = true
	Fx.burst(18, at + Vector3.UP, 2.0, Color("9fb8ff"), 0.9, 0.25, 1.0)


## The spot a shot blow is aimed at: where the target stands, never beyond the blow's reach.
func _aimed() -> Vector3:
	var at := target.global_position
	var d := at - global_position
	d.y = 0.0
	if d.length() > float(_hit.range):
		at = global_position + d.normalized() * float(_hit.range)
		at.y = target.global_position.y
	return at


func _pose() -> void:
	var shot_blow: bool = _hit.get("target", false)
	_mark.visible = state == TELL and not shot_blow
	# the aimed spot is ringed on the ground while the bow is drawn, filling as the tell runs;
	# a guest's puppet is not told the aim, so it shows no false spot (draw and twang still carry)
	if state == TELL and shot_blow and not puppet:
		if _aim_mark == null:
			_aim_mark = Fx.mark()
		Fx.show_mark(_aim_mark, 0, _aim, 0.0, float(_hit.size), PI, minf(1.0, _clock / float(_hit.tell)))
	elif _aim_mark:
		Fx.free_mark(_aim_mark)
		_aim_mark = null
	if _shot:
		_shot.visible = state == STRIKE and not puppet
		if _shot.visible:
			var from := Vector3(0.0, float(_def.height) * 0.7, 0.0)
			var way := to_local(_aim + Vector3.UP * 0.3) - from
			var thick := 0.08 if _hit.name == "web" else 0.03 # web beam widths, as shipped
			_shot.transform = Transform3D(
				Basis(Quaternion(Vector3.UP, way.normalized())).scaled_local(Vector3(thick, way.length(), thick)),
				from + way * 0.5)
	_body.rotation.x = 0.35 * minf(1.0, _clock / float(_hit.tell)) if state == TELL else (-0.5 if state == STRIKE else (-0.3 if notice_left > 0.0 else 0.0))


func _exit_tree() -> void:
	if _aim_mark:
		Fx.free_mark(_aim_mark)
		_aim_mark = null


func _strike(hero: Node3D) -> void:
	if hero is Friend:
		if hero.alive():
			(hero as Friend).struck.emit(hero, self, int(_hit.dmg))
	elif (hero as Player).take_hit(int(_hit.dmg), global_position, called()) == "parry":
		parried()


## What it is called, or "" when nobody has a name for it.
func called() -> String:
	var boss := boss_id if boss_id else kind
	if GameData.bosses.has(boss):
		return GameData.bosses[boss].name
	return GameData.table("codex").codex.BEASTS.get("goblin" if kind == "called" else kind, {}).get("name", "")


## A parry leaves it open for a second longer. A friend's arrives a moment after the blow.
func parried() -> void:
	if state in [STRIKE, RECOVER]:
		_cool = 1.2
		_enter(RECOVER)
		_clock = -1.0


## The nearest who still stands. It changes its mind only for somebody clearly nearer.
func _choose() -> void:
	if company.is_empty():
		return
	var best: Node3D = target if is_instance_valid(target) and target in company and target.hp > 0.0 else null
	var near := global_position.distance_to(best.global_position) * 0.75 if best else INF
	for hero in company:
		var far := global_position.distance_to(hero.global_position)
		if hero != best and hero.hp > 0.0 and far < near:
			best = hero
			near = far
	if best:
		target = best


## Who is here, and a boss's health for that many. What it has lost so far, it has still lost.
func meet(heroes: Array[Node3D]) -> void:
	company = heroes
	if not target in heroes:
		target = heroes[0]
	if boss_id and is_inside_tree():
		var left := hp / max_hp
		max_hp = CombatRules.boss_hp(GameData.bosses[boss_id], heroes.size())
		hp = maxf(1.0, roundf(max_hp * left)) if state != DEAD else 0.0


## What the host says of it: x, y, z, facing, state, how long in it, health, the most.
func hear(r: PackedFloat32Array) -> void:
	if state == DEAD:
		return
	# an older host tells no blink, and is still heard; a told blink snaps, never slides
	var told_blink: bool = r.size() > 8 and r[8] > 0.5
	if told_blink and not blinked:
		trail.clear()
		global_position = Vector3(r[0], r[1], r[2])
	blinked = told_blink
	if trail.is_empty():
		global_position = Vector3(r[0], r[1], r[2])
	trail.add(Time.get_ticks_msec() / 1000.0, Vector3(r[0], r[1], r[2]), r[3])
	state = clampi(int(r[4]), IDLE, RECOVER)
	_clock = r[5]
	max_hp = maxf(1.0, r[7])
	hp = clampf(r[6], 1.0, max_hp)


func report() -> PackedFloat32Array:
	var at := global_position
	return PackedFloat32Array([at.x, at.y, at.z, rotation.y, state, _clock, hp, max_hp,
		1.0 if blinked else 0.0])


func _follow() -> void:
	if not trail.is_empty():
		var at := trail.where(Time.get_ticks_msec() / 1000.0)
		global_position = at.pos
		rotation.y = at.yaw
	_pose()


func take_hit(n: int, from: Vector3) -> void:
	if state == DEAD:
		return
	if puppet:
		asked.emit(self, n, from)
		return
	hp = maxf(0.0, hp - n)
	if state == IDLE:
		_enter(CHASE)
	if hp <= 0.0:
		fall()


func fall() -> void:
	if state == DEAD:
		return
	state = DEAD
	hp = 0.0
	remove_from_group("foes")
	collision_layer = 0
	_mark.visible = false
	if _shot:
		_shot.hide()
	if _aim_mark:
		Fx.free_mark(_aim_mark)
		_aim_mark = null
	# It lands in its own dust: moss for a goblin, bone for one of Cookie's toys.
	Fx.burst(18, global_position + Vector3(0, 0.5, 0), 1.6, Color("7c8a4e") if kind == "goblin" else Color("d8c8b0"), 0.8, 0.2, 0.5, 2.5)
	fell.emit(self)
	var t := create_tween()
	t.tween_property(_body, "rotation:x", -PI / 2, 0.45)
	t.tween_interval(2.0)
	t.tween_callback(queue_free)


func _enter(s: int) -> void:
	state = s
	_clock = 0.0
	_landed = false
	if s in [IDLE, CHASE]: # a fresh approach may blink again, and no tell is come to by blinking yet
		blinked = false
		_blink_rolled = false
		if not _base_hit.is_empty():
			_hit = _base_hit


func _build() -> void:
	match kind:
		"cookie":
			_cookie()
		"soldier":
			_soldier()
		"mouse":
			_mouse()
		"undead_knight":
			_knight()
		"warg", "gravewolf":
			_hound()
		"spider", "broodmother":
			_spider()
		"bat":
			_bat()
		"bear":
			_bear()
		"ooze":
			_ooze()
		"skel_archer":
			_archer()
		"wraith":
			_wraith()
		_:
			_goblin()


func _goblin() -> void:
	var skin := Color("7c8a4e")
	Kit.put(_body, Kit.tube(0.17, 0.3, 0.7, 8), Vector3(0, 0.6, 0), Color("6a4a38"))
	Kit.put(_body, Kit.ball(0.2), Vector3(0, 1.1, -0.03), skin)
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.tube(0.0, 0.07, 0.3, 5), Vector3(s * 0.27, 1.16, 0), skin, Vector3(0, 0, -s * 1.3))
		Kit.put(_body, Kit.ball(0.035), Vector3(s * 0.08, 1.13, -0.2), Kit.AMBER, Vector3.ZERO, 3.0)
	Kit.put(_body, Kit.box(Vector3(0.04, 0.06, 0.45)), Vector3(0.3, 0.72, -0.3), Kit.BONE)


## The night director's creatures, Kit-built like the other SliceFoes: their web models live only in the
## web tree, unproven for Godot import/licence, so no coded skin pretends to be them — shape and colour
## say what stands there, and the tell/strike/recover pose moves it. A warg is the bigger, browner hound;
## a gravewolf the leaner grey one.
func _hound() -> void:
	var coat := Color("5a4632") if kind == "warg" else Color("6e6a72")
	var big := 1.15 if kind == "warg" else 0.95
	Kit.put(_body, Kit.ball(0.42 * big), Vector3(0, 0.72 * big, 0.05), coat)
	Kit.put(_body, Kit.ball(0.24 * big), Vector3(0, 0.92 * big, -0.52 * big), coat)
	Kit.put(_body, Kit.box(Vector3(0.2, 0.16, 0.34) * big), Vector3(0, 0.84 * big, -0.78 * big), coat)
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.tube(0.0, 0.07, 0.24, 5), Vector3(s * 0.13 * big, 1.18 * big, -0.48 * big), coat, Vector3(0, 0, -s * 0.3))
		Kit.put(_body, Kit.ball(0.035), Vector3(s * 0.1 * big, 0.98 * big, -0.72 * big), Kit.AMBER, Vector3.ZERO, 3.0)
		for z: float in [-0.32, 0.38]:
			Kit.put(_body, Kit.tube(0.06, 0.05, 0.62 * big, 6), Vector3(s * 0.2 * big, 0.31 * big, z * big), coat)
	Kit.put(_body, Kit.tube(0.02, 0.06, 0.55 * big, 5), Vector3(0, 0.78 * big, 0.62 * big), coat, Vector3(1.1, 0, 0))


func _spider() -> void:
	var big := 1.9 if kind == "broodmother" else 1.0
	var shell := Color("3a2f3f")
	Kit.put(_body, Kit.ball(0.42 * big), Vector3(0, 0.5 * big, 0.12 * big), shell)
	Kit.put(_body, Kit.ball(0.26 * big), Vector3(0, 0.44 * big, -0.38 * big), shell)
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.ball(0.04 * big), Vector3(s * 0.1 * big, 0.52 * big, -0.6 * big), Kit.AMBER, Vector3.ZERO, 3.0)
		for i in 4:
			var z := (-0.42 + i * 0.28) * big
			Kit.put(_body, Kit.tube(0.015, 0.035, 0.95 * big, 5), Vector3(s * 0.55 * big, 0.34 * big, z), shell,
				Vector3(0, s * (0.5 - i * 0.33), s * 1.05))


func _bat() -> void:
	var coat := Color("4a3a4a")
	Kit.put(_body, Kit.ball(0.26), Vector3(0, 1.25, 0), coat)
	Kit.put(_body, Kit.ball(0.17), Vector3(0, 1.48, -0.18), coat)
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.tube(0.0, 0.06, 0.3, 5), Vector3(s * 0.1, 1.72, -0.16), coat, Vector3(0, 0, -s * 0.35))
		Kit.put(_body, Kit.ball(0.03), Vector3(s * 0.07, 1.52, -0.33), Kit.AMBER, Vector3.ZERO, 3.0)
		Kit.put(_body, Kit.box(Vector3(0.85, 0.03, 0.42)), Vector3(s * 0.62, 1.38, 0.05), coat, Vector3(0, s * 0.25, s * 0.3))


func _bear() -> void:
	var coat := Color("4f3b2a")
	Kit.put(_body, Kit.ball(0.72), Vector3(0, 0.95, 0.08), coat)
	Kit.put(_body, Kit.ball(0.36), Vector3(0, 1.28, -0.72), coat)
	Kit.put(_body, Kit.box(Vector3(0.34, 0.26, 0.36)), Vector3(0, 1.16, -1.02), coat)
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.ball(0.11), Vector3(s * 0.24, 1.6, -0.66), coat)
		Kit.put(_body, Kit.ball(0.04), Vector3(s * 0.14, 1.36, -1.02), Kit.AMBER, Vector3.ZERO, 3.0)
		for z: float in [-0.42, 0.52]:
			Kit.put(_body, Kit.tube(0.13, 0.11, 0.78, 7), Vector3(s * 0.36, 0.39, z), coat)


func _ooze() -> void:
	var jelly := Color("5d7a4e")
	Kit.put(_body, Kit.ball(0.62), Vector3(0, 0.52, 0), jelly)
	Kit.put(_body, Kit.ball(0.4), Vector3(0.18, 0.95, -0.1), jelly)
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.ball(0.05), Vector3(s * 0.16, 0.72, -0.55), Kit.AMBER, Vector3.ZERO, 3.0)


## The dead archer of the old shrine: bone under a soot hood, a bow in hand.
func _archer() -> void:
	Kit.put(_body, Kit.tube(0.2, 0.34, 0.95, 8), Vector3(0, 0.72, 0), Kit.SOOT)
	Kit.put(_body, Kit.ball(0.19), Vector3(0, 1.42, 0), Kit.BONE)
	Kit.put(_body, Kit.tube(0.05, 0.3, 0.42, 8), Vector3(0, 1.62, 0.04), Kit.SOOT)
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.tube(0.06, 0.05, 0.66, 6), Vector3(s * 0.3, 1.05, -0.12), Kit.BONE, Vector3(0.7, 0, s * 0.4))
		Kit.put(_body, Kit.ball(0.035), Vector3(s * 0.07, 1.46, -0.17), Kit.AMBER, Vector3.ZERO, 3.0)
	Kit.put(_body, Kit.tube(0.02, 0.02, 1.05, 5), Vector3(0.42, 1.05, -0.3), Kit.TIMBER, Vector3(0, 0, 0.25))


## A wraith: a tattered soot shroud with no feet under it, and a pale face.
func _wraith() -> void:
	Kit.put(_body, Kit.tube(0.24, 0.52, 1.55, 9), Vector3(0, 0.95, 0), Kit.SOOT)
	Kit.put(_body, Kit.ball(0.2), Vector3(0, 1.78, -0.04), Color("cfc8d8"))
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.tube(0.05, 0.1, 0.85, 6), Vector3(s * 0.42, 1.15, -0.18), Kit.SOOT, Vector3(0.6, 0, s * 0.55))
		Kit.put(_body, Kit.ball(0.04), Vector3(s * 0.08, 1.82, -0.22), Kit.AMBER, Vector3.ZERO, 4.0)


## The deathless knight of the cold open: tall, soot armour, bone helm, a great blade. Kit-built like the
## other SliceFoes; the skeleton warrior model lives only in the web tree, unproven for Godot import/licence.
func _knight() -> void:
	Kit.put(_body, Kit.tube(0.34, 0.46, 1.0, 10), Vector3(0, 1.05, 0), Kit.SOOT)
	Kit.put(_body, Kit.box(Vector3(0.72, 0.16, 0.3)), Vector3(0, 1.52, 0), Kit.STONE)
	Kit.put(_body, Kit.ball(0.24), Vector3(0, 1.86, 0), Kit.BONE)
	Kit.put(_body, Kit.box(Vector3(0.08, 0.34, 0.44)), Vector3(0, 2.02, 0), Kit.SOOT)
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.tube(0.11, 0.13, 0.62, 8), Vector3(s * 0.2, 0.31, 0), Kit.SOOT)
		Kit.put(_body, Kit.tube(0.09, 0.11, 0.72, 8), Vector3(s * 0.48, 1.18, 0), Kit.STONE, Vector3(0, 0, s * 0.25))
		Kit.put(_body, Kit.ball(0.04), Vector3(s * 0.09, 1.9, -0.21), Kit.AMBER, Vector3.ZERO, 3.0)
	Kit.put(_body, Kit.box(Vector3(0.07, 0.1, 1.35)), Vector3(0.58, 0.95, -0.55), Kit.BONE, Vector3(0.5, 0, 0))
	Kit.put(_body, Kit.box(Vector3(0.3, 0.05, 0.05)), Vector3(0.58, 1.28, -0.08), Kit.GOLD)

## One of Cookie's toys: a tin soldier with a tall hat, a key in its back and a bayonet.
func _soldier() -> void:
	var red := Color("8e2f35")
	Kit.put(_body, Kit.tube(0.2, 0.24, 0.5, 10), Vector3(0, 0.72, 0), red)
	Kit.put(_body, Kit.ball(0.17), Vector3(0, 1.1, 0), Kit.BONE)
	Kit.put(_body, Kit.tube(0.17, 0.15, 0.34, 10), Vector3(0, 1.36, 0), Kit.SOOT)
	Kit.put(_body, Kit.box(Vector3(0.26, 0.05, 0.04)), Vector3(0, 0.98, 0.2), Kit.GOLD)
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.tube(0.08, 0.09, 0.48, 8), Vector3(s * 0.11, 0.24, 0), Kit.SOOT)
		Kit.put(_body, Kit.tube(0.06, 0.06, 0.42, 6), Vector3(s * 0.27, 0.76, -0.08), red, Vector3(0.5, 0, 0))
		Kit.put(_body, Kit.ball(0.03), Vector3(s * 0.06, 1.13, -0.15), Kit.AMBER, Vector3.ZERO, 3.0)
	Kit.put(_body, Kit.box(Vector3(0.05, 0.07, 0.8)), Vector3(0.24, 0.72, -0.35), Kit.TIMBER)
	Kit.put(_body, Kit.tube(0.0, 0.03, 0.36, 5), Vector3(0.24, 0.74, -0.9), Kit.BONE, Vector3(-PI / 2, 0, 0))


## And a mouse on wheels.
func _mouse() -> void:
	Kit.put(_body, Kit.ball(0.2), Vector3(0, 0.22, 0.05), Kit.STONE)
	Kit.put(_body, Kit.tube(0.02, 0.13, 0.28, 8), Vector3(0, 0.22, -0.22), Kit.STONE, Vector3(-PI / 2, 0, 0))
	Kit.put(_body, Kit.box(Vector3(0.2, 0.1, 0.03)), Vector3(0, 0.48, 0.12), Kit.GOLD)
	Kit.put(_body, Kit.tube(0.015, 0.02, 0.45, 5), Vector3(0, 0.2, 0.42), Kit.COPPER, Vector3(PI / 2, 0, 0))
	for s: float in [-1.0, 1.0]:
		Kit.put(_body, Kit.ball(0.08), Vector3(s * 0.11, 0.38, -0.08), Kit.STONE)
		Kit.put(_body, Kit.ball(0.03), Vector3(s * 0.07, 0.28, -0.25), Kit.AMBER, Vector3.ZERO, 3.0)
		Kit.put(_body, Kit.tube(0.08, 0.08, 0.04, 10), Vector3(s * 0.17, 0.08, 0.05), Kit.TIMBER, Vector3(0, 0, PI / 2))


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
		v.append_array([Vector3.ZERO, Vector3(sin(a), 0, -cos(a)) * reach, Vector3(sin(b), 0, -cos(b)) * reach])
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = v
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return m
