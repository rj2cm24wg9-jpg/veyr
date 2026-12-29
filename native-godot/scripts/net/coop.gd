class_name Coop
extends Node
## One world on several consoles, over `Net`. The host's console moves the foes and holds the rock; every player's own
## console moves their hero, and alone says whether a blow was dodged, parried or taken. Guests keep what they earn (items,
## experience, story). Their own hill and the place they stood are put by while they visit, and never written over.

## Fifteen and ten times a second, as the notes have it (Systems, section 9.2).
const HERO_EVERY := 1.0 / 15.0
const FOES_EVERY := 0.1
const SUM_EVERY := 5.0
const FOE_REPORT := 9 ## the ninth number is the wraith's blink; an older host's eight are still heard
## Slack for what a guest saw a moment late.
const HIT_SLACK := 3.0
const DIG_SLACK := 5.0
const HIT_REST := 0.3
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
var foes: Dictionary = {} ## number -> SliceFoe
## Whether our rock is the host's, for the connection page: "", "same" or "mended".
var ground := ""

var _own: Dictionary = {} ## what we left at home: {pos, yaw, dig}
var _next := 1
var _hero_wait := 0.0
var _foes_wait := 0.0
var _sum_wait := 0.0
var _dug_at := -10000
var _purse: Dictionary = {} ## host: id -> {left, at}
var _hits: Dictionary = {} ## host: [id, foe number] -> msec
var _parries: Dictionary = {} ## host: id -> msec of a friend's last parry, which their next blow may answer
var _embers := {} ## friend -> when they last threw one
var _lit := {} ## friend -> when the ember was thrown that has struck nothing yet
var _mended: Dictionary = {} ## host: id -> msec
var _stones_awaiting: Array[int] = [] ## guest: fill materials laid in the host's world whose verdict is still owed, in order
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
	main.deep.swung.connect(_on_deep_swung)
	main.deep.laid.connect(_on_deep_laid)
	(main.world.site as DigLand).laid.connect(_on_laid)
	main.player.bag.changed.connect(_show_ourselves)
	main.child_entered_tree.connect(func(n: Node) -> void:
		if n is EmberBolt and not n is FriendBolt:
			_on_thrown.call_deferred(n)) # once it is where it starts from


func _exit_tree() -> void:
	# the world goes away under us: nothing is left to go home to
	for s: Array in [[Net.entered, _on_entered], [Net.closed, _on_closed], [Net.joined, _on_joined], [Net.parted, _on_parted], [Net.got, _on_got]]:
		(s[0] as Signal).disconnect(s[1])
	Net.leave()


## What belongs in our save: while we visit, our own hill and the place we left, not our friend's. Whoever lies waiting for a
## friend is kept as if they had woken in the village.
func own(d: Dictionary) -> Dictionary:
	if rescue.down:
		var p := main.player
		d.player.hp = p.progress.max_hp()
		d.player.pos = [p.home.x, p.home.y, p.home.z]
	if visiting:
		d.player.pos = _own.pos
		d.player.yaw = _own.yaw
		d.dig = _own.dig
		d.deep = _own.deep
		d.hour = _own.hour # our own world's hour, not our friend's
		d.day = _own.day # and its day
	return d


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
		var p := main.player.to_data()
		_own = {"pos": p.pos if main.player.hp > 0.0 else [main.player.home.x, main.player.home.y, main.player.home.z], "yaw": p.yaw, "dig": main.world.site.field.to_data(), "deep": main.deep.field.to_data(), "hour": main.hour, "day": main.day}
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
	_parries.clear()
	_embers.clear()
	_lit.clear()
	_mended.clear()
	_stones_awaiting.clear()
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
	var pos: Array = _own.pos
	var yaw: float = _own.yaw
	main.world.site.load_data(_own.dig, Vector3(pos[0], pos[1], pos[2]))
	var own_deep := DeepField.new()
	if own_deep.from_data(_own.get("deep", {})):
		main.deep.use(own_deep)
	main._deep_light(false)
	main.hour = float(_own.get("hour", 6.6)) # home again: our own world's hour, where we left it
	main.day = int(_own.get("day", 0)) # and its day
	main.break_off()
	if main.player.hp <= 0.0:
		main.player.revive()
	visiting = false
	arrived = false
	_own = {}
	main.player.velocity = Vector3.ZERO
	main.player.global_position = Vector3(pos[0], pos[1], pos[2])
	main.player.yaw.rotation.y = yaw
	main._call_foes()
	main._objective()
	if Main.saving:
		main.save()
	Net.note("back in our own world")


