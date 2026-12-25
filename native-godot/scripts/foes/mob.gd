class_name Mob
extends Foe
## A common foe or a wild animal: any kind of data/mobs.json, with the shipping game's mind (web/src/game/play/mobs.ts and
## mobai.ts). It notices, sizes you up, circles while others have their turn, strikes, gives way when hurt, and goes home.
## Bodies are made while a zone loads and lent out by Pool; the spawner says who stands where.

const HOWL := 1.1 ## seconds it stands still to howl or roar
const HOWL_HEARD := 20.0
const FRENZY := 8.0
const RALLY := 8.0
const POISE := 600.0
const TOGETHER := 2 ## most that may be striking at one hero at once
const BROOD := 4
const SINK := 1.5

## calls (kind, at, by) -> Mob or null: the spawner's, for a brood's young and an ooze's halves
static var summon: Callable
## where nobody common starts a fight: a boss's ring. x, z and how far
static var quiet := Vector3(0, 0, 0)
## the hero wears the Hound Bell: hounds and wolves leave them be until struck
static var belled := false

var mind: WildMind ## wild animals only
var night := false
var lurking := false
var stripped := false ## a carcass dressed or spoiled: it sinks away
var was_taken := false ## a wolf's kill, not yours
var carcass: Interact
var ai: Dictionary
var _figure: FoeBody
var _notice := 0.0
var _frenzy := 0.0
var _wait := 0.0
var _side := 1.0
var _last := ""
var _cowed := false
var _shaken := false
var _angry := false ## you struck it first
var _bar := POISE
var _since := 9.0
var _roam := Vector3.ZERO
var _roam_in := 0.0
var _flee_for := 0.0
var _sink := 0.0
var _brood: Array[Mob] = []
var _close := 1.0
var _reach_min := 0.0
var _fast := 0.0
# what the last look round found
var _busy := 0
var _friends := 0
var _push := Vector3.ZERO
var _among := Vector3.ZERO
var _flank := 0
var _quarry: Mob


static func of(p_kind: String) -> Mob:
	var m := Mob.new()
	m.kind = p_kind
	m.def = GameData.table("mobs").kinds[p_kind]
	return m


func _ready() -> void:
	var d := def
	ai = d.ai
	if GameData.table("mobs").wild.has(kind):
		mind = WildMind.new(kind)
	def = {}
	super()
	carcass = Interact.make(Vector3.ZERO, "", Callable())
	carcass.node = self
	carcass.owner = self
	carcass.work = true


func definition() -> Dictionary:
	return GameData.table("mobs").kinds[kind]


func setup(d: Dictionary) -> void:
	super(d)
	# how near it comes before it waits: a share of its reach, never on top of you
	var reach := 0.0
	var least := INF
	for a: Dictionary in attacks:
		least = minf(least, float(a.range))
		if float(a.range) <= 6.0:
			reach = maxf(reach, float(a.range))
	_close = maxf(1.0, (reach if reach > 0.0 else least) * float(ai.standoff)) if not attacks.is_empty() else 1.0


func stand_up(at: Vector3) -> void:
	super(at)
	yaw = randf() * TAU
	_roam = at
	_roam_in = randf() * 5.0
	_side = 1.0 if randf() < 0.5 else -1.0
	_notice = 0.0
	_frenzy = 0.0
	_wait = 0.0
	_cowed = false
	_shaken = false
	_angry = false
	_bar = POISE
	_last = ""
	_sink = 0.0
	stripped = false
	was_taken = false
	lurking = bool(def.lurks)
	_brood.clear()
	target = Game.hero
	if mind:
		mind.born()
	if _figure:
		_figure.visible = true


## Back into the pool.
func rest() -> void:
	leave()
	Game.withdraw(carcass)


# ------------------------------------------------------------------ deciding

