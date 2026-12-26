extends Hosted


## A friend's guard cracks and breaks before our eyes, from the report they send anyway.
func test_it_cracks_and_breaks_before_our_eyes() -> void:
	var m := await together()
	var p := m.player
	p.set_physics_process(false)
	for id: String in ["wpn_iron_sword", "arm_oak_shield"]:
		p.bag.add(id, 1)
		p.bag.equip(p.bag.stacks.find_custom(func(s: Dictionary) -> bool: return s.def == id))
	var ahead := p.global_position + p.forward() * 2.0
	var f: Friend = m.coop.friends[BEA]
	f.wear(Friend.dress_of({}, p.bag))
	var tell := func() -> void:
		f.hear(Friend.report(p))
		await frames(3)
	await frames(2)
	await tell.call()
	check(Friend.report(p).size() == Friend.REPORT and not f.marks._mark.visible, "nothing at rest")
	p.blocking = true
	p.block_time = 1.0
	p.stamina = p.progress.max_stamina() * 0.3
	await frames(2)
	await tell.call()
	check(f.flags & Friend.BLOCKING and f.marks._mark.visible, "a tired guard cracks")
	check(absf(f.marks.strain - p.marks.strain) <= 1.0 / Friend.STEPS, "as far as on their own console")
	var some := f.marks._mark.mesh.get_faces().size()
	p.stamina = p.progress.max_stamina() * 0.05
	await frames(2)
	await tell.call()
	check(f.marks._mark.mesh.get_faces().size() > some, "further and further")
	check(p.take_hit(10, ahead) == "block", "the last breath")
	await tell.call()
	check(f.marks.broken() and f.figure.act == &"guard_break", "it breaks, and they reel")
	var acts := f.figure.acts
	await tell.call()
	check(f.figure.acts == acts, "once, however often it is told")
	p.blocking = false
	p.stamina = p.progress.max_stamina()
	await frames(70)
	await tell.call()
	check(not f.marks._mark.visible and f.flags == 0, "nothing of it stays")
	for bad: float in [-1.0, -99999.0, 99999.0]:
		var r := Friend.report(p)
		r[6] = bad
		f.hear(r)
		check(f.marks.strain >= 0.0 and f.marks.strain <= 1.0, "nonsense (%s) stays in bounds" % bad)
	await tell.call()
	p.blocking = true
	p.stamina = p.progress.max_stamina() * 0.05
	await frames(2)
	await tell.call()
	p.hp = 0.0
	await tell.call()
	check(not f.marks._mark.visible, "no cracks over somebody who is down")
	check(f.marks._ages.is_empty(), "nor a trail")
	await alone_again(m)
