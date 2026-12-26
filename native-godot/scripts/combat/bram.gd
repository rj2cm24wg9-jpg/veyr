class_name Bram
extends SliceFoe
## Bram, Warden of the Giant Forest, the second boss: runs of maul blows, a charge down a lane, a leap onto whoever stands off,
## roots that answer under whoever crowds him, and goblins once the forest rages. What he does, how long it takes and what it
## costs is web/src/game/play/bosses/bram.ts; the numbers it shares are read from data/boss_fights.json and boss_moves.json.
## He is a SliceFoe to everybody else: `state` says what kind of moment it is, `now` which.

enum { DORMANT, INTRO, STALK, WIND, SWING, CHARGE_TELL, CHARGE, LEAP_TELL, LEAP, SLAM, REST, ENRAGE, STAGGER, HURT }

const KIND := {
	DORMANT: IDLE, INTRO: CHASE, STALK: CHASE, WIND: TELL, SWING: STRIKE, CHARGE_TELL: TELL, CHARGE: STRIKE, LEAP_TELL: TELL,
	LEAP: STRIKE, SLAM: RECOVER, REST: RECOVER, ENRAGE: RECOVER, STAGGER: RECOVER, HURT: RECOVER,
}
const GREETING := "You cut the old wood. Now the old wood cuts back."
const RAGES := "The forest rages!"
const SPLITS := "The heartwood splits!"
const DANGER := Color(0.85, 0.16, 0.1, 0.75)
const SAP := Color("8aa040")
const DUST := Color("4a4438")
const BLOWS: Array[int] = [16, 18, 22, 16]
const PACE: Array[float] = [1.0, 1.2, 1.32]
const LEAP_WIDE := 2.8
## A parry in this game leaves a foe open for a second longer; his takes 0.4 more to shake off.
const PARRIED := 1.4
const LIES := 20.0
const COMMITTED: Array[int] = [DORMANT, INTRO, ENRAGE, LEAP, SLAM, CHARGE] ## nothing breaks these off

var now := DORMANT
var phase := 1
var centre := Vector3.ZERO
var dice := RandomNumberGenerator.new()

var _fight: Dictionary
var _boss: Dictionary
var _dur := 1.0
var _blow := 0
var _blows := 2
var _side := 1.0
var _push := Vector3.ZERO
var _aim_at := Vector3.ZERO
var _from := Vector3.ZERO
var _caught: Array[Node3D] = []
var _pressed := 0.0
var _footing := 0.0 ## heavy blows wear it down; at nothing he reels (web BossPoise)
var _unstruck := 0.0
var _braced := 0.0 ## seconds in which it does not give
var _roots: Array = [] ## [where, seconds left, how wide, how long, damage or 0, mark]
var _called: Array[SliceFoe] = []
var _lane: MeshInstance3D
var _figure: BramBody
var _going := Vector3.ZERO
var _was := Vector3.ZERO


func _ready() -> void:
	_fight = GameData.table("boss_fights").bram
	_boss = GameData.bosses[boss_id]
	# a friend who comes in mid-fight finds him anywhere in his grove
	centre = (get_parent() as Main).world.glade if get_parent() is Main else global_position
	super()
	_mark.queue_free()
	dice.randomize()
	_reset()


func _build() -> void:
	_figure = BramBody.new()
	_body.add_child(_figure)


func _exit_tree() -> void:
	_drop_marks()


func _tune() -> Dictionary:
	return GameData.table("boss_moves").tune.bram[clampi(company.size(), 1, 4) - 1][phase - 1]


# ------------------------------------------------------------------ what everybody asks of a foe

func report() -> PackedFloat32Array:
	var r := super()
	var way := (_aim_at - centre) / float(_boss.r)
	# the same eight numbers as any foe's: which moment, his anger and which blow beside where he will land, no number above 100,000
	r[4] = now | phase << 4 | _blow << 6 | clampi(roundi(way.x * 60.0) + 64, 0, 127) << 8
	r[5] = minf(_clock, 15.0) + 16.0 * clampi(roundi(way.z * 60.0) + 64, 0, 127)
	return r


