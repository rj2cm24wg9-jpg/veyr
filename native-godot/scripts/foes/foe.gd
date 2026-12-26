class_name Foe
extends Target
## One foe, ported from the web game's Mob (web/src/game/play/mobs.ts) and its decisions (mobai.ts): the same nine
## states, the same tells, reach, turns, courage and numbers, from data/foes.json. `Foes` runs them all, near ones every
## frame and far ones now and then; a foe has no _process of its own.

enum {IDLE, CHASE, TELL, ACTIVE, RECOVER, STAGGER, FLEE, DEAD, RETURN}

const LURKERS: Array[String] = ["spider", "broodmother", "ooze", "bear"]
const COWARDS: Array[String] = ["goblin", "bandit", "wolf", "hound", "mouse"]
## Seconds between two looks about by a foe on the hunt.
const THINK := 0.05
const NOTICE_TIME := 1.1
const HOWL_RANGE := 20.0
const FRENZY_TIME := 8.0
const BROOD_MAX := 4
const POISE_BAR := 600.0
const LIFE := 150.0 ## seconds before a slain foe stands again, once nobody can see it
const STATE_NAMES: Array[StringName] = [&"idle", &"chase", &"tell", &"active", &"recover", &"stagger", &"flee", &"dead", &"return"]

var def: Dictionary
var mind: Dictionary
var attacks: Array
var home := Vector2.ZERO
var state := IDLE
var t := 0.0
var speed := 0.0
var atk: Dictionary = {}
var aim := Vector2.ZERO
var victim: Fighter
var roused := false
var lurking := false
var respawns := true
## The realm knows this foe by its key and pays for it; one that a brood or a boss called up it does not.
var known := true
var body: Node3D
## Moved by another machine: `Net` sets where it is and we only draw it.
var puppet := false
var net_at := Vector3.ZERO
var net_yaw := 0.0
var dead_for := 0.0
var brood: Array[Foe] = []

var _think := 0.0
var _way := Vector2.ZERO
var _cd := 0.0
var _wait := 0.0
var _knock := Vector2.ZERO
var _wander := Vector2.ZERO
var _idle := 0.0
var _notice := 0.0
var _frenzy := 0.0
var _retarget := 0.0
var _side := 1.0
var _last := ""
var _cowed := false
var _shaken := false
var _struck_by: Dictionary = {}
var _hit: Array[Fighter] = []
var _spent := false
var _mark: MeshInstance3D
var _poise := POISE_BAR
var _poise_since := 9.0
var _poise_def: Dictionary = {}
var _family_poise: Dictionary = {}
var _again := 0.0
var _shown: StringName = &""


func setup(key_: String, kind_: String, at: Vector2) -> void:
	key = key_
	kind = kind_
	name = "%s_%s" % [kind_, key_]
	def = GameData.table("foes")[kind_]
	mind = def["profile"]
	attacks = def["attacks"]
	radius = def["radius"]
	height = def["height"]
	calm = def.get("flees", false)
	max_hp = def["hp"]
	hp = max_hp
	home = at
	var poise: Dictionary = GameData.table("combat")["poise"]
	_poise_def = poise["POISE"].get(kind_, {})
	_family_poise = poise["FAMILY_POISE"]
	_side = -1.0 if randf() < 0.5 else 1.0
	yaw = randf() * TAU
	stand(at)


func stand(at: Vector2) -> void:
	_wander = at
	position = Vector3(at.x, Land.floor_at(at.x, at.y), at.y)


func flat() -> Vector2:
	return Vector2(global_position.x, global_position.z)


func open() -> bool:
	return alive and visible


func unaware() -> bool:
	return alive and (state == IDLE or state == RETURN)


func opening(from: Vector3) -> String:
	if state == STAGGER:
		return "Reeling"
	var away := Vector2(from.x, from.z) - flat()
	if away.length() > 0.01 and away.normalized().dot(Vector2(sin(yaw), cos(yaw))) < -0.45 and state != TELL and state != ACTIVE:
		return "Backstab"
	return "Opening" if state == RECOVER else ""


