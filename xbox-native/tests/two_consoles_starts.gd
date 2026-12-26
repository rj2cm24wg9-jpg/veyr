extends Node
## Opens the game inside a finished package, writes on its pages in several sizes of text, and closes it again.
## Only two_consoles_starts.ps1 starts it, many times over: a crash that comes once in many starts shows in no single one.


func _ready() -> void:
	# The land is not drawn: without a graphics card one picture of it takes half a minute. The pages are laid out all the same.
	RenderingServer.viewport_set_active(get_tree().root.get_viewport_rid(), false)
	Settings.file = "user://starts.json" # never the player's own
	Settings.read()
	var game := load("res://scenes/main.tscn") as PackedScene
	var m: Node = game.instantiate()
	add_child(m)
	await _frames(20)
	for size: int in [100, 140, 90]:
		Settings.put("hud_scale", size)
		for page: String in ["pause", "options", "bag", "craft", "gear", "journal", "map", ""]:
			m.show_screen(page)
			await _frames(4)
	print("Starts: every page was open")
	get_tree().quit()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame
