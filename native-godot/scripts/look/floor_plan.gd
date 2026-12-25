class_name FloorPlan
extends RefCounted
## Hearthfen's floor seen from above, LAND metres across (tools/look/village.ts paints it). Red: worn way. Green: cobbles.
## Blue: bare soil. Alpha: shade at the foot of things. The ground shader draws it and Grass keeps off it.

const LAND := 180.0

var image: Image
var _litter: Image


func _init() -> void:
	image = (load("res://art/look/hearthfen_plan.png") as Image).duplicate()
	# what falls from a tree and the shade it stands in: bare brown soil, darkest at the trunk
	_litter = Image.create_empty(28, 28, false, Image.FORMAT_RGBA8)
	for y in 28:
		for x in 28:
			var far := Vector2(x - 13.5, y - 13.5).length() / 14.0
			_litter.set_pixel(x, y, Color(0, 0, 0.9, 0.62 * smoothstep(1.0, 0.1, far)))


func _dot(at: Vector3) -> Vector2i:
	return Vector2i(((Vector2(at.x, at.z) / LAND + Vector2(0.5, 0.5)) * image.get_width()).floor())


## A tree stands here.
func tree(at: Vector3) -> void:
	image.blend_rect(_litter, Rect2i(0, 0, 28, 28), _dot(at) - Vector2i(14, 14))


## A round place trodden bare.
func worn(at: Vector3, radius: float) -> void:
	var mid := (Vector2(at.x, at.z) / LAND + Vector2(0.5, 0.5)) * image.get_width()
	var r := radius / LAND * image.get_width()
	for y in range(floori(mid.y - r - 3), ceili(mid.y + r + 3)):
		for x in range(floori(mid.x - r - 3), ceili(mid.x + r + 3)):
			if x >= 0 and y >= 0 and x < image.get_width() and y < image.get_height():
				var c := image.get_pixel(x, y)
				var k := smoothstep(r + 3, r - 5, Vector2(x + 0.5, y + 0.5).distance_to(mid))
				image.set_pixel(x, y, Color(maxf(c.r, k), c.g * (1 - k), c.b * (1 - k), c.a * (1 - k)))


## How much grass grows at a place, 0 to 1.
func grass(x: float, z: float) -> float:
	var p := _dot(Vector3(x, 0, z))
	if p.x < 0 or p.y < 0 or p.x >= image.get_width() or p.y >= image.get_height():
		return 1.0
	var c := image.get_pixelv(p)
	return clampf(1.15 - c.r * 1.7, 0.0, 1.0) * clampf(1.0 - c.g * 1.5, 0.0, 1.0) * (1.0 - 0.75 * c.b) * (1.0 if c.a < 0.5 else 0.0)


## The village's ground, once every tree has been told.
func material() -> ShaderMaterial:
	var m := Look.material("village_ground", Look.GROUND)
	var drawn := image.duplicate() as Image
	drawn.generate_mipmaps()
	m.set_shader_parameter("plan", ImageTexture.create_from_image(drawn))
	return m
