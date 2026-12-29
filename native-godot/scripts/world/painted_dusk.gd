class_name PaintedDusk
extends Node3D
## The light: a low amber sun, violet in everything it does not reach, and a sky in the shipping game's dusk colours
## (web/src/game/engine/sky-dusk.ts).

const SKY_TOP := Color("2f2e62")
const SKY_LOW := Color("f09a55")
const SHADE := Color("6b5a8c")
const SUN := Color("ffb066")

var _env: Environment
var _sun: DirectionalLight3D
var _sky_paint: ProceduralSkyMaterial
## The world's hour, as the web game keeps it (Game.ts): a new game begins at 6.6, an hour lasts
## 90 seconds of play and a day 36 minutes. The cold open cuts it to 23.5 on the Kingsroad and
## 7.5 on waking, as cutClock does. Main decides when it runs; the hour and the day are kept in
## the save, as the web realm keeps its world's (vm_worlds: day begins at 1, vm_tick counts
## midnights, vm_rest counts an evening slept through). A day of 0 is a journey from before the
## count was kept: it is never shown and never guessed at.
const HOUR_SECONDS := 90.0
const TITLE_HOUR := 8.2 ## the light the title stands in, whatever the world's hour (updateLighting)
const MOON_MONTH := 8 ## nights from one full moon to the next (web engine/sky-phase.ts)
## Where the moon's key light hangs (web look/daylight.ts MOON_KEY, the drawn moon's bearing but
## higher, over the trees), turned half round with the village as every web position here is.
const MOON_KEY := Vector3(-0.166, 0.67, -0.735)
## The fill at blue 1: what the sky's light does to a colour (web look/daylight.ts SKY_FILL).
const SKY_FILL := Vector3(0.86, 0.97, 1.2)
var hour := 6.6
var day := 1 ## the world's day, as the web realm keeps it; 0 where an older journey never kept one
var _lit := -1.0 ## the hour the light is showing: the title's, while the title stands
var sun_out := false ## the deep puts the sun out; the clock running must not light it again


func _init() -> void:
	name = "PaintedDusk"
	var sky_paint := ProceduralSkyMaterial.new()
	sky_paint.sky_top_color = SKY_TOP
	sky_paint.sky_horizon_color = SKY_LOW
	sky_paint.sky_curve = 0.22
	sky_paint.ground_bottom_color = Color("2a2440")
	sky_paint.ground_horizon_color = SKY_LOW
	sky_paint.sun_angle_max = 14.0
	sky_paint.sun_curve = 0.12
	var sky := Sky.new()
	sky.sky_material = sky_paint
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	# violet, not the sky's own average, is what fills the shade
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = SHADE
	env.ambient_light_energy = 0.75
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.05
	env.fog_enabled = true
	env.fog_light_color = Color("a8728a")
	env.fog_density = 0.006
	env.fog_sun_scatter = 0.25
	env.fog_sky_affect = 0.15
	env.glow_enabled = true
	env.glow_intensity = 0.5
	env.glow_bloom = 0.04
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)
	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.rotation_degrees = Vector3(-20, -118, 0)
	sun.light_color = SUN
	sun.light_energy = 1.9
	sun.shadow_enabled = true
	sun.shadow_blur = 1.6
	if RenderingServer.get_current_rendering_method() == "gl_compatibility":
		sun.shadow_normal_bias = 6.0 # with the usual 2 the low sun draws stripes on flat ground there
	add_child(sun)
	_env = env
	_sun = sun
	_sky_paint = sky_paint


## The clock runs: dt seconds of play move the hour on, round the day, and the light follows.
## The sky is repainted only when the hour has moved a hundredth (about a second of play):
## repainting it every frame is the dearest thing in the light, and nobody sees a hundredth.
func advance(dt: float) -> void:
	var moved := hour + dt / HOUR_SECONDS
	if day > 0:
		day += int(floorf(moved / 24.0)) # midnights passed, as vm_tick counts them
	hour = fposmod(moved, 24.0)
	if absf(fposmod(hour - _lit + 12.0, 24.0) - 12.0) >= 0.01:
		_look(hour)


## The light at an hour of the web game's day (data/day_keys.json, its TIME_KEYS), eased between the
## two keys either side as updateLighting does, and the clock stands at that hour.
func set_hour(h: float) -> void:
	hour = fposmod(h, 24.0)
	_look(hour)


## The light at an hour, without moving the clock: the title stands in its own morning.
func look_at_hour(h: float) -> void:
	_look(h)


