class_name Coop
extends Node
## One world on several consoles, over `Net`. The host's console moves the foes and holds the rock; every player's own
## console moves their hero, and alone says whether a blow was dodged, parried or taken. Guests keep what they earn (items,
## experience, story). Their own hill and the place they stood are put by while they visit, and never written over.

## Fifteen and ten times a second, as the notes have it (Systems, section 9.2).
const HERO_EVERY := 1.0 / 15.0
const FOES_EVERY := 0.1
const SUM_EVERY := 5.0
const FOE_REPORT := Foe.REPORT
## Metres from a friend within which we tell where a foe is: further off nobody sees it.
const TELL_FAR := 110.0
## Slack for what a guest saw a moment late.
const HIT_SLACK := 3.0
const DIG_SLACK := 5.0
const HIT_REST := 0.2 ## seconds: the quickest swing there is takes 0.31, and the way here a little more or less
## Swings may arrive together after a hiccup, but not more than an arm can make.
const DIGS := 25.0
const DIGS_A_SECOND := 3.0
## A boss that fell this many seconds ago is told of again to whoever was in that fight and comes back now.
const FALL_KEPT := 60.0
## A lost connection is noticed late: who went this many seconds after the fall may not have heard of it either.
const NOTICED := 20.0

var main: Main
var rescue := Rescue.new() ## who has fallen, and who pulls them up
## We stand in a friend's world, or are trying to get back into it.
var visiting := false
## Their world has arrived and is drawn. Until then ours is still under our feet.
var arrived := false
var friends: Dictionary = {} ## network id -> Friend
var foes: Dictionary = {} ## number -> SliceFoe or Foe: Cookie is the one until slice 7 of GB-GODOT-01, the land's own the other
## Whether our rock is the host's, for the connection page: "", "same" or "mended".
var ground := ""

var _own: Dictionary = {} ## what we left at home, as Main.snapshot has it
var _next := 1
var _hero_wait := 0.0
var _foes_wait := 0.0
var _sum_wait := 0.0
var _dug_at := -10000
var _purse: Dictionary = {} ## host: id -> {left, at}
var _hits: Dictionary = {} ## host: [id, foe number] -> msec
var _embers := {} ## friend -> when they last threw one
var _lit := {} ## friend -> when the ember was thrown that has struck nothing yet
var _mended: Dictionary = {} ## host: id -> msec
var _worn: Array = [] ## what we last told of who we are and what we wear
var _struck: Dictionary = {} ## host: number of a boss -> the names of the friends who struck him
var _left: Dictionary = {} ## host: name -> [msec when they went, whether that was from the arena of a boss who stood]
var _fallen: Array = [] ## host: [msec, paper, the names of those who earned him] of each boss that fell


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	rescue.coop = self
	add_child(rescue)
	Net.entered.connect(_on_entered)
	Net.closed.connect(_on_closed)
	Net.joined.connect(_on_joined)
	Net.parted.connect(_on_parted)
	Net.got.connect(_on_got)
	main.world.site.swung.connect(_on_swung)
	main.player.bag.changed.connect(_show_ourselves)
	main.player.threw.connect(_on_thrown)
	Foes.came.connect(know)


func _exit_tree() -> void:
	# the world goes away under us: nothing is left to go home to
	for s: Array in [[Net.entered, _on_entered], [Net.closed, _on_closed], [Net.joined, _on_joined], [Net.parted, _on_parted], [Net.got, _on_got]]:
		(s[0] as Signal).disconnect(s[1])
	Net.leave()


## What belongs in our save: while we visit, our own hill and the place we left, not our friend's. Whoever lies waiting for a
## friend is kept as if they had woken in the village (Main.snapshot has the place, Main.restore the health).
func own(d: Dictionary) -> Dictionary:
	return _own if visiting else d


## Our hero's health is gone. True when they lie there and wait: somebody is here who could come.
func fell() -> bool:
	var together := Net.is_host() or Net.state == Net.GUEST and arrived
	if not together or not friends.values().any(func(f: Friend) -> bool: return f.live()):
		return false
	rescue.fall()
	return true


