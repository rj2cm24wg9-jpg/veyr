extends RefCounted
## Static fittings for the covered well. All heights are relative to the
## original plinth. Still.join folds these into the village's painted mesh.

const OAK := Color("563024")
const IRON := Color("302738")
const MOSS := Color("39402a")
const WATER := Color("274054")
const HEMP := Color("b48a54")


static func place(parent: Node3D, at: Vector3) -> void:
	var low := Settings.preset_name() == "performance"
	# Shadow inside the shaft, with a lip of individually laid coping stones.
	Kit.put(parent, Kit.tube(0.75, 0.75, 0.015, 12), at + Vector3.UP * 0.903, Color("1e192b"))
	var stones := [Color("71616a"), Color("786560"), Color("665963"), Color("837063")]
	for i in 12:
		var angle := (i + 0.5) * TAU / 12
		var out := Vector3(sin(angle), 0, cos(angle))
		# The two front stones are replaced by a shallow filling trough.
		if i == 0 or i == 11:
			continue
		var h := 0.16 + 0.012 * (i % 3)
		Kit.put(parent, Kit.box(Vector3(0.46, h, 0.35)), at + out * 0.85 + Vector3.UP * (0.895 + h / 2), stones[i % 4], Vector3.UP * angle)
		if not low and i in [2, 5, 8, 10]:
			Kit.put(parent, Kit.box(Vector3(0.31, 0.065, 0.08)), at + out * 1.0 + Vector3.UP * 0.914, MOSS, Vector3.UP * angle)
	_trough(parent, at + Vector3(0, 0.9, 0.8), low)
	# The rope leaves the near tangent of the horizontal windlass.
	var hub := at + Vector3(0, 1.98, 0)
	var axis := Vector3.BACK * PI / 2
	Kit.put(parent, Kit.tube(0.072, 0.072, 2.22, 8), hub, OAK, axis)
	Kit.put(parent, Kit.tube(0.095, 0.095, 0.34, 10), hub, HEMP, axis)
	if not low:
		for i in range(-3, 4):
			Kit.put(parent, Kit.tube(0.101, 0.101, 0.016, 10), hub + Vector3.RIGHT * i * 0.045, Color("88603d"), axis)
	for side in [-1, 1]:
		Kit.put(parent, Kit.tube(0.12, 0.12, 0.055, 8), hub + Vector3.RIGHT * side * 1.04, IRON, axis)
	Kit.put(parent, Kit.box(Vector3(0.055, 0.36, 0.065)), hub + Vector3(1.09, -0.14, 0), IRON)
	Kit.put(parent, Kit.tube(0.04, 0.04, 0.22, 8), hub + Vector3(1.19, -0.29, 0), HEMP, axis)
	Kit.put(parent, Kit.tube(0.016, 0.016, 0.37, 6), hub + Vector3(0, -0.18, 0.09), HEMP)
	_bucket(parent, at + Vector3(0, 1.12, 0.09), low)


static func _bucket(parent: Node3D, foot: Vector3, low: bool) -> void:
	var sides := 8 if low else 12
	Kit.put(parent, Kit.tube(0.19, 0.145, 0.31, sides), foot + Vector3.UP * 0.155, Color("965532"))
	Kit.put(parent, Kit.tube(0.17, 0.17, 0.008, sides), foot + Vector3.UP * 0.311, WATER)
	for y: float in [0.045, 0.265]:
		var r := 0.152 + y * 0.145
		Kit.put(parent, Kit.tube(r, r - 0.005, 0.034, sides), foot + Vector3.UP * y, IRON)
	for side: float in [-1.0, 1.0]:
		var lug := foot + Vector3(side * 0.19, 0.27, 0)
		var crown := foot + Vector3.UP * 0.51
		Kit.put(parent, Kit.box(Vector3(0.02, lug.distance_to(crown), 0.024)), lug.lerp(crown, 0.5), IRON, Vector3.BACK * side * atan2(0.19, 0.24))
		if not low:
			Kit.put(parent, Kit.ball(0.029), lug, Kit.COPPER)


static func _trough(parent: Node3D, at: Vector3, low: bool) -> void:
	Kit.put(parent, Kit.box(Vector3(0.93, 0.14, 0.36)), at + Vector3.UP * 0.067, WATER)
	for side: float in [-1.0, 1.0]:
		Kit.put(parent, Kit.box(Vector3(1.04, 0.19, 0.055)), at + Vector3(0, 0.09, side * 0.175), OAK)
		Kit.put(parent, Kit.box(Vector3(0.07, 0.21, 0.32)), at + Vector3(side * 0.48, 0.1, 0), OAK)
		Kit.put(parent, Kit.box(Vector3(0.047, 0.198, 0.416)), at + Vector3(side * 0.38, 0.09, 0), IRON)
	if not low:
		for i in 3:
			Kit.put(parent, Kit.box(Vector3(0.18 - 0.03 * i, 0.004, 0.012)), at + Vector3(0.14 * i - 0.16, 0.138, 0.08 - 0.06 * i), Color("86a099"))