func hear(r: PackedFloat32Array) -> void:
	if state == DEAD:
		return
	if trail.is_empty():
		global_position = Vector3(r[0], r[1], r[2])
	trail.add(Time.get_ticks_msec() / 1000.0, Vector3(r[0], r[1], r[2]), r[3])
	var code := maxi(0, int(r[4]))
	phase = clampi(code >> 4 & 3, 1, 3)
	_blow = code >> 6 & 3
	_blows = phase + 1
	var clock := clampf(r[5], 0.0, 2047.0)
	_aim_at = centre + Vector3((code >> 8 & 127) - 64, 0, int(clock) / 16 - 64) / 60.0 * float(_boss.r)
	max_hp = maxf(1.0, r[7])
	hp = clampf(r[6], 1.0, max_hp)
	var next := clampi(code & 15, DORMANT, HURT)
	if next != now:
		_go(next, _long(next))
	_clock = fmod(clock, 16.0)


## How long a moment lasts, for a console that only watches it.
func _long(s: int) -> float:
	match s:
		WIND: return 0.8 if _blow == 0 else 0.65
		SWING, SLAM: return 0.3
		CHARGE_TELL: return _fight.CHARGE_TELL
		CHARGE: return _fight.CHARGE_T
		LEAP_TELL: return _fight.LEAP_TELL
		LEAP: return _fight.LEAP_AIR
		INTRO: return 3.0
		HURT: return 0.75
	return 1.0


func take_hit(n: int, from: Vector3) -> void:
	var much := worth(n, from)
	if much == 0:
		return
	var back := in_the_back(from)
	super(n if puppet else much, from)
	if state != DEAD and not puppet:
		if back and now != STAGGER and not now in COMMITTED:
			_go(HURT, _long(HURT))
		elif not back and _gives_way() and not now in COMMITTED and not now in [STAGGER, HURT]:
			Fx.number("Poise broken!", global_position + Vector3(0, 2.6, 0), "crit")
			_go(STAGGER, float(_poise().stagger))
		Fx.burst(8, global_position + Vector3(0, 1.4, 0) + (from - global_position).normalized() * 0.5, 3.5, Color("ffe6b8"), 0.35, 0.12)


func worth(n: int, from: Vector3) -> int:
	if state == DEAD or now in [DORMANT, INTRO, ENRAGE]:
		return 0
	return maxi(1, roundi(n * (FIRE if burnt else STITCH if in_the_back(from) else 1.0) * (1.3 if now == STAGGER else 1.0)))


func in_the_back(from: Vector3) -> bool:
	return super(from) and not now in [LEAP_TELL, LEAP]


func _poise() -> Dictionary:
	return GameData.table("boss_moves").poise.bram


func _most_footing() -> float:
	return roundf(float(_poise().max) * (1.0 + float(_poise().grow) * (phase - 1)))


## A blow wears his footing down. True when it breaks.
func _gives_way() -> bool:
	if _braced > 0.0:
		return false
	_unstruck = 0.0
	_footing = minf(_footing, _most_footing()) - float(_poise().heavy if heavy and not burnt else _poise().light)
	if _footing > 0.0:
		return false
	_footing = _most_footing()
	_braced = float(_poise().immune)
	return true


func _find_footing(dt: float) -> void:
	_braced = maxf(0.0, _braced - dt)
	_unstruck += dt
	if _unstruck >= float(_poise().regenAfter):
		_footing = minf(_most_footing(), _footing + float(_poise().regen) * dt)


func parried() -> void:
	if now in [WIND, SWING, REST, STALK]:
		Fx.number("Parried!", global_position + Vector3(0, 2.6, 0), "crit")
		_go(STAGGER, PARRIED)


## One knee, the maul planted, the head bowed.
func fall() -> void:
	if state == DEAD:
		return
	state = DEAD
	hp = 0.0
	_clock = 0.0
	remove_from_group("foes")
	collision_layer = 0
	_drop_marks()
	_send_away()
	Sound.play(&"death", global_position + Vector3.UP)
	fell.emit(self)
	var t := create_tween()
	t.tween_interval(LIES)
	t.tween_callback(func() -> void: Fx.burst(30, global_position + Vector3(0, 0.6, 0), 2.5, DUST, 1.2, 0.3, 1.0))
	t.tween_callback(queue_free)


# ------------------------------------------------------------------ the fight

func _physics_process(dt: float) -> void:
	_clock += dt
	if state == DEAD:
		velocity = Vector3(0, 0.0 if is_on_floor() else velocity.y - 22.0 * dt, 0)
		if not puppet:
			move_and_slide()
		return
	_grow_roots(dt)
	if puppet:
		_follow()
		_marks()
		return
	if now == DORMANT:
		for h in _standing():
			if _off(h) < float(_boss.r):
				target = h
				_go(INTRO, 3.0)
				break
		return
	if _standing().all(func(h: Node3D) -> bool: return _off(h) > float(_boss.reach)):
		_reset()
		return
	_find_footing(dt)
	_think(dt)
	_marks()