# ------------------------------------------------------------------ foes

## Main tells us of every foe it makes.
func know(f: SliceFoe) -> void:
	if visiting:
		return
	f.number = _next
	_next += 1
	foes[f.number] = f
	f.fell.connect(_on_foe_fell)
	if f is BossFoe:
		f.warned.connect(func(at: Vector3, r: float, t: float) -> void: Net.send(&"warn", [f.number, at, r, t]))
	if not friends.is_empty():
		f.meet(heroes())
		Net.send(&"foe", _paper(f))


## It is taken away, and nobody is the better for it.
func forget(f: SliceFoe) -> void:
	if foes.get(f.number) == f:
		foes.erase(f.number)
		_struck.erase(f.number)
		if not visiting:
			Net.send(&"gone", f.number)


func _on_foe_fell(f: SliceFoe) -> void:
	foes.erase(f.number)
	if not f.boss_id:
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


func _strikes(f: Friend, foe: SliceFoe) -> void:
	if foe.boss_id and f.who not in _struck.get_or_add(foe.number, []):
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
	for f: SliceFoe in foes.values():
		f.meet(heroes())


func _paper(f: SliceFoe) -> Array:
	return [f.number, f.kind, f.boss_id, f.report()]


func _puppet(paper: Array) -> void:
	if foes.has(paper[0]) or not GameData.foes.has(paper[1]) or paper[2] and not GameData.bosses.has(paper[2]):
		return
	var r: PackedFloat32Array = paper[3]
	if paper[2] and r[6] <= 0.0 and main.player.progress.flags.has(GameData.bosses[paper[2]].flag):
		return # he fell before we came back, and we have him behind us
	var f := SliceFoe.make(paper[1], Vector3(r[0], r[1], r[2]), main.player, paper[2])
	f.puppet = true
	f.number = paper[0]
	f.fell.connect(main._on_fell)
	# a blow comes from where we stand; anything else was thrown
	f.asked.connect(func(foe: SliceFoe, n: int, from: Vector3) -> void:
		var hit := from == main.player.global_position
		if hit:
			stand_here()
		Net.send(&"hit" if hit else &"burn", [foe.number, n]))
	foes[f.number] = f
	main.add_child(f)
	f.hear(r)
	if f is BossFoe:
		main._listen(f)
	if f.boss_id:
		main.boss = f


func _clear_foes() -> void:
	for f: SliceFoe in foes.values():
		if is_instance_valid(f):
			f.remove_from_group("foes")
			f.queue_free()
	foes.clear()
	main.boss = null


## A foe of ours caught a friend: their own console knows whether they dodged.
func _on_struck(friend: Friend, foe: SliceFoe, damage: int) -> void:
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
			all[n] = (foes[n] as SliceFoe).report()
		Net.send(&"foes", all, 0, true)
	_sum_wait -= dt
	if _sum_wait <= 0.0:
		_sum_wait = SUM_EVERY
		Net.send(&"sum", hash(main.world.site.field.density))
		Net.send(&"hour", [main.hour, main.day]) # the host's hour and day, as the web realm's heartbeat tells them


