class_name HourLight
extends RefCounted
## What the light is at an hour of a day in a land under some weather: the browser game's own keys and sums
## (web/src/game/Game.ts updateLighting, look/daylight.ts, engine/sky-phase.ts, engine/ibl.ts). It draws nothing:
## scripts/world/painted_dusk.gd does. Colours are linear light, strengths are the browser game's units, directions point
## from the land to the light. One object is filled again and again, so asking costs nothing to clean up.

const MOON_KEY := Vector3(-0.166, 0.67, -0.735) ## where moonlight falls from: the drawn moon's bearing, but higher
const MOON_MONTH := 8
const COOL := Vector3(0.86, 0.97, 1.2) ## what the sky's blue does to the fill
const SHADE := Vector3(1.03, 0.9, 1.0) ## the violet of the shade
const NIGHT_SKY := Vector3(0.27, 0.255, 0.57) ## moon and stars, as the shade gets them
const NIGHT_TINT := Vector3(0.60382734, 0.67843137, 0.82352941)
const ENV_DAY := 0.18
const ENV_NIGHT_SHARE := 0.3
const ENV_MAX_GAIN := 6.0
const ENV_LIFT := 1.2

var night := 0.0 ## 0 full day, 1 full night
var to_sun := Vector3.UP
var key := Vector3.UP ## where the light with the shadow comes from: the sun, or the moon
var sun := Color()
var sun_i := 0.0
var sky := Color() ## the fill from above and from below, and its strength
var ground := Color()
var hemi_i := 0.0
var env_up := Color() ## the light of the sky itself: its colour overhead, and its strength
var env_i := 0.0
var fill := 0.0 ## how much of the violet is in the shade
var exposure := 1.0
var fog := Color()
var density := 0.0
var glow := Color() ## the haze looking into the sun, and how much of it shows
var glow_k := 0.0
var moon_angle := PI ## 0 new, PI full
var moon_lit := 1.0
var dome := 0.0 ## how much shows of the painted dusk, its warmth, the moon, the stars, the lamps
var dusk := 0.0
var moon := 0.0
var stars := 0.0
var lamps := 0.0
var disc := Vector4() ## the painted sun: radius, how copper, how much is seen, its glow
var disc_y := 0.0 ## the height it is painted at
var cloud := 0.0
var storm := 0.0
var mood := 0.5 ## how many fair weather clouds there are today
var morning := false
var tint := Vector3.ONE ## the grade of the finished picture
var saturation := 1.0
var contrast := 1.0
var vignette := 0.0
var bloom := 0.0
var lift := 0.0

static var _keys: Array[Dictionary] = []
static var _more: Dictionary = {}
static var _upper: Array[Color] = []


