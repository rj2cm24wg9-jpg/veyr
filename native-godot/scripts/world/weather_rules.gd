class_name WeatherRules
## The shipping game's living weather (web/src/game/systems/weather.ts), number for number: the sky is a function of the
## world, its clock and the land, so everyone who shares a world works out the same rain. Parts are 0 to 1:
## {cloud, precip, storm, fog, wind}.

const BITS := 0xffffffff


static func seed_of(text: String) -> int:
	var h := 2166136261
	for i in text.length():
		h = ((h ^ text.unicode_at(i)) * 16777619) & BITS
	return h


static func _lattice(s: int, i: int) -> float:
	var h := ((s ^ ((i * 0x9e3779b1) & BITS)) * 0x85ebca6b) & BITS
	h ^= h >> 15
	h = (h * 0xc2b2ae35) & BITS
	h ^= h >> 13
	return float(h) / 4294967296.0


static func _noise(s: int, x: float) -> float:
	var i := floori(x)
	var f := x - i
	return lerpf(_lattice(s, i), _lattice(s, i + 1), f * f * (3.0 - 2.0 * f))


static func _ramp(a: float, b: float, v: float) -> float:
	var t := clampf((v - a) / (b - a), 0.0, 1.0)
	return t * t * (3.0 - 2.0 * t)


## `hours` is world time: day * 24 + the hour.
static func at(s: int, hours: float, land: Dictionary) -> Dictionary:
	var wet := float(land.wet)
	var front := _noise(s, hours / 5.0) * 0.8 + _noise(s ^ 0x51ed27, hours / 2.2) * 0.2
	var rain_at := 0.86 - wet * 0.46
	var cloud := _ramp(rain_at - 0.24, rain_at - 0.02, front)
	var precip := 0.0 if wet <= 0.0 else _ramp(rain_at, rain_at + 0.16, front)
	if land.get("floor", 0.0):
		precip = maxf(precip, land.floor)
		cloud = maxf(cloud, 0.9)
	var charge := _noise(s ^ 0x2f6b1d, hours / 3.1)
	var storm := 0.0 if wet <= 0.0 else _ramp(rain_at + 0.1, rain_at + 0.3, front) * _ramp(1.0 - land.storm, 1.35 - land.storm, charge)
	var h := fposmod(hours, 24.0)
	var dawn := _ramp(2.5, 5.0, h) * (1.0 - _ramp(7.5, 10.0, h))
	var damp := _noise(s ^ 0x7a3c95, hours / 9.0)
	var mist := dawn * _ramp(1.0 - land.fog, 1.22 - land.fog, damp) * (1.0 - precip)
	var gust := _noise(s ^ 0x13c0de, hours / 2.3)
	return {
		"cloud": maxf(cloud, maxf(precip, storm)), "precip": precip, "storm": storm, "fog": maxf(mist, precip * 0.32),
		"wind": clampf(land.wind * 0.6 + gust * 0.3 + precip * 0.22 + storm * 0.3, 0.0, 1.0),
	}


static func freezing(s: int, hours: float, land: Dictionary) -> bool:
	return land.get("cold", false) or (land.get("snap", false) and _noise(s ^ 0x00c01d, hours / 14.0) > 0.72)


static func label(w: Dictionary, cold := false) -> String:
	if w.storm > 0.45:
		return "storm"
	if w.precip > 0.12:
		return "snow" if cold else "rain"
	if w.fog > 0.45:
		return "fog"
	return "overcast" if w.cloud > 0.55 else "clear"


## What a player is told when the sky changes, or "".
static func line(from: String, to: String) -> String:
	if from == to:
		return ""
	match to:
		"storm": return "Thunder rolls. A storm is breaking."
		"rain": return "The thunder moves off. The rain keeps on." if from == "storm" else "The sky darkens. Rain is coming in."
		"snow": return "Snow begins to fall."
		"fog": return "Mist is rising off the ground."
	match from:
		"snow": return "The snow stops falling."
		"rain", "storm": return "The rain eases. The air smells of wet earth."
		"fog": return "The mist burns off."
	return ""


## Seconds to the next stroke: 6 to 16 at a storm's height, 14 to 36 while it gathers.
static func lightning_gap(storm: float, r: float) -> float:
	var s := clampf(storm, 0.0, 1.0)
	return (14.0 - 8.0 * s) + r * (22.0 - 12.0 * s)
