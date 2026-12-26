class_name Plate
extends StyleBox
## A box of the interface, painted from one picture that all of them share. A StyleBoxFlat is a mesh of its own: each one in
## sight is a draw call, and whenever it changes (the breath bar does in every frame of a run) the graphics card gets new
## buffers for it. Pieces of one picture go to the card together, and need none. How a box looks is still written as a
## StyleBoxFlat: Plate.of() makes the same box from the picture.

const ACROSS := 256 ## the picture, in units of the canvas
const PAD := 1 ## clear units round each box, for its soft edge
const MIDDLE := 2 ## between the corners; this is what gets stretched
const FINEST := 5 ## dots to a unit. A 4K television with the largest text shows 4.2

static var _picture: ImageTexture
static var _tall := 64 ## it grows when there are more boxes than this holds
static var _dots: Image ## what is in the picture, to paint on
static var _fine := 0 ## dots to a unit. Whole, so that every box begins on one
static var _pieces: Dictionary[Array, Rect2] = {} ## [fill, line, wide, bend] -> its place in the picture
static var _unpainted: Array = []
static var _next := Vector2i.ZERO
static var _row := 0

## As the box it was made from has it, for whoever asks how it looks. Another look is another plate.
var bg_color: Color:
	get: return _pieces.find_key(_piece)[0]
# stored, so that duplicate() takes them along
@export_storage var _piece: Rect2
@export_storage var _wider: Vector4 ## the box's expand margins


## The same box from the picture. One with something no picture of it could say (a shadow, a slant, sides that differ) stays as it is.
static func of(box: StyleBoxFlat) -> StyleBox:
	var wide := box.border_width_left
	var bend := box.corner_radius_top_left
	if box.shadow_size > 0 or box.skew != Vector2.ZERO or box.border_blend or not box.draw_center or not box.anti_aliasing or bend == 0:
		return box
	for side: Side in [SIDE_TOP, SIDE_RIGHT, SIDE_BOTTOM]:
		if box.get_border_width(side) != wide:
			return box
	for corner: Corner in [CORNER_TOP_RIGHT, CORNER_BOTTOM_LEFT, CORNER_BOTTOM_RIGHT]:
		if box.get_corner_radius(corner) != bend:
			return box
	var out := Plate.new()
	out._piece = piece_of(box.bg_color, box.border_color, wide, bend)
	out._wider = Vector4(box.expand_margin_left, box.expand_margin_top, box.expand_margin_right, box.expand_margin_bottom)
	for side: Side in [SIDE_LEFT, SIDE_TOP, SIDE_RIGHT, SIDE_BOTTOM]:
		out.set_content_margin(side, box.get_margin(side))
	return out


## Every box that is there now, in a control and in all it holds, and in their themes.
static func dress(c: Control) -> void:
	if c.theme:
		for kind in c.theme.get_stylebox_type_list():
			for name_ in c.theme.get_stylebox_list(kind):
				var box := c.theme.get_stylebox(name_, kind) as StyleBoxFlat
				if box:
					c.theme.set_stylebox(name_, kind, of(box))
	for name_ in ThemeDB.get_default_theme().get_stylebox_list(c.get_class()):
		var box := c.get_theme_stylebox(name_) as StyleBoxFlat
		if box and c.has_theme_stylebox_override(name_):
			c.add_theme_stylebox_override(name_, of(box))
	for inside in c.get_children():
		if inside is Control:
			dress(inside)


## For what draws itself: a box, `line` all round it, `wide` units of it, the corners `bend` round.
static func box(on: CanvasItem, at: Rect2, fill: Color, line: Color, wide: float, bend: float) -> void:
	_put(on.get_canvas_item(), at, piece_of(fill, line, wide, bend))


func _draw(to: RID, at: Rect2) -> void:
	_put(to, at.grow_individual(_wider.x, _wider.y, _wider.z, _wider.w), _piece)


static func _put(to: RID, at: Rect2, piece: Rect2) -> void:
	if not at.has_area():
		return
	at = at.grow(PAD)
	# a bar that is almost empty is narrower than its two ends
	var ends := ((piece.size - Vector2(MIDDLE, MIDDLE)) / 2.0).min(at.size / 2.0)
	RenderingServer.canvas_item_add_nine_patch(to, at, piece, _picture.get_rid(), ends, ends)