func _everybody() -> Array[Node3D]:
	return company if company else [target] as Array[Node3D]


func _standing() -> Array[Node3D]:
	return _everybody().filter(func(h: Node3D) -> bool: return is_instance_valid(h) and h.hp > 0.0)


## How far from the middle of the grove.
func _off(h: Node3D) -> float:
	return Vector2(h.global_position.x - centre.x, h.global_position.z - centre.z).length()


func _reset() -> void:
	_send_away()
	_drop_marks()
	global_position = centre + GameData.from_web(0, 2.5)
	velocity = Vector3.ZERO
	_look = -GameData.from_web(0, 1)
	rotation.y = atan2(-_look.x, -_look.z)
	hp = max_hp
	phase = 1
	_pressed = 0.0
	_footing = _most_footing()
	_unstruck = 0.0
	_braced = 0.0
	_push = Vector3.ZERO
	_going = Vector3.ZERO
	_go(DORMANT, 1.0)


func _go(s: int, long: float) -> void:
	var before := now
	now = s
	state = KIND[s]
	_dur = maxf(0.001, long)
	_clock = 0.0
	_landed = false
	_caught.clear()
	if not (before == LEAP_TELL and s == LEAP):
		_free_lane()
	var mouth := global_position + Vector3(0, 1.7, 0)
	match s:
		INTRO:
			Sound.play(&"growl", mouth, 1.0, 0.7)
			_say(GREETING, 5.0)
		SWING:
			Sound.swing(_blow >= 2, mouth)
		CHARGE_TELL, LEAP_TELL:
			Sound.play(&"charge", mouth)
		CHARGE, LEAP:
			Sound.swing(true, mouth)
		SLAM:
			Sound.play(&"thud", global_position)
			Fx.ring(global_position, 3.0, SAP, 0.5)
			Fx.burst(26, global_position + Vector3(0, 0.3, 0), 6.0, DUST, 0.9, 0.35, 1.5)
			_shake(0.5)
		STAGGER:
			Sound.play(&"parry", mouth)
		HURT:
			Fx.number("Staggered!", global_position + Vector3(0, 2.6, 0), "crit")
			Sound.play(&"parry", mouth)
		ENRAGE:
			Sound.play(&"roar", mouth)
			_shake(0.35)
			_say(RAGES if phase == 2 else SPLITS, 3.0)


func _say(words: String, seconds: float) -> void:
	var main := get_parent() as Main
	if main and main.player.global_position.distance_to(centre) < float(_boss.reach):
		main.hud.say(words, seconds, "Bram" if words == GREETING else "")


func _shake(much: float) -> void:
	var main := get_parent() as Main
	if main and main.player.global_position.distance_to(global_position) < 14.0:
		Fx.shake_by(much)
		Pad.rumble(much, much, 0.2)


func _rest(t: float) -> void:
	_cool = (t + [0.55, 0.35, 0.22][phase - 1] + dice.randf() * 0.35) * float(_tune().pace)
	_go(STALK, 1.0)