func heroes() -> Array[Node3D]:
	var out: Array[Node3D] = [main.player]
	out.append_array(friends.values())
	return out


# ------------------------------------------------------------------ coming and going

func _on_entered() -> void:
	_drop_friends()
	_worn = []
	if Net.is_host():
		main.hold() # back from being put aside, perhaps with nobody left
		return
	if not visiting:
		if Main.saving and main.player.hp > 0.0:
			main.save()
		_own = main.snapshot()
		visiting = true
		arrived = false
	for id: int in Net.roster:
		if id != Net.me():
			_add_friend(id)


func _on_joined(id: int) -> void:
	_add_friend(id)
	if Net.is_host():
		main.hold() # a world with a friend in it does not wait for us
		_meet()
		_give_world(id)
		_tell_fallen(id)
		for other: int in friends:
			if other != id:
				if friends[other].dress:
					Net.send(&"look", [other, friends[other].dress], id)
		Net.send(&"look", [1, _dress()], id)
		Net.send(&"lying", rescue.rule.lying(), id)


func _on_parted(id: int) -> void:
	rescue.parted(id)
	if friends.has(id):
		_went(friends[id])
		(friends[id] as Friend).queue_free()
		friends.erase(id)
		_ground_under_friends()
	_purse.erase(id)
	_mended.erase(id)
	if not visiting:
		_meet()
	main.hold()


func _on_closed(_why: String) -> void:
	for f: Friend in friends.values():
		_went(f) # their connection may have broken before, and we had not noticed
	rescue.closed()
	_drop_friends()
	_purse.clear()
	_hits.clear()
	_embers.clear()
	_lit.clear()
	_mended.clear()
	ground = ""
	if visiting:
		_go_home()
	else:
		_meet()
	main.hold()


func _drop_friends() -> void:
	for f: Friend in friends.values():
		f.queue_free()
	friends.clear()
	_ground_under_friends()


## The host moves the foes, so the hills must be solid where a friend meets one, however far from the host that is.
func _ground_under_friends() -> void:
	main.world.wilds.also.assign(friends.values() if Net.is_host() else [])


func _add_friend(id: int) -> void:
	if friends.has(id):
		return
	var f := Friend.new()
	f.id = id
	f.who = Net.name_of(id)
	f.seat = int(Net.roster[id].seat)
	f.struck.connect(_on_struck)
	friends[id] = f
	main.add_child(f)
	_ground_under_friends()


func _go_home() -> void:
	_clear_foes()
	var ours := _own
	main.break_off()
	if main.player.hp <= 0.0:
		main.player.revive()
	visiting = false
	arrived = false
	_own = {}
	main.restore(ours)
	main._call_foes()
	main._objective()
	if Main.saving:
		main.save()
	Net.note("back in our own world")


# ------------------------------------------------------------------ foes

func _on_warned(at: Vector3, r: float, t: float, f: SliceFoe) -> void:
	Net.send(&"warn", [f.number, at, r, t])


## Main tells us of every boss it makes, `Foes` of everybody else and of each that stands again.
func know(f: Node3D) -> void:
	if visiting:
		return
	if f.number == 0:
		f.number = _next
		_next += 1
		f.fell.connect(_on_foe_fell)
	foes[f.number] = f
	if f is BossFoe and not f.warned.is_connected(_on_warned):
		f.warned.connect(_on_warned.bind(f))
	if not friends.is_empty():
		if f is SliceFoe:
			f.meet(heroes())
		Net.send(&"foe", _paper(f))


## It is taken away, and nobody is the better for it.
func forget(f: Node3D) -> void:
	if foes.get(f.number) == f:
		foes.erase(f.number)
		_struck.erase(f.number)
		if not visiting:
			Net.send(&"gone", f.number)


func _on_foe_fell(f: Node3D) -> void:
	foes.erase(f.number)
	if not f is SliceFoe or not f.boss_id:
		Net.send(&"fell", f.number)
		return
	var now := Time.get_ticks_msec()
	var names: Array = _struck.get(f.number, [])
	_struck.erase(f.number)
	for x: Friend in friends.values():
		if _beside(x, f.boss_id) and x.who not in names:
			names.append(x.who)
		Net.send(&"fell" if x.who in names else &"felled", f.number, x.id)
	for n: String in _left:
		if _left[n][1] and now - _left[n][0] < FALL_KEPT * 1000.0 and n not in names:
			names.append(n)
	_fallen.append([now, _paper(f), names])


