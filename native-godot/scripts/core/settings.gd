extends Node
## Autoload. Every option the player can change: what it is, its limits, its value, and where it is kept
## (user://settings.json, apart from the saves, so a new journey or a damaged file here never touches one).

signal changed(id: String)

const FILE := "user://settings.json"
const VERSION := 1

## page, label, default, then either `of` (names to choose from) or min, max, step and unit. A bool is On or Off.
## Names, ranges and what a new player starts with are the Systems page's (Notion, section 6). `waits`: the ticket that makes
## it do something. Until then it has no row, because a setting that does nothing is not shown; its id and value are kept.
const ALL := {
	"preset": {"page": "Picture", "label": "Graphics", "default": "auto", "of": {"auto": "Automatic", "performance": "Performance", "balanced": "Balanced", "quality": "Quality, 30 frames"}},
	"fov": {"page": "Picture", "label": "Field of view", "default": 70, "min": 60, "max": 100, "step": 1, "unit": "°"},
	"brightness": {"page": "Picture", "label": "Brightness", "default": 100, "min": 60, "max": 150, "step": 5, "unit": "%"},
	"shake": {"page": "Picture", "label": "Camera shake", "default": 100, "min": 0, "max": 100, "step": 10, "unit": "%"},
	"show_speed": {"page": "Picture", "label": "Show frame times", "default": false},
	"hud_scale": {"page": "Interface", "label": "HUD and text size", "default": 100, "min": 80, "max": 140, "step": 5, "unit": "%"},
	"safe_area": {"page": "Interface", "label": "Screen edges", "default": 5, "min": 0, "max": 10, "step": 1, "unit": "%"},
	"captions": {"page": "Interface", "label": "Captions", "default": "speech", "of": {"off": "Off", "speech": "Speech", "all": "All sounds"}},
	"look_speed": {"page": "Controller", "label": "Look speed", "default": 100, "min": 20, "max": 220, "step": 10, "unit": "%"},
	"aim_speed": {"page": "Controller", "label": "Aim speed", "default": 60, "min": 20, "max": 150, "step": 10, "unit": "%"},
	"look_curve": {"page": "Controller", "label": "Look curve", "default": "even", "of": {"even": "Even", "fine": "Finer near the middle", "finest": "Finest near the middle"}},
	"invert_y": {"page": "Controller", "label": "Turn look over, up and down", "default": false},
	"invert_x": {"page": "Controller", "label": "Turn look over, left and right", "default": false},
	"dead_left": {"page": "Controller", "label": "Left stick dead zone", "default": 15, "min": 0, "max": 45, "step": 1, "unit": "%"},
	"dead_right": {"page": "Controller", "label": "Right stick dead zone", "default": 12, "min": 0, "max": 45, "step": 1, "unit": "%"},
	"trigger_point": {"page": "Controller", "label": "Trigger point", "default": 35, "min": 10, "max": 90, "step": 5, "unit": "%"},
	"swap_sticks": {"page": "Controller", "label": "Swap sticks", "default": false},
	"hold_sprint": {"page": "Controller", "label": "Hold to sprint", "default": false},
	"vibration": {"page": "Controller", "label": "Vibration", "default": 100, "min": 0, "max": 100, "step": 10, "unit": "%"},
	"vol_master": {"page": "Sound", "label": "All sound", "default": 80, "min": 0, "max": 100, "step": 5, "unit": "%"},
	"vol_music": {"page": "Sound", "label": "Music", "default": 60, "min": 0, "max": 100, "step": 5, "unit": "%"},
	"vol_ambience": {"page": "Sound", "label": "The world around you", "default": 80, "min": 0, "max": 100, "step": 5, "unit": "%"},
	"vol_effects": {"page": "Sound", "label": "Effects", "default": 90, "min": 0, "max": 100, "step": 5, "unit": "%"},
	"vol_speech": {"page": "Sound", "label": "Voices", "default": 100, "min": 0, "max": 100, "step": 5, "unit": "%"},
	"text_chat": {"page": "Play together", "label": "Text chat", "default": true},
	"voice_chat": {"page": "Play together", "label": "Voice chat", "default": false, "waits": "GB-GODOT-84"},
	"vol_chat": {"page": "Play together", "label": "Other players' voices", "default": 100, "min": 0, "max": 100, "step": 5, "unit": "%", "waits": "GB-GODOT-84"},
}
## Which of the game's volumes (Sound) each of ours is.
const LOUD: Dictionary[String, String] = {"vol_master": "master", "vol_music": "music", "vol_ambience": "ambience", "vol_effects": "sfx", "vol_speech": "voice", "vol_chat": "chat"}
const PAGES := ["Controller", "Picture", "Interface", "Sound", "Play together"]

## What each preset asks of the renderer. The picture's scale moves between `low` and `high` to hold the frame rate.
const PRESETS := {
	"performance": {"fps": 60, "low": 0.6, "high": 1.0, "msaa": Viewport.MSAA_DISABLED, "aa": Viewport.SCREEN_SPACE_AA_SMAA, "shadow_map": 2048, "shadow_splits": 2, "shadow_far": 60.0, "shadow_soft": RenderingServer.SHADOW_QUALITY_SOFT_LOW, "ssao": false, "lod": 2.0, "far": 260.0},
	"balanced": {"fps": 60, "low": 0.7, "high": 1.0, "msaa": Viewport.MSAA_2X, "aa": Viewport.SCREEN_SPACE_AA_DISABLED, "shadow_map": 4096, "shadow_splits": 4, "shadow_far": 90.0, "shadow_soft": RenderingServer.SHADOW_QUALITY_SOFT_LOW, "ssao": true, "lod": 1.0, "far": 400.0},
	"quality": {"fps": 30, "low": 0.85, "high": 1.0, "msaa": Viewport.MSAA_4X, "aa": Viewport.SCREEN_SPACE_AA_DISABLED, "shadow_map": 4096, "shadow_splits": 4, "shadow_far": 140.0, "shadow_soft": RenderingServer.SHADOW_QUALITY_SOFT_MEDIUM, "ssao": true, "lod": 0.75, "far": 600.0},
}

