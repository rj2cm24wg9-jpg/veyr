class_name Fighter
extends Suite
## A hero who plays a boss with the controller alone: walks up and strikes while it is open, guards what a guard answers,
## and dodges or walks out of what it does not.

var phases_seen: Array[int] = []
var tells := 0


## Puts the hero in the ring with the weapon of that stage, against a boss.
func meet(m: Main, id: String, weapon := "", lvl := 1) -> Boss:
	var p := m.hero
	Game.realm.progress.xp = int(GameData.level_xp[lvl - 1])
	if weapon:
		await give(weapon)
		p.equip_def(weapon)
	Game.refresh("all")
	p.hp = p.max_hp()
	p.stamina = p.max_stamina()
	p.global_position = m.world.ring + Vector3(0, 0.1, -7)
	p.face(Vector3.BACK)
	var b: Boss = m.systems.boss_keeper.boss
	if b == null or b.boss_id != id:
		b = m.systems.boss_keeper.start(id, m.world.ring)
	await frames(3)
	return b


## Plays until somebody falls. True if it was the boss.
func duel(b: Boss, seconds := 240.0) -> bool:
	var p := Game.hero
	phases_seen = [1]
	tells = 0
	var was := ""
	var hold := 0
	for i in int(seconds * 60):
		if not is_instance_valid(b) or not b.alive() or p.hp <= 0.0:
			break
		if not phases_seen.has(b.phase):
			phases_seen.append(b.phase)
		if b.moment == "tell" and was != "tell":
			tells += 1
		was = b.moment
		if p.hp < p.max_hp() * 0.45 and i % 90 == 0:
			_bind_a_wound()
		var away := _escape(b, p)
		var guard := false
		var hit := false
		var go := Vector3.ZERO
		var foe := _nearest(b, p)
		var to := foe.global_position - p.global_position
		to.y = 0.0
		if away != Vector3.ZERO:
			go = away
			hold -= 1
			if hold <= 0 and p.stamina > 15.0 and _close(b, p):
				hold = 40
				press(JOY_BUTTON_B, true)
			elif hold == 37:
				press(JOY_BUTTON_B, false)
		else:
			hold = 0
			press(JOY_BUTTON_B, false)
			guard = _guard_now(b, p)
			var in_reach := to.length() < 1.7 + foe.radius
			hit = in_reach and not guard and (p.stamina > 30.0 or b.moment == "open")
			if not in_reach and not guard:
				go = to.normalized()
		p.face(to.normalized() if to.length() > 0.1 else Vector3.BACK)
		if go != Vector3.ZERO:
			var ahead := p.forward()
			axis(JOY_AXIS_LEFT_Y, -go.dot(ahead))
			axis(JOY_AXIS_LEFT_X, go.dot(Vector3(-ahead.z, 0, ahead.x)))
		else:
			axis(JOY_AXIS_LEFT_Y, 0.0)
			axis(JOY_AXIS_LEFT_X, 0.0)
		axis(JOY_AXIS_TRIGGER_LEFT, 1.0 if guard else 0.0)
		axis(JOY_AXIS_TRIGGER_RIGHT, 1.0 if hit else 0.0)
		await get_tree().physics_frame
	for a: JoyAxis in [JOY_AXIS_LEFT_X, JOY_AXIS_LEFT_Y, JOY_AXIS_TRIGGER_LEFT, JOY_AXIS_TRIGGER_RIGHT]:
		axis(a, 0.0)
	press(JOY_BUTTON_B, false)
	await frames(2)
	return not is_instance_valid(b) or not b.alive()


## LB and B: a bandage.
func _bind_a_wound() -> void:
	press(JOY_BUTTON_LEFT_SHOULDER, true)
	press(JOY_BUTTON_B, true)
	press(JOY_BUTTON_B, false)
	press(JOY_BUTTON_LEFT_SHOULDER, false)


## Stands there and takes it. True if the hero fell.
func stand_still(b: Boss, seconds := 120.0) -> bool:
	for i in int(seconds * 60):
		if Game.hero.hp <= 0.0:
			return true
		await get_tree().physics_frame
	return false


func _nearest(b: Boss, p: Hero) -> Foe:
	for a in b.adds:
		if a.up and a.global_position.distance_to(p.global_position) < 3.0:
			return a
	return b.call("in_the_way") if b is KeeperOfTolls and b.call("in_the_way") else b