# ------------------------------------------------------------------ taking blows

func take(b: Blow) -> int:
	if not alive:
		return 0
	var d := b.damage
	if b.fire:
		d = roundi(d * float(def["fireWeak"]))
	if kind == "horse" and state == RECOVER:
		d = roundi(d * 1.35)
	if puppet:
		# its own machine takes the blow; here it is only shown
		Net.tell("hit", {"m": key, "d": b.damage, "x": b.from.x, "z": b.from.z, "hv": b.heavy, "hd": b.hard, "f": b.fire, "fam": b.family}, Net.runner_of(Land.zone))
		_show_blow(b, false)
		return d
	if b.by != "":
		_struck_by[b.by] = true
	var to := Vector2(b.from.x, b.from.z) - flat()
	var guarded := false
	# a shield: half from the front, unless the blow is heavy or the foe reels
	if def.has("front") and not b.heavy and state != STAGGER and to.length() > 0.01 and to.normalized().dot(Vector2(sin(yaw), cos(yaw))) > 0.3:
		d = maxi(1, roundi(d * float(def["front"])))
		guarded = true
		Sound.play(&"block", global_position)
	hp -= d
	_show_blow(b, guarded)
	var away := -to.normalized() if to.length() > 0.01 else Vector2.ZERO
	_knock += away * (5.0 if b.heavy else 2.5) * (0.3 if kind == "horse" or kind == "redcap" else float(def.get("mass", 1.0)))
	roused = true
	if calm:
		state = FLEE
		t = 4.0
	elif _reels(b):
		stagger(0.5 if kind == "redcap" else 0.7)
	elif state == IDLE or state == RETURN:
		state = CHASE
	if hp <= 0.0:
		die()
		return d
	if not _cowed and kind in COWARDS and hp < max_hp * 0.3 and state != TELL and state != ACTIVE:
		_cowed = true
		state = FLEE
		t = 1.3
		Fx.number("…", global_position + Vector3(0, height + 0.6, 0), "info")
	Foes.rally(self)
	return d


## Whether this blow breaks its footing: its poise if it has any, else any heavy blow it is not braced against.
func _reels(b: Blow) -> bool:
	var hyper: String = def.get("hyper", "")
	var braced := hyper == "active" and state == ACTIVE or hyper == "attack" and (state == ACTIVE or state == TELL)
	if _poise_def:
		_poise_since = 0.0
		_poise -= POISE_BAR / float(_poise_def["heavy" if b.heavy or b.hard else "light"]) * float(_family_poise.get(b.family, 1.0))
		if _poise > 1e-6:
			return false
		_poise = 1.0 if braced else POISE_BAR
		return not braced
	return b.heavy and kind != "horse" and (kind != "redcap" or state != ACTIVE) and not braced


func _show_blow(b: Blow, guarded: bool) -> void:
	var from := (b.from - global_position) * Vector3(1, 0, 1)
	var at := global_position + from.limit_length(radius * 0.8) + Vector3(0, minf(1.7, height * 0.8), 0)
	if guarded:
		Fx.burst(10, at, 3.6 if b.heavy else 2.6, Color("ffdc82"), 0.32, 0.07, 1.2, 9.0)
	else:
		var matter: String = def.get("matter", "flesh")
		var chip := Color("d8c8a8") if matter in ["bone", "wood"] else Color("9fb0c8") if matter in ["iron", "metal"] else Color("8ac060") if matter == "slime" else Color("6e1f1c")
		Fx.burst(12 if b.heavy else 7, at, 2.4 if b.heavy else 1.6, chip, 0.5, 0.09, 1.3, 9.0)
	if b.fire:
		Fx.burst(10, at, 2.2, Color("ff8a30"), 0.45, 0.16, 1.5, -1.0)
	if body and body.has_method("flash"):
		body.flash(0.12)


func stagger(seconds: float) -> void:
	if not alive:
		return
	if puppet:
		Net.tell("reel", {"m": key, "t": seconds}, Net.runner_of(Land.zone))
	state = STAGGER
	t = seconds * float(def.get("reel", 1.0))
	_drop_mark()


