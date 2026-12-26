class_name MineShape
## Where one can walk in the Lanternvein Mine, how its floor lies, and the rails through it (web world/mineLayout.ts,
## world/seam-line.ts and data/mining.ts). Every point here is the web game's own: x across the gallery, z down it.

const ROCK: Array[Color] = [Color("74665c"), Color("5f5a66"), Color("4d4868"), Color("45566a")]
## The mine has the web game's own metres. It lies turned half round, as every place does here (GameData.from_web), far over the
## land and far to the side of it, for foes measure along the ground alone: whoever goes down to it is set there.
const PLACE := Vector3(2400, 900, 0)
const LAKE_PASS_WIDE := 0.95
const CRAWL_WIDE := 0.8

static var chambers: Array = GameData.table("mine_layout").chambers
static var lake: Dictionary = GameData.table("mine_layout").lake
static var hollow: Dictionary = GameData.table("mine_layout").hollow
static var lake_level: float = GameData.table("mine_layout").lake_level
static var bounds: Dictionary = GameData.table("zones").mine.bounds
static var line: Dictionary = GameData.table("seam_work").seam_line
static var _pass: PackedVector2Array = _points("lake_pass")
static var _crawl: PackedVector2Array = _points("crawl")


static func place() -> Transform3D:
	return Transform3D(Basis(Vector3.UP, PI), PLACE)


## Is a place of the world down in the mine?
static func holds(at: Vector3) -> bool:
	var p := at - PLACE
	return p.y > -60.0 and p.y < 40.0 and absf(p.x) < 24.0 and p.z < 6.0 and p.z > -96.0


static func _points(name: String) -> PackedVector2Array:
	var out := PackedVector2Array()
	for p: Array in GameData.table("mine_layout")[name]:
		out.append(Vector2(p[0], p[1]))
	return out


static func seams() -> Array:
	return GameData.rows("seams").filter(func(r: Dictionary) -> bool: return r.zone == "mine")


static func center(z: float) -> float:
	return 3.0 * sin(z * 0.089) + 2.0 * sin(z * 0.047)


static func width(z: float) -> float:
	return 5.2 + 2.0 * (0.5 + 0.5 * sin(z * 0.151))


static func _off(p: Vector2, way: PackedVector2Array) -> float:
	var best := INF
	for i in range(1, way.size()):
		best = minf(best, p.distance_to(Geometry2D.get_closest_point_to_segment(p, way[i - 1], way[i])))
	return best


static func _far(x: float, z: float, c: Dictionary) -> float:
	return Vector2(x - c.x, z - c.z).length()


## The same rule as the web game's, kept as its answers for every quarter of a metre: for asking thousands of times.
class Floor:
	var _bits: PackedByteArray
	var _w: int
	var _h: int
	var _x0: float
	var _z0: float
	var _step: float

	func _init() -> void:
		var t: Dictionary = GameData.table("mine_layout").walkable
		_bits = Marshalls.base64_to_raw(t.bits)
		_w = int(t.w)
		_h = int(t.h)
		_x0 = t.min_x
		_z0 = t.min_z
		_step = t.step

	func open(x: float, z: float) -> bool:
		var i := roundi((x - _x0) / _step)
		var j := roundi((z - _z0) / _step)
		if i < 0 or j < 0 or i >= _w or j >= _h:
			return false
		var k := j * _w + i
		return _bits[k >> 3] >> (k & 7) & 1 == 1


## The web game's dice (engine/noise.ts rng), so that what grows down there grows where it does there.
class Dice:
	var _a: int

	func _init(seed_: int) -> void:
		_a = seed_

	func roll() -> float:
		_a = (_a + 0x6d2b79f5) & 0xffffffff
		var t := ((_a ^ (_a >> 15)) * (1 | _a)) & 0xffffffff
		t = ((t + (((t ^ (t >> 7)) * (61 | t)) & 0xffffffff)) & 0xffffffff) ^ t
		return float(t ^ (t >> 14)) / 4294967296.0