## A boss belongs to whoever struck him or stands in his arena, as in the web game; not to a friend at home in the village.
func _beside(f: Friend, boss: String) -> bool:
	return f.trail.last.distance_to(main.lair(boss)) <= float(GameData.bosses[boss].reach)


func _strikes(f: Friend, foe: Node3D) -> void:
	if foe is SliceFoe and foe.boss_id and f.who not in _struck.get_or_add(foe.number, []):
		_struck[foe.number].append(f.who)


func _went(f: Friend) -> void:
	if not visiting:
		var b := main.boss
		_left[f.who] = [Time.get_ticks_msec(), is_instance_valid(b) and b.alive() and _beside(f, b.boss_id)]


## Whose connection broke before the end of a boss has not heard of it, and is told when they come back, however late. Whoever
## came in only after the fight is not. Nobody is paid twice: `Progress.defeat` sees to that.
func _tell_fallen(id: int) -> void:
	var n := Net.name_of(id)
	for f: Array in _fallen:
		if n in f[2] and _left.has(n) and _left[n][0] < f[0] + NOTICED * 1000.0:
			Net.send(&"foe", f[1], id)
			Net.send(&"fell", f[1][0], id)
	_left.erase(n)


## Who the foes have to do with now.
func _meet() -> void:
	for f: Node3D in foes.values():
		if f is SliceFoe:
			f.meet(heroes())


## A foe as a guest first hears of it: its number, its kind, which one it is (a boss, or one of the land's), and how it stands.
func _paper(f: Node3D) -> Array:
	return [f.number, f.kind, f.boss_id if f is SliceFoe else f.key, f.report()]


func _puppet(paper: Array) -> void:
	if foes.has(paper[0]):
		return
	var r: PackedFloat32Array = paper[3]
	if paper[2] and not GameData.bosses.has(paper[2]): # what a boss called up has no name of its own
		_puppet_of_the_land(paper)
		return
	if not GameData.foes.has(paper[1]):
		return
	if paper[2] and r[6] <= 0.0 and main.player.progress.flags.has(GameData.bosses[paper[2]].flag):
		return # he fell before we came back, and we have him behind us
	var f := SliceFoe.make(paper[1], Vector3(r[0], r[1], r[2]), main.player, paper[2])
	f.puppet = true
	f.number = paper[0]
	f.fell.connect(main._on_fell)
	f.asked.connect(func(foe: SliceFoe, n: int, _from: Vector3) -> void:
		if not foe.burnt: # a blow comes from where we stand
			stand_here()
		Net.send(&"burn" if foe.burnt else &"hit", [foe.number, n] if foe.burnt else [foe.number, n, foe.heavy]))
	foes[f.number] = f
	main.add_child(f)
	f.hear(r)
	if f is BossFoe:
		main._listen(f)
	if f.boss_id:
		main.boss = f


func _puppet_of_the_land(paper: Array) -> void:
	if not GameData.table("foes").has(paper[1]):
		return
	var r: PackedFloat32Array = paper[3]
	var lies := Foes.by_key(paper[2])
	if lies: # it stands again
		Foes.forget(lies)
	var f := Foes.add(paper[2], paper[1], Vector2(r[0], r[2]))
	f.puppet = true
	f.number = paper[0]
	f.asked.connect(func(foe: Foe, b: Blow) -> void:
		if not b.fire: # a blow comes from where we stand
			stand_here()
		Net.send(&"burn" if b.fire else &"hit", [foe.number, b.damage] if b.fire else [foe.number, b.damage, b.heavy]))
	foes[f.number] = f
	f.hear(r)


func _clear_foes() -> void:
	Foes.clear()
	for f: Node3D in foes.values():
		if is_instance_valid(f) and f is SliceFoe:
			f.remove_from_group("foes")
			f.queue_free()
	foes.clear()
	main.boss = null