func die() -> void:
	alive = false
	hp = 0.0
	state = DEAD
	dead_for = 0.0
	_again = LIFE if respawns and not puppet else INF
	_drop_mark()
	lurking = false
	if def.get("family", "") == "hound":
		Sound.play(&"yelp", global_position)
	if kind in ["soldier", "mouse", "horse", "crypt_dead"]:
		Fx.burst(26, global_position + Vector3(0, 0.8, 0), 4.0, Color("d8c8a8"), 1.0, 0.18, 2.0, 7.0)
		Sound.play(&"clack", global_position)
	else:
		Fx.burst(14, global_position + Vector3(0, 0.5, 0), 2.5, Color("6a5a48"), 0.8, 0.22, 1.5)
	if not puppet:
		if def.get("trait", "") == "split":
			for side: float in [-1.0, 1.0]:
				var a := yaw + side * 1.3
				Foes.call_up(self, "oozeling", flat() + Vector2(sin(a), cos(a)) * 1.2, 0.8)
		Foes.dishearten(self)
	fell.emit(self)


## Stands again as new.
func reset() -> void:
	hp = max_hp
	alive = true
	state = IDLE
	victim = null
	roused = false
	_cowed = false
	_shaken = false
	_struck_by.clear()
	_poise = POISE_BAR
	dead_for = 0.0
	visible = true
	_drop_mark()
	stand(home)


func rouse(delay: float) -> void:
	state = CHASE
	roused = true
	_cd = delay


func _drop_mark() -> void:
	Fx.free_mark(_mark)
	_mark = null


func _exit_tree() -> void:
	super()
	_drop_mark()


## Loses heart when one it follows falls close by: runs, or loses its footing. Once in a life, never in the middle of a blow.
func lose_heart(fallen: Foe) -> void:
	if _shaken or not fallen.kind in mind["follows"] or flat().distance_to(fallen.flat()) > 14.0 or state in [DEAD, TELL, ACTIVE, RETURN]:
		return
	_shaken = true
	if mind["morale"] == "falter":
		stagger(1.2 + 0.6 * randf())
	else:
		state = FLEE
		t = 2.4 + 1.4 * randf()
		Fx.number("…", global_position + Vector3(0, height + 0.6, 0), "info")


# ------------------------------------------------------------------ thinking

## Whether this step is one in which it looks about: a foe on the hunt thinks some twenty times a second and walks on in
## between, one that strikes or runs is always awake.
func looks(dt: float) -> bool:
	if state != CHASE:
		return state == FLEE
	_think += dt
	return _think >= THINK