func think(dt: float) -> void:
	target = _nearest()
	if target == null:
		return
	_since += dt
	if _since > 3.0:
		_bar = minf(POISE, _bar + POISE * 0.5 * dt)
	var to := flat_to(target)
	var far := to.length()
	match state:
		IDLE:
			if mind:
				_live(dt, to, far)
			else:
				_idle(dt, far)
			Tick.rate(self, THINK_HZ if far < 45.0 else 3.0)
		CHASE:
			_look_round()
			_chase(dt, to, far)
		FLEE:
			if mind and def.get("flees", false):
				_live(dt, to, far)
				return
			_look_round()
			var way := -to / maxf(far, 0.1)
			if ai.regroup and _friends > 0:
				# back toward its own side, never through you
				var side := flat(_among / _friends - global_position)
				if side.length() > 1.5 and side.normalized().dot(way) > -0.2:
					way = way * 0.5 + side.normalized()
			head(way, float(def.run))
			if _clock >= _flee_for:
				enter(CHASE)
		RETURN:
			go_to(home, float(def.run))
			hp = minf(max_hp, hp + max_hp * 0.3 * dt)
			if flat(home - global_position).length() < 1.5 or _clock > 20.0:
				stay()
				enter(IDLE)
				if mind:
					mind.settle()


func _idle(dt: float, far: float) -> void:
	hp = max_hp
	lurking = bool(def.lurks)
	if far < _notice_range() and _may_fight(target):
		notice()
		return
	if lurking:
		return
	_roam_in -= dt
	if _roam_in <= 0.0:
		_roam_in = randf_range(3.0, 8.0)
		var a := randf() * TAU
		_roam = home + Vector3(cos(a), 0, sin(a)) * randf() * 4.0
	if _roam_in < 2.5 and flat(_roam - global_position).length() > 0.6:
		go_to(_roam, float(def.speed) * 0.6)
	else:
		stay()


func _notice_range() -> float:
	return minf(float(def.aggro), float(ai.ambush)) if float(ai.ambush) > 0.0 else float(def.aggro)


## It has seen you: a moment to size you up (an ambusher springs at once), a cry, and its friends near by look up too.
func notice() -> void:
	enter(CHASE)
	Tick.rate(self, THINK_HZ)
	lurking = false
	_cool = 0.12 if float(ai.ambush) > 0.0 else maxf(randf_range(0.4, 1.0), float(ai.assess) * randf_range(0.6, 1.4))
	var cry: String = def.get("cry", "")
	if def.get("trait", "") == "howl" or cry == "roar":
		_notice = HOWL
	if def.get("trait", "") == "howl":
		_frenzy = FRENZY
		for o in Game.foes:
			var m := o as Mob
			if m and m != self and m.alive() and m.def.get("family", "") == "hound" and m.global_position.distance_to(global_position) < HOWL_HEARD:
				m._frenzy = FRENZY
				if m.state == IDLE or m.state == RETURN:
					m.join()
	Events.foe_noticed.emit(self)
	_rally()


## Drawn into a fight a friend began.
func join() -> void:
	enter(CHASE)
	Tick.rate(self, THINK_HZ)
	lurking = false
	_cool = randf_range(0.7, 1.6)
	if mind:
		mind.enter(WildMind.HUNT, 0.0)


func _rally() -> void:
	for o in Game.foes:
		var m := o as Mob
		if m and m != self and m.state == IDLE and not m.def.get("flees", false) and m.global_position.distance_to(global_position) < RALLY:
			m.join()


