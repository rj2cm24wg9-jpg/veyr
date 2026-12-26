extends Hosted
## What the screen shows of friends, on every size of text: whole, inside the safe area, large enough, over nothing else.

func parts(m: Main) -> Array[Control]:
	var v := m.coop.rescue._view
	var out: Array[Control] = [v._card, v._help]
	out.append_array(v._marks.values())
	return out.filter(func(c: Control) -> bool: return c.is_visible_in_tree())


func fits(m: Main, what: String) -> void:
	var safe := get_viewport().get_visible_rect()
	var edge: Vector2 = HudLayout.measure(safe.size, Settings.part("safe_area")).edge
	safe = safe.grow_individual(-edge.x, -edge.y, -edge.x, -edge.y).grow(1.0)
	var shown := parts(m)
	check(not shown.is_empty(), what + ": nothing is shown")
	for c in shown:
		var at := c.get_global_rect()
		check(safe.encloses(at), "%s: %s leaves the safe area %s" % [what, at, safe])
		var others := [["the left", m.hud._left], ["the boss", m.hud._boss], ["the hotbar", m.hud._slots], ["what is said", m.hud._line_plate], ["the door", m.hud._door]]
		for line: Control in m.hud._chat.get_children():
			others.append(["what a friend wrote", line])
		for other: Control in shown:
			if other != c:
				others.append(["another", other])
		for other: Array in others:
			var there: Rect2 = other[1].get_global_rect().grow(4.0) # with the frame round it
			check(not other[1].is_visible_in_tree() or not at.intersects(there), "%s: %s lies over %s %s" % [what, at, other[0], there])
		for l: Label in c.find_children("*", "Label", true, false):
			check(l.get_theme_font_size("font_size") >= HudLayout.TEXT, "%s: '%s' is too small" % [what, l.text])
			check(not l.is_visible_in_tree() or c is PanelContainer and at.encloses(l.get_global_rect()), "%s: '%s' leaves its card" % [what, l.text])


func test_nothing_covers_anything() -> void:
	var m := await together()
	var p := m.player
	var r := m.coop.rescue
	var here := HERE
	var window := get_window().size
	joins(8, "Cole")
	Net.asking = {9: {"name": "Dora the Longwinded"}}
	get_window().size = Vector2i(1280, 720) # a television's shape; without a screen it is square
	for size: Array in [[80, 5], [100, 5], [120, 5], [140, 5], [100, 10], [140, 10]]:
		Settings.put("hud_scale", size[0])
		Settings.put("safe_area", size[1])
		var what := "text at %d%%, edges of %d%%" % size
		p.global_position = here
		p.hp = 100.0
		m.boss.set_physics_process(false)
		m.boss.state = SliceFoe.RECOVER # so its bar is up
		m.hud.say("Cole joined the world.", 60.0)
		m.hud.told("Bea", "Help! I am down by the well, and there are two of them")
		m.hud._knock()
		tell(m, here + Vector3(0, 0, -6))
		await frames(4)
		p.take_hit(100000, here)
		await frames(6)
		check(m.hud._boss.is_visible_in_tree() and m.hud._door.is_visible_in_tree() and m.hud._chat.get_child_count() > 0, what + ": something to stand clear of is missing")
		check(r.down and r.look().contains("Bea is 6 m away."), what + ": the card: " + r.look())
		check(not r._view._marks[BEA].visible or r._view._marks[BEA]._line.text == "Bea · 6 m", what + ": her mark says the same")
		fits(m, what + ", down")
		tell(m, here + Vector3(0, 0, -1), 100.0, Friend.HANDS, 2.0)
		r.asked(BEA, "start", 1, 0.0)
		await frames(6)
		check(r.look().contains("Bea is pulling you up."), what + ": the card with somebody there: " + r.look())
		check(not r._view._marks[BEA].visible, what + ": no mark lies over whoever kneels by us")
		fits(m, what + ", pulled up")
		r.asked(BEA, "cancel", 1, 0.0)
		r.wake()
		p.hp = 100.0
		r.rule = Downed.new()
		# the other way round
		tell(m, here + Vector3(0, 0, -1.5), 0.0)
		r.asked(BEA, "down", 0, 0.0)
		p.controls = true
		await frames(4)
		Pad.send("interact", true)
		await frames(6)
		check(r.look() == "Pulling Bea up. Hold still.", what + ": the helper's bar: " + r.look())
		fits(m, what + ", helping")
		Pad.send("interact", false)
		p.face(Vector3.FORWARD)
		for from: Vector3 in [Vector3(12, 0, 3), Vector3(-12, 0, 3), Vector3(0.5, 0, 30), Vector3(-30, 0, 30)]:
			tell(m, here + from, 0.0)
			tell(m, here + from * 0.9, 100.0, 0, 0.0, 8)
			await frames(4)
			fits(m, "%s, out of sight %s" % [what, from])
			var marks := r._view._marks
			check(marks[BEA].visible, "%s, out of sight %s: whoever needs help is not shown" % [what, from])
			check(marks[8].visible, "%s, out of sight %s: there is no room for the other" % [what, from])
		r.rule = Downed.new()
		r.lying = {}
	get_window().size = window
	await alone_again(m)


