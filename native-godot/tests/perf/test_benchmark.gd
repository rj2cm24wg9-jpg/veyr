extends Suite
## The run that measures the console: it goes through every part by itself, leaves the player's journey alone and says how it went.

const Benchmark := preload("res://scripts/gfx/benchmark.gd")


func test_it_measures_every_part() -> void:
	Benchmark.pace = 0.12
	SaveGame.write(1, {"mine": 1})
	Main.saving = true
	var b: Node = (load("res://scenes/benchmark.tscn") as PackedScene).instantiate()
	add_child(b)
	for i in 60 * 40:
		await get_tree().physics_frame
		if b.done:
			break
	check(b.done, "it comes to an end")
	same(b.results.map(func(r: Dictionary) -> String: return r.part), Benchmark.PARTS.map(func(p: Array) -> String: return p[0]), "with every part measured")
	check(b.results.all(func(r: Dictionary) -> bool: return r.frames > 30), "over enough frames")
	check(b.main.world.site.field.edits.size() > 20, "the digging part digs")
	check(b.main.hero.hp > 0.0, "and nobody dies of it")
	same(SaveGame.read(1).get("mine"), 1.0, "the journey in the slot is untouched")
	var text := FileAccess.get_file_as_string(Benchmark.FILE)
	for p: Array in Benchmark.PARTS:
		check(text.contains(Benchmark.NAMES[p[0]]), "the file tells of: " + Benchmark.NAMES[p[0]])
	get_tree().paused = false
	b.queue_free()
	await frames(3)
	check(Main.saving, "and saving is as it was")
	Main.saving = false
