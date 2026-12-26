class_name HaltBoards
extends Node3D
## The boards at the stops on the Lanternvein rails (web world/seam-halts.ts): each with its name, the ore to be had there
## and the pick that opens it. The lantern on it is lit when the tub makes for that stop. An ore whose seams there are all
## worked out is a dark hollow with the minutes until the first is back. With a tubful waiting to be weighed, or a new pick
## that opens a hall, the lanterns swing the way to go and a gilt strip over the boards says what for.

const CELL := Vector2(512, 256)
const STRIP := Vector2(488, 74)
const BOARD := Vector3(1.35, 2.45, 0.047) ## where the board hangs on its arm, and half its thickness
const HALF := Vector2(0.84, 0.42)

class Sheet:
	extends Control
	## The five boards painted on one sheet, two abreast; the sixth place has the gilt strip.
	var rows: Array = [] ## a board each: [name, [[ore, word about it, minutes], ...], line at the foot]
	var strip := ""
	var here := {} ## board -> the strip that stands on it alone

	func _draw() -> void:
		draw_rect(Rect2(Vector2.ZERO, size), Color("7a4a1c"))
		for i in rows.size():
			_board(i, Vector2(i % 2, floorf(i / 2.0)) * CELL)
			if here.has(i):
				_strip(Vector2(i % 2, floorf(i / 2.0)) * CELL + Vector2((CELL.x - STRIP.x) / 2.0, 12), here[i])
		_strip(Vector2(CELL.x, CELL.y * 2.0), strip)

	## As large as `high`, or as will fit.
	func _word(text: String, at: Vector2, high: int, wide: float, font: Font, paint: Color) -> void:
		var w := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, high).x
		if w > wide:
			high = int(high * wide / w)
			w = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, high).x
		draw_string(font, at + Vector2(-w / 2.0, (font.get_ascent(high) - font.get_descent(high)) / 2.0), text, HORIZONTAL_ALIGNMENT_LEFT, -1, high, paint)

	func _strip(at: Vector2, text: String) -> void:
		draw_rect(Rect2(at, STRIP), Color("e8b64a"))
		draw_rect(Rect2(at + Vector2(4, 4), STRIP - Vector2(8, 8)), Color("7a4a1c"), false, 4.0)
		_word(text, at + STRIP / 2.0, 52, 440, Ui.SERIF, Color("24150c"))

	func _board(i: int, at: Vector2) -> void:
		draw_rect(Rect2(at, CELL), Color("33241a"))
		for y: float in [85.0, 170.0]:
			draw_rect(Rect2(at + Vector2(0, y), Vector2(CELL.x, 3)), Color("1c130e"))
			draw_rect(Rect2(at + Vector2(0, y + 3), Vector2(CELL.x, 2)), Color("47332399"))
		draw_rect(Rect2(at + Vector2(9, 9), CELL - Vector2(18, 18)), Color("a8843f"), false, 6.0)
		_word(str(rows[i][0]).to_upper(), at + Vector2(256, 48), 58, 466, Ui.SERIF, Color("f2e4c4"))
		var ores: Array = rows[i][1]
		for k in ores.size():
			var step := 460.0 / ores.size()
			var wait: int = ores[k][2]
			var x := at + Vector2(26.0 + step * (k + 0.5), 113)
			var own := Color.hex((int(GameData.ores[ores[k][0]].color) << 8) | 0xff)
			var p := PackedVector2Array()
			for n in 5:
				p.append(x + 30.0 * Vector2(sin(n * 1.257 + k), -cos(n * 1.257 + k)))
			for n in 5:
				var c := (Color("120c09") if wait else own) * (0.72 + 0.28 * maxf(0.0, cos(n * 1.257 + k + 1.3)))
				c.a = 1.0
				draw_colored_polygon([x - Vector2(5, 6), p[n], p[(n + 1) % 5]], c)
			if wait:
				p.append(p[0])
				draw_polyline(p, own, 4.0)
				_word("%dm" % wait, x, 34, 46, Ui.BOLD, Color("f2e4c4"))
			_word(ores[k][1], Vector2(x.x, at.y + 164), 40, step - 8.0, Ui.BOLD, Color("a08c6c") if wait else Color("f2e4c4"))
		_word(rows[i][2], at + Vector2(256, 214), 44, 450, Ui.BOLD, Color("e3b95c"))


var _view := SubViewport.new()
var _sheet := Sheet.new()
var _posts: Array[ShaderMaterial] = []
var _faces: Array[ShaderMaterial] = []
var _strips: Array[MeshInstance3D] = []
var _rise: Array[Vector3] = [] ## from each stop, the way up the mine
var _lit: Array[float] = []
var _call := 0.0
var _swing := 0.0
var _wanted := -2 ## the stop the lanterns point to, or -2
var _shown := -2


