extends Suite
## Falling and being pulled up, put to the running game's rule (Downed) and to the realm's (Realm) side by side: they must
## say the same, word for word, until the game asks the realm itself. The numbers in between are the notes' (Combat, 18.2).


## Four heroes, in both.
class Both:
	extends RefCounted
	var rule := Downed.new()
	var realm := Realm.new()
	var ids: Array[String] = [""]
	var at: Array[Vector2] = [Vector2.ZERO]
	var ring := false
	var fight := 0
	var middle := Vector2.ZERO ## where they are: in Cookie's ring, or nowhere near a fight
	var said: Array[String] = [] ## where the two did not agree
	var asked := 0
	var _us := 1_800_000_000_000_000

	## `players`: how many the fight is for, 0 for no fight at all.
	func _init(players: int) -> void:
		ring = players > 0
		fight = players
		if ring:
			middle = Vector2(realm.content.bosses.cookie.x, realm.content.bosses.cookie.z)
		realm.set_now(_us)
		var code := ""
		for i in 4:
			var player: String = realm.ask("", "register")["id"]
			var hero: String = realm.ask(player, "create_character", {"name": "Hero%d" % i, "look": {}})["id"]
			if i == 0:
				code = realm.ask(player, "create_world", {"name": "The Moor"})["code"]
				realm.ask(hero, "enter")
			else:
				realm.ask(hero, "join", {"code": code})
			ids.append(hero)
			at.append(middle)
		wait(0.0)
		if ring:
			var hit := realm.ask(ids[1], "boss_hit", {"boss": "cookie"})
			if hit.has("error"):
				said.append("no fight: %s" % hit.error)
			realm.world.boss.cookie.n_locked = players

	## Time goes by, and everybody is where `at` has them.
	func wait(seconds: float) -> void:
		rule.now += seconds
		_us += roundi(seconds * 1e6)
		realm.set_now(_us)
		for i in range(1, 5):
			var m: Dictionary = realm.members[ids[i]]
			m.zone = realm.content.bosses.cookie.zone if ring else "over"
			m.x = at[i].x
			m.z = at[i].y
			m.last_seen = _us
			m.pos_at = _us

	func down(i: int) -> Dictionary:
		var r := realm.ask(ids[i], "down", {"x": at[i].x, "z": at[i].y})
		if r.has("bleed_left"):
			r.bleed_left = snappedf(r.bleed_left, 0.1)
		var mine := rule.down(i, ring, true)
		if mine.has("bleed_left"):
			mine.bleed_left = snappedf(mine.bleed_left, 0.1)
		return _same("down %d" % i, mine, r)

	func start(i: int, j: int) -> Dictionary:
		return _same("start %d %d" % [i, j], rule.start(i, j, at[i].distance_to(at[j]), fight), realm.ask(ids[i], "revive_start", {"target": ids[j]}))

	func finish(i: int, j: int) -> Dictionary:
		return _same("finish %d %d" % [i, j], rule.finish(i, j, at[i].distance_to(at[j])), realm.ask(ids[i], "revive_finish", {"target": ids[j]}))

	func cancel(i: int, j: int) -> void:
		rule.cancel(i, j)
		realm.ask(ids[i], "revive_cancel", {"target": ids[j]})

	## Who lies there, for how long yet, and who kneels by them.
	func look() -> void:
		var all := rule.lying()
		for i in range(1, 5):
			var r := realm.ask(ids[i], "down_status")
			var mine := {"state": "down", "left": snappedf(all[i][0], 0.1), "by": all[i][1]} if all.has(i) else {"state": "not"}
			var theirs := {"state": "down", "left": snappedf(r.bleed_left, 0.1), "by": ids.find(r.rescuer) if r.rescuer != null else 0} if r.get("state") == "down" else {"state": "not"}
			asked += 1
			if mine != theirs:
				said.append("%.1f s, hero %d: %s, the realm %s" % [rule.now, i, mine, theirs])

	func _same(what: String, mine: Dictionary, theirs: Dictionary) -> Dictionary:
		asked += 1
		for k: String in mine:
			if not theirs.has(k) or theirs[k] != mine[k]:
				said.append("%.1f s, %s: %s, the realm %s" % [rule.now, what, mine, theirs])
				break
		return mine


