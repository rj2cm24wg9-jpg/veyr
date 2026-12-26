class_name FriendRing
extends MeshInstance3D
## The soft ring on the ground at a friend's feet, with a notch for the way they face: amber, and red when they are down.
## Shape, colours and distances are the web game's (web/src/game/play/remote.ts, ringShape and ring).

const AMBER := Color("ffb257")
const DOWN := Color("d9533a")
const UP := Color("ffe6b0") ## somebody has just pulled them up: it swells
## Metres from the eye. Between the first two it widens and brightens, then it fades out; whoever is down keeps theirs longer.
const GROW := Vector2(7, 18)
const GROW_BY := 1.1
const FADE := Vector2(22, 36)
const FADE_DOWN := Vector2(32, 52)
## Radius and how solid it is there.
const BANDS := [[0.4, 0.0], [0.5, 1.0], [0.64, 1.0], [0.76, 0.0]]
const SIDES := 40

static var _shape: ArrayMesh
## The first ring's paint, kept: when nobody uses a paint any more the graphics card's program for it goes too, and the
## next friend to come would hold the picture still while it is made again.
static var _kept: StandardMaterial3D

var _paint := StandardMaterial3D.new()


func _init() -> void:
	if _shape == null:
		_shape = _make()
	mesh = _shape
	position.y = 0.06 # just clear of the ground they stand on
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_paint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_paint.cull_mode = BaseMaterial3D.CULL_DISABLED
	_paint.vertex_color_use_as_albedo = true
	_paint.disable_receive_shadows = true
	material_override = _paint
	if _kept == null:
		_kept = _paint


## `far`: metres from the eye. `up`: 1 when they have just been helped up, sinking to 0.
func show_for(far: float, down: bool, up := 0.0) -> void:
	var grow := smoothstep(GROW.x, GROW.y, far)
	var fade := FADE_DOWN if down else FADE
	var solid := lerpf(0.9 if down else 0.7, 0.95, grow) * (1.0 - smoothstep(fade.x, fade.y, far))
	visible = solid > 0.01
	_paint.albedo_color = Color(DOWN if down else UP if up > 0.0 else AMBER, solid)
	var size := (1.0 + GROW_BY * grow) * (1.0 + 0.45 * up)
	scale = Vector3(size, 1, size)


static func _make() -> ArrayMesh:
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var put := func(r: float, a: float, solid: float) -> void:
		s.set_color(Color(1, 1, 1, solid))
		s.add_vertex(Vector3(sin(a) * r, 0, -cos(a) * r))
	for i in SIDES:
		var a := TAU * i / SIDES
		var b := TAU * (i + 1) / SIDES
		for j in BANDS.size() - 1:
			var near: Array = BANDS[j]
			var wide: Array = BANDS[j + 1]
			for p: Array in [[near, a], [wide, a], [wide, b], [near, a], [wide, b], [near, b]]:
				put.call(p[0][0], p[1], p[0][1])
	put.call(1.14, 0.0, 1.0)
	put.call(0.78, -0.32, 0.85)
	put.call(0.78, 0.32, 0.85)
	return s.commit()