## Where in the picture a box of this look stands. It is painted at the end of the frame in which somebody first asks.
static func piece_of(fill: Color, line: Color, wide: float, bend: float) -> Rect2:
	var look := [fill, line if wide > 0.0 else fill, wide, bend]
	if _pieces.has(look):
		return _pieces[look]
	if _picture == null:
		_picture = ImageTexture.create_from_image(Image.create_empty(1, 1, false, Image.FORMAT_RGBA8))
		(Engine.get_main_loop() as SceneTree).root.size_changed.connect(_fit)
	var across := 2 * (PAD + ceili(maxf(wide, bend)) + 1) + MIDDLE # and 1 for what a line adds to the round corner
	if _next.x + across > ACROSS:
		_next = Vector2i(0, _next.y + _row)
		_row = 0
	while _next.y + across > _tall:
		_tall *= 2
		_fine = 0 # all of it is painted again
	var piece := Rect2(_next, Vector2(across, across))
	_next.x += across
	_row = maxi(_row, across)
	_pieces[look] = piece
	if _unpainted.is_empty():
		_paint.call_deferred()
	_unpainted.append(look)
	return piece


## The size of the text was changed, or the window's.
static func _fit() -> void:
	if _fine != _fineness():
		_paint()


## Pixels to a unit.
static func _scale() -> float:
	return (Engine.get_main_loop() as SceneTree).root.get_final_transform().get_scale().y


static func _fineness() -> int:
	var scale := _scale()
	# where a unit is not whole pixels (one and a half on a 1080 television) a box may begin in the middle of one
	return clampi(roundi(scale) if is_equal_approx(scale, roundf(scale)) else ceili(scale * 2.0), 1, FINEST)


static func _paint() -> void:
	if _fine != _fineness():
		_fine = _fineness()
		_dots = Image.create_empty(ACROSS * _fine, _tall * _fine, false, Image.FORMAT_RGBA8)
		_unpainted = _pieces.keys()
	for look: Array in _unpainted:
		_paint_one(_pieces[look], look[0], look[1], look[2] * _fine, look[3] * _fine)
	_unpainted = []
	_picture.set_image(_dots)
	_picture.set_size_override(Vector2i(ACROSS, _tall))


## One corner dot by dot, and the other three from it. `wide` and `bend` in dots. The layers are StyleBoxFlat's: the fill, and over it
## the line, whose two edges are soft over one dot.
static func _paint_one(piece: Rect2, fill: Color, line: Color, wide: float, bend: float) -> void:
	var n := roundi(piece.size.x * _fine / 2.0)
	var corner := Image.create_empty(n, n, false, Image.FORMAT_RGBA8)
	corner.fill(Color(line, 0.0))
	if wide > 0.0:
		bend += minf(_fine / _scale(), _fine) # rounder by a pixel, as it does
	var turn := PAD * _fine + bend - 0.5 # the middle of the round corner, counted from the middle of the first dot
	for y in n:
		var up := minf(y - turn, 0.0)
		for x in range(maxi(0, floori(turn - sqrt(maxf((bend + 0.5) ** 2 - up * up, 0.0)))), n):
			# how deep inside the box the middle of this dot lies
			var deep := bend - Vector2(minf(x - turn, 0.0), up).length()
			if up == 0.0 and x > turn:
				deep += minf(x, y) - turn
			if deep >= wide + 0.5:
				corner.fill_rect(Rect2i(x, y, n - x, 1), fill)
				break
			var c := line.lerp(fill, clampf(deep - wide + 0.5, 0.0, 1.0))
			c.a *= clampf(deep + 0.5, 0.0, 1.0)
			corner.set_pixel(x, y, fill.blend(c) if wide > 0.0 and deep >= wide else c)
	var at := Vector2i(piece.position) * _fine
	for part: Vector2i in [Vector2i(0, 0), Vector2i(n, 0), Vector2i(n, n), Vector2i(0, n)]: # round the box, one mirroring at a time
		_dots.blit_rect(corner, Rect2i(0, 0, n, n), at + part)
		if part.x == part.y:
			corner.flip_x()
		else:
			corner.flip_y()