## Tests point this elsewhere.
var file := FILE
## Button swaps: an action's name -> its code in Pad (LB layer included).
var buttons: Dictionary = {}

var _values: Dictionary = {}
var _dirty := false


func _enter_tree() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	read()


func _ready() -> void:
	changed.connect(_apply)
	apply_picture()
	get_window().content_scale_factor = float(value("hud_scale")) / 100.0


func value(id: String) -> Variant:
	return _values.get(id, ALL[id].default)


## The settings a page has a row for.
static func shown(page: String) -> Array:
	return ALL.keys().filter(func(id: String) -> bool: return ALL[id].page == page and not ALL[id].has("waits"))


## A percentage as 0..1 (or more).
func part(id: String) -> float:
	return float(value(id)) / 100.0


func put(id: String, v: Variant) -> void:
	v = _fit(id, v)
	if v == null or v == value(id):
		return
	_values[id] = v
	_keep()
	changed.emit(id)


## One step up or down; choices and switches go round.
func step(id: String, by: int) -> void:
	var d: Dictionary = ALL[id]
	if d.has("of"):
		var names: Array = d.of.keys()
		put(id, names[posmod(names.find(value(id)) + by, names.size())])
	elif d.default is bool:
		put(id, not value(id))
	else:
		put(id, int(value(id)) + by * int(d.step))


func text(id: String) -> String:
	var d: Dictionary = ALL[id]
	var v: Variant = value(id)
	if d.has("of"):
		return "%s (%s)" % [d.of[v], ALL.preset.of[preset_name()]] if id == "preset" and v == "auto" else str(d.of[v])
	if v is bool:
		return "On" if v else "Off"
	return "%d%s" % [v, d.unit]


func reset(page: String) -> void:
	for id: String in ALL:
		if ALL[id].page == page and _values.erase(id):
			changed.emit(id)
	if page == "Controller":
		set_buttons({})
	_keep()


func set_buttons(to: Dictionary) -> void:
	buttons = to
	_keep()
	changed.emit("buttons")


## The preset in use: the player's, or the one for this machine.
func preset_name() -> String:
	var v: String = value("preset")
	if v != "auto":
		return v
	return "balanced" if OS.get_model_name() == "Xbox Series X" or not OS.has_feature("xbox") else "performance"


func preset() -> Dictionary:
	return PRESETS[preset_name()]


func apply_picture() -> void:
	var p := preset()
	var view := get_tree().root
	view.msaa_3d = p.msaa
	view.screen_space_aa = p.aa
	view.mesh_lod_threshold = p.lod
	view.positional_shadow_atlas_size = p.shadow_map
	RenderingServer.directional_shadow_atlas_set_size(p.shadow_map, true)
	RenderingServer.directional_soft_shadow_filter_set_quality(p.shadow_soft)
	RenderingServer.positional_soft_shadow_filter_set_quality(p.shadow_soft)
	RenderingServer.environment_set_ssao_quality(RenderingServer.ENV_SSAO_QUALITY_LOW, true, 0.5, 2, 50, 300)
	Engine.max_fps = p.fps


func read() -> void:
	_values = {}
	buttons = {}
	if not FileAccess.file_exists(file):
		return
	var json := JSON.new()
	if json.parse(FileAccess.get_file_as_string(file)) != OK or not json.data is Dictionary:
		return
	var kept: Dictionary = json.data
	for id: String in kept.get("values", {}):
		if ALL.has(id):
			var v: Variant = _fit(id, kept.values[id])
			if v != null:
				_values[id] = v
	# earlier packages kept a switch called subtitles; whoever turned it off still wants none
	if not _values.has("captions") and kept.get("values", {}).get("subtitles") == false:
		_values.captions = "off"
	if kept.get("buttons") is Dictionary:
		for a: String in kept.buttons:
			if kept.buttons[a] is int or kept.buttons[a] is float:
				buttons[a] = int(kept.buttons[a])


func write() -> void:
	_dirty = false
	var f := FileAccess.open(file + ".tmp", FileAccess.WRITE)
	if f == null:
		return
	f.store_string(JSON.stringify({"version": VERSION, "values": _values, "buttons": buttons}, "\t"))
	f.close()
	DirAccess.rename_absolute(file + ".tmp", file)


func _fit(id: String, v: Variant) -> Variant:
	var d: Dictionary = ALL.get(id, {})
	if d.is_empty():
		return null
	if d.has("of"):
		return v if v is String and d.of.has(v) else null
	if d.default is bool:
		return v if v is bool else null
	return clampi(int(v), d.min, d.max) if v is int or v is float else null


## Written once, a moment after the last change: holding a slider must not write a file a frame.
func _keep() -> void:
	if _dirty or not is_inside_tree():
		return
	_dirty = true
	get_tree().create_timer(0.6, true, false, true).timeout.connect(func() -> void:
		if _dirty:
			write())


func _apply(id: String) -> void:
	match id:
		"preset": apply_picture()
		"hud_scale": get_window().content_scale_factor = part("hud_scale")
	if LOUD.has(id):
		Sound.set_volume(LOUD[id], part(id))


## The game begins: from here on it is as loud as the player has set it.
func apply_sound() -> void:
	for id in LOUD:
		Sound.set_volume(LOUD[id], part(id))


func _notification(what: int) -> void:
	if _dirty and what in [NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_EXIT_TREE]:
		write()
