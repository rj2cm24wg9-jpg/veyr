class_name BossFoe
extends SliceFoe
## A foe with several moves, each drawn on the ground before it lands, and phases as its health falls. The numbers are the
## browser game's (web/src/game/play/boss.ts, web/src/game/data/bosstune.ts through data/boss_moves.json).
## A boss is a script beside this one, <id>_foe.gd: it fills `moves` and `steps`, picks with _next() and draws itself.
## On a guest's console the host's word is followed: the move, the phase and the reach of a leap travel in `report()`.

## It wants somebody beside it: main makes them, and gives them back with `friends_here.append`.
signal calls(boss: BossFoe, kind: String, at: Vector3)
## One of those it called is no longer wanted: the fight has started over.
signal sends_away(foe: SliceFoe)
## Something will fall here in `t` seconds. Guests are told, and see it; the host's console alone says whom it hurts.
signal warned(at: Vector3, r: float, t: float)
signal said(line: String)

## FAN a wedge ahead, RUSH a run in a line, LEAP a jump to where you stood, SPIN round and round, RAY a line of light,
## CALL no blow at all.
enum How { FAN, RUSH, LEAP, SPIN, RAY, CALL }

const PAUSE := [0.0, 0.6, 0.4, 0.3] ## breath between moves, by phase
const CHANGE := 1.6 ## seconds a new phase takes, when nothing hurts it
const REEL := 1.1 ## seconds a heavy blow into its back costs it
const LOST := 45.0 ## nobody is near enough to see it walk home

## Where each of them lives, by id: main says it, on a guest's console as well.
static var homes: Dictionary[String, Vector3] = {}

## His own, as Bram's: what else rolls near him, and how often, depends on how busy the machine is.
var dice := RandomNumberGenerator.new()
## name -> {how, tell, lock (the part of the tell in which it still turns), turn, r (reach), half, time, dmg, rest, and
## where it has them: speed, every, open (seconds it is dizzy after), high, then (the move that follows at once)}
var moves: Dictionary = {}
## The parts of its health at which the second and the third phase begin.
var steps: Array[float] = [0.66, 0.33]
var phase_words: Array[String] = ["", "", "", ""]
var greeting := ""
var walk: Array[float] = [0.0, 2.3, 2.9, 2.9]
var near := 2.6 ## it comes no nearer than this
var parry_open := 1.9
var arena := 11.5 ## a run that goes further than this from where it lives ends against the stones
var phase := 1
var move := "" ## the one it is showing, doing or recovering from
var dizzy := false ## it stands open: strike now
var friends_here: Array[SliceFoe] = []

var _rest := 0.0
var _spot := Vector3.ZERO ## where a leap comes down
var _air: Dictionary = {} ## {from, to, high, time}: it is in the air
var _caught: Array[Node3D] = []
var _tick := 0.0
var _safe := 0.0
var _press_in := 0.0
var _drops: Array[Dictionary] = []
var _sign: MeshInstance3D
var _met := false
var _was := [IDLE, "", 1]


func _ready() -> void:
	super()
	dice.randomize()
	_post = homes.get(boss_id, global_position)
	tree_exiting.connect(_unmark_all)


# ---------------------------------------------------------------- what a boss fills in

## The next move for somebody `far` metres away, or "" to keep walking.
func _next(_far: float) -> String:
	return ""


## Every step of a fight, on the host's console.
func _fight(_dt: float) -> void:
	pass


## A phase has begun. On every console.
func _on_phase(_n: int) -> void:
	pass


## A tell or a blow has begun. On every console.
func _began(_what: String, _state: int) -> void:
	pass


## Back at the start, or fallen.
func _tidy() -> void:
	pass


## `k` runs from 0 to 1 through a tell or a blow.
func _show(_k: float, _dt: float) -> void:
	pass


## How hard its own blows are; what falls on the ground is as hard for everybody.
func _might() -> float:
	return 1.0


## What a blow is worth to it.
func _price(n: float) -> float:
	return n * (1.3 if dizzy else 1.0)


## What comes down on a warned place.
func _falling() -> Node3D:
	return null


# ---------------------------------------------------------------- the fight

