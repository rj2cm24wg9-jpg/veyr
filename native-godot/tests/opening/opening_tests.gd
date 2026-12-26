extends Node
## The curtain before the world: it comes first, waits for the land, always lifts, and leaves nothing behind.

var _checks := 0
var _failed := 0


func ok(good: bool, what: String, got: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL ", what, "  ", got)


func frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _ready() -> void:
	Main.saving = false
	Settings.file = "user://test_opening_%d.json" % OS.get_process_id()
	Settings.reset("Interface")
	Settings.read()
	await _waits_and_lifts()
	await _a_quick_land()
	await _never_stays()
	await _taken_away_early()
	await _large_text()
	await _in_the_game()
	DirAccess.remove_absolute(Settings.file)
	print("RESULT %s %d checks, %d failed" % ["FAIL" if _failed else "PASS", _checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _raise(land: Dictionary) -> Curtain:
	var eye := Camera3D.new()
	add_child(eye)
	var c := Curtain.before("Hearthfen", eye, func() -> bool: return land.stands)
	c.tree_exited.connect(eye.queue_free)
	add_child(c)
	return c


func _waits_and_lifts() -> void:
	var land := {"stands": false}
	var whole := Perf.scale_now
	var c := _raise(land)
	ok(get_viewport().disable_3d, "the curtain is drawn before the world is")
	ok(c.layer > 5 and c.layer < Perf.layer, "over the HUD and under the frame rate", c.layer)
	await frames(1)
	ok(c._face.size.is_equal_approx(get_viewport().get_visible_rect().size), "it covers the whole picture", c._face.size)
	await frames(Curtain.ALONE + 1)
	ok(not get_viewport().disable_3d, "then the world is drawn behind it")
	ok(Perf.scale_now < 0.999, "first as small as for a busy graphics card, which takes programs of its own", Perf.scale_now)
	ok(Fx._sparks.multimesh.visible_instance_count > 0 and Fx._rings.any(func(m: Node3D) -> bool: return m.visible) and Fx._numbers.any(func(l: Node3D) -> bool: return l.visible), "with everything a first blow shows")
	ok(c._props.get_child_count() == 3, "and the ember's fire and light, and a friend")
	await frames(int(Curtain.SHORTEST * 60) + 10)
	ok(not c._lifting and c._face.modulate.a == 1.0, "it waits for the land")
	await _dressed(c)
	var f := c._friend
	ok(f.is_visible_in_tree() and f.find_children("*", "MeshInstance3D", false, false).any(func(m: Node) -> bool: return m is FriendRing and m.visible), "somebody is drawn as a friend is, with the ring")
	ok(f.person._worn.mesh.get_surface_count() == 2 and f.person._worn.get_surface_override_material(1).shader == Person.SUIT_SHADER, "and in armour, which no first friend or first armour has to wait for any more")
	ok(c.find_children("*", "CollisionObject3D", true, false).is_empty() and not c.find_children("*", "Node3D", true, false).any(func(n: Node) -> bool: return n is Friend), "but stands in nobody's way, and is not heard")
	land.stands = true
	await frames(3)
	ok(is_equal_approx(Perf.scale_now, whole) and not c._lifting, "then at its own size, before it lifts", Perf.scale_now)
	await frames(Curtain.CALM - 1)
	ok(c._lifting, "it lifts when the land stands")
	await frames(int(Curtain.LIFT * 60) + 4)
	ok(not is_instance_valid(c), "and is gone")
	await frames(60)
	ok(Fx._sparks.multimesh.visible_instance_count == 0 and not Fx._rings.any(func(m: Node3D) -> bool: return m.visible) and not Fx._numbers.any(func(l: Node3D) -> bool: return l.visible), "nothing it showed is left")
	ok(FriendRing._kept != null and Person._suit_materials.has("l"), "but what the graphics card made for a friend is kept for the first one to come")


## Worker threads keep the clock's time, and a test runs faster than that unless it is held back.
func _dressed(c: Curtain) -> void:
	while c._friend and not c._friend.ready_to_show():
		OS.delay_msec(16)
		await frames(1)


## A fast machine has the land at once: what was rehearsed must be over before the curtain lets anything through.
func _a_quick_land() -> void:
	var c := _raise({"stands": true})
	while not c._lifting:
		await frames(1)
	ok(not Fx._rings.any(func(m: Node3D) -> bool: return m.visible) and not Fx._numbers.any(func(l: Node3D) -> bool: return l.visible) and Fx._busy == 0, "no rehearsed spark or number shows as it lifts")
	await frames(60)


func _never_stays() -> void:
	var c := _raise({"stands": false})
	# at 60 pictures a second
	await frames(int((Curtain.LONGEST + Curtain.LIFT) * 60) + 10)
	ok(not is_instance_valid(c), "it lifts even if the land never stands")
	ok(Perf.scale_now > 0.999, "and the picture has its own size then too", Perf.scale_now)


func _taken_away_early() -> void:
	var c := _raise({"stands": false})
	await frames(Curtain.ALONE + 2)
	var small := Perf.scale_now
	c.free()
	ok(not get_viewport().disable_3d, "taken away early, the world is drawn again")
	ok(small < 0.999 and Perf.scale_now > 0.999, "at its own size", Perf.scale_now)
	await frames(1)


func _large_text() -> void:
	Settings.put("hud_scale", 140)
	get_window().size = Vector2i(1920, 1080)
	var c := _raise({"stands": false})
	await frames(3)
	var view := get_viewport().get_visible_rect()
	var edge := view.size * 0.1
	for l: Label in c._face.find_children("*", "Label", true, false):
		ok(l.get_theme_font_size("font_size") >= HudLayout.TEXT and l.get_minimum_size().x < view.size.x - edge.x * 2.0, "its words fit a television at the largest size", l.text)
	c.free()
	Settings.put("hud_scale", 100)


## The real land tells the curtain when it stands, and nobody is touched by the rehearsal.
func _in_the_game() -> void:
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	ok(m.find_child("Curtain", true, false) == null, "no curtain where nobody watches")
	var health: float = m.player.hp
	var c := Curtain.before("Hearthfen", m.player.camera, func() -> bool: return m.world.wilds.is_settled)
	m.add_child(c)
	var stood := false
	for i in 20000:
		await get_tree().process_frame
		if not is_instance_valid(c):
			break
		if not m.world.wilds.is_settled:
			c._waited = 0.0 # the test's clock runs far ahead of the threads that make the land
		if c._lifting and not stood:
			stood = m.world.wilds.is_settled
	ok(stood, "it lifts on a land that stands")
	ok(m.player.hp == health and m.player.progress.xp == 0, "the hero is as before")
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		ok(f.hp == f.max_hp, "and so is every foe", f.kind)
	for f in Foes.all:
		ok(f.alive and f.hp == f.max_hp, "and so is every foe", f.key)
	m.queue_free()
	await frames(2)