func _guard_now(b: Boss, p: Hero) -> bool:
	for a in b.adds:
		if a.up and a.state == Foe.TELL and a.global_position.distance_to(p.global_position) < 4.0:
			return true
	if b.moment in ["tell", "blow"] and b.table[b.move_id].how == Boss.How.WHIRL:
		return false
	# every other single blow it lifts the guard late enough to parry
	if b.moment == "tell" and tells % 2 == 1 and b.table[b.move_id].how == Boss.How.STRIKE:
		return b.t < 0.12
	return b.state == Foe.TELL and b.moment in ["tell", "blow"] and str(b.table[b.move_id].get("guard", "parry")) != "none" and b.t < 0.7 or b.state == Foe.STRIKE


## The way out of whatever no guard answers.
func _escape(b: Boss, p: Hero) -> Vector3:
	if b is KeeperOfTolls:
		var way: Vector3 = b.safe_way(p.global_position)
		if way != Vector3.ZERO:
			return way
	for d in b.falling:
		var off: Vector3 = p.global_position - d.at
		off.y = 0.0
		if off.length() < float(d.r) + 0.4:
			return _inward(b, p, off)
	if b.moment in ["tell", "blow"] and b.table[b.move_id].how == Boss.How.WHIRL:
		var off := p.global_position - b.global_position
		off.y = 0.0
		return _inward(b, p, off) if off.length() < float(b.table[b.move_id].r) + 0.4 else Vector3.ZERO
	if b.moment in ["tell", "blow"]:
		var mv: Dictionary = b.table[b.move_id]
		if mv.how == Boss.How.LEAP:
			var off: Vector3 = p.global_position - b.spot
			off.y = 0.0
			if off.length() < float(mv.r) + 0.4:
				return _inward(b, p, off)
		elif mv.how == Boss.How.WAVE and b.moment == "blow":
			return (b.global_position - p.global_position).normalized()
	return Vector3.ZERO


func _inward(b: Boss, p: Hero, off: Vector3) -> Vector3:
	var out := off.normalized() if off.length() > 0.1 else Vector3.RIGHT
	var home := b.centre - p.global_position
	home.y = 0.0
	return (out + home.normalized() * 0.9).normalized() if home.length() > 8.0 else out


func _close(b: Boss, p: Hero) -> bool:
	for d in b.falling:
		if float(d.t) < 0.5:
			return true
	if b.moment == "blow" and b.table[b.move_id].how == Boss.How.WAVE:
		return absf(b._wave - Boss.span(p.global_position - b.global_position)) < 1.6
	return b.moment == "tell" and b.t < 0.5


## One boss from both ends: a careful hero of that stage wins and sees every phase, and one who stands still loses.
func both_ways(id: String, weapon: String, lvl: int, armour: Array[String] = [], story := true) -> void:
	var m := await start()
	if story:
		for before: String in GameData.boss_order:
			if before == id:
				break
			Game.realm.progress.flags.append(GameData.bosses[before].flag)
	for a in armour:
		await give(a)
		m.hero.equip_def(a)
	await give("cons_bandage", 8)
	var b := await meet(m, id, weapon, lvl)
	check(await stand_still(b), "%s: standing still is the end" % id)
	await frames(60 * 6)
	same([b.moment, b.hp, b.phase], ["asleep", b.max_hp, 1], "%s starts over" % id)
	b = await meet(m, id, weapon, lvl)
	var began := b.clock
	check(await duel(b), "%s falls (hero %d, boss %d of %d, phase %d, %d s)" % [id, m.hero.hp, b.hp, b.max_hp, b.phase, b.clock - began])
	print("  %s: %d s, hero left with %d of %d" % [id, b.clock - began, m.hero.hp, m.hero.max_hp()])
	var all: Array[int] = []
	for i in b.steps.size() + 1:
		all.append(i + 1)
	same(phases_seen, all, "%s: every phase is reached" % id)
	await frames(5)
	if story:
		check(Game.has_flag(GameData.bosses[id].flag), "%s: the realm knows" % id)
	await all_clear(b)
	await stop(m)


## Nothing of the fight is left: no marks out, no blocks, no company, nobody to fight.
func all_clear(b: Boss) -> void:
	await frames(70)
	same(Pool.counts(FloorMark.POOL).y, 0, "no mark is left on the floor")
	same(Pool.counts(Boss.BLOCKS).y, 0, "no block is left")
	same(Game.foes.filter(func(f: Node3D) -> bool: return f is Boss or f is BossAdd).size(), 0, "nobody is left to fight")
	same(b.standing(), 0, "its company has gone")
