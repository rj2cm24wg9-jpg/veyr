class_name Downed
extends RefCounted
## Who lies where, and who may pull them up. The host asks it on everybody's behalf, its own hero's too.
## It is the realm's rule (rules/realm_boss.gd: down, revive_start, revive_finish, revive_cancel, down_status), with the same
## answers, for as long as the running game has no realm to ask: then Game.ask takes its place and this goes.
## tests/net/test_downed.gd puts the same questions to both.

const REACH := 3.0 ## metres between the two
const SOON := 60.0 ## whoever falls again within this has half the time
const LAPSE := 8.0 ## after this an attempt no longer keeps others away
## Each first out in the world, then in a boss's ring while its fight is on.
const BLEED: Array[float] = [30.0, 20.0]
const NEED: Array[float] = [3.0, 4.0]
const AGAIN: Array[float] = [60.0, 45.0]
const TERMS: Array[Dictionary] = [{"hp_frac": 0.30, "iframe": 2.0, "shaken_s": 10}, {"hp_frac": 0.25, "iframe": 1.5, "shaken_s": 15}]

## Seconds, moved on by whoever holds this.
var now := 0.0

var _falls: Dictionary[int, Dictionary] = {} ## who -> {at, ring, bleed, up}
var _tries: Array[Dictionary] = [] ## {by, target, fall, ring, start, done, open}
var _used := 0 ## rescues spent in the fight that is on


## "I am down." `others`: somebody else is about; alone, death is death. `left`: seconds that were left when the
## connection went, for whoever lay there already.
func down(who: int, ring: bool, others: bool, left := 0.0) -> Dictionary:
	if is_down(who):
		return {"ok": true, "already": true, "bleed_left": _left(who)}
	if not others:
		return _no("solo")
	var bleed := BLEED[int(ring)]
	if _falls.has(who) and now - float(_falls[who].at) < SOON:
		bleed /= 2.0
	if left > 0.0:
		bleed = minf(bleed, left)
	_falls[who] = {"at": now, "ring": ring, "bleed": bleed, "up": false}
	return {"ok": true, "bleed": bleed}


func is_down(who: int) -> bool:
	return _falls.has(who) and not _falls[who].up and _left(who) > 0.0


## Whether there is anything to look after: a fall or a rescue that still counts.
func anybody() -> bool:
	return not _falls.is_empty() or _used > 0


## "I kneel by them." One at a time, not the same two again within a minute, and in a ring only while the fight's rescues
## last. `far`: metres between the two. `players`: how many the fight is for.
func start(by: int, target: int, far: float, players: int) -> Dictionary:
	if by == target:
		return _no("self")
	if is_down(by):
		return _no("downed")
	if not is_down(target):
		return _no("not_downed")
	if far > REACH:
		return _no("far")
	var fall := _falls[target]
	var ring := int(fall.ring)
	for t in _tries:
		if t.by == by and t.target == target and t.done >= 0.0 and now - t.done < AGAIN[ring]:
			return _no("cooldown")
	for t in _tries:
		if t.target == target and t.fall == fall.at and t.by != by and t.open and now - t.start < LAPSE:
			return _no("busy")
	if ring and _used >= Realm.REVIVE_POOL[clampi(players, 1, 4) - 1]:
		return _no("pool")
	for t in _tries:
		t.open = t.open and t.by != by
	_tries = _tries.filter(func(t: Dictionary) -> bool: return t.open or t.done >= 0.0 and now - t.done < AGAIN[0])
	_tries.append({"by": by, "target": target, "fall": fall.at, "ring": ring, "start": now, "done": -1.0, "open": true})
	return {"ok": true, "need": NEED[ring]}


## "I knelt the whole time." The answer holds what the fallen stands up with.
func finish(by: int, target: int, far: float) -> Dictionary:
	var it := {}
	for t in _tries:
		if t.by == by and t.target == target and t.open:
			it = t
	if it.is_empty():
		return _no("no_attempt")
	if now - it.start < NEED[it.ring]:
		return _no("too_soon")
	it.open = false
	if not is_down(target) or _falls[target].at != it.fall:
		return _no("gone")
	if is_down(by) or far > REACH:
		return _no("moved")
	_used += it.ring
	it.done = now
	_falls[target].up = true
	var out := TERMS[it.ring].duplicate()
	out.ok = true
	return out


## "I was struck", or "I let go". Without `target`: of whomever they knelt by.
func cancel(by: int, target := 0) -> void:
	for t in _tries:
		t.open = t.open and (t.by != by or target != 0 and t.target != target)


## They woke somewhere else by themselves.
func rose(who: int) -> void:
	if _falls.has(who):
		_falls[who].up = true


## They are not here any more: whom they knelt by lies there still, and the clock goes on.
func gone(who: int) -> void:
	cancel(who)
	_falls.erase(who)


## Nobody is left standing.
func over() -> void:
	for who in _falls:
		_falls[who].up = true


## The boss has settled, or lies there itself: the next fight has all its rescues.
func fight_over() -> void:
	_used = 0


## Everybody who lies there: who -> [seconds left, who kneels by them or 0, for how long already, how long it takes].
func lying() -> Dictionary:
	var out := {}
	for who in _falls:
		if not is_down(who):
			continue
		var it := [_left(who), 0, 0.0, NEED[int(_falls[who].ring)]]
		for t in _tries:
			if t.target == who and t.fall == _falls[who].at and t.open and now - t.start < LAPSE:
				it[1] = t.by
				it[2] = now - t.start
		out[who] = it
	return out


func _left(who: int) -> float:
	return float(_falls[who].bleed) - (now - float(_falls[who].at))


static func _no(why: String) -> Dictionary:
	return {"ok": false, "why": why}