func _chase(dt: float, to: Vector3, far: float) -> void:
	if not _may_fight(target) or flat(global_position - home).length() > float(def.leash):
		enter(RETURN)
		return
	if _notice > 0.0:
		_notice -= dt
		stay()
		return
	if _frenzy > 0.0:
		_frenzy -= dt
		_cool -= dt * 0.35
	# a back turned is an invitation
	if _cool > 0.0 and float(ai.opportunist) > 0.0 and target.has_method("forward") and target.forward().dot(-to) < -0.25 * far:
		_cool -= dt * 1.5 * float(ai.opportunist)
	if not _cowed:
		var share := hp / max_hp
		if share < float(ai.retreatAt) or (ai.outnumbered and share < 0.7 and 1 + Game.friends.size() > _friends + 1):
			_run_off(randf_range(1.3, 2.5))
			return
	_wait -= dt
	if _cool <= 0.0:
		var a := _choose(far)
		if not a.is_empty():
			if not def.has("keep") and _busy >= mini(TOGETHER, int(ai.maxAttackers)):
				_cool = randf_range(0.35, 0.85) # not its turn
				_wait = 1.0
			else:
				_last = a.name
				if def.get("trait", "") == "blink" and far > 2.5 and randf() < 0.6:
					_blink()
				begin(a)
				return
	var way := Vector3.ZERO
	var run := float(def.run)
	var walk := float(def.speed)
	var across := Vector3(-to.z, 0, to.x) * _side
	if def.has("keep"):
		# casters keep their distance: back when pressed, in when far, round when it is right
		var keep := float(def.keep)
		if far < keep * 0.6:
			way = -to.normalized() * run * 0.8
		elif far > keep:
			way = to.normalized() * (run if far > 12.0 else walk * 1.2)
		else:
			way = across.normalized() * walk * 0.7
			if randf() < dt * 0.3:
				_side = -_side
	elif (def.get("strafe", false) or ai.circle or _wait > 0.0) and far < 5.5 and _cool > 0.0:
		way = (across + to * (-0.6 if far < 3.2 else 0.6)).normalized() * walk * 1.3
		if randf() < dt * 0.3:
			_side = float(_flank) if _flank != 0 else -_side
	elif ai.backoff and _cool > 0.0 and far < _close * 0.7:
		way = -to.normalized() * walk * 0.8
	elif far > _close:
		way = to.normalized() * (run if far > 6.0 else run * 0.7)
	way += _push * walk
	head(way, way.length() * (1.25 if _frenzy > 0.0 else 1.0))


## Which of the blows in reach: the first listed, or, for a kind that mixes them, not the same twice.
func _choose(far: float) -> Dictionary:
	var pick := {}
	var n := 0
	var again := {}
	for a: Dictionary in attacks:
		var least := maxf(float(a.get("min", 0.0)), 4.0 if kind == "horse" and a.name == "charge" else 0.0)
		if far > float(a.range) or far < least:
			continue
		if not def.get("mix", false):
			return a
		if a.name == _last:
			again = a
			continue
		n += 1
		if randi() % n == 0:
			pick = a
	return again if pick.is_empty() else pick


## One pass over the others: whose turn it is, who stands too close, which side of you is empty.
func _look_round() -> void:
	_busy = 0
	_friends = 0
	_push = Vector3.ZERO
	_among = Vector3.ZERO
	var here := global_position
	var you := target.global_position
	var round_ := atan2(here.z - you.z, here.x - you.x)
	var more := 0
	for o in Game.foes:
		if o == self:
			continue
		var f := o as Foe
		if f == null or not f.alive():
			continue
		var at := f.global_position
		if (f.state == TELL or f.state == STRIKE) and not f.def.has("keep") and at.distance_squared_to(you) < 49.0:
			_busy += 1
		var off := flat(here - at)
		var d := off.length()
		if d > 10.0:
			continue
		_friends += 1
		_among += at
		var room := radius + f.radius + float(ai.personal)
		if d < room:
			_push += (off / d if d > 0.001 else Vector3.RIGHT) * (1.0 - d / room)
		var turn := angle_difference(round_, atan2(at.z - you.z, at.x - you.x))
		if absf(turn) < PI / 2:
			more += 1 if turn > 0.0 else -1
	_push = _push.limit_length(1.0)
	_flank = -signi(more)


func _nearest() -> Node3D:
	var best: Node3D = Game.hero
	if Game.friends.is_empty():
		return best
	var near := best.global_position.distance_to(global_position) if best and can_fight(best) else INF
	for id: String in Game.friends:
		var f := Game.friends[id] as Node3D
		if f and f.get("hp") != null and can_fight(f):
			var d := f.global_position.distance_to(global_position) + (0.0 if f == target else 3.0)
			if d < near:
				near = d
				best = f
	return best


## Nobody common walks into a boss's ring.
func _may_fight(who: Node3D) -> bool:
	if belled and not _angry and who == Game.hero and def.get("family", "") == "hound":
		return false
	return can_fight(who) and (quiet.z <= 0.0 or Vector2(who.global_position.x - quiet.x, who.global_position.z - quiet.y).length() > quiet.z)


func _run_off(seconds: float) -> void:
	_cowed = true
	_flee_for = seconds
	enter(FLEE)
	if mind:
		mind.enter(WildMind.FLEE, seconds)


# ------------------------------------------------------------------ the wild