## The friends beside us, under the name and the code of the world we share (the web game's party list, App.tsx).
func _tell_party() -> void:
	if Net.state == Net.ALONE or Net.state == Net.JOINING and not visiting:
		main.hud.party([])
	elif Net.state == Net.JOINING or Net.shut():
		main.hud.party(friends.values(), Net.realm(), "Reconnecting…")
	else:
		main.hud.party(friends.values(), Net.realm(), Net.world_code())


func _dress() -> Array:
	var look: Variant = main.player.get("chosen_look") # who was chosen at the title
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
func _on_thrown(b: EmberBolt) -> void:
	if is_instance_valid(b) and (arrived or not visiting):
		stand_here()
		Net.send(&"ember", [b.global_position, b.way] + ([Net.me()] if Net.is_host() else [])) # a guest is told who threw it


func _give_world(id: int) -> void:
	var papers: Array = foes.values().map(_paper)
	Net.send(&"world", {"dig": main.world.site.field.to_data(), "deep": main.deep.field.to_data(), "foes": papers, "hour": main.hour, "day": main.day}, id)
	Net.note("gave %s the world: %d foes, %d places dug" % [Net.name_of(id), papers.size(), main.world.site.field.edits.size()])


## Our own swing went into the rock.
func _on_swung(where: Vector3, radius: float, tier: int) -> void:
	_dug_at = Time.get_ticks_msec()
	stand_here()
	Net.send(&"dig", [where, radius, tier])


## Our own swing went into the deep's rock.
func _on_deep_swung(where: Vector3, radius: float, tier: int) -> void:
	_dug_at = Time.get_ticks_msec()
	stand_here()
	Net.send(&"deepdig", [where, radius, tier])


## Our own stone set in the deep: the host judges a guest's, and tells the rest of a host's.
func _on_deep_laid(where: Vector3, material: int) -> void:
	_dug_at = Time.get_ticks_msec()
	stand_here()
	if visiting and not Net.is_host():
		_stones_awaiting.append(material) # we paid; the host's verdict says whether it stays paid
	Net.send(&"deeplay", [where, material])


## Our own stone on the surface: the host judges a guest's, and tells the rest of a host's, as in the deep.
func _on_laid(where: Vector3, material: int) -> void:
	_dug_at = Time.get_ticks_msec()
	stand_here()
	if visiting and not Net.is_host():
		_stones_awaiting.append(material)
	Net.send(&"lay", [where, material])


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
			if _list(data, [TYPE_INT, TYPE_INT]) and foes.has(data[0]):
				_hit(f, foes[data[0]], data[1])
		&"ember":
			if _list(data, [TYPE_VECTOR3, TYPE_VECTOR3]):
				_ember(f, data)
		&"burn":
			if _list(data, [TYPE_INT, TYPE_INT]) and foes.has(data[0]):
				_burn(f, foes[data[0]], data[1])
		&"parry":
			if data is int and foes.has(data):
				var foe: SliceFoe = foes[data]
				if foe.state in [SliceFoe.STRIKE, SliceFoe.RECOVER]:
					_parries[f.id] = Time.get_ticks_msec()
				foe.parried()
		&"dig":
			if _list(data, [TYPE_VECTOR3, TYPE_FLOAT, TYPE_INT]):
				_dig(f, data)
		&"deepdig":
			if _list(data, [TYPE_VECTOR3, TYPE_FLOAT, TYPE_INT]):
				_deepdig(f, data)
		&"deeplay":
			if _list(data, [TYPE_VECTOR3]) or _list(data, [TYPE_VECTOR3, TYPE_INT]):
				_deeplay(f, data)
		&"lay":
			if _list(data, [TYPE_VECTOR3]) or _list(data, [TYPE_VECTOR3, TYPE_INT]):
				_lay_stone(f, data)
		&"ground":
			_mend(f.id)
		&"aid":
			if _list(data, [TYPE_STRING, TYPE_INT, TYPE_FLOAT]):
				rescue.asked(f.id, data[0], data[1], data[2])