## A foe of ours caught a friend: their own console knows whether they dodged.
func _on_struck(friend: Friend, foe: Node3D, damage: int) -> void:
	if visiting or foe == null or not foes.has(foe.number):
		return
	Net.send(&"blow", [foe.number, damage, foe.global_position], friend.id)


# ------------------------------------------------------------------ telling

func _process(dt: float) -> void:
	_tell_party()
	# while the connection is down the hill we stand in is only a picture of our friend's
	main.player.may_dig = not visiting or arrived and Net.state == Net.GUEST
	if friends.is_empty() or visiting and not arrived:
		return
	_hero_wait -= dt
	if _hero_wait <= 0.0:
		_hero_wait = maxf(_hero_wait + HERO_EVERY, 0.0) # what the frame was late is not lost
		var mine := Friend.report(main.player)
		if not Net.is_host():
			Net.send(&"hero", mine, 0, true)
		else:
			for id: int in friends:
				var all := {1: mine}
				for other: Friend in friends.values():
					if other.id != id and other.heard:
						all[other.id] = other.heard
				Net.send(&"heroes", all, id, true)
	if not Net.is_host():
		return
	_foes_wait -= dt
	if _foes_wait <= 0.0:
		_foes_wait = maxf(_foes_wait + FOES_EVERY, 0.0)
		var all := {}
		for n: int in foes:
			if foes[n] is SliceFoe or friends.values().any(func(f: Friend) -> bool: return f.global_position.distance_to(foes[n].global_position) < TELL_FAR):
				all[n] = foes[n].report()
		Net.send(&"foes", all, 0, true)
	_sum_wait -= dt
	if _sum_wait <= 0.0:
		_sum_wait = SUM_EVERY
		Net.send(&"sum", hash(main.world.site.field.density))


## The friends beside us, under the name and the code of the world we share (the web game's party list, App.tsx).
func _tell_party() -> void:
	if Net.state == Net.ALONE or Net.state == Net.JOINING and not visiting:
		main.hud.party([])
	elif Net.state == Net.JOINING or Net.shut():
		main.hud.party(friends.values(), Net.realm(), "Reconnecting…")
	else:
		main.hud.party(friends.values(), Net.realm(), Net.world_code())


func _dress() -> Array:
	var look: Variant = Game.sheet.get("look") # who was chosen in the character creator, once there is one
	return Friend.dress_of(look if look is Dictionary else {}, main.player.bag)


## Who we are, what we wear and what we hold, whenever that changes.
func _show_ourselves() -> void:
	var now := _dress()
	if now != _worn:
		_worn = now
		if Net.is_host():
			Net.send(&"look", [1, now])
		else:
			Net.send(&"look", now)


## Where we are, the sure way, just ahead of what the host judges by it: the quick word of it may be late, or lost.
func stand_here() -> void:
	if not Net.is_host():
		Net.send(&"hero", Friend.report(main.player))


## We threw the ember.
func _on_thrown(from: Vector3, way: Vector3) -> void:
	if arrived or not visiting:
		stand_here()
		Net.send(&"ember", [from, way.normalized()] + ([Net.me()] if Net.is_host() else [])) # a guest is told who threw it


func _give_world(id: int) -> void:
	var papers: Array = foes.values().map(_paper)
	Net.send(&"world", {"dig": main.world.site.field.to_data(), "foes": papers}, id)
	Net.note("gave %s the world: %d foes, %d places dug" % [Net.name_of(id), papers.size(), main.world.site.field.edits.size()])


## Our own swing went into the rock.
func _on_swung(where: Vector3, radius: float, tier: int) -> void:
	_dug_at = Time.get_ticks_msec()
	stand_here()
	Net.send(&"dig", [where, radius, tier])


# ------------------------------------------------------------------ hearing

func _on_got(from: int, what: StringName, data: Variant) -> void:
	if Net.is_host():
		if friends.has(from):
			_from_guest(friends[from], what, data)
	elif visiting:
		_from_host(what, data)