## Fills this with the light at `hour` (0 to 24) of `day` in `zone`. `woods` is whether we stand in the open forest rather
## than in the village; `weather` has cloud, precip, storm and fog from 0 to 1 (GameData.table("world").skies).
func at(hour: float, day: int, zone: String = "over", woods := false, weather: Dictionary = {}) -> HourLight:
	if _keys.is_empty():
		_read()
	var h := fposmod(hour, 24.0)
	var i := 0
	while i < _keys.size() - 2 and _keys[i + 1].h <= h:
		i += 1
	var a := _keys[i]
	var b := _keys[i + 1]
	var t := clampf((h - a.h) / (b.h - a.h), 0.0, 1.0)
	var el := lerpf(a.el, b.el, t)
	var by_day := clampf((el + 4.0) / 14.0, 0.0, 1.0)
	var turn := (h - 6.0) / 14.0 * PI
	var up := deg_to_rad(el)
	night = 1.0 - by_day
	morning = h < 12.0
	to_sun = Vector3(-cos(turn) * cos(up), sin(up), sin(turn) * cos(up) + 0.25).normalized()
	sun = (a.sun as Color).lerp(b.sun, t)
	sun_i = lerpf(a.si, b.si, t)
	sky = (a.hs as Color).lerp(b.hs, t)
	ground = (a.hg as Color).lerp(b.hg, t)
	hemi_i = lerpf(a.hi, b.hi, t)
	fog = (a.fog as Color).lerp(b.fog, t)
	exposure = lerpf(a.ex, b.ex, t)
	var air: Dictionary = _more.air.get(zone, _more.air.over)
	density = air.fog
	var court := zone == "keep" # its courts have no roof: a grey rain sky at any hour
	if court:
		sun = _more.court.sun
		sun_i = 0.45 + 0.4 * by_day
		sky = _more.court.sky
		ground = _more.court.ground
		hemi_i = 0.7 + 0.3 * by_day
		fog = _more.court.fog
		density = 0.02
		exposure = 0.95
		to_sun = Vector3(-0.3, 0.9, 0.3).normalized()
	elif zone == "over" and woods:
		density = 0.0105
		fog = fog.lerp(_more.court.woods, 0.18 * by_day)

	# the sun's own light dies as it sets, the moon's comes once that is gone
	var by_moon := el <= -3.5 and not court
	if not court:
		sun_i *= 1.0 - smoothstep(-9.0, -3.5, el) if by_moon else smoothstep(-3.5, 1.5, el)
	key = MOON_KEY.normalized() if by_moon else to_sun
	# the sun's lead over the shade, and the lens to suit it
	var room: Dictionary = _more.rooms.keep
	sun_i *= room.sun if court else lerpf(a.d_sun, b.d_sun, t)
	hemi_i *= room.hemi if court else lerpf(a.d_hemi, b.d_hemi, t)
	var blue: float = room.blue if court else lerpf(a.d_blue, b.d_blue, t)
	sky = Color(sky.r * lerpf(1.0, COOL.x, blue), sky.g * lerpf(1.0, COOL.y, blue), sky.b * lerpf(1.0, COOL.z, blue))
	fill = room.fill if court else lerpf(a.d_fill, b.d_fill, t)
	var ev: float = room.ev if court else lerpf(a.d_ev, b.d_ev, t) + float(_more.lens.get(zone, 0.0)) * by_day
	exposure *= pow(2.0, ev)
	fog = _times(fog, pow(2.0, ev * -0.35)) # the haze keeps most of its place in the picture

	var own: Variant = _more.own_air.get(zone)
	if own != null and not court:
		fog = fog.lerp(_times(own.color, lerpf(0.28, 1.0, by_day)), minf(1.0, air.fogMix + 0.18 * by_day))
		density = lerpf(own.density, air.fog, air.haze * 0.35)
	var over: Variant = _more.own_sky.get(zone)
	if over != null:
		sun = sun.lerp(over.sun, over.mix)
		sun_i *= over.dim

	# what the weather does
	cloud = weather.get("cloud", 0.0) if not court else 0.0
	storm = weather.get("storm", 0.0)
	var wet: float = weather.get("precip", 0.0)
	var mist: float = weather.get("fog", 0.0)
	var full := posmod(day + (1 if h >= 12.0 else 0) + 2, MOON_MONTH)
	moon_angle = float(full) / MOON_MONTH * TAU
	moon_lit = (1.0 - cos(moon_angle)) / 2.0
	if not court:
		var dark := smoothstep(0.6, 1.0, night)
		sun_i *= 1.0 + dark * (0.45 + 0.8 * moon_lit - 1.0)
		hemi_i *= 1.0 + dark * (0.8 + 0.25 * moon_lit - 1.0)
	if cloud > 0.01:
		var k := cloud * (0.45 + 0.55 * by_day)
		sun_i *= 1.0 - 0.62 * k
		sun = sun.lerp(_more.court.dull, k * 0.6)
		hemi_i *= 1.0 - 0.2 * k - 0.1 * storm * by_day
		fog = fog.lerp(_times((_more.court.grey as Color).lerp(_more.court.black, storm), 0.12 + 0.88 * by_day), minf(1.0, cloud * (0.5 + 0.35 * storm)))
		exposure *= 1.0 - 0.1 * k
	if mist > 0.01 or wet > 0.01:
		fog = fog.lerp(_times((_more.court.mist as Color).lerp(_more.court.murk, storm), 0.15 + 0.85 * by_day), minf(0.6, mist * 0.6))
		density = maxf(density, minf(0.04, density * (1.0 + mist * 2.4 + wet * 0.7)))

	# what is drawn in the sky
	var clear := 1.0 - minf(1.0, cloud * 1.3)
	dome = smoothstep(0.02, 0.6 if morning else 0.62, night)
	dusk = smoothstep(0.02, 0.35 if morning else 0.4, night) * (1.0 - smoothstep(0.68, 1.0, night))
	moon = smoothstep(0.45, 0.9, night) * (1.0 - minf(1.0, cloud * 0.9))
	stars = (smoothstep(0.7, 1.0, night) if morning else smoothstep(0.55, 0.95, night)) * clear
	lamps = minf(night, smoothstep(0.45, 0.95, night)) if morning else smoothstep(0.25, 0.8, night)
	if not court:
		lamps = maxf(lamps, minf(0.5, smoothstep(0.05, 0.6, wet) * 0.4 + storm * 0.15))
	var low := 1.0 - smoothstep(0.01, 0.15, to_sun.y)
	disc = Vector4(0.026 + 0.05 * low, low, (1.0 - smoothstep(0.17, 0.24, to_sun.y)) * smoothstep(-0.095, -0.065, to_sun.y) * clear,
		(1.0 - smoothstep(0.12, 0.26, to_sun.y)) * smoothstep(-0.13, -0.04, to_sun.y) * clear)
	disc_y = sin(minf(1.2, asin(to_sun.y) * 2.0 + 0.18))
	var hours := day * 24.0 + h
	mood = 0.5 + 0.3 * sin(hours * 0.31) + 0.2 * sin(hours * 0.83 + 2.0)

	# the light of the sky itself, held at one level whatever its colour is
	if court: # by a photographed one
		env_i = ENV_DAY * room.env
		env_up = _more.hdr_color
	else:
		var row := h * 4.0
		env_up = _times(_upper[int(row)].lerp(_upper[mini(int(row) + 1, _upper.size() - 1)], row - int(row)), minf(1.0, pow(exposure, -0.85)))
		if cloud > 0.02:
			env_up = env_up.lerp(deck(), minf(1.0, cloud * 0.94 + storm * 0.06))
		env_up = Color(env_up.r + NIGHT_SKY.x * night, env_up.g + NIGHT_SKY.y * night, env_up.b + NIGHT_SKY.z * night)
		var mean := (_bright(env_up) + _bright(ground) * hemi_i) / 2.0
		var rise := smoothstep(0.0, 0.5, by_day)
		env_i = ENV_DAY * lerpf(ENV_NIGHT_SHARE, 1.0, rise) * minf(ENV_MAX_GAIN, _more.hdr_mean / mean) * lerpf(1.0, ENV_LIFT, rise) * lerpf(a.d_env, b.d_env, t)

	# haze lights up round a low sun
	var warm := fog.lerp(sun, 0.7)
	glow = _times(warm, 1.15)
	glow_k = 0.7 * by_day * (1.0 - 0.7 * smoothstep(0.1, 0.85, to_sun.y)) * (1.0 - 0.8 * cloud)

	var g: Dictionary = _more.grades.get(zone, _more.grades.over)
	var ng := smoothstep(0.5, 1.0, night)
	var toned := (g.tint as Color).lerp(_more.court.night, ng)
	if wet > 0.05:
		var c: Color = _more.court.rain
		var w: Color = air.weatherTint
		toned = toned.lerp(Color(toned.r * c.r * w.r, toned.g * c.g * w.g, toned.b * c.b * w.b), minf(1.0, wet))
	toned = toned.linear_to_srgb()
	tint = Vector3(toned.r, toned.g, toned.b)
	saturation = lerpf(g.sat, g.sat * 0.82, ng)
	contrast = lerpf(g.contrast, 1.02, ng)
	vignette = lerpf(g.vignette, minf(0.42, g.vignette + 0.1), ng)
	bloom = lerpf(g.bloom, g.bloom * 0.65, ng)
	lift = lerpf(g.lift, 0.0, ng) - (0.012 * wet if wet > 0.05 else 0.0)
	return self