func _look(h: float) -> void:
	var keys: Array = GameData.rows("day_keys")
	var i := 0
	while i < keys.size() - 2 and float(keys[i + 1].h) <= h:
		i += 1
	var a: Dictionary = keys[i]
	var b: Dictionary = keys[i + 1]
	var t := clampf((h - float(a.h)) / (float(b.h) - float(a.h)), 0.0, 1.0)
	_lit = h
	# After dark the key light is the moon (web look/daylight.ts keyShare, engine/sky-phase.ts
	# moonPhase/moonlight): the sun's share dies as it sets, the moon's comes once that is gone, so
	# the change of hands happens while neither shines and nothing pops. The phase follows the
	# world's day — a new world's first night is full, an older journey with no day kept reads as
	# the web solo game reads its missing day, 0 — and a new moon leaves the lamps to do the work
	# while a full one is a little brighter than the old fixed night. By day both factors are 1.
	var el_deg := lerpf(float(a.el), float(b.el), t)
	var share := key_share(el_deg)
	var moon := moonlight(moon_phase(day, h).lit, 1.0 - clampf((el_deg + 4.0) / 14.0, 0.0, 1.0))
	# On Balanced and above the sun is given its lead back over the shade and the lens opens to
	# suit (web look/daylight.ts, quality above Low; Performance is this game's Low, and the deep
	# keeps its own gloom as a roofed place does). The env share and the violet shade fill have no
	# counterpart here — the ambient is a colour, not a sky capture, and there is no shade shader —
	# so those two stay recorded missing rather than folded into the ambient twice.
	var d := daylight(h) if Settings.preset_name() != "performance" and not sun_out else {"sun": 1.0, "hemi": 1.0, "ev": 0.0, "blue": 0.0}
	_sun.light_color = _key_colour(a, b, "sun", t)
	_sun.light_energy = lerpf(float(a.si), float(b.si), t) * share.k * float(d.sun) * moon.key
	var fill := _key_colour(a, b, "hs", t)
	_env.ambient_light_color = fill.lerp(Color(fill.r * SKY_FILL.x, fill.g * SKY_FILL.y, fill.b * SKY_FILL.z), float(d.blue))
	_env.ambient_light_energy = lerpf(float(a.hi), float(b.hi), t) * float(d.hemi) * moon.fill
	_sky_paint.sky_top_color = _key_colour(a, b, "zen", t)
	_sky_paint.sky_horizon_color = _key_colour(a, b, "hor", t)
	_sky_paint.ground_horizon_color = _key_colour(a, b, "hor", t)
	# the haze keeps most of its place in the picture when the lens opens
	var fog := _key_colour(a, b, "fog", t)
	var fog_k := pow(2.0, float(d.ev) * -0.35)
	_env.fog_light_color = Color(fog.r * fog_k, fog.g * fog_k, fog.b * fog_k)
	_env.tonemap_exposure = lerpf(float(a.ex), float(b.ex), t) * pow(2.0, float(d.ev)) * Settings.part("brightness")
	# where the web sun stands at this hour: azimuth round the day, elevation from the keys; after
	# dark the same light stands where the moon hangs instead of under the ground, so moonlight
	# reaches what faces up. In the deep the sun stays put out either way.
	var el := deg_to_rad(el_deg)
	var azi := ((h - 6.0) / 14.0) * PI
	var toward := MOON_KEY.normalized() if share.moon else Vector3(cos(azi) * cos(el), sin(el), -sin(azi) * cos(el) - 0.25).normalized()
	_sun.visible = not sun_out
	if is_inside_tree():
		_sun.look_at_from_position(Vector3.ZERO, -toward)


## The Medium-and-above shares at hour `h` (web look/daylight.ts daylight, exported in
## data/world.json): shares of the plain sun and hemisphere light, stops of exposure over the
## plain keys, and how much of the sky's blue the fill takes on, eased between the keys.
static func daylight(h: float) -> Dictionary:
	var keys: Array = GameData.table("world").daylight
	var i := 0
	while i < keys.size() - 2 and float(keys[i + 1].h) <= h:
		i += 1
	var a: Dictionary = keys[i]
	var b: Dictionary = keys[i + 1]
	var t := clampf((h - float(a.h)) / (float(b.h) - float(a.h)), 0.0, 1.0)
	var out := {}
	for k in ["sun", "hemi", "env", "ev", "blue", "fill"]:
		out[k] = lerpf(float(a[k]), float(b[k]), t)
	return out


## Shares of the key light at a sun `el` degrees high (web look/daylight.ts keyShare).
static func key_share(el: float) -> Dictionary:
	if el > -3.5:
		return {"moon": false, "k": _ramp(el, -3.5, 1.5)}
	return {"moon": true, "k": 1.0 - _ramp(el, -9.0, -3.5)}


## The moon over a world, from its day count and hour (web engine/sky-phase.ts moonPhase): a night
## runs noon to noon, so the shape never changes at midnight. `lit` is the share of the face lit.
static func moon_phase(on_day: int, h: float) -> Dictionary:
	var night := on_day + (1 if h >= 12.0 else 0)
	var age := ((night + 2) % MOON_MONTH + MOON_MONTH) % MOON_MONTH
	var angle := float(age) / MOON_MONTH * TAU
	return {"angle": angle, "lit": (1.0 - cos(angle)) / 2.0}


## What the moon does to the night's own light (web engine/sky-phase.ts moonlight): factors for the
## key light and the sky fill, both 1 by day.
static func moonlight(lit: float, night: float) -> Dictionary:
	var k := _ramp(night, 0.6, 1.0)
	return {"key": 1.0 + k * (0.45 + 0.8 * lit - 1.0), "fill": 1.0 + k * (0.8 + 0.25 * lit - 1.0)}


static func _ramp(x: float, a: float, b: float) -> float:
	var t := clampf((x - a) / (b - a), 0.0, 1.0)
	return t * t * (3.0 - 2.0 * t)


func _key_colour(a: Dictionary, b: Dictionary, field: String, t: float) -> Color:
	return _rgb(int(a[field])).lerp(_rgb(int(b[field])), t)


func _rgb(v: int) -> Color:
	return Color8((v >> 16) & 255, (v >> 8) & 255, v & 255)


func _ready() -> void:
	set_hour(hour)
	_apply()
	Settings.changed.connect(func(id: String) -> void:
		if id in ["preset", "brightness"]:
			_apply())


func _apply() -> void:
	var p := Settings.preset()
	_env.ssao_enabled = p.ssao
	if _lit >= 0.0:
		_look(_lit) # brightness moved: this hour's own exposure, scaled
	_sun.directional_shadow_max_distance = p.shadow_far
	_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS if p.shadow_splits == 4 else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
