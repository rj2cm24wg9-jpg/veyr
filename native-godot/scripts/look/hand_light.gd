class_name HandLight
extends OmniLight3D
## The warm light a traveller carries, as in the browser game (web/src/game/Game.ts, lantern): nothing by day, some of it as
## night comes, and all of it where there is no sky. It has no shadow.

const FULL := 7.0 / PI ## three.js counts light PI times larger
const BY_NIGHT := 0.45

var under := 0.0 ## how far under the ground its bearer is, 0 to 1 (CaveDark)


func _init() -> void:
	name = "HandLight"
	light_color = Color("ffc890")
	light_energy = 0.0
	omni_range = 13.0
	omni_attenuation = 1.3
	position = Vector3(0, 2.1, 0)
	visible = false


func _process(dt: float) -> void:
	var to := FULL * lerpf(BY_NIGHT * PaintedDusk.night, 1.0, under)
	if absf(to - light_energy) < 0.002:
		return
	light_energy = lerpf(light_energy, to, minf(1.0, dt * 3.0))
	if absf(to - light_energy) < 0.002:
		light_energy = to
	visible = light_energy > 0.0
