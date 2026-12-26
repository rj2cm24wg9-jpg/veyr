class_name CaveLand
extends WildsShape
## The hills with what the caves do to them: a crag stands over each mouth, no tree grows on it, and the land has gaps where
## the ground is open or dug and LandSite draws it instead. Never changed once made, so threads may read it: `with_gaps()`
## makes another one.

const COLUMN := 8.0 ## the ground opens by columns of this size, one of the deep's chunks wide
const REACH := 26.0 ## how far from its mouth a crag goes

## The live game's caves of this land (data/caves.json), by the places they open here: x, z and yaw on the web's map.
## Fernhollow and the Grotto open inside Hearthfen's square there; that is one flat slab here, so they stand just past its
## edge, on the same side. Moss Hollow stands where it always did.
const MOUTHS := {
	"cave_fernhollow": Vector3(-18, 100, 0),
	"cave_bramble": Vector3(100, -26, PI / 2),
	"cave_mosshollow": Vector3(-70, 168, 0),
}
## A crag's rocks from the opening: how far in, how far aside, half length, half width, height.
const CRAG := [
	[7.0, 0.0, 9.6, 8.4, 7.4], [2.0, -8.2, 4.6, 4.0, 4.6], [3.4, 8.4, 5.0, 3.8, 5.6], [16.0, 2.0, 8.0, 7.0, 4.4],
	[-3.4, -6.8, 1.9, 1.5, 1.4], [-4.0, 6.2, 1.5, 1.3, 1.1],
]


class Mouth:
	extends RefCounted
	var id := ""
	var at := Vector2.ZERO ## the opening, in the world
	var into := Vector2.ZERO ## the way in
	var aside := Vector2.ZERO
	var ground := 0.0 ## how high its threshold lies

	## A place of the cave's own layout (x aside, z inward) in the world.
	func place(x: float, z: float) -> Vector2:
		return at + aside * x + into * z


var mouths: Array[Mouth] = []
var crags: Dictionary[Vector2i, bool] = {} ## the columns a crag touches: open from the start
var gaps: Dictionary[Vector2i, bool] = {} ## the columns this land leaves to LandSite
var _near_gap: Dictionary[Vector2i, bool] = {} ## the 32 m squares that hold one: most hold none


func _init(seed_ := 4711, like: CaveLand = null) -> void:
	super(seed_)
	if like:
		mouths = like.mouths
		crags = like.crags
		return
	for id: String in MOUTHS:
		var w: Vector3 = MOUTHS[id]
		var m := Mouth.new()
		m.id = id
		var p := GameData.from_web(w.x, w.y)
		m.at = Vector2(p.x, p.z)
		var into := GameData.from_web(sin(w.z), cos(w.z))
		var aside := GameData.from_web(cos(w.z), -sin(w.z))
		m.into = Vector2(into.x, into.z)
		m.aside = Vector2(aside.x, aside.z)
		m.ground = super.height(m.at.x, m.at.y)
		mouths.append(m)
	for m in mouths:
		for z in range(-32, 33):
			for x in range(-32, 33):
				var at := (m.at + Vector2(x, z)).floor()
				if _crag(m, at.x, at.y) > 0.0:
					# a metre round it too, so the rock never stops at a column's last metre
					for o: Vector2 in [Vector2(-1.5, -1.5), Vector2(1.5, -1.5), Vector2(-1.5, 1.5), Vector2(1.5, 1.5)]:
						crags[column(at.x + o.x, at.y + o.y)] = true


static func column(x: float, z: float) -> Vector2i:
	return Vector2i(floori(x / COLUMN), floori(z / COLUMN))


## The same land with these columns left out of it.
func with_gaps(all: Dictionary[Vector2i, bool]) -> CaveLand:
	var out := CaveLand.new(_hills.seed, self)
	out.gaps = all
	for c in all:
		out._near_gap[square(c)] = true
	return out


## The 32 m square of the stream a column lies in.
static func square(c: Vector2i) -> Vector2i:
	return Vector2i(c.x >> 2, c.y >> 2)


func height(x: float, z: float) -> float:
	var h := super(x, z)
	for m in mouths:
		if absf(x - m.at.x) < REACH and absf(z - m.at.y) < REACH:
			# level ground before the opening, then the crag on it
			var far := Vector2(x, z).distance_to(m.at + m.into * 2.0)
			h = lerpf(m.ground, h, smoothstep(9.0, 24.0, far)) + _crag(m, x, z)
	return h


func _crag(m: Mouth, x: float, z: float) -> float:
	var p := Vector2(x, z) - m.at
	var u := p.dot(m.into)
	var v := p.dot(m.aside)
	var top := 0.0
	for r: Array in CRAG:
		var a: float = (u - r[0]) / r[2]
		var b: float = (v - r[1]) / r[3]
		var q := a * a + b * b
		if q < 1.0:
			top = maxf(top, float(r[4]) * sqrt(1.0 - q * q))
	return top * (1.0 + 0.2 * _patch.get_noise_2d(x * 6.0, z * 6.0)) if top > 0.0 else 0.0


## Only squares drawn a metre at a time have gaps: from farther off the whole crag is seen instead.
func hidden(x: float, z: float, size: float) -> bool:
	return super(x, z, size) or size <= 1.0 and _gap(x, z)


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


func trees(cell: Vector2i) -> Array[Vector4]:
	return super(cell).filter(func(t: Vector4) -> bool:
		return mouths.all(func(m: Mouth) -> bool:
			var p := Vector2(t.x, t.z) - m.at
			# off the crag, and out of the way to it
			return p.distance_to(m.into * 6.0) > 19.0 and (absf(p.dot(m.aside)) > 5.0 or p.dot(m.into) > 0.0 or p.length() > 40.0)))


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