func _physics_process(dt: float) -> void:
	if state == DEAD:
		return
	_clock += dt
	if puppet:
		_follow()
		_fall_down(dt)
		return
	_cool = maxf(0.0, _cool - dt)
	_safe = maxf(0.0, _safe - dt)
	if state in [IDLE, CHASE]:
		_choose()
	var to := target.global_position - global_position
	to.y = 0.0
	var far := to.length()
	var go := Vector3.ZERO
	if state == IDLE:
		go = _idle(far)
		if go == Vector3.ZERO and state == IDLE:
			_pose() # it stands where it lives; the hills there may not be solid while nobody is near
			return
	else:
		_phases()
		_press(dt)
		_fight(dt)
		match state:
			CHASE:
				go = _walk(to, far, dt)
			TELL:
				_tell(to, far, dt)
			STRIKE:
				go = _do(dt)
			RECOVER:
				if _clock >= _rest and _air.is_empty():
					_calm()
	_fall_down(dt)
	if _air.is_empty():
		velocity.x = go.x
		velocity.z = go.z
		velocity.y = 0.0 if is_on_floor() else velocity.y - 22.0 * dt
		move_and_slide()
	else:
		_fly()
	rotation.y = lerp_angle(rotation.y, atan2(-_look.x, -_look.z), 1.0 - exp(-12.0 * dt)) if state != STRIKE else atan2(-_look.x, -_look.z)
	_pose()


func _idle(far: float) -> Vector3:
	var back := _post - global_position
	if target.hp > 0.0 and far < float(_def.aggro) and Vector2(back.x, back.z).length() < float(_def.leash):
		_enter(CHASE)
		_cool = 0.6
		if not _met:
			_met = true
			said.emit(greeting)
		return Vector3.ZERO
	if back.y > 4.0 or far > LOST:
		global_position = _post
		velocity = Vector3.ZERO
	back.y = 0.0
	if back.length() > 1.0:
		_look = back.normalized()
		return _look * float(_def.run)
	if hp < max_hp or phase > 1 or not friends_here.is_empty():
		_start_over()
	return Vector3.ZERO


## It has settled: a fight left is a fight started over.
func _start_over() -> void:
	hp = max_hp
	phase = 1
	move = ""
	dizzy = false
	_press_in = 0.0
	for f in standing():
		sends_away.emit(f)
	friends_here.clear()
	_unmark_all()
	_tidy()


func _walk(to: Vector3, far: float, dt: float) -> Vector3:
	if target.hp <= 0.0 or global_position.distance_to(_post) > float(_def.leash) or far > float(_def.aggro) * 1.8:
		move = ""
		_enter(IDLE)
		_tidy()
		return Vector3.ZERO
	_turn(to, far, 3.2, dt)
	if _cool <= 0.0:
		var next := _next(far)
		if next:
			_show_move(next)
			return Vector3.ZERO
	return _look * walk[phase] if far > near else Vector3.ZERO


func _show_move(id: String) -> void:
	move = id
	dizzy = false
	_spot = target.global_position
	_enter(TELL)
	_began(id, TELL)


func _tell(to: Vector3, far: float, dt: float) -> void:
	var m: Dictionary = moves[move]
	if _clock < float(m.tell) * float(m.get("lock", 0.5)):
		_turn(to, far, float(m.get("turn", 4.0)), dt)
		_spot = target.global_position
	if _clock < float(m.tell):
		return
	_enter(STRIKE)
	_caught.clear()
	_tick = 0.0
	if int(m.how) == How.LEAP:
		_jump(Vector3(_spot.x, _ground(_spot), _spot.z), float(m.high), float(m.time))
	elif int(m.how) == How.CALL:
		_called()
	_began(move, STRIKE)


## The blow itself. Returns how it moves meanwhile.
func _do(dt: float) -> Vector3:
	var m: Dictionary = moves[move]
	var go := Vector3.ZERO
	var over := _clock >= float(m.time)
	var opens := float(m.get("open", 0.0))
	match int(m.how):
		How.FAN:
			_catch(m, func(h: Node3D) -> bool: return _level(h) and CombatRules.in_arc(global_position, _look, h.global_position, float(m.r), float(m.half)))
		How.RUSH:
			go = _look * float(m.speed)
			_catch(m, func(h: Node3D) -> bool: return _level(h) and _flat(h).length() < float(m.r))
			if _bumped():
				over = true
				opens = float(m.bump)
				_thud(0.3)
		How.SPIN:
			_turn(target.global_position - global_position, 1.0, 1.5, dt)
			_tick -= dt
			if _tick <= 0.0:
				_caught.clear()
				_catch(m, func(h: Node3D) -> bool: return _level(h) and _flat(h).length() < float(m.r))
				_tick = float(m.every)
		How.RAY:
			_catch(m, func(h: Node3D) -> bool: return _in_lane(h, float(m.r), float(m.half)))
		How.LEAP:
			over = _air.is_empty()
			if over:
				_thud(0.6)
				Fx.ring(global_position, float(m.r), Color("ffcf90"), 0.6)
				_catch(m, func(h: Node3D) -> bool: return _level(h) and _flat(h).length() < float(m.r))
	if over and state == STRIKE:
		if opens > 0.0:
			open_up(opens)
		elif m.has("then"):
			_show_move(m.then)
		else:
			_recover(float(m.get("rest", 0.5)))
	return go


