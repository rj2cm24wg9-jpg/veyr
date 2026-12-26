class_name Over
## The land round Hearthfen as the browser game paints and plants it, on the native map: the kind and the colour of the
## ground every two metres, how far each place is past the edge of a road, and how thick and how tall the grass stands on
## every half metre. tools/look/land.ts takes it out of the browser game's own land; ground, grass and undergrowth read it here.

const FROM := Vector2(-236, -212)
const SIZE := Vector2(348, 284)

static var _pictures: Dictionary = {}
static var _textures: Dictionary = {}


static func _picture(name_: String) -> Image:
	if not _pictures.has(name_):
		_pictures[name_] = load("res://art/look/over_%s.png" % name_)
	return _pictures[name_]


## Turf, soil and rock, each with its weight in alpha (for rock: water below a half, paving above it), and the painted colour.
static func ground() -> Texture2DArray:
	if not _textures.has("ground"):
		var all := _picture("ground")
		var high := all.get_height() / 4
		var a := Texture2DArray.new()
		a.create_from_images([0, 1, 2, 3].map(func(i: int) -> Image: return all.get_region(Rect2i(0, i * high, all.get_width(), high))))
		_textures.ground = a
	return _textures.ground


## Metres past the edge of the nearest road, 0 to 1 for -3 to 3.
static func way() -> Texture2D:
	return _texture("way")


## What grows on each half metre: cover, height in metres, broad leaves, flowers.
static func growth() -> Texture2D:
	return _texture("growth")


static func _texture(name_: String) -> Texture2D:
	if not _textures.has(name_):
		_textures[name_] = ImageTexture.create_from_image(_picture(name_))
	return _textures[name_]


static func growth_at(x: float, z: float) -> Color:
	var p := Vector2i(((Vector2(x, z) - FROM) * 2.0).floor())
	var g := _picture("growth")
	return g.get_pixelv(p) if Rect2i(Vector2i.ZERO, g.get_size()).has_point(p) else Color(0, 0, 0, 0)


static func way_at(x: float, z: float) -> float:
	return (_between(_picture("way"), (Vector2(x, z) - FROM) * 2.0).r - 0.5) * 6.0 if _is_in(x, z) else 3.0


## The colour the ground is painted at a place.
static func color_at(x: float, z: float) -> Color:
	var all := _picture("ground")
	var c := _between(all, (Vector2(x, z).clamp(FROM, FROM + SIZE) - FROM) * 0.5, all.get_height() / 4 * 3)
	return Color(c, 1.0)


static func _is_in(x: float, z: float) -> bool:
	return Rect2(FROM, SIZE).has_point(Vector2(x, z))


static func _between(i: Image, at: Vector2, first_row := 0) -> Color:
	var p := Vector2i(at.floor())
	var f := at - Vector2(p)
	var last := Vector2i(i.get_width(), i.get_height()) - Vector2i.ONE
	var dot := func(dx: int, dz: int) -> Color: return i.get_pixelv((p + Vector2i(dx, dz + first_row)).min(last))
	return (dot.call(0, 0) as Color).lerp(dot.call(1, 0), f.x).lerp((dot.call(0, 1) as Color).lerp(dot.call(1, 1), f.x), f.y)
