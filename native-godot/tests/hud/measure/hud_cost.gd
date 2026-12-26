extends Node
## What the HUD asks of the console in the moments a player meets: draw calls, parts drawn anew, boxes laid out again and how
## much of the picture it covers. The world itself is left out. These are counts: on a computer without the console's graphics
## card they say nothing about frame rates, and the times are this computer's own. Run it before a change and after it:
##   xvfb-run -a -s "-screen 0 1920x1080x24" godot --audio-driver Dummy --resolution 640x360 --fixed-fps 60 --path native-godot \
##     res://tests/hud/measure/hud_cost.tscn -- [who] [text=<percent>] [picture=<folder> [flat]] [moment...]
## `who` lists what each part of the HUD costs, too. `text` is the setting for its size. `flat` leaves the world out of the
## pictures, so that those of two versions can be laid over each other. No moment named: all of them.
## With `stalls` it says instead how long the game stands still when something comes up, the first time and the second.

const FRAMES := 120
const PLAY: Array[String] = ["rest", "run", "fight", "speech", "pay"]
const SCREENS: Array[String] = ["bag", "craft", "board", "journal", "pause", "controls", "credits", "options", "together"]
const SAID := "The rope is new and the bell is old. Bring me flint from the creek, and I will show you what the edge is for."

var main: Main
var hud: Hud
var drawn := {} ## part -> how often it was drawn anew
var laid := {}


func _ready() -> void:
	Main.saving = false
	Engine.max_fps = 0
	Settings.file = "user://hud_cost_%d.json" % OS.get_process_id()
	Settings.read()
	var asked := Array(OS.get_cmdline_user_args())
	var given := {"picture": "", "text": ""}
	for a: String in asked:
		given[a.get_slice("=", 0)] = a.get_slice("=", 1)
	main = (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(main)
	hud = main.hud
	main.world.wilds.governed = false
	get_viewport().disable_3d = given.picture == "" or "flat" in asked
	RenderingServer.render_loop_enabled = false # nothing is drawn while a moment is prepared: --fixed-fps keeps the clock
	await _wait(90)
	if given.text:
		Settings.put("hud_scale", int(given.text)) # in the middle of play, as the settings page does it
	if "stalls" in asked:
		await _stalls()
	else:
		var moments := asked.filter(func(a: String) -> bool: return a in PLAY or a in SCREENS)
		await _counts(moments if moments else PLAY + SCREENS, "who" in asked, given.picture)
	DirAccess.remove_absolute(Settings.file)
	get_tree().quit()


func _wait(frames: int) -> void:
	for i in frames:
		await get_tree().process_frame


func _counts(moments: Array, who: bool, folder: String) -> void:
	RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)
	_watch(get_tree().root)
	get_tree().node_added.connect(_watch_one)
	print("%-10s %6s %6s %8s %8s %8s %9s %9s" % ["moment", "draws", "most", "redrawn", "laid out", "covers", "canvas ms", "script us"])
	for moment: String in moments:
		await _begin(moment)
		await _count(moment, who)
		if folder:
			get_viewport().get_texture().get_image().save_png(folder.path_join(moment + ".png"))
		RenderingServer.render_loop_enabled = false
		await _end()


func _begin(moment: String) -> void:
	var p: VillageHero = main.player
	main.set_down(p.home, p.yaw)
	p.face(Vector3(0.3, 0, 1))
	for id: String in ["mat_wood", "mat_flint", "mat_fibre"]:
		if p.bag.count_of(id) == 0:
			JourneyAid.give(id, 3)
	match moment:
		"run":
			_stick(-1.0)
			Pad.send("sprint", true)
		"fight":
			p.hp = p.progress.max_hp() * 0.6
			p.stamina = 30.0
		"speech":
			hud.say(SAID, 60.0, "Tanic")
		"pay":
			hud.finished("First notice done", "35 XP   12 crowns   Ember", "Level 2. Next: the copper hill", 60.0)
	if moment in SCREENS:
		for i in 12:
			JourneyAid.give(["mat_wood", "mat_flint", "mat_fibre", "mat_stone"][i % 4], 1)
		main.show_screen(moment)
	await _wait(40)


func _end() -> void:
	_stick(0.0)
	Pad.release_all()
	if hud.screen:
		main.show_screen("")
	hud.hush(true)
	await _wait(10)