## Everybody here for whom `test` holds is struck, once.
func _catch(m: Dictionary, test: Callable) -> void:
	for hero: Node3D in fighters():
		if not hero in _caught and test.call(hero):
			_caught.append(hero)
			_blow(hero, float(m.dmg) * float(_tune().get("dmg", 1.0)) * _might(), global_position, m.get("parry", false))


func _blow(hero: Node3D, damage: float, from: Vector3, may_parry := false) -> void:
	var n := roundi(damage)
	if hero is Friend:
		if hero.alive():
			(hero as Friend).struck.emit(hero, self, n)
	elif hero.take_hit(n, from) == "parry" and may_parry:
		parried()


## Only a blow of the hand or the beak can be turned back on it.
func parried() -> void:
	if state in [STRIKE, RECOVER] and moves.get(move, {}).get("parry", false) and not dizzy:
		Fx.number("Parried!", global_position + Vector3(0, 3.0, 0), "crit")
		open_up(parry_open)


## It stands and sways: every blow is worth more until it is over.
func open_up(seconds: float) -> void:
	Fx.number("Dizzy!", global_position + Vector3(0, 3.2, 0), "info")
	dizzy = true
	_rest = seconds
	_cool = 0.0
	_enter(RECOVER)


func _recover(seconds: float) -> void:
	_cool = (seconds + float(PAUSE[phase]) + dice.randf() * 0.4) * float(_tune().get("pace", 1.0))
	_rest = minf(0.3, _cool)
	_enter(RECOVER)


func _calm() -> void:
	if dizzy:
		dizzy = false
		_cool = (0.2 + float(PAUSE[phase])) * float(_tune().get("pace", 1.0))
	move = ""
	_enter(CHASE)


func _phases() -> void:
	if phase > steps.size() or hp >= max_hp * steps[phase - 1] or not _air.is_empty():
		return
	phase += 1
	move = ""
	dizzy = false
	_unmark()
	_safe = CHANGE
	_rest = CHANGE
	_cool = 0.3
	_enter(RECOVER)
	_new_phase()


func _new_phase() -> void:
	Fx.number(phase_words[phase], global_position + Vector3(0, 3.6, 0), "info")
	Fx.ring(global_position, 4.0, Color("ffb45e"), 0.7)
	_on_phase(phase)


func _tune() -> Dictionary:
	var all: Dictionary = GameData.table("boss_moves").tune
	return all[boss_id][clampi(company.size(), 1, 4) - 1][phase - 1] if all.has(boss_id) else {}


## The pressure of its kind: now and then something falls on whoever keeps furthest off (or nearest).
func _press(dt: float) -> void:
	var p: Dictionary = _tune().get("press", {})
	if p.is_empty() or phase < int(p.from) or dizzy or not _air.is_empty():
		return
	_press_in += dt
	if _press_in < float(p.every):
		return
	_press_in = 0.0
	var them := fighters()
	them.sort_custom(func(a: Node3D, b: Node3D) -> bool: return (_flat(a).length() < _flat(b).length()) == (p.pattern == "near"))
	Fx.number(p.text, global_position + Vector3(0, 3.4, 0), "info")
	for hero in them.slice(0, int(p.targets)):
		for i in int(p.chain):
			drop(hero.global_position, float(p.r), float(p.t) + i * float(p.gap), float(p.dmg))


# ---------------------------------------------------------------- what falls

func drop(at: Vector3, r: float, t: float, damage: float) -> void:
	at.y = _ground(at)
	warn(at, r, t, damage)
	warned.emit(at, r, t)


func warn(at: Vector3, r: float, t: float, damage := 0.0) -> void:
	if _drops.size() < 12:
		_drops.append({"at": at, "r": r, "t": t, "left": t, "dmg": damage, "mark": Fx.mark(), "thing": null})


