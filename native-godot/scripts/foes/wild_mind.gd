class_name WildMind
extends RefCounted
## The calm side of a deer, a rabbit or a wolf (web/src/game/systems/wildlife/brain.ts): it grazes, strolls, looks up,
## beds down, and starts and runs when something is too near or too loud. A wolf also shadows you, hunts prey when hungry,
## and hands over to the foe's own fighting when it means it.

enum { IDLE, GRAZE, WANDER, ALERT, INVESTIGATE, FLEE, HUNT, REST, STALK, FEED }
enum { STAY, GOAL, AWAY }

const CATCH := 1.7
const STALK_FOR := 14.0
const GUARD := 11.0
const RUSH := 13.0

## What it noticed this thought. The mob fills it in; distances are INF when there is nothing.
var threat_far := INF
var threat_at := Vector3.ZERO
var threat_speed := 0.0
var threat_hurt := false
var threat_hunts := false ## prey: the threat is a wolf coming on, not a person
var struck := false
var kin_fleeing := false
var kin_hunting := false
var kin_at := Vector3.ZERO
var pack := 0
var quarry_far := INF
var quarry_at := Vector3.ZERO
var dark := 0.0
var foul := 0.0

var species := "deer"
var state := GRAZE
var left := 4.0 ## seconds left in this state
var aware := 0.0 ## 0 knows of nobody, 1 is sure
var move := STAY
var pace := 0.0
var run := false
var goal := Vector3.ZERO
var zig := 1.0
var caught := false
var _hunger := INF
var _burst := 0.0
var _hopping := false
var p: Dictionary


func _init(p_species: String) -> void:
	species = p_species
	p = GameData.table("mobs").wild[species]
	born()


func born() -> void:
	state = GRAZE
	left = _span("graze") * randf_range(0.3, 1.0)
	aware = 0.0
	zig = 1.0 if randf() < 0.5 else -1.0
	_hunger = _span("hunger") * randf_range(0.2, 0.8) if p.has("hunger") else INF


## How far it sees now: prey see less in the dark, and foul weather shortens every animal's sight.
func sight() -> float:
	return float(p.sight) * (1.0 if species == "wolf" else 1.0 - 0.35 * dark) * (1.0 - 0.3 * foul)


func calm() -> bool:
	return state not in [INVESTIGATE, FLEE, HUNT, STALK]


func think(at: Vector3, home: Vector3, dt: float) -> void:
	if threat_far < float(p.sight):
		var loud := 2.0 if threat_speed > 5.0 else (1.0 if threat_speed > 1.2 else 0.35)
		aware += float(p.wary) * loud * (0.25 + (1.0 - threat_far / float(p.sight)) * 1.5) * dt
	else:
		aware -= 0.25 * dt
	aware = clampf(aware, 0.0, 1.0)
	left -= dt
	_hunger -= dt * (1.0 + dark)
	caught = false
	if state != HUNT:
		var was := state
		if species == "wolf":
			_wolf(at, home)
		else:
			_prey(at, home)
		if state == FLEE and was != FLEE and threat_far == INF:
			var a := randf() * TAU # the herd bolted: somewhere, away
			goal = at + Vector3(sin(a), 0, cos(a)) * 20.0
	_steer(at, dt)
	struck = false


func enter(s: int, seconds: float) -> void:
	state = s
	left = seconds


## The fight is over: it goes back to its day.
func settle() -> void:
	aware = minf(aware, 0.3)
	enter(WANDER, 2.0)


func _prey(at: Vector3, home: Vector3) -> void:
	var seen := threat_far < INF
	if state != FLEE:
		if struck:
			return enter(FLEE, _span("run") + 2.0)
		if threat_hunts and threat_speed > 3.0 and threat_far < float(p.flee):
			return enter(FLEE, _span("run") + 1.0)
		if kin_fleeing or (threat_far < float(p.panic) and threat_speed > 1.2) or (aware >= 1.0 and threat_far < float(p.flee)):
			return enter(FLEE, _span("run"))
	match state:
		FLEE:
			if left <= 0.0:
				if threat_far < float(p.safe) and aware > 0.2:
					left = _span("run") * 0.6
				elif species == "deer":
					enter(ALERT, _span("alert"))
				else:
					enter(REST, _span("rest"))
		ALERT:
			if aware < 0.12:
				_next(at, home)
			elif left <= 0.0:
				if aware >= 0.75 and threat_far < float(p.flee):
					enter(FLEE, _span("run"))
				else:
					enter(GRAZE, _span("graze") * 0.5)
		_:
			if seen and aware >= 0.35:
				enter(ALERT, _span("alert"))
			elif left <= 0.0:
				_next(at, home)


