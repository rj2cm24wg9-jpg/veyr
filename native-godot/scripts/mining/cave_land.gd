class_name CaveLand
extends WildsShape
## A land with what the caves do to it: a low mound stands over each mouth, no tree grows there, and the land has gaps where
## the ground is open or dug and LandSite draws it instead. For all the rest it asks the land it lies on, `under`. Never
## changed once made, so threads may read it: `with_gaps()` makes another one.

const COLUMN := 8.0 ## the ground opens by columns of this size, one of the deep's chunks wide
const MOUND := 4.8 ## how high the ground stands behind a mouth's lintel, for the way in runs under it
const REACH := 14.0 ## how far from its mouth a mound and the level ground before it go


## A cave's way in, where the live game has its door (data/caves.json).
class Mouth:
	extends RefCounted
	var id := ""
	var at := Vector2.ZERO ## the opening, in the world
	var into := Vector2.ZERO ## the way in
	var aside := Vector2.ZERO
	var ground := 0.0 ## how high its threshold lies

	## A place `x` aside of the opening and `z` in from it, in the world.
	func place(x: float, z: float) -> Vector2:
		return at + aside * x + into * z

	## The mouth's own frame in the world: x aside, y up from the threshold, z the way in.
	func frame() -> Transform3D:
		return Transform3D(Basis(Vector3.UP, atan2(into.x, into.y)), Vector3(at.x, ground, at.y))

	func from_world(where: Vector3) -> Vector3:
		var p := Vector2(where.x, where.z) - at
		return Vector3(p.dot(aside), where.y - ground, p.dot(into))


var under: WildsShape
var bounds := Rect2() ## where the land ends
var mouths: Array[Mouth] = []
var opens: Dictionary[Vector2i, bool] = {} ## the columns a mouth opens in: the rock's own surface is seen there from the start
var gaps: Dictionary[Vector2i, bool] = {} ## the columns this land leaves to LandSite
var _near_gap: Dictionary[Vector2i, bool] = {} ## the 32 m squares that hold one: most hold none


func _init(p_under: WildsShape = null, p_bounds := Rect2(), like: CaveLand = null) -> void:
	super()
	if like:
		under = like.under
		bounds = like.bounds
		mouths = like.mouths
		opens = like.opens
		return
	OreSeam.know()
	under = p_under if p_under else WildsShape.new()
	bounds = p_bounds if p_bounds.has_area() else ends(under)
	for c: Dictionary in GameData.table("caves").values():
		var p := GameData.from_web(c.x, c.z)
		# a floor laid over the land has no ground to open
		if c.host != "over" or under.hidden(p.x - 1.0, p.z - 1.0, 2.0):
			continue
		var m := Mouth.new()
		m.id = c.id
		m.at = Vector2(p.x, p.z)
		var into := GameData.from_web(sin(c.yaw), cos(c.yaw))
		var aside := GameData.from_web(cos(c.yaw), -sin(c.yaw))
		m.into = Vector2(into.x, into.z)
		m.aside = Vector2(aside.x, aside.z)
		m.ground = under.height(m.at.x, m.at.y)
		mouths.append(m)
		# where the way in comes out of the ground, and a metre and a half round it, so the rock never stops at a column's last metre
		for u in range(-4, 6):
			for v in range(-5, 6):
				var q := m.place(v, u)
				opens[column(q.x, q.y)] = true


## Where a land says it ends: BOUNDS, or as far as LIMIT each way.
static func ends(of: WildsShape) -> Rect2:
	var said := (of.get_script() as Script).get_script_constant_map()
	var far: float = said.get("LIMIT", 256.0)
	return said.get("BOUNDS", Rect2(-far, -far, far * 2.0, far * 2.0))


static func column(x: float, z: float) -> Vector2i:
	return Vector2i(floori(x / COLUMN), floori(z / COLUMN))


## The same land with these columns left out of it.
func with_gaps(all: Dictionary[Vector2i, bool]) -> CaveLand:
	var out := CaveLand.new(null, Rect2(), self)
	out.gaps = all
	for c in all:
		out._near_gap[square(c)] = true
	return out


## The 32 m square of the stream a column lies in.
static func square(c: Vector2i) -> Vector2i:
	return Vector2i(c.x >> 2, c.y >> 2)


