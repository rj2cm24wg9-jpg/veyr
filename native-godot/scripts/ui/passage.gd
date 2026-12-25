class_name Passage
extends CanvasLayer
## The loading screen between the title and the world. The next scene is read on a thread, so the controller and the
## picture stay alive, and the page lifts only when the new scene has drawn itself once.

## Tests put the next scene here, instead of in the place of the running one.
static var stage: Node
static var going := false

var _path := ""
var _ember := Control.new()
var _part := 0.0
var _done := false


static func to(tree: SceneTree, path: String, line: String) -> void:
	if going:
		return
	going = true
	var p := Passage.new()
	p._path = path
	tree.root.add_child(p)
	p._build(line)
	ResourceLoader.load_threaded_request(path, "PackedScene", true)


func _build(line: String) -> void:
	layer = 100
	process_mode = Node.PROCESS_MODE_ALWAYS
	var root := ColorRect.new()
	root.color = Color("15111a")
	root.theme = Ui.theme()
	add_child(root)
	Ui.fill(root)
	var mid := CenterContainer.new()
	root.add_child(mid)
	Ui.fill(mid)
	var col := Ui.column(14)
	mid.add_child(col)
	var name_ := Ui.words("Veyrmarch", 52, Ui.GOLD, Ui.SERIF)
	name_.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(name_)
	_ember.custom_minimum_size = Vector2(360, 8)
	_ember.draw.connect(func() -> void:
		_ember.draw_rect(Rect2(0, 3, 360, 2), Color(Ui.COPPER, 0.5))
		_ember.draw_rect(Rect2(0, 2, 360 * _part, 4), Ui.AMBER))
	col.add_child(_ember)
	var l := Ui.words(line, Ui.HEAD, Ui.DUST)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(l)


func _process(_dt: float) -> void:
	if _done:
		return
	var so_far: Array = []
	var s := ResourceLoader.load_threaded_get_status(_path, so_far)
	if not so_far.is_empty() and so_far[0] != _part:
		_part = so_far[0]
		_ember.queue_redraw()
	if s == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
		return
	_done = true
	if s == ResourceLoader.THREAD_LOAD_LOADED:
		_arrive(ResourceLoader.load_threaded_get(_path))
	else:
		push_error("cannot load " + _path)
		_end()


func _arrive(scene: PackedScene) -> void:
	get_tree().paused = false
	if stage:
		for c in stage.get_children():
			c.queue_free()
		await get_tree().process_frame
		stage.add_child(scene.instantiate())
	else:
		get_tree().change_scene_to_packed(scene)
	for i in 3:
		await get_tree().process_frame
	_end()


func _end() -> void:
	going = false
	queue_free()