func _think(dt: float) -> void:
	_choose()
	var foe: Node3D = target if is_instance_valid(target) and target.hp > 0.0 and _off(target) < float(_boss.r) + 1.5 else null
	if now in [STALK, REST, STAGGER, HURT]:
		if phase == 1 and hp <= max_hp * 0.5:
			phase = 2
			_go(ENRAGE, 1.5)
			_call_goblins()
		elif phase == 2 and hp <= max_hp * 0.2:
			phase = 3
			_go(ENRAGE, 1.2)
	if now not in [INTRO, ENRAGE]:
		_press(dt)
	var k := clampf(_clock / _dur, 0.0, 1.0)
	var over := _clock >= _dur
	var to := (foe.global_position - global_position) * Vector3(1, 0, 1) if foe else Vector3.ZERO
	var far := to.length() if foe else 99.0
	var quick := PACE[phase - 1]
	var walk := 0.0
	var aside := 0.0
	match now:
		INTRO, ENRAGE:
			_face(to, 1.5, dt)
			if over:
				_rest(0.2 if now == INTRO else 0.1)
		STALK:
			if foe == null:
				var home := (centre + GameData.from_web(0, 2.5) - global_position) * Vector3(1, 0, 1)
				_face(home if home.length() > 0.6 else -GameData.from_web(0, 1), 3.0, dt)
				walk = 2.2 if home.length() > 0.6 else 0.0
			else:
				_face(to, 4.5 * quick, dt)
				_cool -= dt
				if _cool <= 0.0 and _pick(foe, far):
					return
				var speed := 2.4 if phase == 1 else 3.2
				if far > 2.6 and _hidden(foe): # nobody is safe behind the altar: he comes round it
					walk = speed * 0.5
					aside = speed
				elif far > 13.0:
					walk = speed * 1.15
				elif far > 5.0 or far <= 2.6:
					aside = 1.2 # he holds the range and circles: the charge and the leap decide from here
				else:
					walk = speed
				if dice.randf() < dt * 0.4 and aside < 2.0:
					_side = -_side
		WIND:
			if k < 0.7:
				_face(to, 5.0 * quick, dt)
			if foe and far > 2.4 and k < 0.6:
				walk = 2.2
			if over:
				_go(SWING, 0.3)
				_push += _look * 4.0
		SWING:
			var last := _blow >= _blows - 1
			if k < 0.7:
				_strike_all(BLOWS[_blow] + (2 if phase > 1 else 0), func(h: Node3D) -> bool:
					return CombatRules.in_arc(global_position, _look, h.global_position, 3.4 if last else 3.1, 0.75 if last else 1.05))
			if now == SWING and over:
				_blow += 1
				if _blow < _blows:
					_go(WIND, 0.65)
				elif phase >= 2 and foe and far > 4.0 and dice.randf() < (0.5 if phase == 3 else 0.35):
					_go(CHARGE_TELL, _fight.CHARGE_TELL)
				else:
					_go(REST, [0.6, 0.35, 0.25][phase - 1])
		CHARGE_TELL:
			if k < 0.65:
				_face(to, 4.0, dt)
			if over:
				_go(CHARGE, _fight.CHARGE_T)
		CHARGE:
			velocity = _look * float(_fight.CHARGE_LEN) / float(_fight.CHARGE_T)
			_strike_all(22 + (2 if phase > 1 else 0), func(h: Node3D) -> bool:
				return Vector2(h.global_position.x - global_position.x, h.global_position.z - global_position.z).length() < float(_fight.CHARGE_RADIUS))
			var stuck := _move(velocity, dt)
			Fx.burst(1, global_position + Vector3(0, 0.15, 0), 0.8, DUST, 0.5, 0.35)
			if now == CHARGE and (over or stuck):
				_go(REST, 0.7)
			return
		LEAP_TELL:
			_face(_aim_at - global_position, 6.0, dt)
			if foe and _dur - _clock > float(_fight.LEAP_LOCK):
				_aim_at = _aim_at.lerp(foe.global_position, minf(1.0, dt * 4.0))
			_aim_at = _inside(_aim_at, 1.6)
			if over:
				_from = global_position
				_push = Vector3.ZERO
				_go(LEAP, _fight.LEAP_AIR)
		LEAP:
			_face(_aim_at - global_position, 8.0, dt)
			var ground := lerpf(_from.y, Land.floor_at(_aim_at.x, _aim_at.z, centre.y), k)
			global_position = Vector3(lerpf(_from.x, _aim_at.x, k), ground + sin(k * PI) * 3.2, lerpf(_from.z, _aim_at.z, k))
			velocity = Vector3.ZERO
			if over:
				_go(SLAM, 0.3)
				_strike_all(28, func(h: Node3D) -> bool:
					return Vector2(h.global_position.x - global_position.x, h.global_position.z - global_position.z).length() < LEAP_WIDE)
			_turn_body()
			return
		SLAM:
			if over:
				_go(REST, 0.9)
		REST:
			if k > 0.4:
				_face(to, 3.0, dt)
			if over:
				_rest(0.0)
		STAGGER, HURT:
			if over:
				_rest(0.2)
	_push *= exp(-7.0 * dt)
	_move(_look * walk + _look.cross(Vector3.UP) * aside * _side + _push, dt)


## What comes next. True when something does.
func _pick(foe: Node3D, far: float) -> bool:
	var r := dice.randf()
	_cool = 0.35
	if far > 5.0 and far < 14.0 and r < 0.45 and not _hidden(foe):
		_go(CHARGE_TELL, _fight.CHARGE_TELL)
	elif phase >= 2 and far > 3.5 and far < 13.0 and r >= 0.45 and r < 0.8:
		_aim_at = _inside(foe.global_position, 1.6)
		_go(LEAP_TELL, _fight.LEAP_TELL)
	elif far < 3.4:
		_blow = 0
		_blows = phase + 1
		_go(WIND, 0.8)
	else:
		return false
	return true