## Moves it on by dt. `pack` is every living foe within ten metres, itself left out; needed only when it `looks`.
func step(dt: float, pack: Array[Foe]) -> void:
	if state == DEAD:
		_lie(dt)
		return
	if puppet:
		var before := global_position
		global_position = global_position.lerp(net_at, 1.0 - exp(-12.0 * dt))
		yaw = lerp_angle(yaw, net_yaw, 1.0 - exp(-12.0 * dt))
		speed = lerpf(speed, before.distance_to(global_position) / maxf(dt, 0.001), minf(1.0, dt * 8.0))
		t -= dt
		_show_mark()
		return
	_frenzy = maxf(0.0, _frenzy - dt)
	_poise_since += dt
	if _poise_since > 3.0:
		_poise = minf(POISE_BAR, _poise + POISE_BAR * 0.5 * dt)
	_choose(dt)
	var me := flat()
	var him := Vector2(victim.global_position.x, victim.global_position.z) if victim else me + Vector2(1000, 0)
	var d := me.distance_to(him)
	_cd -= dt
	t -= dt
	var want := 0.0
	var way := Vector2.ZERO
	match state:
		IDLE:
			_idle -= dt
			lurking = kind in LURKERS and not roused
			if victim and d < (minf(def["aggro"], mind["ambush"]) if float(mind["ambush"]) > 0.0 and not roused else float(def["aggro"])):
				_see()
			elif not lurking:
				if _idle <= 0.0:
					_idle = 3.0 + randf() * 5.0
					_wander = home + Vector2.from_angle(randf() * TAU) * randf() * (8.0 if calm else 4.0)
				if _wander.distance_to(me) > 0.6 and _idle < 2.5:
					want = float(def["speed"]) * 0.6
					way = _wander - me
					_face(_wander, 3.0, dt)
		FLEE:
			want = def["run"]
			way = _refuge(me, him, pack)
			_face(me + way, 6.0, dt)
			if t <= 0.0:
				if not calm:
					state = CHASE
				elif d > float(def["aggro"]):
					state = IDLE
		RETURN:
			want = def["run"]
			way = home - me
			_face(home, 6.0, dt)
			hp = minf(max_hp, hp + max_hp * 0.3 * dt)
			if way.length() < 1.5:
				state = IDLE
				roused = false
				_struck_by.clear()
		CHASE:
			if victim == null or me.distance_to(home) > float(def["leash"]):
				state = RETURN
			else:
				_face(him, 7.0, dt)
				if _think >= THINK:
					var go := _hunt(_think, me, him, d, pack)
					# a little out of step with the rest, or the whole pack thinks at once
					_think = -0.02 * randf()
					_way = Vector2(go.x, go.y) * go.z
					_way += _spread(me, pack) * float(def["speed"])
				way = _way
				want = way.length() * (1.25 if _frenzy > 0.0 else 1.0)
		TELL:
			_tell(dt, me, him)
		ACTIVE:
			_strike(dt)
		RECOVER, STAGGER:
			if t <= 0.0:
				state = CHASE
	if state != CHASE:
		_think = THINK
		_way = Vector2.ZERO
	elif want == 0.0:
		way = Vector2.ZERO
	_walk(dt, way.normalized() * want if want > 0.0 and state != TELL else Vector2.ZERO)


func _choose(dt: float) -> void:
	if victim and (not is_instance_valid(victim) or not victim.fair_game() or _ignores(victim)):
		victim = null
	_retarget -= dt
	if victim and _retarget > 0.0:
		return
	_retarget = 0.8
	# keeps to the one it has unless another is clearly nearer
	var best := victim
	var far := global_position.distance_to(victim.global_position) - 3.0 if victim else INF
	for f in Fighter.all:
		if f.fair_game() and not _ignores(f):
			var d := global_position.distance_to(f.global_position)
			if d < far:
				far = d
				best = f
	victim = best


## Hounds leave a wearer of the Hound Bell be until struck.
func _ignores(f: Fighter) -> bool:
	return def.get("family", "") == "hound" and f.get_meta(&"hound_bell", false) and not _struck_by.has(f.id)


func _see() -> void:
	if calm:
		state = FLEE
		t = 5.0
		return
	state = CHASE
	roused = true
	lurking = false
	_cd = 0.12 if float(mind["ambush"]) > 0.0 else maxf(0.4 + 0.6 * randf(), float(mind["assess"]) * (0.6 + 0.8 * randf()))
	var howls: bool = def.get("trait", "") == "howl"
	if howls:
		_notice = NOTICE_TIME
		_frenzy = FRENZY_TIME
		Fx.number("Howl", global_position + Vector3(0, height + 0.8, 0), "info")
		Foes.howl(self)
	var cry: String = def.get("cry", {"wolf": "growl", "goblin": "shriek", "redcap": "shriek", "soldier": "wind", "mouse": "wind"}.get(kind, ""))
	if cry != "":
		Sound.cry(cry, global_position)
	Fx.number("!", global_position + Vector3(0, height + 0.6, 0), "info")
	Foes.rally(self)


func hear_howl() -> void:
	_frenzy = FRENZY_TIME
	if state == IDLE or state == RETURN:
		rouse(0.6 + randf() * 0.8)


## Closing in, circling, waiting its turn, and the choice of a blow. Answers where to go (x, y) and how fast (z).
func _hunt(dt: float, me: Vector2, him: Vector2, d: float, pack: Array[Foe]) -> Vector3:
	if _notice > 0.0:
		_notice -= dt
		return Vector3.ZERO
	if _frenzy > 0.0:
		_cd -= dt * 0.35
	# one that likes a turned back comes in sooner behind it
	if _cd > 0.0 and float(mind["opportunist"]) > 0.0 and d > 0.01 and ((me - him) / d).dot(Vector2(sin(victim.yaw), cos(victim.yaw))) < -0.25:
		_cd -= dt * 1.5 * float(mind["opportunist"])
	if not _cowed and _breaks_off(pack):
		_cowed = true
		state = FLEE
		t = 1.3 + 1.2 * randf()
		Fx.number("…", global_position + Vector3(0, height + 0.6, 0), "info")
		return Vector3.ZERO
	_wait -= dt
	if _cd <= 0.0:
		var a := _pick(d)
		if a:
			if not def.has("keep") and Foes.busy_on(victim, self) >= maxi(1, mind["maxAttackers"]):
				_cd = 0.35 + 0.5 * randf()
				_wait = 1.0
			else:
				_wind_up(a, him, d)
				return Vector3.ZERO
	var to := him - me
	var round_ := Vector2(-to.y, to.x) * _side
	if def.has("keep"):
		var keep: float = def["keep"]
		if d < keep * 0.6:
			return _go(-to, float(def["run"]) * 0.8)
		if d > keep:
			return _go(to, float(def["run"]) if d > 12.0 else float(def["speed"]) * 1.2)
		if randf() < dt * 0.3:
			_side = -_side
		return _go(round_, float(def["speed"]) * 0.7)
	var close := maxf(1.0, _reach() * float(mind["standoff"]))
	if (def.get("strafe", false) or mind["circle"] or _wait > 0.0) and d < 5.5 and _cd > 0.0:
		if randf() < dt * 0.3:
			_side = _open_side(me, him, pack)
		return _go(round_ + (to if d >= 3.2 else -to) * 0.6, float(def["speed"]) * 1.3)
	if mind["backoff"] and _cd > 0.0 and d < close * 0.7:
		return _go(-to, float(def["speed"]) * 0.8)
	if d > close:
		return _go(to, float(def["run"]) * (1.0 if d > 6.0 else 0.7))
	return Vector3.ZERO


static func _go(way: Vector2, fast: float) -> Vector3:
	var u := way.normalized()
	return Vector3(u.x, u.y, fast)


func _reach() -> float:
	var near := 0.0
	var least := INF
	for a: Dictionary in attacks:
		if a["range"] <= 6.0:
			near = maxf(near, a["range"])
		least = minf(least, a["range"])
	return near if near > 0.0 else 1.0 if least == INF else least


func _pick(d: float) -> Dictionary:
	var fit: Array[Dictionary] = []
	for a: Dictionary in attacks:
		if d <= a["range"] and d >= float(a.get("min", 0.0)) and (kind != "horse" or a["name"] != "charge" or d > 4.0):
			fit.append(a)
	if fit.is_empty():
		return {}
	if not def.get("mix", false):
		return fit[0]
	var fresh := fit.filter(func(a: Dictionary) -> bool: return a["name"] != _last)
	return (fresh if fresh else fit).pick_random()


func _breaks_off(pack: Array[Foe]) -> bool:
	var left := hp / max_hp
	if left < float(mind["retreatAt"]):
		return true
	if not mind["outnumbered"] or left >= 0.7:
		return false
	var near := 0
	for f in Fighter.all:
		near += 1 if f.fair_game() and f.global_position.distance_to(global_position) < 10.0 else 0
	return near > pack.size() + 1


## Toward the side of the target with fewer of its own, so that a pack spreads around it.
func _open_side(me: Vector2, him: Vector2, pack: Array[Foe]) -> float:
	var mine := (me - him).angle()
	var ahead := 0
	var behind := 0
	for o in pack:
		var a := angle_difference(mine, (o.flat() - him).angle())
		if absf(a) <= PI / 2.0:
			ahead += 1 if a < 0.0 else 0
			behind += 1 if a > 0.0 else 0
	return -_side if ahead == behind else -1.0 if ahead > behind else 1.0