## A guest's console is somebody else's: every word is looked at before it is used.
func _from_guest(f: Friend, what: StringName, data: Variant) -> void:
	match what:
		&"hero":
			if _floats(data, Friend.REPORT):
				f.hear(data)
				f.heard = data
		&"look":
			if Friend.can_wear(data):
				f.wear(data)
				for other: int in friends:
					if other != f.id:
						Net.send(&"look", [f.id, data], other)
		&"hit":
			if _list(data, [TYPE_INT, TYPE_INT, TYPE_BOOL]) and foes.has(data[0]):
				_hit(f, foes[data[0]], data[1], data[2])
		&"ember":
			if _list(data, [TYPE_VECTOR3, TYPE_VECTOR3]):
				_ember(f, data)
		&"burn":
			if _list(data, [TYPE_INT, TYPE_INT]) and foes.has(data[0]):
				_burn(f, foes[data[0]], data[1])
		&"parry":
			if data is int and foes.has(data):
				foes[data].parried()
		&"dig":
			if _list(data, [TYPE_VECTOR3, TYPE_FLOAT, TYPE_INT]):
				_dig(f, data)
		&"ground":
			_mend(f.id)
		&"aid":
			if _list(data, [TYPE_STRING, TYPE_INT, TYPE_FLOAT]):
				rescue.asked(f.id, data[0], data[1], data[2])


func _hit(f: Friend, foe: Node3D, n: int, heavy: bool) -> void:
	var w := GameData.item(f.held if f.held else "wpn_fists")
	var far := Vector2(f.trail.last.x - foe.global_position.x, f.trail.last.z - foe.global_position.z).length()
	var now := Time.get_ticks_msec()
	var key := [f.id, foe.number]
	if not f.alive() or not _stands(foe) or far > float(w.range) + foe.radius + 0.35 + HIT_SLACK or now - int(_hits.get(key, -10000)) < HIT_REST * 1000.0:
		return
	_hits[key] = now
	# no harder than this weapon in the hands of a hero of their level, which their health tells
	_strikes(f, foe) # first: this may be the blow that fells him
	_strike(f, foe, clampi(n, 1, VillageHero.heaviest(w, 1 + roundi((f.max_hp - 100.0) / 9.0))), heavy, false)


## A friend threw their ember: once in the time it takes to throw one.
func _ember(f: Friend, d: Array) -> void:
	var now := Time.get_ticks_msec()
	var from: Vector3 = d[0]
	var rest: float = GameData.table("combat").staff.EMBER_BASE.cd
	if not f.alive() or not from.is_finite() or not (d[1] as Vector3).is_normalized() or from.distance_to(f.trail.last) > 3.0 + HIT_SLACK \
			or now - int(_embers.get(f.id, -10000)) < rest * 800.0:
		return
	_embers[f.id] = now
	_lit.get_or_add(f.id, []).append(now)
	f.fights()
	FriendBolt.seen(main, from, d[1])
	for other: int in friends:
		if other != f.id:
			Net.send(&"ember", d + [f.id], other)


## It struck a foe. One burn for each ember still in the air, as hard as embers are and no further off than they fly.
func _burn(f: Friend, foe: Node3D, n: int) -> void:
	var far := Vector2(f.trail.last.x - foe.global_position.x, f.trail.last.z - foe.global_position.z).length()
	var lit: Array = _lit.get(f.id, [])
	while not lit.is_empty() and Time.get_ticks_msec() - int(lit[0]) > (EmberBolt.LIFE + 1.0) * 1000.0:
		lit.pop_front()
	if lit.is_empty() or not _stands(foe) or far > EmberBolt.SPEED * EmberBolt.LIFE + foe.radius + EmberBolt.REACH + HIT_SLACK:
		return
	lit.pop_front()
	_strikes(f, foe)
	_strike(f, foe, clampi(n, 1, roundi(EmberBolt.HURT * float(GameData.table("combat").staff.EMBER_BASE.power))), false, true)


static func _stands(foe: Node3D) -> bool:
	return foe.alive() if foe is SliceFoe else foe.alive


