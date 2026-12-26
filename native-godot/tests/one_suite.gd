extends Node
## Runs one file of checks (see suite.gd): the first argument is the file, the rest are the only tests wanted of it.


func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	if args.is_empty():
		print("give a file: tests/<area>/test_<what>.gd")
		get_tree().quit(2)
		return
	var suite: Suite = (load("res://" + args[0]) as GDScript).new()
	add_child(suite)
	get_tree().quit(0 if await suite.run(args.slice(1)) else 1)
