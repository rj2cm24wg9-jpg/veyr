class_name Weather
## The weather over a land as a function of its world and the hour, so that everybody in a shared world sees the same sky
## without a message (web/src/game/systems/weather.ts). A sky is {cloud, precip, storm, fog, wind}, each 0..1.

const PARTS: Array[String] = ["cloud", "precip", "storm", "fog", "wind"]


static func clear() -> Dictionary:
	return {"cloud": 0.0, "precip": 0.0, "storm": 0.0, "fog": 0.0, "wind": 0.25}


## A world's own weather: the same text always gives the same number.
static func seed_of(text: String) -> int:
	var h := 2166136261
	for i in text.length():
		h = ((h ^ text.unicode_at(i)) * 16777619) & 0xffffffff
	return h


static func _lattice(seed_: int, i: int) -> float:
	var h := ((seed_ ^ ((i * 0x9e3779b1) & 0xffffffff)) * 0x85ebca6b) & 0xffffffff
	h ^= h >> 15
	h = (h * 0xc2b2ae35) & 0xffffffff
	h ^= h >> 13
	return h / 4294967296.0


static func _noise(seed_: int, x: float) -> float:
	var i := floori(x)
	var f := x - i
	return lerpf(_lattice(seed_, i), _lattice(seed_, i + 1), f * f * (3.0 - 2.0 * f))


## `hours` is world time: day * 24 + hour.
static func at(seed_: int, hours: float, climate: Dictionary) -> Dictionary:
	var wet: float = climate["wet"]
	var front := _noise(seed_, hours / 5.0) * 0.8 + _noise(seed_ ^ 0x51ed27, hours / 2.2) * 0.2
	var rain_at := 0.86 - wet * 0.46
	var cloud := smoothstep(rain_at - 0.24, rain_at - 0.02, front)
	var precip := 0.0 if wet <= 0.0 else smoothstep(rain_at, rain_at + 0.16, front)
	if climate.get("floor", 0.0):
		precip = maxf(precip, climate["floor"])
		cloud = maxf(cloud, 0.9)
	var charge := _noise(seed_ ^ 0x2f6b1d, hours / 3.1)
	var storm := (0.0 if wet <= 0.0 else smoothstep(rain_at + 0.1, rain_at + 0.3, front)) * smoothstep(1.0 - float(climate["storm"]), 1.35 - float(climate["storm"]), charge)
	var hod := fposmod(hours, 24.0)
	var dawn := smoothstep(2.5, 5.0, hod) * (1.0 - smoothstep(7.5, 10.0, hod))
	var damp := _noise(seed_ ^ 0x7a3c95, hours / 9.0)
	var mist := dawn * smoothstep(1.0 - float(climate["fog"]), 1.22 - float(climate["fog"]), damp) * (1.0 - precip)
	var gust := _noise(seed_ ^ 0x13c0de, hours / 2.3)
	return {"cloud": maxf(cloud, maxf(precip, storm)), "precip": precip, "storm": storm, "fog": maxf(mist, precip * 0.32),
		"wind": clampf(float(climate["wind"]) * 0.6 + gust * 0.3 + precip * 0.22 + storm * 0.3, 0.0, 1.0)}


static func freezing(seed_: int, hours: float, climate: Dictionary) -> bool:
	return climate.get("cold", false) or (climate.get("snap", false) and _noise(seed_ ^ 0x00c01d, hours / 14.0) > 0.72)


static func label(w: Dictionary, cold := false) -> String:
	if w["storm"] > 0.45:
		return "storm"
	if w["precip"] > 0.12:
		return "snow" if cold else "rain"
	return "fog" if w["fog"] > 0.45 else "overcast" if w["cloud"] > 0.55 else "clear"


## What a player is told when the sky changes; empty when it is not worth a line.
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


## A fixed sky for a test or a scripted scene.
static func fixed(what: String) -> Dictionary:
	match what:
		"overcast": return {"cloud": 0.85, "precip": 0.0, "storm": 0.0, "fog": 0.1, "wind": 0.4}
		"rain": return {"cloud": 0.95, "precip": 0.7, "storm": 0.0, "fog": 0.25, "wind": 0.5}
		"snow": return {"cloud": 0.9, "precip": 0.7, "storm": 0.0, "fog": 0.3, "wind": 0.35}
		"storm": return {"cloud": 1.0, "precip": 1.0, "storm": 1.0, "fog": 0.3, "wind": 0.95}
		"fog": return {"cloud": 0.5, "precip": 0.0, "storm": 0.0, "fog": 0.95, "wind": 0.1}
	return clear()