static func make(light: Callable) -> HaltBoards:
	var b := HaltBoards.new()
	b.name = "HaltBoards"
	b._view.size = Vector2i(int(CELL.x) * 2, int(CELL.y) * 3)
	b._view.disable_3d = true
	b._view.render_target_update_mode = SubViewport.UPDATE_DISABLED
	b._sheet.size = b._view.size
	b._view.add_child(b._sheet)
	b.add_child(b._view)
	var solid := StaticBody3D.new()
	b.add_child(solid)
	for i in Haul.HALTS.size():
		var h: Dictionary = Haul.HALTS[i]
		var yaw := MineShape.rail_yaw(h.sign)
		var on := Transform3D(Basis(Vector3.UP, yaw + (PI if h.side < 0 else 0.0)), MineShape.rail_point(h.sign)) * Transform3D(Basis(), Vector3(h.out, 0, 0))
		b._rise.append(on.basis.inverse() * Vector3(-sin(yaw), 0, -cos(yaw)))
		b._lit.append(0.0)
		var post := MeshInstance3D.new()
		post.mesh = SpoilTub.shape("board")
		post.transform = on
		post.visibility_range_end = 60.0
		post.lod_bias = 128.0
		post.material_override = ShaderMaterial.new()
		(post.material_override as ShaderMaterial).shader = load("res://shaders/mine_board.gdshader")
		(post.material_override as ShaderMaterial).set_shader_parameter("baked", light.call(on * BOARD))
		b.add_child(post)
		b._posts.append(post.material_override)
		var paint := b._lettering()
		b._faces.append(paint)
		var gilt := b._lettering()
		var corner := Vector2(i % 2, floorf(i / 2.0))
		post.add_child(b._quads(HALF, 0.0, BOARD.z, Rect2(corner / Vector2(2, 3), Vector2(0.5, 1.0 / 3.0)), paint))
		var high := STRIP.y / CELL.y * HALF.y
		var strip := b._quads(Vector2(HALF.x * STRIP.x / CELL.x, high), HALF.y * (1.0 - 24.0 / CELL.y) - high, BOARD.z + 0.012,
			Rect2(0.5, 2.0 / 3.0, STRIP.x / (CELL.x * 2.0), STRIP.y / (CELL.y * 3.0)), gilt)
		strip.visible = false
		gilt.set_shader_parameter("lit", 0.8)
		post.add_child(strip)
		b._strips.append(strip)
		var c := CollisionShape3D.new()
		var tall := CylinderShape3D.new()
		tall.radius = 0.07
		tall.height = 1.2
		c.shape = tall
		c.position = on * Vector3(2.35, 0.6, 0)
		solid.add_child(c)
	return b


func _lettering() -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/mine_letters.gdshader")
	m.set_shader_parameter("sheet", _view.get_texture())
	return m


## The lettering on both faces of a board, each to be read from its own side.
static func _quads(half: Vector2, up: float, out: float, uv: Rect2, look: Material) -> MeshInstance3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for face: float in [1.0, -1.0]:
		st.set_normal(Vector3(0, 0, face))
		for c: Vector2 in [Vector2(-1, -1), Vector2(1, 1), Vector2(1, -1), Vector2(-1, -1), Vector2(-1, 1), Vector2(1, 1)]:
			st.set_uv(uv.position + uv.size * Vector2((c.x + 1.0) / 2.0, (1.0 - c.y) / 2.0))
			st.add_vertex(Vector3(BOARD.x + face * c.x * half.x, BOARD.y + up + c.y * half.y, face * out))
	var n := MeshInstance3D.new()
	n.mesh = st.commit()
	n.material_override = look
	n.visibility_range_end = 45.0
	return n


## What the boards say. Painted again only when it is something else.
func write(rows: Array, strip: String, here: Dictionary) -> void:
	if rows == _sheet.rows and strip == _sheet.strip and here == _sheet.here:
		return
	_sheet.rows = rows
	_sheet.strip = strip
	_sheet.here = here
	_sheet.queue_redraw()
	_view.render_target_update_mode = SubViewport.UPDATE_ONCE


func written() -> Array:
	return _sheet.rows


## Lights the lantern of the stop `bound`, brighter where `flare`, and swings them all toward the stop `call_to`.
func light(bound: int, flare: bool, call_to: int, dt: float) -> void:
	_wanted = call_to
	if _shown != _wanted and _call == 0.0:
		_shown = _wanted
		for i in _posts.size():
			var way := Vector3.ZERO if _shown < 0 or _shown == i and i > 0 else _rise[i] * (-1.0 if _shown > i or _shown == 0 and i == 0 else 1.0)
			_posts[i].set_shader_parameter("way", way)
	var on := _shown == _wanted and _shown >= 0
	_call = clampf(_call + (dt if on else -dt) * 2.5, 0.0, 1.0)
	_swing = _swing + dt if _call > 0.0 else 0.0
	for i in _posts.size():
		var want := 1.6 if i == 0 and flare else 1.0 if i == bound else 0.0
		_lit[i] = move_toward(_lit[i], want, dt * (5.0 if want > _lit[i] else 3.0))
		_posts[i].set_shader_parameter("lit", _lit[i])
		_posts[i].set_shader_parameter("called", _call)
		_posts[i].set_shader_parameter("swing", 0.5 + 0.5 * sin(_swing * 3.4 - i))
		_faces[i].set_shader_parameter("lit", _lit[i])
		_strips[i].visible = i > 0 and _call > 0.5 and _shown != i


func calls() -> int:
	return _shown if _call > 0.0 else -1


func lit() -> int:
	for i in _lit.size():
		if _lit[i] > 0.5:
			return i
	return -1