func _wolf(at: Vector3, home: Vector3) -> void:
	var seen := threat_far < INF
	if struck or (seen and kin_hunting and aware > 0.2 and state != FLEE):
		return enter(HUNT, 0.0)
	var astray := at.distance_to(home) > float(p.safe)
	# its own ground, numbers, or a hurt person, or one who walked right up to it
	var apt := seen and (threat_at.distance_to(home) < float(p.territory) or pack >= 2 or threat_hurt or threat_far < 4.0)
	match state:
		FLEE:
			if left <= 0.0:
				enter(REST, _span("rest") * 0.5)
		STALK:
			if seen and aware >= 0.35:
				enter(ALERT, _span("alert"))
			elif quarry_far == INF or left <= 0.0 or astray:
				_hunger = _span("hunger") * 0.35
				_next(at, home)
			else:
				goal = quarry_at
				if quarry_far < CATCH:
					caught = true
					_hunger = _span("hunger")
					enter(FEED, _span("feed"))
		FEED:
			if seen and aware >= 0.35 and threat_far < GUARD:
				enter(HUNT, 0.0)
			elif left <= 0.0:
				_next(at, home)
		ALERT:
			if aware < 0.12:
				_next(at, home)
			elif left <= 0.0 and seen:
				if apt:
					enter(HUNT, 0.0)
				else:
					enter(INVESTIGATE, randf_range(6.0, 12.0))
		INVESTIGATE:
			if astray:
				_next(at, home)
			elif seen and aware >= 0.35:
				if apt:
					enter(HUNT, 0.0)
				elif left <= 0.0:
					left = 3.0
			elif left <= 0.0:
				_next(at, home)
		_:
			if seen and aware >= 0.35:
				enter(ALERT, _span("alert"))
			elif not seen and kin_hunting:
				goal = kin_at
				enter(INVESTIGATE, 8.0)
			elif not seen and _hunger <= 0.0 and quarry_far < INF and state != REST:
				goal = quarry_at
				enter(STALK, STALK_FOR)
			elif left <= 0.0:
				_next(at, home)


func _next(at: Vector3, home: Vector3) -> void:
	var strayed := at.distance_to(home) > float(p.roam) * 1.5
	var roll := randf()
	if species != "wolf" and not strayed and ((foul > 0.5 and roll < 0.6) or (dark > 0.6 and roll < 0.45)):
		return enter(REST, _span("rest"))
	if strayed or (state != WANDER and roll < 0.45):
		var a := randf() * TAU
		goal = home + Vector3(cos(a), 0, sin(a)) * randf() * float(p.roam)
		enter(WANDER, _span("wander"))
	elif roll < 0.8 and species != "wolf":
		enter(GRAZE, _span("graze"))
	elif roll < 0.9:
		enter(IDLE, _span("idle"))
	else:
		enter(REST, _span("rest"))


func _steer(at: Vector3, dt: float) -> void:
	move = STAY
	pace = 0.0
	run = false
	match state:
		WANDER:
			if at.distance_to(goal) > 0.8:
				move = GOAL
				pace = float(p.walk)
		STALK:
			move = GOAL
			run = quarry_far < RUSH
			pace = 1.0 if run else 0.6
		INVESTIGATE:
			move = GOAL
			if threat_far < INF and aware >= 0.35:
				# about its own distance off, going round
				var off := float(p.shadow)
				var k := -1.0 if threat_far < off - 2.0 else (1.0 if threat_far > off + 3.0 else 0.0)
				var to := (threat_at - at) / maxf(threat_far, 0.1)
				goal = at + to * k * 4.0 + Vector3(-to.z, 0, to.x) * 3.0
				pace = 0.75
			elif at.distance_to(goal) > 1.5:
				pace = 0.9
			else:
				move = STAY
		FLEE:
			move = AWAY if threat_far < INF else GOAL
			run = true
			pace = 1.0
			if p.has("bursts"):
				# a rabbit dashes, freezes, dashes, and each dash veers the other way
				_burst -= dt
				if _burst <= 0.0:
					_hopping = not _hopping
					_burst = float(p.bursts[0 if _hopping else 1])
					if _hopping:
						zig = -zig
				if not _hopping:
					move = STAY
					pace = 0.0


func _span(key: String) -> float:
	return randf_range(float(p[key][0]), float(p[key][1]))
