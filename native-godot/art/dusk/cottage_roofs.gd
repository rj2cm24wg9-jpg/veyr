extends RefCounted
## One set of turned clay fittings and two courses of lapped ridge tiles.
## Still.join bakes the pieces into the same village cells as Kit.house.

const CLAY := Color("83412d")
const LIP := Color("af6038")
const SOOT := Color("271f30")
const CROWN := 4.75
const MOUTH := 0.54

var _low := Settings.preset_name() == "performance"
var _pot: Dictionary = {}
var _tile: ArrayMesh


func _init() -> void:
	# Radius and height, from the foot up the outside and down the throat.
	var foot := Vector2(0.23, 0)
	var neck := Vector2(0.16, 0.42)
	var rim := Vector2(0.21, MOUTH)
	var bore := Vector2(0.12, MOUTH)
	var body := [foot, neck] if _low else [foot, Vector2(0.23, 0.08), Vector2(0.175, 0.14), neck]
	_pot[CLAY] = _turn(body)
	_pot[LIP] = _turn([neck, Vector2(0.21, 0.46), rim, bore])
	_pot[SOOT] = _turn([bore, Vector2(0.11, 0.31)])
	_tile = _ridge_tile()


func place(house: Node3D, width: float, thatch: bool) -> Vector3:
	var stack := Vector3(width * 0.32, 5.4, -0.5)
	Kit.put(house, Kit.box(Vector3(0.81, 0.105, 0.81)), stack, Color("514050"))
	var bed := stack + Vector3.UP * 0.05
	for tint: Color in _pot:
		Kit.put(house, _pot[tint], bed, tint)
	# The rotated roof prism overhangs the gables by 45 cm at each end.
	var span := width + 0.94
	var count := ceili(span / (0.72 if _low else 0.49))
	var step := span / count
	var glaze := [CLAY, Color("71392c"), Color("935034")] if thatch else [Color("483243"), Color("593c46"), Color("67434a")]
	for i in count:
		var x := step * (i + 0.5) - span / 2
		var tile := Kit.put(house, _tile, Vector3(x, CROWN, 0), glaze[(i + i / 3) % 3])
		tile.scale.x = step + 0.035
	return house.transform * (bed + Vector3.UP * MOUTH)


func _turn(profile: Array) -> ArrayMesh:
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var sides := 8 if _low else 12
	for i in sides:
		var left := Vector3.BACK.rotated(Vector3.UP, TAU * i / sides)
		var right := Vector3.BACK.rotated(Vector3.UP, TAU * (i + 1) / sides)
		for j in profile.size() - 1:
			var a: Vector2 = profile[j]
			var b: Vector2 = profile[j + 1]
			_quad(s, left * a.x + Vector3.UP * a.y, left * b.x + Vector3.UP * b.y,
				right * b.x + Vector3.UP * b.y, right * a.x + Vector3.UP * a.y)
	return Still.finish(s)


func _ridge_tile() -> ArrayMesh:
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	# Sweep an arched section down the ridge. The proud leading edge
	# covers the next tile, leaving a narrow shadow at every joint.
	var sections := 4 if _low else 6
	for i in sections:
		var a := _arc(i, sections)
		var b := _arc(i + 1, sections)
		var front := Vector3.RIGHT * 0.5
		var back := Vector3.LEFT * 0.5
		var lap := Vector3.UP * 0.045
		_quad(s, back + a, front + a + lap, front + b + lap, back + b)
		var base := Vector3.DOWN * 0.16
		_quad(s, front + a + lap, front + a + base, front + b + base, front + b + lap)
		_quad(s, back + a, back + b, back + b + base, back + a + base)
	return Still.finish(s)


func _arc(i: int, sections: int) -> Vector3:
	var angle := PI * i / sections
	return Vector3(0, 0.385 * sin(angle) - 0.30, -0.255 * cos(angle))


func _quad(s: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3) -> void:
	s.set_normal((c - a).cross(b - a).normalized())
	for point: Vector3 in [a, b, c, a, c, d]:
		s.add_vertex(point)
