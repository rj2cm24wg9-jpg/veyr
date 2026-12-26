class_name FloorPlan
## Hearthfen's own floor seen from above, LAND metres across (tools/look/village.ts paints it). Red: trodden to bare earth,
## where people stand and work. Alpha: the shade at the foot of things. The ground shader draws both.

const LAND := 64.0

static var _plan: Image


static func image() -> Image:
	if _plan == null:
		_plan = load("res://art/look/hearthfen_plan.png")
	return _plan


## How bare the ground is trodden at a place, 0 to 1.
static func worn_at(x: float, z: float) -> float:
	var i := image()
	var p := Vector2i(((Vector2(x, z) / LAND + Vector2(0.5, 0.5)) * i.get_width()).floor())
	return i.get_pixelv(p).r if Rect2i(Vector2i.ZERO, i.get_size()).has_point(p) else 0.0
