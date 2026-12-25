class_name Sway
## Paint for what moves in the wind: one shared material for each colour, told of the weather by weather.gd.

const LOOK := preload("res://scripts/world/sway.gdshader")

static var _mats: Dictionary = {}


## `bend`: how far it leans for each metre of its height in a gale. Grass leans more than a tree.
static func paint(color: Color, bend := 0.035) -> ShaderMaterial:
	var key := [color, bend]
	if not _mats.has(key):
		var m := ShaderMaterial.new()
		m.shader = LOOK
		m.set_shader_parameter(&"paint", color)
		m.set_shader_parameter(&"bend", bend)
		_mats[key] = m
	return _mats[key]


static func tell(what: StringName, value: float) -> void:
	for m: ShaderMaterial in _mats.values():
		m.set_shader_parameter(what, value)
