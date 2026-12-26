class_name Regions
## The parts of the land and what they are called (web: world/layout.ts regionAt, Game.ts regionTitle). Places are the web's.

const AGAIN := 90000 ## a name is not told again so soon, in milliseconds
const LONG := 4.2

var here := ""

var _told: Dictionary[String, int] = {}


static func at(x: float, z: float) -> String:
	var l: Dictionary = GameData.table("layout").layout
	if x > l.DUN_X - 100.0:
		return "nursery" if z > l.DUN.galleryZ1 else "dungeon"
	if x > l.GATE.x + 2.0:
		return "kingdom"
	if x > l.RIVER_X - 10.0:
		return "gate" if x > l.GATE.x - 14.0 else "bridge"
	if Vector2(x - l.VILLAGE.x, z - l.VILLAGE.z).length() < l.VILLAGE.r + 4.0:
		return "hearthfen"
	if z > 150.0:
		return "castle"
	return "bridge" if x > 40.0 and z < 30.0 else "forest"


## Its name and the line under it.
static func title(region: String) -> Array:
	return GameData.table("layout").layout.REGION_TITLE[region]


## What is to be told of the place we came to, or [] when it is where we were or was told a short while ago.
func come(x: float, z: float, now: int) -> Array:
	var to := at(x, z)
	if to == here:
		return []
	here = to
	var fresh: bool = not _told.has(to) or now - _told[to] > AGAIN
	_told[to] = now
	return title(to) if fresh else []
