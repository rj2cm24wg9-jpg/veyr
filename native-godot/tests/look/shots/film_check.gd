extends Node3D
## Patches of known light, seen through the lens, the grade and the dark corners of scripts/world/painted_dusk.gd, against what
## the browser game's own formulas (three's ACES, engine/post.ts) make of them. Needs a screen (or xvfb):
##   godot --path native-godot res://tests/look/shots/film_check.tscn

const LIGHTS: Array[float] = [0.01, 0.03, 0.08, 0.18, 0.4, 0.8, 1.6]
const TINTS: Array[Color] = [Color(1, 1, 1), Color(1, 0.55, 0.3), Color(0.35, 0.55, 1), Color(0.45, 0.8, 0.3), Color(0.6, 0.4, 0.8)]


func _ready() -> void:
	var dusk := PaintedDusk.new()
	add_child(dusk)
	dusk._env.glow_enabled = false
	dusk._env.fog_enabled = false
	dusk._env.background_mode = Environment.BG_COLOR
	dusk._stars.mesh = null
	var eye := Camera3D.new()
	eye.projection = Camera3D.PROJECTION_ORTHOGONAL
	eye.size = 5.0
	eye.position.z = 5.0
	add_child(eye)
	eye.make_current()
	for i in LIGHTS.size():
		for k in TINTS.size():
			var m := ShaderMaterial.new()
			m.shader = Shader.new()
			m.shader.code = "shader_type spatial; render_mode unshaded; uniform vec3 c; void fragment() { ALBEDO = c; }"
			m.set_shader_parameter("c", _light(i, k))
			var n := MeshInstance3D.new()
			n.mesh = QuadMesh.new()
			n.material_override = m
			n.position = Vector3(i - 3, k - 2, 0)
			add_child(n)
	var worst := 0.0
	for hour: float in [13.0, 18.6, 21.8]:
		Game.hour = hour
		Game.day = 0
		for i in 8:
			await get_tree().process_frame
		await RenderingServer.frame_post_draw
		var seen := get_viewport().get_texture().get_image()
		var l := dusk.light
		var most := 0.0
		var sum := 0.0
		for i in LIGHTS.size():
			for k in TINTS.size():
				var at := eye.unproject_position(Vector3(i - 3, k - 2, 0))
				var c := seen.get_pixelv(Vector2i(at))
				var want := HourLight.graded(_srgb(_aces(_light(i, k) * l.exposure / 0.6)), l.tint, l.saturation, l.contrast, l.lift)
				var uv := at / Vector2(seen.get_size())
				want *= 1.0 - l.vignette * smoothstep(0.2, 0.85, ((uv - Vector2(0.5, 0.5)) * Vector2(1.15, 1.0)).length())
				var page := 0.45 * clampf(((uv - Vector2(0.5, 0.5)).length() * sqrt(2.0) - 0.55) / 0.45, 0.0, 1.0) # .vm-vignette
				want = want.lerp(Vector3(10, 6, 4) / 255.0, page)
				var off := (Vector3(c.r, c.g, c.b) - want).abs()
				sum += (off.x + off.y + off.z) / 3.0
				most = maxf(most, maxf(off.x, maxf(off.y, off.z)))
				if k == 0:
					print("  %5.2f h, light %.2f: %.3f %.3f %.3f, the browser game %.3f %.3f %.3f" % [hour, LIGHTS[i], c.r, c.g, c.b, want.x, want.y, want.z])
		print("%5.2f h: %.1f steps of 255 apart in the mean, %.1f at most" % [hour, sum * 255.0 / (LIGHTS.size() * TINTS.size()), most * 255.0])
		worst = maxf(worst, most)
	print("RESULT %s" % ("PASS" if worst < 6.0 / 255.0 else "FAIL"))
	get_tree().quit()


static func _light(i: int, k: int) -> Vector3:
	return Vector3(TINTS[k].r, TINTS[k].g, TINTS[k].b) * LIGHTS[i]


static func _aces(c: Vector3) -> Vector3:
	var v := Vector3(Vector3(0.59719, 0.35458, 0.04823).dot(c), Vector3(0.076, 0.90834, 0.01566).dot(c), Vector3(0.0284, 0.13383, 0.83777).dot(c))
	v = (v * (v + Vector3.ONE * 0.0245786) - Vector3.ONE * 0.000090537) / (v * (0.983729 * v + Vector3.ONE * 0.432951) + Vector3.ONE * 0.238081)
	return Vector3(Vector3(1.60475, -0.53108, -0.07367).dot(v), Vector3(-0.10208, 1.10813, -0.00605).dot(v), Vector3(-0.00327, -0.07276, 1.07602).dot(v)).clamp(Vector3.ZERO, Vector3.ONE)


static func _srgb(c: Vector3) -> Vector3:
	var o := Color(c.x, c.y, c.z).linear_to_srgb()
	return Vector3(o.r, o.g, o.b)
