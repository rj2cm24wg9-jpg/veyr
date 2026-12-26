class_name LandField
extends DeepField
## The rock under a land and what was dug in it. It knows which ground nobody may break, and where the ground itself is
## broken, for there the land's own surface has to give way (LandSite).

const NEAR := 1.5 ## metres under the grass: digging that comes this near opens the ground

var land: CaveLand
var holds: LandHolds
var broken: Dictionary[Vector2i, bool] = {} ## columns (CaveLand.column) that are dug open
var walls: Dictionary[String, Dictionary] = {} ## caves an ore wall still shuts: id -> the wall's row in data/veins.json
var shut: Dictionary[int, String] = {} ## layers no pick may touch yet -> why
var _trees: Dictionary[Vector2i, Array] = {} ## WildsShape.TREE_CELL square -> its trees


func _init(p_land: CaveLand, p_seed := 1234, p_holds: LandHolds = null) -> void:
	land = p_land
	holds = p_holds if p_holds else LandHolds.new(CaveLand.MOUND)
	super(p_seed)


func _source(p_seed: int) -> DeepSource:
	return LandRock.new(p_seed, land, holds)


func _begin(p_seed: int) -> void:
	broken.clear()
	super(p_seed)


func rock() -> LandRock:
	return source


func why(p: Vector3i, pick_tier: int) -> String:
	var r := rock()
	if r.is_side(p.x, p.z):
		return LandHolds.LAND_ENDS
	var at := Vector2(p.x, p.z) * DeepRock.CELL
	var depth := r.depth_at(p)
	var no := holds.why(at, depth)
	if no == "" and depth < holds.stand and _rooted(at):
		no = holds.roots
	if no == "":
		no = shut.get(DeepRock.layer_of(p.y), "")
	for l in r.net.live if no == "" and not walls.is_empty() else []:
		if walls.has(l.id) and pick_tier < int(walls[l.id].tier) and l.holds(Vector3(p) * DeepRock.CELL):
			no = wall_words(walls[l.id])
	return no


## What the web game says to a pick that is not good enough for an ore wall.
static func wall_words(wall: Dictionary) -> String:
	return "Your pick skates off it. This wall wants %s or better." % wall.needs


## Is a place over a tree's roots?
func _rooted(at: Vector2) -> bool:
	var lo := ((at - Vector2.ONE * 1.5) / WildsShape.TREE_CELL).floor()
	var hi := ((at + Vector2.ONE * 1.5) / WildsShape.TREE_CELL).floor()
	for z in range(int(lo.y), int(hi.y) + 1):
		for x in range(int(lo.x), int(hi.x) + 1):
			var c := Vector2i(x, z)
			if not _trees.has(c):
				_trees[c] = land.trees(c)
			for t: Vector4 in _trees[c]:
				if Vector2(t.x, t.z).distance_to(at) < 0.4 * t.w + 0.71:
					return true
	return false


func _edit(p: Vector3i, density: int, material: int, out: Dictionary) -> void:
	super(p, density, material, out)
	_breaks(p)


func apply(cells: Dictionary) -> bool:
	if not super(cells):
		return false
	for c: Vector3i in cells:
		for i: int in cells[c]:
			_breaks(c * DeepRock.SPAN + Vector3i(i & 15, i >> 8, (i >> 4) & 15))
	return true


## Is this column's ground drawn by the deep, not by the land?
func is_open(c: Vector2i) -> bool:
	return broken.has(c) or land.opens.has(c)


## A changed point near the grass opens its column, and the next one if the hole's rim comes near it: at a corner of what
## is open half a metre of the land's collider stays (TerrainMesher cuts each metre in two), and no hole may lie under that.
func _breaks(p: Vector3i) -> void:
	if p.y * DeepRock.CELL < land.height(p.x * DeepRock.CELL, p.z * DeepRock.CELL) - NEAR:
		return
	var at := Vector2i(p.x >> 4, p.z >> 4)
	var i := p.x & 15
	var j := p.z & 15
	var xs: Array[int] = [0]
	var zs: Array[int] = [0]
	if i >= 12:
		xs.append(1)
	elif i <= 2:
		xs.append(-1)
	if j >= 12:
		zs.append(1)
	elif j <= 2:
		zs.append(-1)
	for z in zs:
		for x in xs:
			broken[at + Vector2i(x, z)] = true


## Is there rock at a place? Between the points it is as the surface is drawn, near enough.
func solid_at(where: Vector3) -> bool:
	return thick(where) >= DeepRock.SURFACE


## The density at any place, from the eight points round it.
func thick(where: Vector3) -> float:
	var p := where / DeepRock.CELL
	var a := Vector3i(p.floor())
	var t := p - Vector3(a)
	var sum := 0.0
	for k in 8:
		var o := DigMesher.CORNERS[k]
		sum += density_at(a + o) * (t.x if o.x else 1.0 - t.x) * (t.y if o.y else 1.0 - t.y) * (t.z if o.z else 1.0 - t.z)
	return sum


## The first floor at or under a place in the open, down to 8 m; the place's own height if it is in rock.
func floor_at(where: Vector3) -> float:
	var y := where.y
	var before := thick(where)
	if before >= DeepRock.SURFACE:
		return y
	for i in 32:
		var next := thick(Vector3(where.x, y - 0.25, where.z))
		if next >= DeepRock.SURFACE:
			return y - 0.25 * (DeepRock.SURFACE - before) / (next - before)
		y -= 0.25
		before = next
	return -INF


## How high the ground is over a place.
func top_of(x: float, z: float) -> float:
	return floor_at(Vector3(x, land.height(x, z) + 1.5, z))