## Something solid stands between them, for shoulders as wide as his.
func _hidden(foe: Node3D) -> bool:
	var from := global_position + Vector3(0, 0.8, 0)
	var way := (foe.global_position - global_position) * Vector3(1, 0, 1)
	var wide := way.normalized().cross(Vector3.UP) * (float(_def.radius) + 0.1)
	for side: float in [-1.0, 1.0]:
		var q := PhysicsRayQueryParameters3D.create(from + wide * side, from + wide * side + way, 1)
		var hit := get_world_3d().direct_space_state.intersect_ray(q)
		if not hit.is_empty() and hit.collider is StaticBody3D:
			return true
	return false


func _inside(at: Vector3, edge: float) -> Vector3:
	var out := (at - centre) * Vector3(1, 0, 1)
	return centre + out.limit_length(float(_boss.r) - edge)


func _face(to: Vector3, rate: float, dt: float) -> void:
	if Vector2(to.x, to.z).length() < 0.05:
		return
	var is_ := atan2(_look.x, _look.z)
	var by := clampf(wrapf(atan2(to.x, to.z) - is_, -PI, PI), -rate * dt, rate * dt)
	_look = Vector3(sin(is_ + by), 0, cos(is_ + by))


## Walks, stays in his grove, and says whether something stopped him.
func _move(go: Vector3, dt: float) -> bool:
	var fall_ := 0.0 if is_on_floor() else velocity.y - 22.0 * dt
	velocity = Vector3(go.x, fall_, go.z)
	move_and_slide()
	var in_ := _inside(global_position, 1.2)
	var edge := Vector2(in_.x - global_position.x, in_.z - global_position.z).length() > 0.001
	if edge:
		global_position = Vector3(in_.x, global_position.y, in_.z)
	if global_position.y < centre.y - 2.0: # never lost under the ground
		global_position.y = centre.y
	_turn_body()
	return is_on_wall() and go.length() > 1.0


func _turn_body() -> void:
	rotation.y = atan2(-_look.x, -_look.z)


func _strike_all(damage: int, hits: Callable) -> void:
	for h in _standing():
		if h in _caught or absf(h.global_position.y - global_position.y) > 2.5 or not hits.call(h):
			continue
		_caught.append(h)
		_hurt(h, damage * float(_tune().dmg), global_position) # harder for a party


func _hurt(h: Node3D, damage: float, from: Vector3) -> void:
	if h is Friend:
		(h as Friend).struck.emit(h, self, roundi(damage))
	elif h.take_hit(roundi(damage), from) == "parry":
		parried()


# ------------------------------------------------------------------ the roots, and the goblins

func _press(dt: float) -> void:
	var p: Dictionary = _tune().press
	if phase < int(p.from):
		return
	_pressed += dt
	if _pressed < float(p.every):
		return
	_pressed = 0.0
	var near := _standing().filter(func(h: Node3D) -> bool: return _off(h) <= float(_boss.reach))
	near.sort_custom(func(a: Node3D, b: Node3D) -> bool: return a.global_position.distance_squared_to(global_position) < b.global_position.distance_squared_to(global_position))
	for h: Node3D in near.slice(0, int(p.targets)):
		roots(h.global_position, int(p.dmg))
		if number and not (get_parent() as Main).coop.friends.is_empty():
			Net.send(&"roots", [number, h.global_position])


## A circle where somebody stands, and then what comes up in it. A guest's console only shows it: `damage` 0.
func roots(at: Vector3, damage := 0) -> void:
	var p: Dictionary = _tune().press
	_roots.append([at, float(p.t), float(p.r), float(p.t), damage, Fx.mark()])
	Sound.play(&"growl", at, 0.6, 0.6)
	_say(p.text, 2.0)


