extends Node
## Opens one of the game's own picture scenes (native-godot/tests/**/*shots.tscn) inside a finished package, which leaves the
## tests out: they come in as a pack beside this file. Only two_consoles_tour.ps1 starts it. Which one is in override.cfg.


func _ready() -> void:
	var here := (get_script() as Script).resource_path.get_base_dir()
	if not ProjectSettings.load_resource_pack(here.path_join("tests.zip"), false):
		printerr("ERROR: tests.zip did not open")
		get_tree().quit(1)
		return
	var show: String = ProjectSettings.get_setting("tour/show")
	print("Tour: ", show, ", ", RenderingServer.get_current_rendering_method())
	get_tree().change_scene_to_file.call_deferred(show)