func _refuge(me: Vector2, him: Vector2, pack: Array[Foe]) -> Vector2:
	var away := (me - him).normalized()
	if not mind["regroup"] or pack.is_empty():
		return away
	var mid := Vector2.ZERO
	for o in pack:
		mid += o.flat()
	var to := mid / pack.size() - me
	# friends who stand beyond the target are no refuge
	if to.length() < 1.5 or to.normalized().dot(away) < -0.2:
		return away
	return away * 0.5 + to.normalized()


func _spread(me: Vector2, pack: Array[Foe]) -> Vector2:
	var push := Vector2.ZERO
	for o in pack:
		var off := me - o.flat()
		var room := radius + o.radius + float(mind["personal"])
		var d := off.length()
		if d < room:
			push += (off / d if d > 1e-4 else Vector2.RIGHT) * (1.0 - d / room)
	return push.limit_length(1.0)


func _wind_up(a: Dictionary, him: Vector2, d: float) -> void:
	atk = a
	_last = a["name"]
	state = TELL
	t = a["tell"]
	_spent = false
	_hit.clear()
	aim = him
	if def.get("trait", "") == "blink" and d > 2.5 and randf() < 0.6:
		_blink(him)
	_mark = Fx.mark()
	if def.get("family", "") == "hound" or kind == "croc" and _last == "bite":
		Sound.play(&"growl", global_position)
	elif kind == "bear" and _last != "swipe":
		Sound.play(&"roar", global_position)
	elif kind in ["horse", "boar"] and _last == "charge" or kind == "kennelmaster" and _last == "slam":
		Sound.play(&"charge", global_position)
	elif kind == "skel_archer" and _last == "arrow":
		Sound.play(&"draw", global_position)
	elif def.get("cry", "") in ["chitter", "gurgle", "screech"]:
		Sound.cry(def["cry"], global_position)


## Fades out and comes back at its target's flank. The tell still runs in full after it.
func _blink(him: Vector2) -> void:
	var a := (flat() - him).angle() + (-1.0 if randf() < 0.5 else 1.0) * (1.2 + randf() * 0.6)
	var to := him + Vector2.from_angle(a) * 2.6
	if Land.barred(to.x, to.y) or Land.solid(to.x, to.y, radius):
		return
	Fx.burst(18, global_position + Vector3.UP, 2.0, Color("5a6890"), 0.9, 0.25)
	global_position = Vector3(to.x, Land.floor_at(to.x, to.y), to.y)
	yaw = atan2(him.x - to.x, him.y - to.y)
	Fx.burst(18, global_position + Vector3.UP, 2.0, Color("9fb8ff"), 0.9, 0.25)
	Sound.play(&"wail", global_position)


func _tell(dt: float, me: Vector2, him: Vector2) -> void:
	var aimed: bool = atk.get("target", false)
	if victim and 1.0 - maxf(0.0, t) / float(atk["tell"]) < (0.3 if aimed else 0.7):
		_face(him, 5.0, dt)
		aim = me + (him - me).limit_length(atk["range"]) if aimed else him
	_show_mark()
	if t <= 0.0:
		state = ACTIVE
		t = atk["active"]
		_drop_mark()
		Sound.swing(float(atk["dmg"]) > 14.0, global_position)
		_loose()


func _show_mark() -> void:
	if state != TELL or atk.is_empty():
		return
	if _mark == null:
		_mark = Fx.mark()
	var at := _origin()
	var shape: int = atk["shape"]
	Fx.show_mark(_mark, shape, Vector3(at.x, Land.floor_at(at.x, at.y, global_position.y), at.y), yaw, atk["size"],
		atk.get("half", 0.6) if shape == 1 else atk.get("width", 0.7), 1.0 - maxf(0.0, t) / float(atk["tell"]), Color.hex(int(atk.get("color", 0xd9663a)) << 8 | 0xcc))


