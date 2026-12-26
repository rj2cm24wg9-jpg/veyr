extends "res://tests/caves/join_tests.gd"
## Laying stone in the running game, with the controller's own buttons: in a hole, not on the grass, never on a body, a hoard or the
## village, and all of it in the save.


func _ready() -> void:
	Main.saving = false
	SaveGame.folder = "user://test_lay_%d" % OS.get_process_id()
	await get_tree().process_frame
	Settings.file = SaveGame.folder.path_join("settings.json")
	DirAccess.make_dir_recursive_absolute(SaveGame.folder)
	Settings.put("preset", "performance")
	RenderingServer.render_loop_enabled = false
	begin()
	_set_seed(1)
	Foes.held = true
	await hole()
	await cave()
	village()
	await heaps()
	Foes.held = false
	for f in DirAccess.get_files_at(SaveGame.folder):
		DirAccess.remove_absolute(SaveGame.folder.path_join(f))
	DirAccess.remove_absolute(SaveGame.folder)
	print("lay: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")
	get_tree().quit(0 if _failed == 0 else 1)


func stones(n: int) -> void:
	hero.bag.take("mat_stone", hero.bag.count_of("mat_stone"))
	hero.bag.add("mat_stone", n, true)


## Looks along a way, and the camera has come round to it.
func look_there(way: Vector3) -> void:
	look_along(way)
	for i in 12:
		await step()


## Looks about in front until there is room for a stone, as a player does.
func look_for_room() -> void:
	for tilt: float in [-1.2, -1.0, -0.8, -0.65, -0.5, -1.5, -2.0, -3.0]:
		await look_there(Vector3(0, tilt, -1))
		var hit: Dictionary = hero.rock_ahead()
		if hit and land.of_land().room_for(hit.position + hit.normal * 0.35).size() > 9:
			return


func left() -> int:
	return hero.bag.count_of("mat_stone")


## One press, and the hands free again.
func press(frames := 1) -> void:
	told = ""
	Pad.send("earth", true)
	for i in frames:
		await step()
	Pad.send("earth", false)
	for i in 90:
		if hero.swing_left() <= 0.0:
			break
		await step()


func hole() -> void:
	var f := land.of_land()
	hold("wpn_stone_pick")
	await stand(on_grass(-152.3, 20.4))
	hero.set_first_person(true)
	await look_there(Vector3(0, -1.0, -1))
	stones(3)
	var whole := f.sum
	await press()
	ok("nothing is laid on top of the grass", f.sum == whole and left() == 3 and told == LandField.ON_TOP, [told, left()])
	await look_there(Vector3(0, -1.2, -1))
	await swing(2)
	await step()
	await look_for_room()
	var dug := f.sum
	ok("a hole is dug", dug != whole, told)
	stones(0)
	await press()
	ok("no stone, nothing to lay", f.sum == dug and told == "No stone to lay.", told)
	stones(3)
	await press()
	ok("one press lays one stone in the hole", f.sum != dug and left() == 2, [told, left()])
	var rubble := 0
	for c: Vector3i in f.edits:
		for i: int in f.edits[c]:
			rubble += int(f.edits[c][i] == 255 | DeepRock.RUBBLE << 8)
	ok("which is one stone's worth of rubble at most", rubble > 0 and rubble <= DeepField.PER_STONE, rubble)
	stones(40)
	await press(600)
	ok("held down it goes on until there is no more room there", told in ["No room for a stone there.", LandField.ON_TOP], [left(), told])
	ok("the hero is not walled in", not f.solid_at(land.to_local(hero.global_position + Vector3.UP * 0.9)))
	var high := -INF
	for c: Vector3i in f.edits:
		for i: int in f.edits[c]:
			if f.edits[c][i] & 255 >= DeepRock.SURFACE:
				high = maxf(high, -f.rock().depth_at(c * DeepRock.SPAN + Vector3i(i & 15, i >> 8, (i >> 4) & 15)))
	ok("and it is level with the grass, no heap", high <= LandField.LEVEL + 0.01, high)
	var full := f.sum
	await swing(2)
	ok("the pick takes it out again", f.sum != full, told)
	ok("and gets stone for it, or a part of one", left() > 0 or int(land.field.spare.get(DeepRock.STONE, 0)) > 0, [left(), land.field.spare])
	var kept := f.sum
	main.restore(main.snapshot())
	ok("the save keeps what was laid", land.of_land().sum == kept)


