extends SceneTree

var checks := 0
var failures := 0

func check(value: bool, label: String):
	checks += 1
	if not value:
		failures += 1
		push_error(label)

func tap(menu, code: int):
	var event := InputEventJoypadButton.new()
	event.button_index = code
	event.pressed = true
	menu._input(event)

func _initialize():
	run.call_deferred()

func run():
	var menu = load("res://startup.tscn").instantiate()
	root.add_child(menu)
	current_scene = menu
	await process_frame
	check(root.find_children("*","Node3D",true,false).is_empty(),"no hidden world")
	check(menu.profile == 0 and Engine.max_fps == 30,"Low at launch")
	tap(menu,JOY_BUTTON_DPAD_DOWN)
	tap(menu,JOY_BUTTON_DPAD_RIGHT)
	check(menu.profile == 1,"Medium")
	tap(menu,JOY_BUTTON_A)
	check(menu.profile == 2 and Engine.max_fps == 60,"High")
	tap(menu,JOY_BUTTON_START)
	check(menu.details,"diagnostics")
	menu.gpu = "ANGLE (SwiftShader)"
	check(menu.renderer_hint().begins_with("Software"),"software renderer")
	tap(menu,JOY_BUTTON_B)
	check(not menu.details and menu.profile == 2,"cancel preserves selection")
	tap(menu,JOY_BUTTON_START)
	tap(menu,JOY_BUTTON_A)
	check(menu.profile == 0 and menu.row == 0,"restore Low")
	tap(menu,JOY_BUTTON_A)
	check(menu.entering,"transition guard")
	for i in 6:
		await process_frame
	check(current_scene != null and current_scene.name == "Hearthfen","entered world")
	print(checks-failures,"/",checks," startup checks passed")
	quit(1 if failures else 0)
