extends Node3D
## Who lives where. Every spawn of the zone is a Stand; one near the hero gets a body from the pool, one left behind gives it
## back, and the fallen come again after the shipping game's time, out of sight. The night's own come and go by NightWatch.
## What a foe carried is asked of the realm by its spawn key; a wild animal pays when its carcass is dressed.

const NEAR := 78.0
const FAR := 95.0
const HIDDEN := 45.0 ## nobody comes back to life nearer than this
const RING_ROOM := 30.0 ## how far common foes keep from a boss's ring
const RING := 14.0
const DRESSING := 1.1

## One place in the zone where something lives.
class Stand:
	var key := ""
	var kind := ""
	var home := Vector3.ZERO
	var back := true
	var night := false
	var fallen := false ## it has died, and comes back out of sight
	var due := 0.0
	var spoils := 0.0
	var mine := false
	var mob: Mob

var stands: Array[Stand] = []
var _by_key: Dictionary = {}
var _zone := ""
var _world: Node3D
var _slots: Array = []
var _due: Dictionary = {} ## key -> when it may come back on _clock; INF never
var _clock := 0.0
var _night_in := 0.0
var _extra: Array[Mob] = []
var _dressing: Stand
var _dress_left := 0.0


func _ready() -> void:
	Mob.summon = _summon
	settle()
	Tick.add(self, 4.0)
	Events.foe_fell.connect(_on_fell)
	Events.zone_left.connect(func(_z: String) -> void: clear())
	Events.zone_entered.connect(func(_z: String) -> void:
		if Game.world != _world or Game.zone != _zone:
			settle())


## Learns the zone and makes every body it may need, while it is still loading.
func settle() -> void:
	clear()
	_zone = Game.zone
	_world = Game.world
	if _world == null:
		return
	var table: Dictionary = GameData.table("mobs")
	var edge: Rect2 = _world.bounds().grow(-2.0)
	var ring: Variant = _world.get("ring")
	Mob.quiet = Vector3(ring.x, ring.z, RING) if ring is Vector3 else Vector3.ZERO
	var spots: Array = (_world.get("foe_spots") as Array).duplicate() if _world.get("foe_spots") else []
	var need: Dictionary = {}
	for s: Dictionary in table.spawns.get(_zone, []):
		var at := Vector3(s.x, 0, s.z)
		if not edge.has_point(Vector2(at.x, at.z)):
			# the greybox stops short of the goblin camp, and keeps places for goblins nearer by
			if s.kind != "goblin" or spots.is_empty():
				continue
			at = spots.pop_front()
		_stand(s.key, s.kind, _clear_of_ring(at, ring), bool(s.back), need)
	_slots = table.night.get(_zone, []).filter(func(s: Dictionary) -> bool: return edge.has_point(Vector2(s.x, s.z)))
	for s: Dictionary in _slots:
		need[s.kind] = int(need.get(s.kind, 0)) + 1
	if need.has("broodmother"):
		need.spiderling = int(need.get("spiderling", 0)) + Mob.BROOD
	if need.has("ooze"):
		need.oozeling = int(need.get("oozeling", 0)) + 4
	for kind: String in need:
		Pool.stock("mob_" + kind, Mob.of.bind(kind), need[kind], false)
	Pool.stock("foe_shot", FoeShot.new, 10)
	_wake_near()


func clear() -> void:
	for s in stands:
		_let_go(s)
	for m in _extra:
		Pool.give(m)
	stands.clear()
	_by_key.clear()
	_extra.clear()
	_slots = []
	_dressing = null


func _exit_tree() -> void:
	Mob.summon = Callable()


func think(dt: float) -> void:
	_clock += dt
	if Game.hero == null:
		return
	Mob.belled = Game.equipped("trinket").get("id", "") == "trk_hound_bell"
	_wake_near()
	_tidy()
	_dress(dt)
	_night_in -= dt
	if _night_in <= 0.0:
		_night_in = 1.0
		_watch_night()


## How many foes have a body now.
func awake() -> int:
	return stands.reduce(func(n: int, s: Stand) -> int: return n + (1 if s.mob else 0), 0) + _extra.size()


func stand(key: String) -> Stand:
	return _by_key.get(key)


# ------------------------------------------------------------------ waking and resting

func _wake_near() -> void:
	var here := Game.hero.global_position
	for s in stands:
		var far := Vector2(s.home.x - here.x, s.home.z - here.z).length()
		if s.mob:
			if s.mob.state != Foe.DEAD and far > FAR and not s.mob.fighting():
				_let_go(s)
		elif not s.night and far < NEAR and _clock >= float(_due.get(s.key, 0.0)) and (not s.fallen or far > _hidden(s.kind)):
			_wake(s)


func _wake(s: Stand) -> void:
	var m := Pool.take("mob_" + s.kind) as Mob
	if m == null:
		return
	m.key = s.key
	m.night = s.night
	m.stand_up(_place(s, m))
	s.mob = m
	s.fallen = false
	_due.erase(s.key)


func _hidden(kind: String) -> float:
	return float(GameData.table("mobs").wild[kind].unseen) if GameData.table("mobs").wild.has(kind) else HIDDEN


## The spawn itself, or for a new animal somewhere round it.
func _place(s: Stand, m: Mob) -> Vector3:
	var at := s.home
	if m.mind and s.fallen:
		for i in 12:
			var a := randf() * TAU
			var to := s.home + Vector3(cos(a), 0, sin(a)) * float(m.mind.p.scatter) * randf_range(0.3, 1.0)
			if m.open_ground(to):
				at = to
				break
	at.y = _world.height_at(at.x, at.z) + 0.05
	return at