func _origin() -> Vector2:
	if atk.get("target", false):
		return aim
	return flat() + Vector2(sin(yaw), cos(yaw)) * 1.4 if atk.get("ground", false) else flat()


## What leaves it as the blow lands: an arrow, a web, a brood.
func _loose() -> void:
	if _last in ["arrow", "web", "spit"]:
		var at := Vector3(aim.x, Land.floor_at(aim.x, aim.y) + 0.3, aim.y)
		Foes.shot(global_position + Vector3(0, height * 0.7, 0), at, _last)
		if _last == "arrow":
			Sound.play(&"twang", global_position)
	if def.get("trait", "") == "brood" and _last == "spawn":
		brood = brood.filter(func(f: Foe) -> bool: return is_instance_valid(f) and f.alive)
		for i in mini(2, BROOD_MAX - brood.size()):
			var a := yaw + PI + (i - 0.5) * 1.4
			var young := Foes.call_up(self, "spiderling", flat() + Vector2(sin(a), cos(a)) * 2.0, 0.5 + randf() * 0.5)
			if young:
				brood.append(young)
		Fx.burst(20, global_position + Vector3(0, 0.6, 0), 2.4, Color("d8d0b0"), 0.8, 0.25, 1.5)


func _strike(dt: float) -> void:
	var lunge: float = atk["lunge"]
	_knock = (_knock + Vector2(sin(yaw), cos(yaw)) * lunge * dt * 8.0)
	if lunge > 0.0:
		_knock = _knock.limit_length(lunge)
	if not _spent:
		var at := _origin()
		var ground: bool = atk.get("ground", false)
		for f in Fighter.all:
			if f.fair_game() and not f in _hit and not _ignores(f) and reaches(at, Vector2(f.global_position.x, f.global_position.z)) \
					and absf(f.global_position.y - global_position.y) < 2.5:
				_hit.append(f)
				f.hurt(atk["dmg"], global_position, {"knock": atk["knock"], "source": self, "parryable": true, "src": key})
				if not ground and f == victim:
					_spent = true
		if ground and t < float(atk["active"]) * 0.5 and not _spent:
			_spent = true
			var here := Vector3(at.x, Land.floor_at(at.x, at.y), at.y)
			Fx.ring(here, atk["size"], Color("c8a0ff") if atk.get("target", false) else Color("ffcf90"))
			Fx.burst(12, here + Vector3(0, 0.2, 0), 3.0, Color("7a6a58"), 0.6, 0.3)
			if Fighter.mine and Fighter.mine.global_position.distance_to(here) < 14.0:
				Fx.shake_by(0.25)
			Sound.play(&"thud", here)
	if t <= 0.0:
		state = RECOVER
		t = atk["recover"]
		_cd = float(atk["cooldown"]) + randf() * 0.6


## Whether a point stands inside the blow being struck from `at`.
func reaches(at: Vector2, p: Vector2) -> bool:
	var off := p - at
	var d := off.length()
	match int(atk["shape"]):
		0:
			return d < float(atk["size"]) + 0.3
		1:
			return d < float(atk["size"]) * 0.85 + 0.3 and absf(angle_difference(yaw, atan2(off.x, off.y))) < float(atk.get("half", 0.6)) + 0.3
	if kind == "horse" or kind == "wolf" or atk.get("body", false):
		return d < radius + 0.75
	var f := Vector2(sin(yaw), cos(yaw))
	var along := off.dot(f)
	return along > -0.3 and along < float(atk["size"]) * 0.9 and absf(off.x * f.y - off.y * f.x) < float(atk.get("width", 0.7)) + 0.35


func _face(at: Vector2, rate: float, dt: float) -> void:
	var to := at - flat()
	if to.length_squared() > 1e-6:
		yaw = rotate_toward(yaw, atan2(to.x, to.y), rate * dt)