func _grow_roots(dt: float) -> void:
	for r: Array in _roots:
		r[1] -= dt
		Fx.show_mark(r[5], 0, r[0], 0.0, r[2], PI, 1.0 - maxf(0.0, r[1]) / r[3], DANGER)
		if r[1] > 0.0:
			continue
		Fx.burst(24, r[0] + Vector3(0, 0.3, 0), 5.0, SAP, 0.7, 0.3, 3.0)
		Sound.play(&"thud", r[0])
		Fx.free_mark(r[5])
		for h in _standing() if r[4] else [] as Array[Node3D]:
			if absf(h.global_position.y - r[0].y) < 2.0 and Vector2(h.global_position.x - r[0].x, h.global_position.z - r[0].z).length() < r[2]:
				_hurt(h, r[4], r[0])
	_roots = _roots.filter(func(r: Array) -> bool: return r[1] > 0.0)


func _call_goblins() -> void:
	var main := get_parent() as Main
	for x: float in [-4.0, 4.0] if _everybody().size() >= 3 else [4.0]:
		var g := main._spawn("called", centre + GameData.from_web(x, 1.0) + Vector3(0, 0.1, 0))
		g.target = target
		_called.append(g)
		Fx.burst(16, g.global_position + Vector3(0, 0.4, 0), 3.0, SAP, 0.65, 0.3)


func _send_away() -> void:
	for g: Variant in _called:
		if is_instance_valid(g) and (g as SliceFoe).alive():
			(get_parent() as Main).coop.forget(g)
			g.remove_from_group("foes")
			g.queue_free()
	_called.clear()


# ------------------------------------------------------------------ what is seen

func _marks() -> void:
	if not now in [WIND, CHARGE_TELL, LEAP_TELL, LEAP]:
		return
	if _lane == null:
		_lane = Fx.mark()
	var k := clampf(_clock / _dur, 0.0, 1.0)
	var at := global_position
	var yaw := rotation.y + PI
	match now:
		WIND:
			var last := _blow >= _blows - 1
			Fx.show_mark(_lane, 1, at, yaw, 3.4 if last else 3.1, 0.75 if last else 1.05, k, DANGER)
		CHARGE_TELL:
			Fx.show_mark(_lane, 2, at, yaw, float(_fight.CHARGE_LEN) + float(_fight.CHARGE_RADIUS), _fight.CHARGE_RADIUS, k, DANGER)
		_:
			var whole := float(_fight.LEAP_TELL) + float(_fight.LEAP_AIR)
			Fx.show_mark(_lane, 0, Vector3(_aim_at.x, Land.floor_at(_aim_at.x, _aim_at.z, centre.y), _aim_at.z), 0.0, LEAP_WIDE, PI, (_clock + (float(_fight.LEAP_TELL) if now == LEAP else 0.0)) / whole, DANGER)


func _free_lane() -> void:
	Fx.free_mark(_lane)
	_lane = null


func _drop_marks() -> void:
	_free_lane()
	for r: Array in _roots:
		Fx.free_mark(r[5])
	_roots.clear()


func _pose() -> void:
	pass # he moves with the picture, not with the physics: see _process


func _process(dt: float) -> void:
	var moved := global_position - _was
	_was = global_position
	_going = _going.lerp(moved * Vector3(1, 0, 1) / maxf(dt, 0.001), 1.0 - exp(-10.0 * dt))
	var pace := minf(_going.length(), 3.6) if now in [STALK, WIND] else 0.0
	var hold: Array = BramBody.CARRY
	var quick := 6.0
	match now:
		WIND:
			hold = BramBody.LIFT[mini(_blow, 2)]
			quick = 7.0
		SWING:
			hold = BramBody.LAND[mini(_blow, 2)]
			quick = 24.0
		CHARGE_TELL, CHARGE:
			hold = BramBody.BRACE
			quick = 8.0
		LEAP_TELL, LEAP, ENRAGE:
			hold = BramBody.LIFT[2]
		SLAM:
			hold = BramBody.LAND[2]
			quick = 30.0
		REST:
			hold = BramBody.LAND[mini(maxi(_blow - 1, 0), 2)] if _clock < 0.25 else BramBody.CARRY
		STAGGER, HURT:
			hold = BramBody.REEL
			quick = 12.0
	if state == DEAD:
		_figure.live(dt, 0.0, BramBody.KNEEL, 3.0, clampf(_clock, 0.0, 1.0))
		_figure.glow(Color.BLACK)
		return
	if now == DORMANT:
		hold = BramBody.KNEEL
	elif now == INTRO and _clock < 1.2:
		hold = BramBody.KNEEL
	_figure.glow(Color("1a2408") if phase == 2 else Color("3a4a10") if phase == 3 else Color.BLACK)
	_figure.live(dt, pace, hold, quick, 1.0 if hold == BramBody.KNEEL else 0.0)