## The grey of a covered sky.
func deck() -> Color:
	return (_more.court.grey as Color).lerp(_more.court.black, minf(1.0, storm)).lerp(_more.court.deck_night, minf(1.0, night * 1.05)).lerp(_more.court.deck_dusk, dusk * 0.55)


## Whether a place of the first land, on this game's map, lies in the open forest.
static func in_woods(at_: Vector3) -> bool:
	if _keys.is_empty():
		_read()
	var x := -at_.x
	var z := -at_.z
	var v: Array = _more.forest.village
	return x <= _more.forest.river and Vector2(x - v[0], z - v[1]).length() >= v[2] and not (x > 40.0 and z < 30.0)


## Goes a step toward `to`: `k` for the light, `air` for the haze's colour and the lens, `thick` for its thickness, `film` for
## the grade. Says whether anything is still on its way.
func ease_to(to: HourLight, k: float, air: float, thick: float, film: float) -> bool:
	var gap := absf(to.sun_i - sun_i) + absf(to.hemi_i - hemi_i) + absf(to.exposure - exposure) + absf(to.density - density) * 50.0 + absf(to.env_i - env_i) + _apart(to.sun, sun) + _apart(to.sky, sky) \
		+ _apart(to.fog, fog) + _apart(to.ground, ground) + to.to_sun.distance_to(to_sun) + to.key.distance_to(key) + to.tint.distance_to(tint) + absf(to.saturation - saturation) + absf(to.contrast - contrast) \
		+ absf(to.cloud - cloud) + absf(to.night - night) + absf(to.vignette - vignette) + absf(to.mood - mood) + absf(to.moon_angle - moon_angle)
	var near := gap < 0.0005
	if near:
		if gap == 0.0:
			return false
		k = 1.0
		air = 1.0
		thick = 1.0
		film = 1.0
	sun_i = lerpf(sun_i, to.sun_i, k)
	hemi_i = lerpf(hemi_i, to.hemi_i, k)
	env_i = lerpf(env_i, to.env_i, k)
	env_up = env_up.lerp(to.env_up, k)
	sun = sun.lerp(to.sun, k)
	sky = sky.lerp(to.sky, k)
	ground = ground.lerp(to.ground, k)
	fill = lerpf(fill, to.fill, k)
	to_sun = _swing(to_sun, to.to_sun, k)
	key = to.key # the sun is out when the moon takes over, so nobody sees the light change places
	for p: StringName in EASED:
		set(p, lerpf(get(p), to.get(p), k))
	disc = disc.lerp(to.disc, k)
	moon_angle = to.moon_angle
	moon_lit = to.moon_lit
	morning = to.morning
	fog = fog.lerp(to.fog, air)
	exposure = lerpf(exposure, to.exposure, air)
	density = lerpf(density, to.density, thick)
	glow = glow.lerp(to.glow, air)
	glow_k = lerpf(glow_k, to.glow_k, k)
	tint = tint.lerp(to.tint, film)
	saturation = lerpf(saturation, to.saturation, film)
	contrast = lerpf(contrast, to.contrast, film)
	vignette = lerpf(vignette, to.vignette, film)
	bloom = lerpf(bloom, to.bloom, film)
	lift = lerpf(lift, to.lift, film)
	return true