func test_the_same_words_as_the_realm() -> void:
	for players in 5:
		var b := Both.new(players)
		var dice := RandomNumberGenerator.new()
		dice.seed = 40 + players
		var answers := {}
		var pair := [1, 2] ## the last who knelt, and by whom
		for i in 6000:
			var a := dice.randi_range(1, 4)
			var c := dice.randi_range(1, 4)
			var r := {}
			if i % 600 == 599: # another fight, with its rescues whole again
				b.rule.fight_over()
				b.realm.revive_use.clear()
			match dice.randi_range(0, 9):
				0: r = b.down(a)
				1: r = b.down(pair[1])
				2: r = b.start(pair[0], pair[1])
				3:
					r = b.start(a, c)
					pair = [a, c] if r.ok else pair
				4: r = b.finish(a, c)
				5: r = b.finish(pair[0], pair[1])
				6: b.cancel(a, c)
				# whole steps, so that the edges themselves are met: 3, 4, 8, 20, 30, 45 and 60 seconds
				7, 8: b.wait([0.5, 1.0, 3.0, 4.0, 5.0, 15.0][dice.randi_range(0, 5)])
				9:
					# three metres is near enough, a step more is not. Whoever lies there stays there
					if not b.rule.is_down(a):
						b.at[a] = b.middle + Vector2([0.0, 0.0, 0.0, 2.9, 3.1][dice.randi_range(0, 4)], 0)
					b.wait(0.0)
			b.look()
			if r:
				answers[r.get("why", "yes")] = answers.get(r.get("why", "yes"), 0) + 1
			if b.said.size() > 3:
				break
		check(b.said.is_empty(), "a fight for %d: %s" % [players, "; ".join(b.said.slice(0, 3))])
		var want := ["yes", "far", "self", "downed", "not_downed", "cooldown", "busy", "too_soon", "no_attempt", "gone", "moved"]
		if players in [2, 3, 4]:
			want.append("pool")
		if players == 1:
			want = ["yes", "pool"] # nobody is pulled up in a fight for one
		for w: String in want:
			check(answers.has(w), "a fight for %d never got to '%s'" % [players, w])


## The notes' own table, so that both cannot be wrong together.
func test_the_notes_numbers() -> void:
	for ring: bool in [false, true]:
		var d := Downed.new()
		same(d.down(2, ring, true).bleed, 20.0 if ring else 30.0, "time to be saved")
		same(d.start(1, 2, 3.1, 2).get("why"), "far", "refused at 3.1 m")
		same(d.start(1, 2, 2.9, 2).get("need"), 4.0 if ring else 3.0, "how long it takes, at 2.9 m")
		d.now += 2.9
		same(d.finish(1, 2, 2.9).get("why"), "too_soon", "not before it is done")
		same(d.start(3, 2, 1.0, 2).get("why"), "busy", "one at a time")
		d.now += 1.1
		var r := d.finish(1, 2, 2.9)
		same([r.hp_frac, r.iframe], [0.25, 1.5] if ring else [0.3, 2.0], "what they stand up with")
		check(d.lying().is_empty(), "up")
		d.now += 1.0
		same(d.down(2, ring, true).bleed, 10.0 if ring else 15.0, "a second fall soon after has half the time")
		same(d.start(1, 2, 1.0, 2).get("why"), "cooldown", "not the same two again")
		check(d.start(3, 2, 1.0, 2).ok, "but another may")
		d.now += 100.0
		check(d.lying().is_empty(), "nobody lies there for ever")
		d.down(2, ring, true)
		check(d.start(1, 2, 1.0, 2).ok, "and after a while the same two may")


func test_what_the_realm_has_no_word_for() -> void:
	var d := Downed.new()
	same(d.down(1, false, false).get("why"), "solo", "alone, death is death")
	d.down(2, false, true)
	d.start(3, 2, 1.0, 3)
	d.now += 2.0
	same([d.lying()[2][1], d.lying()[2][2], d.lying()[2][3]], [3, 2.0, 3.0], "the fallen sees who kneels, and how far along")
	d.gone(3)
	same([d.lying()[2][1], d.lying()[2][0]], [0, 28.0], "the helper's console is gone: the clock goes on")
	check(d.start(1, 2, 1.0, 3).ok, "and somebody else may")
	d.rose(2)
	d.now += 5.0
	same(d.finish(1, 2, 1.0).get("why"), "gone", "they woke meanwhile")
	# the fallen's own connection was gone for a while: they come back under another number
	d.down(5, false, true, 7.5)
	same(d.lying()[5][0], 7.5, "with no more time than they had")
	d.down(6, true, true, 28.0)
	same(d.lying()[6][0], 20.0, "nor more than anybody has")
	d.over()
	check(d.lying().is_empty(), "nobody left standing: all of them wake")
	# the pool belongs to one fight
	for who in [2, 3]:
		d.down(who, true, true)
		d.start(1, who, 1.0, 2)
		d.now += 4.0
		check(d.finish(1, who, 1.0).ok, "one of two rescues")
	d.down(4, true, true)
	same(d.start(1, 4, 1.0, 2).get("why"), "pool", "and no third")
	d.fight_over()
	check(d.start(1, 4, 1.0, 2).ok, "until the next fight")