## A deer's, a rabbit's or a wolf's own life, until a fight begins.
func _live(dt: float, to: Vector3, far: float) -> void:
	var here := global_position
	mind.dark = 1.0 if Game.hour >= 20.5 or Game.hour < 5.5 else 0.0
	mind.foul = 1.0 if Game.weather in ["storm", "rain", "fog"] else 0.0
	var sight := mind.sight()
	var hunter := kind == "wolf"
	mind.threat_far = INF
	mind.threat_hunts = false
	if far < sight and _may_fight(target):
		mind.threat_far = far
		mind.threat_at = target.global_position
		mind.threat_speed = target.velocity.length() if target is CharacterBody3D else 0.0
		mind.threat_hurt = target is Hero and target.hp < target.max_hp() * 0.4
	mind.pack = 0
	mind.kin_fleeing = false
	mind.kin_hunting = false
	mind.quarry_far = INF
	_quarry = null
	for o in Game.foes:
		var m := o as Mob
		if m == null or m == self or m.mind == null or not m.alive():
			continue
		var d := m.global_position.distance_to(here)
		if m.kind == kind:
			if d < float(mind.p.kin):
				mind.pack += 1
				mind.kin_fleeing = mind.kin_fleeing or (m.state == FLEE and not hunter)
				if m.state in [CHASE, TELL, STRIKE, RECOVER]:
					mind.kin_hunting = true
					mind.kin_at = m.global_position
		elif d < sight and hunter != (m.kind == "wolf"):
			if hunter:
				if d < mind.quarry_far:
					mind.quarry_far = d
					mind.quarry_at = m.global_position
					_quarry = m
			elif d < mind.threat_far:
				mind.threat_far = d
				mind.threat_at = m.global_position
				mind.threat_speed = m.velocity.length()
				mind.threat_hunts = true
	mind.think(here, home, dt)
	if mind.caught and _quarry:
		_quarry.taken()
	if mind.state == WildMind.HUNT:
		if def.get("flees", false):
			mind.settle()
			return
		notice()
		_cool = randf_range(0.4, 1.0)
		return
	if def.get("flees", false):
		if mind.state == WildMind.FLEE and state != FLEE:
			enter(FLEE)
			Tick.rate(self, THINK_HZ)
			Events.foe_noticed.emit(self)
		elif mind.state != WildMind.FLEE and state == FLEE:
			enter(IDLE)
	var speed := float(def.run if mind.run else def.speed) * mind.pace
	match mind.move:
		WildMind.STAY:
			stay()
		WildMind.GOAL:
			go_to(mind.goal, speed)
		WildMind.AWAY:
			var away := flat(here - mind.threat_at)
			if kind == "rabbit":
				away = away.rotated(Vector3.UP, mind.zig * 0.7)
			head(away, speed)
			if _go == Vector3.ZERO:
				# water, or the edge of the land: along it, then
				head(away.rotated(Vector3.UP, PI / 2 * mind.zig), speed)
	if mind.state == WildMind.ALERT and mind.threat_far < INF:
		_heed = true
		yaw = rotate_toward(yaw, atan2(mind.threat_at.x - here.x, mind.threat_at.z - here.z), 4.0 * dt)


## A wolf had it. Nobody is paid; its carcass lies where it fell.
func taken() -> void:
	was_taken = true
	die()


# ------------------------------------------------------------------ blows

func on_tell() -> void:
	_heed = true


## A thing thrown flies for the first half of the blow; what is laid or summoned comes now.
func on_strike() -> void:
	if attack.get("target", false):
		var from := global_position + Vector3(0, height * 0.7, 0)
		var shot := Pool.take("foe_shot") as FoeShot
		if shot:
			shot.fly(from, Vector3(aim.x, aim.y + 0.25, aim.z), float(attack.active) * 0.5 + 0.12, attack)
	if attack.name == "spawn" and summon.is_valid():
		_brood = _brood.filter(func(m: Mob) -> bool: return m.alive() and m.visible)
		for i in mini(2, BROOD - _brood.size()):
			var a := yaw + PI + (i - 0.5) * 1.4
			var young: Mob = summon.call("spiderling", global_position + Vector3(sin(a), 0, cos(a)) * 2.0, self)
			if young:
				young.join()
				_brood.append(young)