## A friend's blow lands on a foe of ours.
func _strike(f: Friend, foe: Node3D, n: int, heavy: bool, fire: bool) -> void:
	if foe is SliceFoe:
		foe.burnt = fire
		foe.heavy = heavy
		foe.take_hit(n, f.trail.last)
		return
	var b := Blow.of(n, f.trail.last, "friend:%d" % f.id, heavy, fire)
	b.family = GameData.item(f.held if f.held else "wpn_fists").get("family", "")
	(foe as Foe).take(b)


func _dig(f: Friend, d: Array) -> void:
	var now := Time.get_ticks_msec() / 1000.0
	var p: Dictionary = _purse.get_or_add(f.id, {"left": DIGS, "at": now})
	p.left = minf(DIGS, p.left + (now - p.at) * DIGS_A_SECOND)
	p.at = now
	var where: Vector3 = d[0]
	if p.left < 1.0 or not where.is_finite() or where.distance_to(f.trail.last) > GameData.reach + DIG_SLACK \
			or not is_equal_approx(d[1], Player.DIG_RADIUS) or d[2] > int(GameData.item(f.held).get("tier", 0)) \
			or main.world.site.keep.is_valid() and main.world.site.keep.call(where):
		# their rock is a swing ahead of ours now, so they are given ours again
		Net.note("a swing of %s's was refused" % f.who)
		_mend(f.id)
		return
	p.left -= 1.0
	main.world.site.dig_for_friend(where, Player.DIG_RADIUS, d[2])
	for other: int in friends:
		if other != f.id:
			Net.send(&"dig", d, other)


## Gives a guest our rock again, but not more often than it is worth.
func _mend(id: int) -> void:
	var now := Time.get_ticks_msec()
	if now - int(_mended.get(id, -10000)) > 3000:
		_mended[id] = now
		Net.send(&"ground", main.world.site.field.to_data(), id)


func _from_host(what: StringName, data: Variant) -> void:
	if what == &"world":
		if data is Dictionary:
			_arrive(data)
			rescue.back()
		return
	if not arrived:
		return
	match what:
		&"heroes":
			for id: Variant in _reports(data, Friend.REPORT):
				if friends.has(id):
					(friends[id] as Friend).hear(data[id])
		&"foes":
			for n: Variant in _reports(data, FOE_REPORT):
				if foes.has(n):
					foes[n].hear(data[n])
		&"look":
			if _list(data, [TYPE_INT, TYPE_ARRAY]) and friends.has(data[0]) and Friend.can_wear(data[1]):
				(friends[data[0]] as Friend).wear(data[1])
		&"ember":
			if _list(data, [TYPE_VECTOR3, TYPE_VECTOR3, TYPE_INT]) and (data[0] as Vector3).is_finite() and (data[1] as Vector3).is_normalized():
				FriendBolt.seen(main, data[0], data[1])
				if friends.has(data[2]):
					(friends[data[2]] as Friend).fights()
		&"aid":
			if _list(data, [TYPE_STRING, TYPE_INT, TYPE_DICTIONARY]):
				rescue.answered(data[0], data[1], data[2])
		&"lying":
			if data is Dictionary and _is_lying(data):
				rescue.told(data)
		&"foe":
			if _is_paper(data):
				_puppet(data)
		&"fell":
			if data is int and foes.has(data):
				var f: Node3D = foes[data]
				foes.erase(data)
				if f is SliceFoe:
					f.fall()
				else:
					f.die()
		&"felled":
			# by others, while we were elsewhere: he still waits for us in our own world
			if data is int and foes.has(data):
				var f: SliceFoe = foes[data]
				foes.erase(data)
				f.fell.disconnect(main._on_fell)
				f.fall()
				main.hud.say("%s has fallen here. In your own world he still waits." % GameData.bosses[f.boss_id].name, 6.0)
				main._objective()
		&"gone":
			if data is int and foes.has(data):
				var f: Node3D = foes[data]
				foes.erase(data)
				if f is SliceFoe:
					f.remove_from_group("foes")
					f.queue_free()
				else:
					Foes.forget(f)
		&"warn": # something is about to come down
			if _list(data, [TYPE_INT, TYPE_VECTOR3, TYPE_FLOAT, TYPE_FLOAT]) and foes.get(data[0]) is BossFoe and (data[1] as Vector3).is_finite():
				(foes[data[0]] as BossFoe).warn(data[1], clampf(data[2], 0.5, 6.0), clampf(data[3], 0.1, 6.0))
		&"blow":
			if _list(data, [TYPE_INT, TYPE_INT, TYPE_VECTOR3]) and main.player.take_hit(maxi(0, data[1]), data[2]) == "parry":
				Net.send(&"parry", data[0])
		&"roots":
			if _list(data, [TYPE_INT, TYPE_VECTOR3]) and foes.get(data[0]) is Bram and (data[1] as Vector3).is_finite():
				(foes[data[0]] as Bram).roots(data[1])
		&"dig":
			if _list(data, [TYPE_VECTOR3, TYPE_FLOAT, TYPE_INT]):
				main.world.site.dig_for_friend(data[0], data[1], data[2])
		&"sum":
			# a swing of our own may still be on its way there
			if Time.get_ticks_msec() - _dug_at > 2000:
				if data == hash(main.world.site.field.density):
					ground = "mended" if ground == "mended" else "same"
				else:
					Net.note("our rock is not the host's: asking for it again")
					Net.send(&"ground", null)
		&"ground":
			if data is Dictionary:
				_lay(data)
				ground = "mended"


