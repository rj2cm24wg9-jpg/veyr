extends "res://tests/perf/smooth.gd"
## Rock is shaped by the row, eight points at a time. What comes out must be what the plain way gives, cell by cell, to the
## last bit; and it must cost far less.


## A field like any other, some of whose surface is drawn apart, as a cave's mouth is.
class Apart:
	extends DigField
	func _init(p_size := Vector3i(64, 40, 64)) -> void:
		super(p_size)
		skinned = true
	func skin(solid_: Vector3i, open: Vector3i) -> bool:
		return (solid_.x + 2 * open.y + open.z) % 3 == 0


func _dug(f: DigField) -> DigField:
	for i in 150:
		f.dig(Vector3(16, 9, 16) + Vector3(sin(i * 12.9898) * 9.0, 2.5 * sin(i * 1.7), cos(i * 78.233) * 9.0), 1.2, 9)
	return f


## Every density there can be, side by side, at the field's sides too.
func _wild(f: DigField) -> DigField:
	var r := RandomNumberGenerator.new()
	r.seed = 5
	for i in f.density.size():
		f.density[i] = [0, 255, 127, 128, r.randi() % 256, 0, 255, 255][r.randi() % 8]
	return f


func _same_surface(f: DigField, what: String) -> void:
	var vertices := 0
	var apart := 0
	var wrong: Array = []
	for y in ceili(f.size.y / 16.0):
		for z in ceili(f.size.z / 16.0):
			for x in ceili(f.size.x / 16.0):
				var from := Vector3i(x, y, z) * 16
				var plain := Plain.build(f, from, 16)
				var quick := DigMesher.build(f, from, 16)
				vertices += plain.vertices.size()
				apart += plain.skins.size()
				for part: String in plain:
					if quick[part] != plain[part]:
						wrong.append([from, part])
	check(vertices > 1000 and wrong.is_empty() and (apart > 0) == f.skinned, "%s is the same, to the last bit (%d vertices, wrong: %s)" % [what, vertices, wrong.slice(0, 4)])


func test_it_is_the_same_rock() -> void:
	_same_surface(DigField.new(), "the hill nobody has dug")
	_same_surface(_dug(DigField.new()), "the hill somebody has dug")
	_same_surface(_dug(Apart.new()), "and with some of it drawn apart")
	_same_surface(_wild(DigField.new(Vector3i(20, 33, 18))), "rock without any order")
	_same_surface(_wild(Apart.new(Vector3i(18, 18, 18))), "and with some of that drawn apart")
	# as the deep and the caves ask: a small field that is the chunk and one point round it
	var w := _wild(DigField.new(Vector3i.ONE * 18))
	check(DigMesher.build(w, Vector3i.ONE, 16) == Plain.build(w, Vector3i.ONE, 16), "a chunk cut out with its surroundings too")


func test_it_costs_far_less() -> void:
	var f := _dug(DigField.new())
	var least := [INF, INF]
	for turn in 4:
		for who in 2:
			var t := _worked()
			for z in 4:
				for x in 4:
					if who:
						DigMesher.build(f, Vector3i(x, 1, z) * 16, 16)
					else:
						Plain.build(f, Vector3i(x, 1, z) * 16, 16)
			least[who] = minf(least[who], _worked() - t)
	check(least[1] * 2.0 < least[0], "less than half of what the plain way costs: %.2f ms a chunk, and %.2f" % [least[1] / 16.0, least[0] / 16.0])
	print("     a chunk of rock: %.2f ms the plain way, %.2f ms now" % [least[0] / 16.0, least[1] / 16.0])