func _hit(f: Friend, foe: SliceFoe, n: int) -> void:
	var w := GameData.item(f.held if f.held else "wpn_fists")
	var far := Vector2(f.trail.last.x - foe.global_position.x, f.trail.last.z - foe.global_position.z).length()
	var now := Time.get_ticks_msec()
	var key := [f.id, foe.number]
	if not f.alive() or not foe.alive() or far > float(w.range) + foe.radius + 0.35 + HIT_SLACK or now - int(_hits.get(key, -10000)) < HIT_REST * 1000.0:
		return
	_hits[key] = now
	# no harder than this weapon in the hands of a hero of their level, which their health tells
	var level := clampi(roundi((f.max_hp - 100.0) / 9.0), 0, GameData.level_xp.size())
	# and the one blow that answers a parry is a riposte: its window, and the time both words take on the way
	var times := 1.0
	if now - int(_parries.get(f.id, -10000)) < (float(GameData.table("combat").riposte.RIPOSTE_WINDOW) + HIT_REST) * 1000.0:
		times = CombatRules.riposte(w.get("family", ""))
		_parries.erase(f.id)
	var most := CombatRules.strike(w.damage, false, (1.0 + 0.03 * level) * times)
	_strikes(f, foe) # first: this may be the blow that fells him
	foe.take_hit(clampi(n, 1, most), f.trail.last)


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
func _burn(f: Friend, foe: SliceFoe, n: int) -> void:
	var far := Vector2(f.trail.last.x - foe.global_position.x, f.trail.last.z - foe.global_position.z).length()
	var lit: Array = _lit.get(f.id, [])
	while not lit.is_empty() and Time.get_ticks_msec() - int(lit[0]) > (EmberBolt.LIFE + 1.0) * 1000.0:
		lit.pop_front()
	if lit.is_empty() or not foe.alive() or far > EmberBolt.SPEED * EmberBolt.LIFE + foe.radius + EmberBolt.REACH + HIT_SLACK:
		return
	lit.pop_front()
	_strikes(f, foe)
	foe.take_hit(clampi(n, 1, roundi(EmberBolt.HURT * float(GameData.table("combat").staff.EMBER_BASE.power))), f.trail.last)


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


## A friend's swing down the shaft, judged as a swing in the hill is: the purse, the reach, the pick they hold.
func _deepdig(f: Friend, d: Array) -> void:
	var now := Time.get_ticks_msec() / 1000.0
	var p: Dictionary = _purse.get_or_add(f.id, {"left": DIGS, "at": now})
	p.left = minf(DIGS, p.left + (now - p.at) * DIGS_A_SECOND)
	p.at = now
	var where: Vector3 = d[0]
	if p.left < 1.0 or not where.is_finite() or where.y <= 100.0 or where.distance_to(f.trail.last) > GameData.reach + DIG_SLACK \
			or not is_equal_approx(d[1], Player.DIG_RADIUS) or d[2] > int(GameData.item(f.held).get("tier", 0)):
		Net.note("a swing of %s's in the deep was refused" % f.who)
		Net.send(&"deepground", main.deep.field.to_data(), f.id)
		return
	p.left -= 1.0
	main.deep.dig_for_friend(where, Player.DIG_RADIUS, d[2])
	for other: int in friends:
		if other != f.id:
			Net.send(&"deepdig", d, other)


## The fill a lay message asks for: soil or rubble, nothing else; an older message with none is stone.
static func _fill(d: Array) -> int:
	return DeepRock.SOIL if d.size() > 1 and int(d[1]) == DeepRock.SOIL else DeepRock.RUBBLE


