extends Node
## Autoload. Everything a player can change, with its range, in user://settings.json. Nothing else keeps a preference.
## Read with num(), on() and text(); change with put(), which clamps, saves and tells everybody.

signal changed(key: String)

const Presets := preload("res://scripts/gfx/presets.gd")
## what the hero and the effects call some of these
const NAMES := {"look_speed": "look", "aim_speed": "aim", "shake": "camera_shake", "preset": "graphics"}

const DEFAULTS := {
	# controller and mouse. look and aim are % of the normal turning speed, dead zones % of the stick's travel
	"look": 100, "aim": 60, "mouse": 100, "dead_left": 18, "dead_right": 18, "invert_x": false, "invert_y": false,
	"edge_run": false, "hold_sprint": false, "aim_assist": true, "vibration": 100,
	# picture
	"graphics": "performance", "frame_rate": 60, "dynamic_resolution": true, "fov": 73, "camera_shake": 100, "brightness": 100,
	"frame_times": false,
	# interface
	"hud_scale": 100, "safe_area": 5, "subtitles": true, "subtitle_size": 100, "damage_numbers": true, "high_contrast": false,
	# sound, %
	"vol_master": 80, "vol_music": 60, "vol_ambience": 80, "vol_effects": 90, "vol_voice": 100, "vol_interface": 80, "vol_chat": 100,
	# playing together
	"voice_chat": false, "text_chat": true, "player_names": true,
	# remapping: action -> controller code, action -> key
	"pad": {}, "keys": {},
}
const RANGES := {
	"look": [20, 220, 10], "aim": [20, 150, 10], "mouse": [20, 300, 10], "dead_left": [5, 45, 1], "dead_right": [5, 45, 1],
	"vibration": [0, 100, 10], "fov": [60, 100, 1], "camera_shake": [0, 100, 10], "brightness": [60, 150, 5],
	"hud_scale": [80, 140, 5], "safe_area": [0, 10, 1], "subtitle_size": [80, 180, 10],
	"vol_master": [0, 100, 5], "vol_music": [0, 100, 5], "vol_ambience": [0, 100, 5], "vol_effects": [0, 100, 5],
	"vol_voice": [0, 100, 5], "vol_interface": [0, 100, 5], "vol_chat": [0, 100, 5],
}
const CHOICES := {"graphics": ["performance", "balanced", "quality"], "frame_rate": [30, 60, 120]}

static var path := "user://settings.json"

var _v: Dictionary = {}
var _dirty := false


func _init() -> void:
	reload()


func num(key: String) -> float:
	return float(_v[key])


func on(key: String) -> bool:
	return bool(_v[key])


func text(key: String) -> String:
	return str(_v[key])


func map(key: String) -> Dictionary:
	return _v[key]


## A percentage as 0..1 (or more).
func part(key: String) -> float:
	return num(NAMES.get(key, key)) / 100.0


func value(key: String) -> Variant:
	return _v[NAMES.get(key, key)]


## What the chosen graphics preset asks of the renderer.
func preset() -> Dictionary:
	return Presets.ALL[text("graphics")]


func put(key: String, value: Variant) -> void:
	var clean: Variant = _clean(key, value)
	if clean == _v[key]:
		return
	_v[key] = clean
	if not _dirty:
		_dirty = true
		_save.call_deferred()
	changed.emit(key)


## One step along a range or a list of choices: what left and right do on a settings row.
func step(key: String, way: int) -> void:
	if RANGES.has(key):
		put(key, _v[key] + way * int(RANGES[key][2]))
	elif CHOICES.has(key):
		var c: Array = CHOICES[key]
		put(key, c[clampi(c.find(_v[key]) + way, 0, c.size() - 1)])
	elif _v[key] is bool:
		put(key, not _v[key])


func reset(keys: Array = DEFAULTS.keys()) -> void:
	for k: String in keys:
		put(k, DEFAULTS[k])


func reload() -> void:
	_v = DEFAULTS.duplicate(true)
	if not FileAccess.file_exists(path):
		return
	var kept: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if kept is Dictionary:
		for k: String in DEFAULTS:
			if kept.has(k):
				_v[k] = _clean(k, kept[k])


## A value of the wrong kind falls back to the default: a damaged file never stops the game.
func _clean(key: String, value: Variant) -> Variant:
	var d: Variant = DEFAULTS[key]
	if CHOICES.has(key):
		for c: Variant in CHOICES[key]:
			if str(c) == str(value) or (value is float and c is int and int(value) == c):
				return c
		return d
	if d is bool:
		return value if value is bool else d
	if d is int:
		if not (value is int or value is float):
			return d
		var r: Array = RANGES.get(key, [-1000000, 1000000])
		return clampi(roundi(value), r[0], r[1])
	if d is Dictionary:
		return (value as Dictionary).duplicate(true) if value is Dictionary else {}
	return value if value is String else d


func _save() -> void:
	_dirty = false
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(_v, "\t"))