func _stick(y: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = JOY_AXIS_LEFT_Y
	e.axis_value = y
	Input.parse_input_event(e)


func _count(moment: String, who: bool) -> void:
	drawn.clear()
	laid.clear()
	var calls := 0
	var most := 0
	var ms := 0.0
	RenderingServer.render_loop_enabled = true
	for i in FRAMES:
		if moment == "fight":
			main.player.hp = main.player.progress.max_hp() * (0.6 - 0.1 * (i / 30))
		var now := await _calls()
		calls += now
		most = maxi(most, now)
		ms += RenderingServer.viewport_get_measured_render_time_cpu(get_viewport().get_viewport_rid())
	var often := func(of: Dictionary) -> float: return of.values().reduce(func(a: int, b: int) -> int: return a + b, 0) / float(FRAMES)
	print("%-10s %6.1f %6d %8.2f %8.2f %7.1f%% %9.3f %9.1f" % [moment, calls / float(FRAMES), most, often.call(drawn), often.call(laid), _covers() * 100.0, ms / FRAMES, _script()])
	for list: Array in [["drawn anew", drawn], ["laid out", laid]]:
		var names: Array = list[1].keys()
		names.sort_custom(func(a: String, b: String) -> bool: return list[1][a] > list[1][b])
		for n: String in names.slice(0, 6):
			print("      %-10s %6.2f a frame  %s" % [list[0], list[1][n] / float(FRAMES), n])
	if who:
		await _who()


func _calls() -> int:
	await get_tree().process_frame
	await RenderingServer.frame_post_draw
	return RenderingServer.viewport_get_render_info(get_viewport().get_viewport_rid(), RenderingServer.VIEWPORT_RENDER_INFO_TYPE_CANVAS, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME)


## The HUD's own script for a frame.
func _script() -> float:
	var from := Time.get_ticks_usec()
	for i in 500:
		hud._process(0.0)
	return (Time.get_ticks_usec() - from) / 500.0


## Each part hidden by itself, and counted again.
func _who() -> void:
	var all := await _calls()
	var rows: Array = []
	for c in _parts(get_tree().root):
		RenderingServer.canvas_item_set_visible(c.get_canvas_item(), false)
		var less := all - await _calls()
		RenderingServer.canvas_item_set_visible(c.get_canvas_item(), true)
		if less:
			rows.append([less, _name(c)])
	rows.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0])
	for r: Array in rows:
		print("      %3d draws  %s" % r)


## Everything in sight that paints something itself, or whose children do and are no more than a few.
func _parts(n: Node) -> Array[CanvasItem]:
	var out: Array[CanvasItem] = []
	for c in n.get_children(true):
		if c is CanvasItem and c.is_visible_in_tree():
			if not c is Control or c.get_child_count(true) == 0 or c is PanelContainer or c is Button or c is ProgressBar:
				out.append(c)
		if not (c is CanvasItem and not c.visible):
			out.append_array(_parts(c))
	return out


## How much of the picture lies under the HUD's boxes and words, all of it added up, so 1 is the whole picture once.
func _covers() -> float:
	var view := get_viewport().get_visible_rect()
	var area := 0.0
	for c in _parts(get_tree().root):
		if c is Control and not (c is Container and not c is PanelContainer):
			area += (c as Control).get_global_rect().intersection(view).get_area()
	return area / view.get_area()


func _watch(n: Node) -> void:
	_watch_one(n)
	for c in n.get_children(true):
		_watch(c)


func _watch_one(n: Node) -> void:
	for list: Array in [["draw", drawn], ["sort_children", laid]]:
		if n.has_signal(list[0]):
			var tick := _tick.bind(n, list[1])
			if not n.is_connected(list[0], tick):
				n.connect(list[0], tick)


func _tick(n: Node, list: Dictionary) -> void:
	var k := _name(n)
	list[k] = list.get(k, 0) + 1


## A name a reader knows: the HUD's own word for the part, else its kind and the words on it.
func _name(n: Node) -> String:
	for v: Dictionary in hud.get_property_list():
		if v.usage & PROPERTY_USAGE_SCRIPT_VARIABLE and hud.get(v.name) is Node and hud.get(v.name) == n:
			return v.name
	var kind := str(n.get_script().get_global_name()) if n.get_script() else n.get_class()
	var words := str(n.get("text")).get_slice("\n", 0).left(28) if n.get("text") else ""
	return "%s %s (in %s)" % [kind, words, n.get_parent().get_class()]


## What the game waits for when something comes up: the call that makes it, and how much longer than the others the two
## frames after it are. `made` is how many programs the graphics card had to be given for it: each can take long on a console.
func _stalls() -> void:
	RenderingServer.render_loop_enabled = true
	var bag: Inventory = main.player.bag
	var acts := {}
	for s in SCREENS:
		acts[s] = main.show_screen.bind(s)
	acts["a line said"] = hud.say.bind(SAID, 1.0, "Tanic")
	acts["pay"] = hud.finished.bind("First notice done", "35 XP   12 crowns   Ember", "Level 2. Next: the copper hill", 1.0)
	acts["picked up"] = bag.add.bind("mat_wood", 1)
	acts["a new step"] = hud.step.bind({"title": "Gather for a Stone Knife", "where": "By the creek", "step": 2, "of": 5, "needs": [{"name": "Flint", "have": 1, "n": 2}]})
	acts["a friend writes"] = hud.told.bind("Brannoc", "I am at the copper hill, come over")
	var usual: Array[float] = []
	for i in 60:
		usual.append(await _frame())
	usual.sort()
	print("a frame of nothing new: %.2f ms\n%-16s %8s %8s %8s %6s" % [usual[30], "", "call ms", "1st", "2nd", "made"])
	for time_: String in ["first", "second"]:
		print(time_ + " time")
		for what: String in acts:
			var made := Performance.get_monitor(Performance.PIPELINE_COMPILATIONS_CANVAS)
			var from := Time.get_ticks_usec()
			(acts[what] as Callable).call()
			var call_ := (Time.get_ticks_usec() - from) / 1000.0
			var one := await _frame() - usual[30]
			var two := await _frame() - usual[30]
			print("%-16s %8.2f %8.2f %8.2f %6d" % [what, call_, one, two, Performance.get_monitor(Performance.PIPELINE_COMPILATIONS_CANVAS) - made])
			if hud.screen:
				main.show_screen("")
			await _wait(10)


## A whole frame, from the end of one picture to the end of the next, in milliseconds.
func _frame() -> float:
	var from := Time.get_ticks_usec()
	await RenderingServer.frame_post_draw
	return (Time.get_ticks_usec() - from) / 1000.0