func _walk(dt: float, v: Vector2) -> void:
	speed += (v.length() - speed) * minf(1.0, dt * 8.0)
	var me := flat()
	var go := (v + _knock) * dt
	_knock *= exp(-dt * (2.0 if state == ACTIVE else 7.0))
	if go.length_squared() < 1e-8:
		return
	var to := me + go
	if Land.barred(to.x, to.y):
		return
	var stood := Land.push_out(to.x, to.y, radius, global_position.y)
	if kind == "horse" and state == ACTIVE and stood.distance_to(to) > 0.05:
		state = RECOVER
		t = float(atk["recover"]) + 0.5
		_knock = Vector2.ZERO
		Sound.play(&"thud", global_position)
		Fx.shake_by(0.2)
	global_position = Vector3(stood.x, Land.floor_at(stood.x, stood.y, global_position.y), stood.y)


func _lie(dt: float) -> void:
	dead_for += dt
	if dead_for > 3.5 and not has_meta(&"carcass"):
		position.y -= dt * 0.6
		visible = dead_for < 5.0
	_again -= dt
	if _again <= 0.0:
		for f in Fighter.all:
			if f.global_position.distance_to(Vector3(home.x, f.global_position.y, home.y)) < 45.0:
				return
		reset()


# ------------------------------------------------------------------ on another machine

## What others need to draw it: [key, kind, x, z, yaw, state, hp, attack, time left, aim x, aim z].
func snap() -> Array:
	return [key, kind, snappedf(global_position.x, 0.01), snappedf(global_position.z, 0.01), snappedf(yaw, 0.01), state, roundi(hp),
		attacks.find(atk) if atk else -1, snappedf(maxf(0.0, t), 0.01), snappedf(aim.x, 0.01), snappedf(aim.y, 0.01)]


func show_snap(s: Array) -> void:
	var at := Vector2(s[2], s[3])
	if not at.is_finite() or int(s[5]) < IDLE or int(s[5]) > RETURN:
		return
	var was := state
	var now := int(s[5])
	hp = minf(max_hp, float(s[6]))
	net_at = Vector3(at.x, Land.floor_at(at.x, at.y, global_position.y), at.y)
	net_yaw = float(s[4])
	if now == DEAD:
		if alive:
			die()
		return
	if not alive:
		reset()
		global_position = net_at
	elif flat().distance_to(at) > 10.0:
		global_position = net_at
	state = now
	t = float(s[8])
	aim = Vector2(s[9], s[10])
	atk = attacks[int(s[7])] if int(s[7]) >= 0 and int(s[7]) < attacks.size() else {}
	if atk:
		_last = atk["name"]
	roused = now != IDLE
	lurking = kind in LURKERS and now == IDLE
	if now != TELL:
		_drop_mark()
	if was == TELL and now == ACTIVE and atk:
		Sound.swing(float(atk["dmg"]) > 14.0, global_position)
		if atk.get("ground", false):
			var here := Vector3(aim.x, net_at.y, aim.y) if atk.get("target", false) else net_at
			Fx.ring(here, atk["size"], Color("c8a0ff") if atk.get("target", false) else Color("ffcf90"))
		elif _last in ["arrow", "web", "spit"]:
			Foes.shot(global_position + Vector3(0, height * 0.7, 0), Vector3(aim.x, Land.floor_at(aim.x, aim.y) + 0.3, aim.y), _last)


# ------------------------------------------------------------------ being seen

## The body's pose from the state. Only for foes close enough to see.
func pose(dt: float) -> void:
	rotation.y = yaw
	if body == null or not body.has_method("play"):
		return
	match state:
		DEAD:
			_play(&"dead")
		STAGGER:
			_play(&"hurt")
		TELL:
			_play(StringName(atk.get("tellPose", "windup")), 1.0 / float(atk["tell"]))
		ACTIVE:
			_play(StringName(atk.get("hitPose", "light1")), 1.0 / float(atk["active"]))
		_:
			_shown = &""
			body.set_move(speed)
	if body.has_method("tick"):
		body.tick(dt)


func _play(what: StringName, rate := 1.0) -> void:
	if _shown != what:
		_shown = what
		body.play(what, rate)