const EASED: Array[StringName] = [&"night", &"dome", &"dusk", &"moon", &"stars", &"lamps", &"disc_y", &"cloud", &"storm", &"mood"]


## A colour of the picture after three's tone curve, graded: engine/post.ts, without what is left to the lens (sharpness, grain).
static func graded(c: Vector3, tint_: Vector3, sat: float, con: float, lift_: float) -> Vector3:
	const W := Vector3(0.2126, 0.7152, 0.0722)
	const PIVOT := 0.4
	c *= tint_
	var l := c.dot(W)
	c = Vector3(l, l, l).lerp(c, sat)
	var sh := 1.0 - smoothstep(0.0, 0.42, l)
	c += Vector3(0.024, 0.021, 0.034) * sh * sh + c * sh * 0.08
	var l1 := c.dot(W)
	var kept := c * maxf(0.0, (l1 - PIVOT) * con + PIVOT) / maxf(l1, 0.001)
	c = ((c - Vector3.ONE * PIVOT) * con + Vector3.ONE * PIVOT).lerp(kept, 0.8 * (1.0 - smoothstep(0.15, 0.5, l1))) + Vector3.ONE * lift_
	c += Vector3(0.004, -0.01, 0.018).lerp(Vector3(0.018, 0.008, -0.016), smoothstep(0.15, 0.85, c.dot(W)))
	return c.clamp(Vector3.ZERO, Vector3.ONE)


static func _swing(a: Vector3, b: Vector3, k: float) -> Vector3:
	return b if k >= 1.0 else a.lerp(b, k).normalized()


static func _apart(a: Color, b: Color) -> float:
	return absf(a.r - b.r) + absf(a.g - b.g) + absf(a.b - b.b)


static func _times(c: Color, k: float) -> Color:
	return Color(c.r * k, c.g * k, c.b * k)


static func _bright(c: Color) -> float:
	return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b


static func _hex(s: String) -> Color:
	return Color(s).srgb_to_linear()


static func _read() -> void:
	var world := GameData.table("world")
	for i in (world.light as Array).size():
		var r: Dictionary = (world.light[i] as Dictionary).duplicate()
		for c: String in ["sun", "hs", "hg", "fog"]:
			r[c] = _hex(r[c])
		for c: String in ["sun", "hemi", "env", "ev", "blue", "fill"]:
			r["d_" + c] = world.daylight[i][c]
		_keys.append(r)
	_more = GameData.table("hour").duplicate(true)
	for z: Dictionary in _more.air.values():
		z.weatherTint = _hex(z.weatherTint)
	for z: Dictionary in _more.own_air.values():
		z.color = _hex(z.color)
	for z: Dictionary in _more.own_sky.values():
		z.sun = _hex(z.sun)
	for z: Dictionary in _more.grades.values():
		z.tint = _hex(z.tint)
	_more.hdr_color = Color(_more.hdr_color[0], _more.hdr_color[1], _more.hdr_color[2])
	for c: Array in _more.sky_upper:
		_upper.append(Color(c[0], c[1], c[2]))
	# colours updateLighting and engine/sky.ts name in passing
	_more.court = {}
	for c: Array in [["sun", "c8d0dc"], ["sky", "9aa4b4"], ["ground", "2a2a30"], ["fog", "3a4048"], ["woods", "8a9068"], ["dull", "cfd6de"], ["grey", "8d959f"], ["black", "4b5159"], ["mist", "9aa2a8"],
			["murk", "646b74"], ["night", "9aadd2"], ["rain", "dde6f0"], ["deck_night", "0c0e13"], ["deck_dusk", "4a3f66"]]:
		_more.court[c[0]] = _hex(c[1])