## The web's bearing(), from the hero's view to the way they are: 0 ahead, a quarter turn to the right is positive.
func test_which_way() -> void:
	for a: Array in [[Vector3(0, 0, -5), 0.0], [Vector3(5, 0, 0), PI / 2], [Vector3(-5, 0, 0), -PI / 2], [Vector3(3, 9, -3), PI / 4]]:
		near(FriendHud.bearing(a[0], Vector3.FORWARD), a[1], 0.001, "a friend at %s" % a[0])
	near(absf(FriendHud.bearing(Vector3(0, 0, 5), Vector3.FORWARD)), PI, 0.001, "behind")


func test_only_who_cannot_be_seen_has_a_mark() -> void:
	var m := await together()
	var here := Vector3(-1.5, 0.1, 20)
	m.player.global_position = here
	m.player.face(Vector3.FORWARD)
	for a: Array in [[Vector3(0, 0, -10), 0, "in view"], [Vector3(0, 0, 14), 1, "behind"], [Vector3(20, 0, 3), 1, "beside"], [Vector3(0, 0, 3.5), 0, "behind, but only a step"]]:
		tell(m, here + a[0])
		await frames(30) # and the camera comes to rest
		same(parts(m).size(), a[1], "a friend " + a[2])
	await alone_again(m)


## As far as their ring is seen: the web game's RING_FADE and RING_FAR (remote.ts, label). A name is only for near by.
func test_what_a_friend_is_at_is_read_from_afar() -> void:
	var m := await together()
	var f: Friend = m.coop.friends[BEA]
	m.player.global_position = HERE
	m.player.face(Vector3.FORWARD)
	for a: Array in [[-4.0, 1.0, 1.0], [-16.0, 1.0, 0.0], [-40.0, 0.0, 0.0]]:
		tell(m, HERE + Vector3(0, 0, a[0]))
		f.fights()
		await frames(60)
		same(f._tag.text, "Fighting", "they fight, %d m away" % -a[0])
		near(f._tag.modulate.a, a[1], 0.1, "how plain that is")
		near(f._name.modulate.a, a[2], 0.1, "and their name")
	await alone_again(m)


## How high the right hand of a body is, over the ground it stands on. A pose is only whole when the skeleton has been told so.
func hand_height(f: HeroFigure) -> float:
	var s := f.person.skeleton
	var out := [INF]
	var look := func() -> void: out[0] = s.get_bone_global_pose(s.find_bone("RightHand")).origin.y
	s.skeleton_updated.connect(look)
	await frames(2)
	s.skeleton_updated.disconnect(look)
	return out[0]


## The moves of picking up and tending are made for empty hands, so what is held goes out of the way and comes back.
func test_whoever_helps_is_seen_to_kneel() -> void:
	var m := await together()
	var p := m.player
	p.bag.add("wpn_stone_knife")
	p.bag.equip(p.bag.stacks.size() - 1)
	var bea: Friend = m.coop.friends[BEA]
	bea.wear(Friend.dress_of({"body": "f"}, p.bag))
	var at := p.global_position + Vector3(0, 0, -3)
	tell(m, at)
	await frames(40)
	var armed: StringName = p.figure.person.held
	check(armed == &"one_shield" and bea.figure.person.held == armed, "both have a knife and a shield: %s, %s" % [armed, bea.figure.person.held])
	check(await hand_height(p.figure) > 0.8 and await hand_height(bea.figure) > 0.8, "both stand")
	tell(m, at, 100.0, Friend.HANDS, 3.3)
	p.busy(3.3)
	await frames(60)
	check(await hand_height(bea.figure) < 0.5, "a friend at it kneels: %.2f" % await hand_height(bea.figure))
	check(await hand_height(p.figure) < 0.5, "so do we: %.2f" % await hand_height(p.figure))
	p.bag.add("mat_flint", 1)
	await frames(10)
	check(await hand_height(p.figure) < 0.5, "something put into the bag meanwhile does not stand us up")
	tell(m, at)
	p.busy(0.0)
	await frames(30)
	check(await hand_height(p.figure) > 0.8 and await hand_height(bea.figure) > 0.8, "both stand again")
	check(p.figure.person.held == armed and bea.figure.person.held == armed, "with what they had in their hands")
	check(p.reach_down(), "flint is picked up")
	await frames(12)
	check(await hand_height(p.figure) < 0.6, "with a hand that goes down for it: %.2f" % await hand_height(p.figure))
	await frames(60)
	check(p.figure.person.held == armed and not p.hands, "and the knife is back")
	p.busy(3.3)
	tell(m, at, 100.0, Friend.HANDS, 3.3)
	await frames(30)
	p.take_hit(100000, at)
	tell(m, at, 0.0)
	await frames(90)
	check(await hand_height(p.figure) < 0.5 and await hand_height(bea.figure) < 0.5, "whoever is felled at it lies there: %.2f, %.2f" % [await hand_height(p.figure), await hand_height(bea.figure)])
	check(p.figure.person.held == armed, "their knife beside them")
	await alone_again(m)