func height(x: float, z: float) -> float:
	var h := under.height(x, z)
	for m in mouths:
		if absf(x - m.at.x) < REACH and absf(z - m.at.y) < REACH:
			var p := Vector2(x, z) - m.at
			# level ground before the opening, then the mound
			h = lerpf(m.ground, h, smoothstep(4.0, 10.0, p.length())) + mound(p.dot(m.into), absf(p.dot(m.aside)))
	return h


## How high the mound stands `u` metres in and `v` to the side: steep at the opening, and gone where the way in lies deep enough.
static func mound(u: float, v: float) -> float:
	return MOUND * smoothstep(-0.5, 1.3, u) * (1.0 - smoothstep(2.4, 12.0, u)) * (1.0 - smoothstep(2.8, 7.4, v))


func color(x: float, z: float, h: float, up: float) -> Color:
	return under.color(x, z, h, up)


## Only squares drawn a metre at a time have gaps: from farther off the whole mound is seen instead.
func hidden(x: float, z: float, size: float) -> bool:
	return under.hidden(x, z, size) or size <= 1.0 and _gap(x, z)


## The deep's own mesh ends a quarter of a metre short of its column's far sides, so the last metre there is the land's
## until the next column is open as well.
func _gap(x: float, z: float) -> bool:
	if not _near_gap.has(Vector2i(floori(x / 32.0), floori(z / 32.0))):
		return false
	return gaps.has(column(x, z)) and gaps.has(column(x + 1.0, z)) and gaps.has(column(x, z + 1.0)) and gaps.has(column(x + 1.0, z + 1.0))


## Whether any of a square of the stream is left out.
func has_gap(k: Vector3i) -> bool:
	return _near_gap.has(Vector2i(k.x >> 5, k.y >> 5))


## No ground to stand on: every metre round the point is a gap.
func gone(x: float, z: float) -> bool:
	return _gap(x, z) and _gap(x - 1.0, z) and _gap(x, z - 1.0) and _gap(x - 1.0, z - 1.0)


## None on a mound, and none in the way to it.
func trees(cell: Vector2i) -> Array[Vector4]:
	return under.trees(cell).filter(func(t: Vector4) -> bool: return _off_mouths(Vector2(t.x, t.z)))


## The same, of a land that knows each tree's kind, turn and size.
func stands(cell: Vector2i) -> Array:
	return (under.call(&"stands", cell) as Array).filter(func(s: RefCounted) -> bool: return _off_mouths(Vector2(s.at.x, s.at.z)))


func _off_mouths(at: Vector2) -> bool:
	if OreSeam.near(Vector3(at.x, 0, at.y), 3.5):
		return false
	return mouths.all(func(m: Mouth) -> bool:
		var p := at - m.at
		return p.distance_to(m.into * 2.0) > REACH and (absf(p.dot(m.aside)) > 4.5 or absf(p.dot(m.into)) > REACH + 2.0))


## The ground over one column at every half metre, in the deep's points, just as the land's own mesh has it: [how high, how
## near level (1 is flat)]. Each 16 by 16, x first.
func tops(c: Vector2i) -> Array[PackedFloat32Array]:
	var h := PackedFloat32Array()
	h.resize(81)
	for j in 9:
		for i in 9:
			h[j * 9 + i] = height(c.x * COLUMN + i, c.y * COLUMN + j)
	var high := PackedFloat32Array()
	var level := PackedFloat32Array()
	high.resize(256)
	level.resize(256)
	for j in 16:
		for i in 16:
			var k := (j >> 1) * 9 + (i >> 1)
			var a := h[k]
			# a metre of the mesh is cut from its low corner to its high one
			var v := a
			if i & 1:
				v = (a + h[k + 10]) / 2.0 if j & 1 else (a + h[k + 1]) / 2.0
			elif j & 1:
				v = (a + h[k + 9]) / 2.0
			high[j * 16 + i] = v / DigField.CELL
			var gx := h[k + 1] - a
			var gz := h[k + 9] - a
			level[j * 16 + i] = 1.0 / sqrt(1.0 + gx * gx + gz * gz)
	return [high, level]
