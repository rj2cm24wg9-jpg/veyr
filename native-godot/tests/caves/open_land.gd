extends WildsShape
## A land to try the caves in: as wide as the live game's starter land, low hills, and ground everywhere, for Hearthfen's
## own floor is not laid over it.

const WIDE := Rect2(-236, -212, 348, 284) ## where it ends

func _init() -> void:
	super()
	# Hearthfen's own land is read from the live game's, and no longer made of these
	_hills.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	_hills.frequency = 0.006
	_hills.fractal_octaves = 3
	_hills.fractal_gain = 0.35


func height(x: float, z: float) -> float:
	return 1.5 + 9.0 * _hills.get_noise_2d(x, z) + 14.0 * smoothstep(110.0, 190.0, -z)


func hidden(_x: float, _z: float, _size: float) -> bool:
	return false


## The wilds' own trees from farther out, where they do stand.
func trees(cell: Vector2i) -> Array[Vector4]:
	var out: Array[Vector4] = []
	for t in super(cell + Vector2i(7, 0)):
		out.append(Vector4(t.x - 7.0 * TREE_CELL, height(t.x - 7.0 * TREE_CELL, t.z), t.z, t.w))
	return out
