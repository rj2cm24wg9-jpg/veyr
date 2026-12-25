extends SceneTree

var checks := 0
var failures := 0

func check(ok: bool, label: String):
	checks += 1
	if not ok:
		failures += 1
		push_error(label)

func press(game, action: String):
	var event := InputEventAction.new()
	event.action = action
	event.pressed = true
	game._unhandled_input(event)

func spawn(path: String):
	var game = load("res://hearthfen.tscn").instantiate()
	game.save_path = path
	root.add_child(game)
	return game

func _initialize():
	run.call_deferred()

func run():
	var path := "user://loop-%s.json" % Time.get_ticks_usec()
	var game = spawn(path)
	press(game,"mine")
	check(game.quarry.holes.size() == 1 and FileAccess.file_exists(path),"first stone committed")
	var saved := FileAccess.get_file_as_string(path)
	press(game,"mine")
	check(game.quarry.holes.size() == 1 and saved == FileAccess.get_file_as_string(path),"duplicate")
	game.player.position.x += 1
	var mesh = game.surface.mesh
	var collision = game.shape.shape
	# A directory at the temporary filename forces a real open failure.
	check(DirAccess.make_dir_absolute(path+".tmp") == OK,"inject blocked temp")
	press(game,"mine")
	check(game.notice.contains("retry"),"failure visible")
	check(game.quarry.holes.size() == 1 and game.quarry.solid(9,6),"no phantom grant")
	check(mesh == game.surface.mesh and collision == game.shape.shape,"no speculative rebuild")
	check(FileAccess.get_file_as_string(path) == saved,"last good save intact")
	DirAccess.remove_absolute(path+".tmp")
	press(game,"mine")
	check(game.quarry.holes.size() == 2 and not game.quarry.solid(9,6),"retry once")
	check(game.surface.mesh != mesh and game.shape.shape != collision,"rebuild on commit")
	press(game,"bag")
	game._physics_process(0.01)
	check(game.hud.text.contains("254 blocks left"),"inventory conservation")
	game.free()
	for i in 2:
		game = spawn(path)
		check(game.quarry.holes.size() == 2 and not game.quarry.solid(8,6) and not game.quarry.solid(9,6),"reload")
		game.free()
	var file := FileAccess.open(path,FileAccess.WRITE)
	file.store_string('{"version":99,"holes":[]}')
	file.close()
	game = spawn(path)
	press(game,"mine")
	press(game,"save")
	check(not game.writable and game.quarry.holes.is_empty(),"unknown saves protected")
	check(FileAccess.get_file_as_string(path) == '{"version":99,"holes":[]}',"never overwrite")
	game.free()
	DirAccess.remove_absolute(path)
	print(checks-failures,"/",checks," loop checks passed")
	quit(1 if failures else 0)