## A friend's fill down the shaft, judged as their swing is: the purse and the reach, and down the shaft only.
## Their bag paid for it on their console, so every stone gets a verdict: kept, or refused with our deep
## again whole and the stone back in their bag. A stone with no room here is refused the same way.
func _deeplay(f: Friend, d: Array) -> void:
	var now := Time.get_ticks_msec() / 1000.0
	var p: Dictionary = _purse.get_or_add(f.id, {"left": DIGS, "at": now})
	p.left = minf(DIGS, p.left + (now - p.at) * DIGS_A_SECOND)
	p.at = now
	var where: Vector3 = d[0]
	var body := AABB(f.trail.last - Vector3(0.6, 0.05, 0.6), Vector3(1.2, 2.0, 1.2))
	if p.left < 1.0 or not where.is_finite() or where.y <= 100.0 or where.distance_to(f.trail.last) > GameData.reach + DIG_SLACK \
			or not main.deep.lay_for_friend(where, body, _fill(d)).changed:
		Net.note("a stone of %s's in the deep was refused" % f.who)
		Net.send(&"deepground", main.deep.field.to_data(), f.id)
		Net.send(&"deepstone", false, f.id)
		return
	p.left -= 1.0
	Net.send(&"deepstone", true, f.id)
	for other: int in friends:
		if other != f.id:
			Net.send(&"deeplay", d, other)


## A friend's stone on the surface, judged as their swing is: the purse and the reach, on the surface only,
## and never in a protected place (DigLand refuses). Every stone gets a verdict, as in the deep.
func _lay_stone(f: Friend, d: Array) -> void:
	var now := Time.get_ticks_msec() / 1000.0
	var p: Dictionary = _purse.get_or_add(f.id, {"left": DIGS, "at": now})
	p.left = minf(DIGS, p.left + (now - p.at) * DIGS_A_SECOND)
	p.at = now
	var where: Vector3 = d[0]
	var body := AABB(f.trail.last - Vector3(0.6, 0.05, 0.6), Vector3(1.2, 2.0, 1.2))
	if p.left < 1.0 or not where.is_finite() or where.y > 100.0 or where.distance_to(f.trail.last) > GameData.reach + DIG_SLACK \
			or not (main.world.site as DigLand).lay_for_friend(where, body, _fill(d)).changed:
		Net.note("a stone of %s's on the surface was refused" % f.who)
		_mend(f.id)
		Net.send(&"stone", false, f.id)
		return
	p.left -= 1.0
	Net.send(&"stone", true, f.id)
	for other: int in friends:
		if other != f.id:
			Net.send(&"lay", d, other)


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
			if data is Dictionary:
				for n: Variant in data:
					if foes.has(n) and _foe_report(data[n]):
						(foes[n] as SliceFoe).hear(data[n])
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
				var f: SliceFoe = foes[data]
				foes.erase(data)
				f.fall()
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
				var f: SliceFoe = foes[data]
				foes.erase(data)
				f.remove_from_group("foes")
				f.queue_free()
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
		&"deepdig":
			if _list(data, [TYPE_VECTOR3, TYPE_FLOAT, TYPE_INT]):
				main.deep.dig_for_friend(data[0], data[1], data[2])
		&"deeplay":
			if _list(data, [TYPE_VECTOR3]) or _list(data, [TYPE_VECTOR3, TYPE_INT]):
				main.deep.lay_for_friend(data[0], AABB(), _fill(data))
		&"lay":
			if _list(data, [TYPE_VECTOR3]) or _list(data, [TYPE_VECTOR3, TYPE_INT]):
				(main.world.site as DigLand).lay_for_friend(data[0], AABB(), _fill(data))
		&"stone": # the host's verdict on a surface stone of ours, as deepstone is in the deep
			if data is bool and not _stones_awaiting.is_empty():
				var material: int = _stones_awaiting.pop_front()
				if not data:
					if material == DeepRock.SOIL:
						main.player.progress.soil += 1
						main.player.progress.changed.emit()
					else:
						main.player.bag.add("mat_stone", 1, true)
		&"deepground":
			if data is Dictionary:
				var host_deep := DeepField.new()
				if host_deep.from_data(data):
					main.deep.use(host_deep)
		&"deepstone": # the host's verdict on a stone of ours: refused, the stone comes back, once
			if data is bool and not _stones_awaiting.is_empty():
				var material: int = _stones_awaiting.pop_front()
				if not data:
					if material == DeepRock.SOIL:
						main.player.progress.soil += 1
						main.player.progress.changed.emit()
					else:
						main.player.bag.add("mat_stone", 1, true)
		&"sum":
			# a swing of our own may still be on its way there
			if Time.get_ticks_msec() - _dug_at > 2000:
				if data == hash(main.world.site.field.density):
					ground = "mended" if ground == "mended" else "same"
				else:
					Net.note("our rock is not the host's: asking for it again")
					Net.send(&"ground", null)
		&"hour":
			hear_hour(data)
		&"ground":
			if data is Dictionary:
				_lay(data)
				ground = "mended"