func _fall_down(dt: float) -> void:
	for d: Dictionary in _drops.duplicate():
		d.left -= dt
		if d.left > 0.0:
			Fx.show_mark(d.mark, 0, d.at, 0.0, d.r, PI, 1.0 - d.left / d.t)
			if d.left < 0.3 and d.thing == null:
				d.thing = _falling()
				if d.thing:
					d.thing.top_level = true
					add_child(d.thing)
			if d.thing:
				d.thing.global_position = d.at + Vector3(0, d.left / 0.3 * 11.0, 0)
		elif d.mark:
			Fx.free_mark(d.mark)
			d.mark = null
			Fx.burst(14, d.at + Vector3(0, 0.4, 0), 4.0, Color("d8c8b0"), 0.6, 0.25, 1.5)
			Sound.play(&"thud", d.at, 0.5, 1.4)
			if d.thing:
				d.thing.global_position = d.at
			if d.dmg > 0.0:
				for hero in fighters():
					if Vector2(hero.global_position.x - d.at.x, hero.global_position.z - d.at.z).length() < d.r and absf(hero.global_position.y - d.at.y) < 2.0:
						_blow(hero, d.dmg, d.at)
		elif d.left < -0.9 or d.thing == null:
			if d.thing:
				d.thing.queue_free()
			_drops.erase(d)
		else:
			d.thing.scale = Vector3.ONE * maxf(0.01, 1.0 + d.left / 0.9)


# ---------------------------------------------------------------- moving

func _jump(to: Vector3, high: float, time: float) -> void:
	_air = {"from": global_position, "to": to, "high": high, "time": time}
	_clock = 0.0


func _fly() -> void:
	var k := minf(1.0, _clock / float(_air.time))
	global_position = (_air.from as Vector3).lerp(_air.to, k) + Vector3(0, sin(k * PI) * float(_air.high), 0)
	velocity = Vector3.ZERO
	if k >= 1.0:
		_air = {}
		_landed_from_air()


func _landed_from_air() -> void:
	pass


func _bumped() -> bool:
	if Vector2(global_position.x - _post.x, global_position.z - _post.z).length() > arena and _look.dot(global_position - _post) > 0.0:
		return true
	for i in get_slide_collision_count():
		var c := get_slide_collision(i)
		if c.get_collider() is StaticBody3D and c.get_normal().y < 0.4 and c.get_normal().dot(_look) < -0.3:
			return true
	return false


func _turn(to: Vector3, far: float, rate: float, dt: float) -> void:
	if far > 0.05:
		var way := rotate_toward(atan2(_look.x, _look.z), atan2(to.x, to.z), rate * dt)
		_look = Vector3(sin(way), 0, cos(way))


func _thud(how_much: float) -> void:
	Sound.play(&"thud", global_position)
	Fx.burst(20, global_position + Vector3(0, 0.3, 0), 6.0, Color("d8c8b0"), 0.8, 0.3, 1.5)
	if _flat(target).length() < 25.0:
		Fx.shake_by(how_much)


## Where the ground is, under a place.
func _ground(at: Vector3) -> float:
	var q := PhysicsRayQueryParameters3D.create(at + Vector3(0, 3, 0), at + Vector3(0, -12, 0), 1)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	return hit.position.y if hit else _post.y


# ---------------------------------------------------------------- who is here

func fighters() -> Array[Node3D]:
	var out: Array[Node3D] = []
	for h: Variant in (company if company else [target]):
		if is_instance_valid(h) and h.hp > 0.0:
			out.append(h)
	return out


## Those it called who still stand.
func standing() -> Array[SliceFoe]:
	var out: Array[SliceFoe] = []
	for f: Variant in friends_here:
		if is_instance_valid(f) and f.alive():
			out.append(f)
	friends_here = out
	return out


## Asks for `n` more, round the edge of its ground.
func call_up(kind_: String, n: int, off := 0.0) -> void:
	for i in n:
		var a := dice.randf() * TAU
		var at := _post + Vector3(cos(a), 0, sin(a)) * (off if off > 0.0 else arena - 0.5)
		at.y = _ground(at) + 0.1
		Fx.burst(16, at + Vector3(0, 0.5, 0), 3.0, Color("d8c8a8"), 0.7, 0.2, 2.0)
		calls.emit(self, kind_, at)


func _called() -> void:
	pass


func _flat(h: Node3D) -> Vector3:
	return (h.global_position - global_position) * Vector3(1, 0, 1)


func _level(h: Node3D) -> bool:
	return absf(h.global_position.y - global_position.y) < 2.0


func _in_lane(h: Node3D, long: float, half: float) -> bool:
	var to := _flat(h)
	var along := to.dot(_look)
	return along > 0.0 and along < long and absf(to.dot(Vector3(-_look.z, 0, _look.x))) < half


# ---------------------------------------------------------------- what is hurt

func take_hit(n: int, from: Vector3) -> void:
	if puppet or state == DEAD:
		super(n, from)
	else:
		var much := worth(n, from)
		var back := in_the_back(from) and state != IDLE
		if much > 0:
			super(much, from)
			if back and state != DEAD:
				_reel(REEL)