static func _old_workings(x: float, z: float) -> bool:
	if absf(x - center(z)) < width(z) - 0.3 and z >= 0.0 and z <= 87.0:
		return true
	for c: Dictionary in chambers:
		if _far(x, z, c) < c.r:
			return true
		var t := clampf((z - (c.z - 5.0)) / 10.0, 0.0, 1.0)
		if absf(x - center(z) - (c.x - center(c.z)) * t) < 2.4 and z > c.z - 5.0 and z < c.z + 5.0:
			return true
	return false


static func inside(x: float, z: float) -> bool:
	return _old_workings(x, z) or _far(x, z, lake) < lake.r or _far(x, z, hollow) < hollow.r \
		or _off(Vector2(x, z), _pass) < LAKE_PASS_WIDE or _off(Vector2(x, z), _crawl) < CRAWL_WIDE


## A squeeze: nothing is stood in these.
static func tight(x: float, z: float) -> bool:
	return _off(Vector2(x, z), _pass) < 2.4 or _off(Vector2(x, z), _crawl) < 2.4


static func _slope(z: float) -> float:
	return -maxf(0.0, z - 6.0) * 0.13


static func floor_at(x: float, z: float) -> float:
	var d := _far(x, z, lake)
	if d > lake.r + 1.2:
		return _slope(z)
	var basin: float = _slope(lake.z) - 0.52 * (1.0 - smoothstep(lake.r * 0.3, lake.r * 0.95, d))
	return basin + (_slope(z) - basin) * smoothstep(lake.r * 0.7, lake.r + 1.2, d)


## How high the rock lets the roof go: chambers vault, the hollow is close, tunnels sit between.
static func headroom(x: float, z: float) -> float:
	if x < -9.4 and z > 31.5 and z < 42.0:
		return 3.5
	var h := 5.4
	for c: Dictionary in chambers:
		h = maxf(h, 5.4 + (c.cap - 5.4) * (1.0 - smoothstep(c.r * 0.5, c.r + 1.5, _far(x, z, c))))
	return maxf(h, 5.4 + 1.6 * (1.0 - smoothstep(lake.r * 0.5, lake.r + 1.0, _far(x, z, lake))))


static func region(x: float, z: float) -> String:
	if _far(x, z, lake) < lake.r + 0.6:
		return "lake"
	if _far(x, z, hollow) < hollow.r + 0.4:
		return "hollow"
	return "mouth" if z < 26.0 else "galleries" if z < 60.0 else "deep"


static func rock(x: float, z: float) -> Color:
	var t := clampf(z / 87.0, 0.0, 1.0) * 2.0
	var i := mini(1, int(t))
	var c := ROCK[i].srgb_to_linear().lerp(ROCK[i + 1].srgb_to_linear(), t - i)
	var wet := 1.0 - minf(1.0, _far(x, z, lake) / (lake.r + 4.0))
	return c.lerp(ROCK[3].srgb_to_linear(), wet * 0.8) if wet > 0.0 else c


# ------------------------------------------------------------------ the rails

static func rail_x(z: float) -> float:
	return center(z) - 1.0 + 1.2 * smoothstep(line.TURNOUT, line.CLEAR, z)


static func rail_yaw(z: float) -> float:
	return atan2(rail_x(z + 0.5) - rail_x(z - 0.5), 1.0)


static func rail_point(z: float) -> Vector3:
	var x := rail_x(z)
	return Vector3(x, floor_at(x, z), z)


## How something stands on the rails there: along them, and tilted as the floor is.
static func on_rails(z: float, up := 0.0, side := 1) -> Transform3D:
	var at := rail_point(z)
	var tilt := atan2(floor_at(at.x, z - 0.5) - floor_at(at.x, z + 0.5), 1.0)
	return Transform3D(Basis.from_euler(Vector3(tilt * side, rail_yaw(z) + (PI if side < 0 else 0.0), 0.0)), at + Vector3(0, up, 0))
