class_name Daylight
extends Node3D
## The clock and what it does to the light: sun, moon, stars, sky, haze and lamps, through the shipping game's own keys
## (Game.ts updateLighting, look/daylight.ts, engine/sky-phase.ts, all in data/world.json). An hour is 90 seconds.
## There is one light with a shadow: the sun by day, the moon by night. Weather leaves what it does in `sky_now`.

const HOUR_SECONDS := 90.0
const MOON_KEY := Vector3(0.166, 0.67, 0.735)
const MOON_MONTH := 8
const WARM_SHADE := Color("6b5a8c")
const DUSK_LOW := Color("f09a55")
const DUSK_TOP := Color("3a3468")
## what haze a land has when the sky is clear, and how far its own colour rules it (engine/atmosphere.ts)
const AIR := {"over": 0.0052, "kingdom": 0.0042, "hunt": 0.009, "mire": 0.022, "keep": 0.016, "waste": 0.008}

## the weather's hand on the light, each 0 to 1: weather.gd writes it
var sky_now := {"cloud": 0.0, "precip": 0.0, "storm": 0.0, "fog": 0.0, "wind": 0.25}
## a lightning stroke, dying away
var flash := 0.0
## 0 full day, 1 full night
var night := 0.0
## what lamps and windows burn at, 0 to 1
var lamps := 0.0

var env: Environment
var sun: DirectionalLight3D
var _sky := Node3D.new()
var _paint: ShaderMaterial
var _keys: Array = []
var _shares: Array = []
var _lamps: Array[Light3D] = []
var _lamp_full: PackedFloat32Array = []
var _glows: Array[StandardMaterial3D] = []
var _glow_full: PackedFloat32Array = []
var _struck := -1
var _lit := -1.0
var _drift := 0.0
var _flashing := false


func _ready() -> void:
	var t: Dictionary = GameData.table("world")
	_keys = _read(t.light)
	_shares = t.daylight
	take_over()
	_struck = int(Game.hour)
	add_to_group(&"daylight")
	Tick.add(self, 10.0)


## A land that has just come in: its own sky and sun give way to this one, which stands in the land so that whoever
## looks for the land's light finds it, and its lamps and windows are counted once.
func take_over() -> void:
	if env == null:
		_build()
	if Game.world == null:
		return
	if _sky.get_parent():
		_sky.get_parent().remove_child(_sky)
	for n: Node in Game.world.find_children("*", "WorldEnvironment", true, false):
		n.get_parent().remove_child(n)
		n.queue_free()
	_lamps.clear()
	_lamp_full.clear()
	for n: Node in Game.world.find_children("*", "Light3D", true, false):
		if n is DirectionalLight3D:
			n.get_parent().remove_child(n)
			n.queue_free()
			continue
		if not n.has_meta(&"full"):
			n.set_meta(&"full", n.light_energy)
		_lamps.append(n)
		_lamp_full.append(n.get_meta(&"full"))
	Game.world.add_child(_sky)
	_glows.clear()
	_glow_full.clear()
	for g: float in [2.6, 5.0]: # window panes and lamp glass, as Kit paints them
		_glows.append(Kit.paint(Kit.AMBER, g))
		_glow_full.append(g)
	_lit = -1.0
	settle()


func _build() -> void:
	_paint = ShaderMaterial.new()
	_paint.shader = preload("res://scripts/world/dusk_sky.gdshader")
	var sky := Sky.new()
	sky.sky_material = _paint
	sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL
	sky.radiance_size = Sky.RADIANCE_SIZE_64
	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.fog_enabled = true
	env.fog_sun_scatter = 0.18
	env.fog_sky_affect = 0.12
	env.glow_enabled = true
	env.glow_intensity = 0.5
	env.glow_bloom = 0.04
	env.ssao_enabled = true
	var we := WorldEnvironment.new()
	we.name = "Sky"
	we.environment = env
	_sky.name = "Daylight"
	_sky.add_child(we)
	sun = DirectionalLight3D.new()
	sun.name = "Sun"
	sun.top_level = true # a land may itself be turned
	sun.shadow_enabled = true
	sun.shadow_blur = 1.6
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 90.0
	_sky.add_child(sun)


func _exit_tree() -> void:
	if not _sky.is_inside_tree():
		_sky.queue_free()