## A blow with no weight (a broodmother laying) strikes nobody; a thing thrown strikes when it gets there.
func _land() -> void:
	if int(attack.dmg) <= 0 or (attack.get("target", false) and _clock < float(attack.active) * 0.5):
		return
	super()


func _blink() -> void:
	var from := global_position - target.global_position
	var a := atan2(from.x, from.z) + _side * randf_range(1.2, 1.8)
	var to := target.global_position + Vector3(sin(a), 0, cos(a)) * 2.6
	if not open_ground(to):
		return
	Events.foe_vanished.emit(self, global_position)
	global_position = Vector3(to.x, target.global_position.y + 0.05, to.z)
	var way := flat_to(target)
	yaw = atan2(way.x, way.z)


func weakness(how: String, from: Vector3) -> float:
	var k := super(how, from)
	if def.has("front") and how not in ["heavy", "blunt"] and state != STAGGER and flat(from - global_position).normalized().dot(forward()) > 0.3:
		k *= float(def.front)
	return k


## A kind with poise reels when its bar is broken, light blows and all; the rest only from a heavy one.
func reels(how: String) -> bool:
	if def.poise == null:
		return super(how)
	var heavy := how in ["heavy", "blunt"]
	_since = 0.0
	_bar -= POISE / float(def.poise.heavy if heavy else def.poise.light) * (1.6 if how == "blunt" else 1.0)
	if _bar > 0.001:
		return false
	if armoured():
		_bar = 1.0
		return false
	_bar = POISE
	return true


func on_struck(_how: String) -> void:
	if _figure:
		_figure.flash()
	if state == DEAD:
		return
	lurking = false
	_angry = true
	if mind:
		mind.struck = true
	if def.get("flees", false):
		mind.enter(WildMind.FLEE, randf_range(4.0, 6.0))
		enter(FLEE)
		return
	if not _cowed and def.coward and hp < max_hp * 0.3 and state not in [TELL, STRIKE, STAGGER]:
		_run_off(1.3)
	_rally()


## Those who followed the fallen lose heart, and run; the raised dead lose their footing.
func on_fell() -> void:
	if def.get("trait", "") == "split" and summon.is_valid():
		for side: float in [-1.0, 1.0]:
			var a := yaw + side * 1.3
			var half: Mob = summon.call("oozeling", global_position + Vector3(sin(a), 0, cos(a)) * 1.2, self)
			if half:
				half.join()
	if mind:
		return
	for o in Game.foes:
		var m := o as Mob
		if m == null or m == self or m._shaken or not m.ai.follows.has(kind) or m.state in [TELL, STRIKE, RETURN, DEAD] or m.global_position.distance_to(global_position) > 14.0:
			continue
		m._shaken = true
		if m.ai.morale == "falter":
			m.stagger(randf_range(1.2, 1.8))
		else:
			m._run_off(randf_range(2.4, 3.8))


## The carcass is done with.
func strip() -> void:
	stripped = true
	_sink = 0.0
	Game.withdraw(carcass)


## Fallen, and nothing of it left to see: the spawner may have the body back.
func gone() -> bool:
	return state == DEAD and (_sink >= SINK if mind else _clock > 5.0)


# ------------------------------------------------------------------ looks

func build_body() -> Node3D:
	_figure = FoeBody.make(kind, height)
	return _figure


func pose(dt: float) -> void:
	var k := _clock
	match state:
		TELL: k = minf(1.0, _clock / float(attack.tell))
		STRIKE: k = minf(1.0, _clock / float(attack.active))
		RECOVER: k = minf(1.0, _clock / float(attack.recover))
		STAGGER: k = minf(1.0, _clock / maxf(_reel, 0.01))
		DEAD:
			k = minf(1.0, _clock / 0.45)
			if stripped:
				_sink += dt
			if stripped or (mind == null and _clock > 3.5):
				global_position.y -= dt * 0.6
	_fast = lerpf(_fast, Vector2(velocity.x, velocity.z).length(), minf(1.0, dt * 8.0))
	_figure.pose(state, k, _fast, dt, str(attack.get("tellPose", "")) if state == TELL or state == STRIKE else "", mind.state if mind else (WildMind.REST if lurking else WildMind.IDLE))


## A body on the ground does not walk, and a fallen one sinks through it.
func _move(dt: float) -> void:
	if state == DEAD:
		return
	super(dt)
