extends Node
## Takes the pictures in one file: see tests/shoot.sh.


func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	var p: Pictures = (load("res://" + args[1]) as GDScript).new()
	add_child(p)
	await p.shoot(args[0], args.slice(2))
	get_tree().quit()