## Jumps to an hour (a night slept away, a scene that wants its own light). The day moves on when the clock goes round.
func set_clock(hour: float, day := Game.day) -> void:
	Game.hour = fposmod(hour, 24.0)
	Game.day = day
	_strike()
	settle()


## The light at once, with no easing: after a jump in time or a change of land.
func settle() -> void:
	_light()


func think(dt: float) -> void:
	if Game.playing and Game.host and not get_tree().paused:
		Game.hour += dt / HOUR_SECONDS
		if Game.hour >= 24.0:
			Game.hour -= 24.0
			Game.day += 1
	_strike()
	_drift += dt * 0.004 * (0.4 + 2.0 * float(sky_now.wind))
	_light()


func _process(dt: float) -> void:
	if flash <= 0.0 and not _flashing:
		return
	flash = maxf(0.0, flash - dt * 3.2)
	_flashing = flash > 0.0
	_paint.set_shader_parameter(&"flash", flash * flash * 0.5)
	if not _flashing:
		_light()
	else:
		env.ambient_light_energy += flash * flash * 0.12


func _strike() -> void:
	var h := int(Game.hour)
	if h != _struck:
		_struck = h
		Events.hour_struck.emit(h)


## The moon tonight, 0 new to PI full, and the share of its face that is lit.
static func moon_angle(day: int, hour: float) -> float:
	var turn := posmod(day + (1 if hour >= 12.0 else 0) + 2, MOON_MONTH)
	return float(turn) / MOON_MONTH * TAU