## The host's hour and day, told on joining and every few seconds after: the hour is put right
## only when it has drifted, as the web game's heartbeat does (a jump of more than 0.08 of an
## hour, round the day), and the day is the host's outright, as the heartbeat's is — so a
## midnight we counted ourselves is never counted twice. An older host tells the hour alone.
func hear_hour(data: Variant) -> void:
	var told_hour: Variant = data
	var told_day: Variant = null
	if data is Array and data.size() >= 2:
		told_hour = data[0]
		told_day = data[1]
	if not (told_hour is float or told_hour is int) or not is_finite(float(told_hour)):
		return
	var dh := fposmod(float(told_hour) - main.hour + 12.0, 24.0) - 12.0
	if absf(dh) > 0.08:
		main.hour = float(told_hour)
	if (told_day is float or told_day is int) and is_finite(float(told_day)) and float(told_day) >= 0.0:
		main.day = int(told_day)


func _arrive(d: Dictionary) -> void:
	if d.get("hour") is float or d.get("hour") is int:
		main.hour = float(d.hour) # the host's world keeps the host's hour
	if d.get("day") is float or d.get("day") is int:
		main.day = int(d.day) # and its day
	_stones_awaiting.clear() # the host's deep as it stands replaces any verdict we never heard
	_clear_foes()
	if d.get("deep") is Dictionary:
		var host_deep := DeepField.new()
		if host_deep.from_data(d.deep):
			main.deep.use(host_deep)
	if not d.get("dig") is Dictionary or not _lay(d.dig) or not d.get("foes") is Array:
		Net.leave("Your friend's world could not be read.")
		return
	for paper: Variant in d.foes:
		if _is_paper(paper):
			_puppet(paper)
	if not arrived:
		var p := main.player
		p.velocity = Vector3.ZERO
		p.global_position = p.home + Vector3(1.4 * int(Net.roster.get(Net.me(), {}).get("seat", 1)), 0, 0)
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
	var ok := site.load_data(d, main.player.global_position if arrived else main.player.home)
	site.field.spare = ours
	var p := main.player
	if arrived and [0.3, 1.0, 1.6].any(func(up: float) -> bool: return site.field.solid(site.to_local(p.global_position + Vector3(0, up, 0)))):
		p.velocity = Vector3.ZERO
		p.global_position = p.home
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


static func _foe_report(data: Variant) -> bool:
	return _floats(data, FOE_REPORT) or _floats(data, FOE_REPORT - 1)


static func _is_paper(data: Variant) -> bool:
	return _list(data, [TYPE_INT, TYPE_STRING, TYPE_STRING, TYPE_PACKED_FLOAT32_ARRAY]) and _foe_report(data[3])


## Downed.lying, from another console.
static func _is_lying(all: Dictionary) -> bool:
	return all.keys().all(func(id: Variant) -> bool: return id is int and _list(all[id], [TYPE_FLOAT, TYPE_INT, TYPE_FLOAT, TYPE_FLOAT]))


## The numbers in a table of reports that can be used.
static func _reports(data: Variant, n: int) -> Array:
	return (data as Dictionary).keys().filter(func(k: Variant) -> bool: return _floats(data[k], n)) if data is Dictionary else []