func worth(n: int, from: Vector3) -> int:
	if state == DEAD or _safe > 0.0:
		return 0
	return maxi(1, roundi(_price(n * (FIRE if burnt else STITCH if in_the_back(from) else 1.0))))


## Not in the air, nor on the way there.
func in_the_back(from: Vector3) -> bool:
	return super(from) and _air.is_empty() and not (state in [TELL, STRIKE] and int(moves.get(move, {}).get("how", How.CALL)) == How.LEAP)


## Whatever it was at is broken off.
func _reel(seconds: float) -> void:
	_unmark()
	move = ""
	dizzy = false
	_caught.clear()
	_cool = (0.3 + float(PAUSE[phase])) * float(_tune().get("pace", 1.0))
	_rest = seconds
	_enter(RECOVER)


func fall() -> void:
	if state == DEAD:
		return
	_unmark_all()
	_tidy()
	super()
	if not puppet:
		for f in standing():
			f.fall()
		var low := _ground(global_position)
		if global_position.y > low + 0.2:
			create_tween().tween_property(self, "global_position:y", low, 0.4).set_ease(Tween.EASE_IN)


# ---------------------------------------------------------------- between consoles

## The state's place in the report also says which move, which phase, whether it is dizzy and how far off a leap ends.
func report() -> PackedFloat32Array:
	var r := super()
	var quarters := clampi(roundi(((_spot - global_position) * Vector3(1, 0, 1)).length() * 4.0), 0, 127) if state == TELL else 0
	r[4] = state + (8 if dizzy else 0) + 16 * (moves.keys().find(move) + 1) + 256 * (phase - 1) + 1024 * quarters
	if quarters > 0 and int(moves[move].how) == How.LEAP: # it may still be turning towards the place
		r[3] = atan2(global_position.x - _spot.x, global_position.z - _spot.z)
	return r


func hear(r: PackedFloat32Array) -> void:
	if state == DEAD:
		return
	var code := clampi(int(r[4]), 0, 131071)
	var plain := r.duplicate()
	plain[4] = code & 7
	super(plain)
	dizzy = code & 8 != 0
	var no := (code >> 4) & 15
	move = moves.keys()[no - 1] if no > 0 and no <= moves.size() else ""
	if move == "" and state in [TELL, STRIKE]:
		state = CHASE
	phase = clampi(((code >> 8) & 3) + 1, 1, steps.size() + 1)
	_spot = Vector3(r[0], r[1], r[2]) + Vector3(-sin(r[3]), 0, -cos(r[3])) * (code >> 10) / 4.0
	if state != IDLE and not _met:
		_met = true
		said.emit(greeting)
	if phase > int(_was[2]):
		_new_phase()
	elif phase < int(_was[2]):
		_tidy()
	if state in [TELL, STRIKE] and [state, move] != _was.slice(0, 2):
		_began(move, state)
	_was = [state, move, phase]


# ---------------------------------------------------------------- what is seen

func _pose() -> void:
	var m: Dictionary = moves.get(move, {})
	if state == TELL and not m.is_empty():
		var k := minf(1.0, _clock / float(m.tell))
		_show(k, get_physics_process_delta_time())
		if int(m.how) == How.CALL:
			return
		if _sign == null:
			_sign = Fx.mark()
		var way := rotation.y + PI
		match int(m.how):
			How.FAN:
				Fx.show_mark(_sign, 1, global_position, way, float(m.r), float(m.half), k)
			How.RUSH:
				Fx.show_mark(_sign, 2, global_position, way, float(m.speed) * float(m.time), float(m.r), k)
			How.RAY:
				Fx.show_mark(_sign, 2, Vector3(global_position.x, _ground(global_position + _look), global_position.z), way, float(m.r), float(m.half), k)
			How.LEAP:
				Fx.show_mark(_sign, 0, Vector3(_spot.x, _ground(_spot), _spot.z), 0.0, float(m.r), PI, k)
			How.SPIN:
				Fx.show_mark(_sign, 0, global_position, 0.0, float(m.r), PI, k)
		return
	_unmark()
	_show(minf(1.0, _clock / float(m.time)) if state == STRIKE and not m.is_empty() else 0.0, get_physics_process_delta_time())


func _unmark() -> void:
	Fx.free_mark(_sign)
	_sign = null


func _unmark_all() -> void:
	_unmark()
	for d: Dictionary in _drops:
		Fx.free_mark(d.mark)
		if is_instance_valid(d.thing):
			d.thing.queue_free()
	_drops.clear()
	_air = {}