func _light() -> void:
	var h := Game.hour
	var i := 0
	while i < _keys.size() - 2 and _keys[i + 1].h <= h:
		i += 1
	var a: Dictionary = _keys[i]
	var b: Dictionary = _keys[i + 1]
	var t := clampf((h - a.h) / (b.h - a.h), 0.0, 1.0)
	var sa: Dictionary = _shares[i]
	var sb: Dictionary = _shares[i + 1]
	var el := lerpf(a.el, b.el, t)
	var day := clampf((el + 4.0) / 14.0, 0.0, 1.0)
	night = 1.0 - day
	var morning := h < 12.0
	var azi := (h - 6.0) / 14.0 * PI
	var elr := deg_to_rad(el)
	var to_sun := Vector3(cos(azi) * cos(elr), sin(elr), -sin(azi) * cos(elr) - 0.25).normalized()
	var dusk := (_ramp(night, 0.02, 0.35) if morning else _ramp(night, 0.02, 0.4)) * (1.0 - _ramp(night, 0.68, 1.0))
	var cloud: float = sky_now.cloud
	var storm: float = sky_now.storm
	var wet: float = sky_now.precip
	var mist: float = sky_now.fog
	var phase := moon_angle(Game.day, h)
	var moonlit := (1.0 - cos(phase)) / 2.0
	var dark := _ramp(night, 0.6, 1.0)

	# the key light: the sun, and once it is under the trees the moon
	var by_moon := el <= -3.5
	var share := 1.0 - smoothstep(-9.0, -3.5, el) if by_moon else smoothstep(-3.5, 1.5, el)
	var lift := pow(2.0, lerpf(sa.ev, sb.ev, t))
	var key := lerpf(a.si, b.si, t) * lerpf(sa.sun, sb.sun, t) * lift / PI * share
	key *= lerpf(1.0, 0.45 + 0.8 * moonlit, dark)
	var grey := cloud * (0.45 + 0.55 * day)
	sun.light_energy = key * (1.0 - 0.62 * grey) * lerpf(1.25, 0.95, day) * (1.0 - 0.3 * dark)
	sun.light_color = (a.sun as Color).lerp(b.sun, t).lerp(Color("cfd6de"), grey * 0.6)
	sun.visible = sun.light_energy > 0.01
	var from := MOON_KEY if by_moon else Vector3(to_sun.x, maxf(to_sun.y, 0.06), to_sun.z)
	sun.basis = Basis.looking_at(-from.normalized(), Vector3.UP)

	# what fills the shade: the sky's own light, always leaning to violet
	var fill := (a.hs as Color).lerp(b.hs, t)
	env.ambient_light_color = fill.lerp(WARM_SHADE, 0.45 + 0.35 * dusk)
	var soft := (lerpf(a.hi, b.hi, t) * lerpf(sa.hemi, sb.hemi, t) + 0.38 * lerpf(sa.env, sb.env, t) * (0.25 + 0.75 * day)) * lift
	env.ambient_light_energy = soft * lerpf(0.95, 0.48, day) * (1.0 - 0.15 * grey - 0.1 * storm * day) * lerpf(1.0, 0.8 + 0.25 * moonlit, dark)
	env.tonemap_exposure = lerpf(a.ex, b.ex, t) * 1.08 * (1.0 - 0.1 * grey) + 0.18 * night

	# the picture of the sky
	var overcast := Color("8d959f").lerp(Color("4b5159"), storm) * (0.12 + 0.88 * day)
	var zen := (a.zen as Color).lerp(b.zen, t).lerp(DUSK_TOP, dusk * 0.6).lerp(overcast, cloud * 0.8)
	var hor := (a.hor as Color).lerp(b.hor, t).lerp(DUSK_LOW, dusk * 0.65).lerp(overcast, cloud * 0.75)
	_paint.set_shader_parameter(&"zenith", zen)
	_paint.set_shader_parameter(&"horizon", hor)
	_paint.set_shader_parameter(&"ground", hor.darkened(0.55))
	_paint.set_shader_parameter(&"sun_color", sun.light_color if not by_moon else Color.BLACK)
	_paint.set_shader_parameter(&"cloud_lit", hor.lerp(Color.WHITE, 0.45 * day).lerp(overcast * 1.25, cloud * 0.8))
	_paint.set_shader_parameter(&"cloud_dark", zen.lerp(WARM_SHADE * (0.2 + 0.8 * day), 0.5).lerp(overcast * 0.8, cloud * 0.8))
	_paint.set_shader_parameter(&"sun_dir", to_sun)
	_paint.set_shader_parameter(&"moon_dir", MOON_KEY.normalized() * Vector3(1, 0.7, 1))
	_paint.set_shader_parameter(&"moon_angle", phase)
	_paint.set_shader_parameter(&"moon", _ramp(night, 0.45, 0.9) * (1.0 - minf(1.0, cloud * 0.9)))
	_paint.set_shader_parameter(&"stars", (_ramp(night, 0.7, 1.0) if morning else _ramp(night, 0.55, 0.95)) * (1.0 - minf(1.0, cloud * 1.3)))
	_paint.set_shader_parameter(&"dusk", dusk)
	_paint.set_shader_parameter(&"cover", cloud)
	_paint.set_shader_parameter(&"drift", _drift)

	# the air between here and the trees
	var air := (a.fog as Color).lerp(b.fog, t).lerp(Color("a8728a"), 0.3 * day + 0.35 * dusk).lerp(overcast, cloud * (0.5 + 0.35 * storm))
	env.fog_light_color = air
	env.fog_light_energy = lerpf(0.75, 0.9, day)
	var haze: float = AIR.get(Game.zone, 0.006)
	env.fog_density = minf(0.04, haze * (1.0 + mist * 3.0 + wet * 0.8))

	# lamps and windows: lit as the gold leaves the sky, or when rain darkens the day
	lamps = minf(night, _ramp(night, 0.45, 0.95)) if morning else _ramp(night, 0.25, 0.8)
	lamps = maxf(lamps, minf(0.5, _ramp(wet, 0.05, 0.6) * 0.4 + storm * 0.15))
	if absf(lamps - _lit) > 0.01:
		_burn()


func _burn() -> void:
	_lit = lamps
	for i in _lamps.size():
		if is_instance_valid(_lamps[i]):
			_lamps[i].light_energy = _lamp_full[i] * lamps
			_lamps[i].visible = lamps > 0.02
	for i in _glows.size():
		_glows[i].emission_energy_multiplier = _glow_full[i] * (0.06 + 0.94 * lamps)


static func _ramp(x: float, a: float, b: float) -> float:
	return smoothstep(a, b, x)


## The keys with their colours made once.
static func _read(rows: Array) -> Array:
	var out: Array = []
	for r: Dictionary in rows:
		var k := r.duplicate()
		for c: String in ["sun", "hs", "hg", "zen", "hor", "fog"]:
			k[c] = Color(str(r[c]))
		out.append(k)
	return out
