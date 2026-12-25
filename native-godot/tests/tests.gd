extends Node
## Runs one file of checks: godot --headless --fixed-fps 60 --path . res://tests/tests.tscn -- tests/dig/test_dig.gd [test_name...]


func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	if args.is_empty():
		print("give a file: tests/<area>/test_<what>.gd")
		get_tree().quit(2)
		return
	var suite: Suite = (load("res://" + args[0]) as GDScript).new()
	add_child(suite)
	var ok := await suite.run(args.slice(1))
	get_tree().quit(0 if ok else 1)