func cave() -> void:
	var f := land.of_land()
	var l: CaveNet.Live = f.rock().net.live.filter(func(o: CaveNet.Live) -> bool: return o.id == "cave_mosshollow")[0]
	f.break_wall(l.id)
	for find in l.finds:
		var on := f.room_for(find.at + Vector3(0, 0.3, 0))
		var near := 0
		for i in range(0, on.size(), 3):
			var from: Vector3 = Vector3(on[i], on[i + 1], on[i + 2]) * DeepRock.CELL - find.at
			near += int(from.y > -LandField.FIND_DEEP and from.y < 1.0 and Vector2(from.x, from.z).length() < LandField.FIND_WIDE)
		ok("nothing is laid over a " + str(find.kind), near == 0, near)
	var r: Dictionary = {}
	for room in l.rooms:
		if l.finds.all(func(x: Variant) -> bool: return x.at.distance_to(room.at) > 5.0):
			r = {"at": room.at}
			break
	ok("a room to stand in", not r.is_empty())
	await stand(r.at + Vector3(0, 0.3, 0), 2000)
	hero.set_first_person(true)
	await look_there(Vector3(0, -0.8, -1))
	await look_for_room()
	stones(5)
	var before := f.sum
	await press()
	ok("a stone is laid on a cave's floor", f.sum != before and left() == 4, [told, left()])
	await press(150)
	ok("held down, one stone follows the other", left() <= 2, [told, left()])
	for i in 60:
		await step()
	var hit: Dictionary = hero.rock_ahead()
	ok("and is there to be seen and stood on", not hit.is_empty() and f.solid_at(land.to_local(hit.position - hit.normal * 0.2)))


func village() -> void:
	ok("none in the village's ground", land.of_land().room_for(Vector3(4, -1.0, 4)).is_empty())


## What is dug with a full pack lies there, and is picked up with X once there is room.
func heaps() -> void:
	var all: Node3D = main.systems["dug_heaps"]
	hold("wpn_stone_pick")
	all.clear() # still in the cave, on rock
	hero.set_first_person(true)
	stones(0)
	hero.bag.add("mat_flint", hero.bag.room_for("mat_stone")) # a swing here empties the pack of stone
	ok("the pack is full", hero.bag.room_for("mat_stone") == 0, hero.bag.load_used())
	for i in 16:
		if not all.heaps.is_empty():
			break
		await look_there(Vector3(sin(i * 0.8), -0.8, -cos(i * 0.8)))
		await swing(2)
	ok("what finds no room falls to the ground", all.heaps.size() == 1 and left() == 0, [all.heaps.size(), left(), told])
	if all.heaps.is_empty():
		return
	ok("and the hero is told", told.contains("dropped on the ground"), told)
	var h: Node3D = all.heaps[0]
	var n: int = h.count
	hero.set_first_person(false)
	for i in 30:
		await step()
	ok("it lies on the ground", absf(h.global_position.y - hero.global_position.y) < 1.5, [h.global_position, hero.global_position])
	var there: Dictionary = main._near()
	ok("X would pick it up", str(there.get("label", "")).begins_with("Pick up %d × " % n), there.get("label", ""))
	there.act.call()
	ok("not into a full pack", all.heaps.size() == 1 and told == "Make room before picking this up.", told)
	hero.bag.take("mat_flint", 10)
	for i in 90:
		if hero.swing_left() <= 0.0:
			break
		await step()
	Pad.send("interact", true)
	await step()
	Pad.send("interact", false)
	await step()
	ok("the button takes it once there is room", all.heaps.is_empty() and told.begins_with("Picked up %d × " % n), [told, all.heaps.size()])
	all.drop("mat_copper", 3, hero.global_position)
	all.drop("mat_copper", 2, hero.global_position)
	ok("more of the same goes on the same heap", all.heaps.size() == 1 and all.heaps[0].count == 5)
	all.heaps[0].left = 0.05
	for i in 30:
		await step()
	ok("and after its five minutes it is gone", all.heaps.is_empty())
