class_name CaveDark
extends Node
## Under the ground it is dark: as the hero goes down, the camera's own copy of the land's light turns into the web game's
## gloom and the cave's own air, and past the first bend neither sun nor sky is there at all.

const GLOOM := Color(0.2, 0.19, 0.26) ## the dimmest any rock gets, in light (cave.ts)
const DEEP_AIR := {"fog": Color("1c1a20"), "density": 0.026}
const FROM := 2.0 ## metres of ground overhead where it begins
const FULL := 7.0
const DIM := 0.55 ## how much of the gloom is given, by eye against the web game's caves

var hero: VillageHero
var land: LandSite
var air: Dictionary = DEEP_AIR ## of the cave the hero is in
var dark := 0.0
var _outside: Environment
var _inside: Environment
var _sun: DirectionalLight3D
var _marks: Array[Node] = [] ## the big marks of the land (LandMarks): their feet reach down into the caves


func _ready() -> void:
	Settings.changed.connect(func(_id: String) -> void: _give_back())


func _process(dt: float) -> void:
	var here := hero.global_position
	var under := land.land.height(here.x, here.z) - here.y if land.is_below(here) else 0.0
	var to := smoothstep(FROM, FULL, under)
	dark = move_toward(dark, to, dt * 1.2) if absf(to - dark) < 0.9 else to # set down somewhere else, it is so at once
	if dark <= 0.0:
		if _inside:
			_give_back()
		return
	if _inside == null:
		_take()
	if _inside == null:
		return
	_inside.ambient_light_color = _outside.ambient_light_color.lerp(GLOOM.linear_to_srgb(), dark)
	_inside.ambient_light_energy = lerpf(_outside.ambient_light_energy, DIM, dark)
	_inside.fog_light_color = _outside.fog_light_color.lerp(air.fog, dark)
	_inside.fog_density = lerpf(_outside.fog_density, air.density, dark)
	_inside.fog_sun_scatter = lerpf(_outside.fog_sun_scatter, 0.0, dark)
	_inside.background_color = air.fog
	_inside.background_mode = Environment.BG_COLOR if dark >= 1.0 else _outside.background_mode
	if is_instance_valid(_sun):
		_sun.visible = dark < 1.0
	_show_marks(dark < 1.0)


func _take() -> void:
	_outside = hero.get_world_3d().environment
	if _outside == null:
		return
	_inside = _outside.duplicate()
	_inside.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	_inside.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	hero.camera.environment = _inside
	for l: DirectionalLight3D in get_tree().root.find_children("*", "DirectionalLight3D", true, false):
		if l.visible:
			_sun = l
			break
	_marks = get_tree().root.find_children("*", "LandMarks", true, false)


func _give_back() -> void:
	if _inside:
		hero.camera.environment = null
		_inside = null
	if is_instance_valid(_sun):
		_sun.visible = true
	_sun = null
	_show_marks(true)
	_marks.clear()


func _show_marks(on: bool) -> void:
	for m: Variant in _marks:
		if is_instance_valid(m):
			m.visible = on
