class_name HearthSmoke
extends MultiMeshInstance3D
## The smoke of the village's chimneys, as one draw and with no particle system: a puff every 0.18 s from each, every one
## where and what it would be in the browser game (engine/home-windows.ts hearthPuff, engine/particles.ts). A home builds its
## fire up just before its window is lit, and smokes hardest while it gets up in the morning.

const PUFFS := 32 ## as many as can hang over a chimney at once: none is older than 5.76 s
const BREAKFAST := 45.0 ## seconds a home's fire smokes hard after its window goes dark

var _hour := PackedFloat32Array() ## when each home is lit, below 0 for a forge
var _woke := PackedFloat32Array() ## seconds since each got up this morning, below 0 while it sleeps
var _rising := PackedFloat32Array()
var _seen := -1.0


## Rows are [x, y, z, its home's hour].
func _init(chimneys: Array) -> void:
	name = "Smoke"
	var from := PackedVector4Array()
	for c: Array in chimneys:
		from.append(Vector4(c[0], c[1], c[2], c[3]))
		_hour.append(c[3])
		_woke.append(BREAKFAST)
		_rising.append(0.0)
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = QuadMesh.new()
	mm.instance_count = chimneys.size() * PUFFS
	mm.custom_aabb = AABB(Vector3(-40, 0, -40), Vector3(80, 22, 80))
	multimesh = mm
	var look := Look.material("smoke")
	look.set_shader_parameter(&"hearths", from)
	look.set_shader_parameter(&"rising", _rising)
	material_override = look
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	visibility_range_end = 130.0


func _process(dt: float) -> void:
	var night := PaintedDusk.evening
	var some := false
	for v in _rising:
		some = some or v > 0.0
	if night == _seen and not some:
		return
	_seen = night
	for i in _hour.size():
		if _hour[i] < 0.0:
			continue
		var due := 0.02 + 0.9 * lerpf(_hour[i], 0.25 + 0.75 * _hour[i], PaintedDusk.waking)
		if night > due + 0.12:
			_woke[i] = -1.0
		elif _woke[i] >= 0.0:
			_woke[i] = minf(BREAKFAST, _woke[i] + dt)
		elif PaintedDusk.waking > 0.0 and night < due:
			_woke[i] = 0.0
		_rising[i] = maxf(0.0, 1.0 - _woke[i] / BREAKFAST) if _woke[i] >= 0.0 else 0.0
	(material_override as ShaderMaterial).set_shader_parameter(&"rising", _rising)