func _arrive(d: Dictionary) -> void:
	_clear_foes()
	if not d.get("dig") is Dictionary or not _lay(d.dig) or not d.get("foes") is Array:
		Net.leave("Your friend's world could not be read.")
		return
	for paper: Variant in d.foes:
		if _is_paper(paper):
			_puppet(paper)
	if not arrived:
		main.set_down(main.world.spawn + Vector3(1.4 * int(Net.roster.get(Net.me(), {}).get("seat", 1)), 0, 0), Main.opening_yaw())
		main.break_off()
	arrived = true
	main._objective() # whom the road leads to may not be here
	ground = ""
	main.hold()
	_worn = []
	_show_ourselves()
	if main.hud.together() == "main": # but not under the thumbs of somebody who writes
		main.show_screen("")
	Net.note("the world is here: %d foes, %d places dug" % [foes.size(), main.world.site.field.edits.size()])


## The host's rock in place of what lies here. What we had broken toward our next ore stays ours.
func _lay(d: Dictionary) -> bool:
	var ours := main.world.site.field.spare.duplicate() if arrived else {}
	var site := main.world.site
	var ok := site.load_data(d, main.player.global_position if arrived else main.world.spawn)
	site.field.spare = ours
	var p := main.player
	if arrived and [0.3, 1.0, 1.6].any(func(up: float) -> bool: return site.field.solid(site.to_local(p.global_position + Vector3(0, up, 0)))):
		main.set_down(p.home, p.yaw)
		main.hud.say("The hill had closed around you. You are back in the village.")
	return ok


# ------------------------------------------------------------------ is this what it should be?

static func _floats(data: Variant, n: int) -> bool:
	if not data is PackedFloat32Array or data.size() != n:
		return false
	for x: float in data:
		if not is_finite(x) or absf(x) > 100000.0:
			return false
	return true


static func _list(data: Variant, types: Array) -> bool:
	if not data is Array or data.size() != types.size():
		return false
	for i in types.size():
		if typeof(data[i]) != types[i]:
			return false
	return true


static func _is_paper(data: Variant) -> bool:
	return _list(data, [TYPE_INT, TYPE_STRING, TYPE_STRING, TYPE_PACKED_FLOAT32_ARRAY]) and _floats(data[3], FOE_REPORT)


## Downed.lying, from another console.
static func _is_lying(all: Dictionary) -> bool:
	return all.keys().all(func(id: Variant) -> bool: return id is int and _list(all[id], [TYPE_FLOAT, TYPE_INT, TYPE_FLOAT, TYPE_FLOAT]))


## The numbers in a table of reports that can be used.
static func _reports(data: Variant, n: int) -> Array:
	return (data as Dictionary).keys().filter(func(k: Variant) -> bool: return _floats(data[k], n)) if data is Dictionary else []
