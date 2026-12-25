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
	check(menu.version == ProjectSettings.get_setting("application/config/version") and not menu.version.is_empty(),"content version")
	check(menu.shell == "Standalone" and not menu.can_update,"no update route outside a Web release")
	menu.gpu = "ANGLE (AMD Radeon)"
	check(menu.renderer_hint().begins_with("GPU reported"),"reported GPU")
	menu.gpu = "Masked"
	check(menu.renderer_hint() == "Renderer unverified","masked adapter")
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
	var game = current_scene
	var before = game.quarry.holes.duplicate()
	game.swing = 0.3
	game.dash = 0.1
	game._pad_change(0,false)
	check(game.paused and game.swing == 0 and game.dash == 0,"controller loss cancels motion")
	game._pad_change(0,true)
	check(game.paused,"reconnect requires explicit resume")
	game.controls.configure(0.2,true)
	var x := InputEventJoypadButton.new()
	x.button_index = JOY_BUTTON_X
	x.pressed = true
	Engine.max_fps = 60
	game._unhandled_input(x)
	check(game.paused and Engine.max_fps == 30 and game.pause_reason == "Low restored","physical X restores Low even after rebind")
	check(game.quarry.holes == before,"recovery cannot mine or alter inventory")
	game.paused = false
	game.notification(NOTIFICATION_APPLICATION_FOCUS_OUT)
	check(game.paused and not game.chat.online,"focus loss interrupts gameplay")
	game.paused = false
	game.village.talk("tanic",game.camera)
	game.swing = 0.2
	game.dash = 0.1
	game._web_suspend([])
	game._web_suspend([])
	check(game.paused and game.pause_reason == "Suspended","duplicate shell suspend stays paused")
	check(game.village.speaker.is_empty() and not game.village.holding,"suspend cancels conversation")
	check(game.swing == 0 and game.dash == 0,"suspend cancels motion")
	check(before == game.quarry.holes,"suspension preserves stone")
	var back := InputEventAction.new()
	back.action = "view"
	back.pressed = true
	game._unhandled_input(back)
	for i in 4:
		await process_frame
	check(current_scene.name == "Startup" and current_scene.profile == 0,"pause to Safe Startup")
	check(root.find_children("*","Node3D",true,false).is_empty(),"previous quarry unloaded")
	print(checks-failures,"/",checks," startup checks passed")
	quit(1 if failures else 0)
