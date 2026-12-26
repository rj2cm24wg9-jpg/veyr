class_name TerrainLod
## Which squares to draw from where somebody stands: small ones near, doubling in size with distance.

const LEAF := 32


## Squares as (x, z, size), covering everything within `far` once and only once. `reach`: a square is divided when it is
## nearer than its own size times this, so more is finer.
static func pick(shape: WildsShape, from: Vector2, reach: float, far: float) -> Dictionary:
	var out := {}
	var half := int(WildsShape.ROOT) / 2
	_divide(out, shape, Vector3i(-half, -half, half * 2), from, reach, far)
	return out


static func distance(k: Vector3i, from: Vector2) -> float:
	return from.distance_to(from.clamp(Vector2(k.x, k.y), Vector2(k.x + k.z, k.y + k.z)))


static func _divide(out: Dictionary, shape: WildsShape, k: Vector3i, from: Vector2, reach: float, far: float) -> void:
	var d := distance(k, from)
	if d > far or shape.hidden(k.x, k.y, k.z):
		return
	if k.z > LEAF and d < k.z * reach:
		var h := k.z / 2
		for q: Vector2i in [Vector2i(0, 0), Vector2i(h, 0), Vector2i(0, h), Vector2i(h, h)]:
			_divide(out, shape, Vector3i(k.x + q.x, k.y + q.y, h), from, reach, far)
	else:
		out[k] = true