func _let_go(s: Stand) -> void:
	if s.mob:
		Pool.give(s.mob)
		s.mob = null


## Bodies of the fallen, once they are out of sight, and carcasses that have lain too long.
func _tidy() -> void:
	for i in range(stands.size() - 1, -1, -1):
		var s := stands[i]
		var m := s.mob
		if m == null or m.state != Foe.DEAD:
			continue
		if m.mind and not m.stripped and _clock > s.spoils:
			_claim(s, true)
		if m.gone():
			_let_go(s)
			if s.night:
				_by_key.erase(s.key)
				stands.remove_at(i)
	for i in range(_extra.size() - 1, -1, -1):
		if _extra[i].gone() or (not _extra[i].fighting() and _extra[i].state != Foe.DEAD):
			Pool.give(_extra[i])
			_extra.remove_at(i)


func _stand(key: String, kind: String, home: Vector3, back: bool, need: Dictionary) -> Stand:
	var s := Stand.new()
	s.key = key
	s.kind = kind
	s.home = home
	s.back = back
	stands.append(s)
	_by_key[key] = s
	need[kind] = int(need.get(kind, 0)) + 1
	return s


func _clear_of_ring(at: Vector3, ring: Variant) -> Vector3:
	if not ring is Vector3:
		return at
	var off := Foe.flat(at - ring)
	return ring + off.normalized() * RING_ROOM if off.length() < RING_ROOM else at


## A brood's young or an ooze's half: it stands nowhere, and the realm pays nothing for it.
func _summon(kind: String, at: Vector3, by: Mob) -> Mob:
	if not by.open_ground(at):
		return null
	var m := Pool.take("mob_" + kind) as Mob
	if m == null:
		return null
	m.key = ""
	m.stand_up(at + Vector3(0, 0.1, 0))
	m.home = by.home
	_extra.append(m)
	return m


# ------------------------------------------------------------------ the night

func _watch_night() -> void:
	if _slots.is_empty():
		return
	var up: Dictionary = {}
	for s in stands:
		if s.night:
			up[s.key] = s.mob != null and s.mob.fighting()
	var resting: Dictionary = {}
	for key: String in _due:
		if _due[key] > _clock:
			resting[key] = true
	var here := Game.hero.global_position
	var p := NightWatch.plan(_slots, Vector2(here.x, here.z), Game.day, Game.hour, up, resting)
	for key: String in p.rest:
		var s: Stand = _by_key[key]
		if s.mob == null or s.mob.state != Foe.DEAD:
			_let_go(s)
			stands.erase(s)
			_by_key.erase(key)
	for d: Dictionary in p.wake:
		var s := _stand(d.key, d.kind, Vector3(d.x, 0, d.z), true, {})
		s.night = true
		_wake(s)


# ------------------------------------------------------------------ what they leave

func _on_fell(f: Node3D) -> void:
	var m := f as Mob
	if m == null or not _by_key.has(m.key):
		return
	var s: Stand = _by_key[m.key]
	s.fallen = true
	var rule: Dictionary = GameData.table("mobs")
	if m.mind:
		s.spoils = _clock + float(m.mind.p.keeps)
		s.mine = m.global_position.distance_to(Game.hero.global_position) < 40.0 and not m.was_taken
		_due[s.key] = s.spoils + float(m.mind.p.respawn)
		m.carcass.label = String(m.mind.p.verb)
		m.carcass.act = _begin_dressing.bind(s)
		Game.offer(m.carcass)
		return
	_due[s.key] = _clock + float(rule.director.rest if s.night else rule.respawn) if s.back else INF
	_pay(await Game.ask("loot", {"mob": s.key}))


func _begin_dressing(s: Stand) -> void:
	if _dressing == null and s.mob and not s.mob.stripped:
		_dressing = s
		_dress_left = DRESSING


## It takes a moment on your knees. Walk off and it is not done.
func _dress(dt: float) -> void:
	if _dressing == null:
		return
	var s := _dressing
	if s.mob == null or s.mob.stripped or Foe.flat(s.mob.global_position - Game.hero.global_position).length() > 3.2:
		_dressing = null
		return
	_dress_left -= dt
	if _dress_left <= 0.0:
		_dressing = null
		_claim(s, false)


## The realm pays for an animal once. One you left behind is settled for you before it spoils.
func _claim(s: Stand, spoiled: bool) -> void:
	s.mob.strip()
	_due[s.key] = _clock + float(s.mob.mind.p.respawn)
	if spoiled and not s.mine:
		return
	var r := await Game.ask("loot", {"mob": s.key})
	if spoiled and not r.has("error"):
		Game.say("You dress the %s you left behind before it spoils." % s.kind)
	elif r.get("dup", false):
		Game.say("Someone has already dressed this one.")
	_pay(r)


func _pay(r: Dictionary) -> void:
	if r.has("error"):
		Game.say(r.error, "bad")
	elif int(r.get("full", 0)) > 0:
		Game.say("Your pack is full.", "bad")


# ------------------------------------------------------------------ the save

func to_data() -> Dictionary:
	var out: Dictionary = {}
	for key: String in _due:
		if _due[key] == INF or _due[key] > _clock:
			out[key] = -1.0 if _due[key] == INF else _due[key] - _clock
	return {"due": out}


func from_data(d: Dictionary) -> void:
	var due: Dictionary = d.get("due", {})
	for key: String in due:
		_due[key] = INF if float(due[key]) < 0.0 else _clock + float(due[key])
		if _by_key.has(key):
			_by_key[key].fallen = true
			_let_go(_by_key[key])
