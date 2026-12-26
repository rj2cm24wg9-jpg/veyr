class_name LateFrames
extends RefCounted
## What a late frame was late with. Nobody but its log hears of a console's frames, and a line a minute says how many were
## late but not why. This keeps the longest of them in words until Perf writes that line, so that the log makes no late
## frame of its own. Loading behind the title picture has a line to itself. It listens to the engine's marks, changes
## nothing, and names no player.

const LATE := 1.5 ## of a frame's time, as Perf counts it
const MOST := 10 ## lines a minute
const ASIDE := 2000.0 ## milliseconds: from here on the console may have put the game aside instead
const PROGRAMS: Dictionary[int, String] = {
	RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_CANVAS: "2D",
	RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_MESH: "mesh",
	RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SURFACE: "surface",
	RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_DRAW: "draw",
	RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SPECIALIZATION: "finer",
}

## The last frame in milliseconds, right only where there is a picture. The engine's own TIME_PROCESS holds the drawing and
## the wait for the television as well, and TIME_PHYSICS_PROCESS is the longest step of a second.
var scripts := 0.0
var drawing := 0.0
var physics := 0.0 ## with what came over the network, which the engine hands out between the last step and the scripts
var least := 0.0 ## milliseconds from which a frame is late; 0: what the preset asks
var scene: Node ## the game that is played; none: the tree's own

var _tree: SceneTree
var _began := 0
var _before := 0
var _after := 0
var _physics := 0
var _nodes := 0
var _first := ""
var _made: Dictionary[int, int] = {}
var _page := ""
var _seen: Dictionary[String, bool] = {}
var _unsaved := 0.0
var _count := 0
var _lines: Array[Dictionary] = [] ## {at: second, ms, words}
var _hidden := {"frames": 0, "ms": 0.0, "longest": 0.0, "words": "", "made": {}} ## what the title picture stood before


func listen(tree: SceneTree) -> void:
	_tree = tree
	tree.process_frame.connect(_on_frame)
	tree.physics_frame.connect(_on_physics)
	tree.node_added.connect(_on_node)
	RenderingServer.frame_pre_draw.connect(_before_drawing)
	RenderingServer.frame_post_draw.connect(_after_drawing)
	for k in PROGRAMS:
		_made[k] = RenderingServer.get_rendering_info(k)


## The lines since the last time, in the order of the clock. None when every frame was on time.
func take() -> PackedStringArray:
	var out := PackedStringArray()
	if _hidden.frames:
		out.append("Behind the title picture: %d frames in %.1f s, the longest %d ms%s%s" % [_hidden.frames, _hidden.ms / 1000.0, roundi(_hidden.longest), _hidden.words, _made_words(_hidden.made)])
		_hidden = {"frames": 0, "ms": 0.0, "longest": 0.0, "words": "", "made": {}}
	if _count:
		_lines.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.at < b.at)
		out.append("%d late frame%s%s:" % [_count, "" if _count == 1 else "s", ", the %d longest" % MOST if _count > MOST else ""])
		for l in _lines:
			out.append("At %.1f s: %d ms%s" % [l.at, roundi(l.ms), l.words])
	_count = 0
	_lines.clear()
	return out


func _on_physics() -> void:
	if _physics == 0: # the first step of several
		_physics = Time.get_ticks_usec()


func _before_drawing() -> void:
	_before = Time.get_ticks_usec()


func _after_drawing() -> void:
	_after = Time.get_ticks_usec()


func _on_node(n: Node) -> void:
	_nodes += 1
	if _nodes == 1:
		_first = _name(n)
		var on := n.get_parent()
		if on and on.get_script():
			_first += " in " + _name(on)


static func _name(n: Node) -> String:
	var s: Script = n.get_script()
	return s.get_global_name() if s and s.get_global_name() else n.get_class()


## A frame is what lies between two of these: scripts, drawing, and the physics steps before the next one.
func _on_frame() -> void:
	var now := Time.get_ticks_usec()
	scripts = ((_before if _before else _physics if _physics else now) - _began) / 1000.0 if _began else 0.0
	drawing = (_after - _before) / 1000.0 if _before and _after > _before else 0.0
	physics = (now - _physics) / 1000.0 if _physics else 0.0
	var made: Dictionary[int, int] = {}
	for k in PROGRAMS:
		var n := RenderingServer.get_rendering_info(k)
		if n > _made[k]:
			made[k] = n - _made[k]
		_made[k] = n
	var game := scene if scene else _tree.current_scene
	var hud: Variant = game.get(&"hud") if game else null
	var page := str(hud.get(&"screen")) if is_instance_valid(hud) else ""
	var since: Variant = game.get(&"_since_save") if game else null
	var saved: bool = since is float and since < _unsaved
	_unsaved = since if since is float else 0.0
	var ms := (now - _began) / 1000.0
	var curtain := game.get_node_or_null(^"Curtain") if game else null
	if _began and curtain and not curtain.get(&"_lifting"):
		_hidden.frames += 1
		_hidden.ms += ms
		for k in made:
			_hidden.made[k] = _hidden.made.get(k, 0) + made[k]
		if ms > _hidden.longest:
			_hidden.longest = ms
			_hidden.words = _spent()
	elif _began and ms > (least if least > 0.0 else LATE * 1000.0 / float(Settings.preset().fps)):
		_count += 1
		var at := _place_for(ms)
		if at >= 0:
			_lines[at] = {"at": _began / 1.0e6, "ms": ms, "words": _spent() + _happened(ms, page, saved) + _made_words(made)}
	if page:
		_seen[page] = true
	_page = page
	_began = now
	_before = 0
	_after = 0
	_physics = 0
	_nodes = 0


## Where among the lines a frame of this length goes: -1 when ten others were longer.
func _place_for(ms: float) -> int:
	if _lines.size() < MOST:
		_lines.append({})
		return _lines.size() - 1
	var shortest := 0
	for i in _lines.size():
		if _lines[i].ms < _lines[shortest].ms:
			shortest = i
	return shortest if ms > _lines[shortest].ms else -1


func _spent() -> String:
	return " (scripts %d, drawing %d, physics and network %d)" % [roundi(scripts), roundi(drawing), roundi(physics)]


func _happened(ms: float, page: String, saved: bool) -> String:
	var out := ""
	if ms > ASIDE:
		out += "; or the game was put aside"
	if page and page != _page:
		out += "; opened %s%s" % [page, "" if _seen.has(page) else " for the first time"]
	elif page:
		out += "; on page %s" % page
	if saved:
		out += "; saved"
	if _nodes:
		out += "; %d node%s came, first %s" % [_nodes, "" if _nodes == 1 else "s", _first]
	if Net.shared():
		out += "; %d playing, %s" % [Net.roster.size(), "host" if Net.is_host() else "guest"]
	return out


static func _made_words(made: Dictionary) -> String:
	if made.is_empty():
		return ""
	return "; graphics programs made: " + ", ".join(made.keys().map(func(k: int) -> String: return "%d %s" % [made[k], PROGRAMS[k]]))
