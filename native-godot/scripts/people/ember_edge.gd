class_name EmberEdge
extends MeshInstance3D
## "The edge glows when it is swung" (what the game says of the Emberite Greatsword). A thin skin of light along both edges of
## the blade: nothing is drawn while it is cold, and it lights nothing else.

const OF := "wpn_emberite_greatsword"
const EMBER := Color("ff8a30") ## as on the Emberforged Sword in web/src/game/play/weapons.ts
const RISE := 0.1 ## seconds to its brightest, and until it is cold again
const FALL := 0.5
const LINGERS := 0.06 ## seconds past the blow in which it still heats
## The blade's outline, half its width at each height, and how hot it gets there.
const OUTLINE := [[0.16, 0.0572, 0.0], [0.45, 0.0549, 0.8], [1.119, 0.0496, 1.0], [1.304, 0.0, 1.0]]
## From the light beside the edge to the flat of the blade: out from the edge, off the middle, how bright.
const ACROSS := [[0.055, 0.0, 0.0], [0.003, 0.0115, 0.9], [-0.009, 0.0245, 0.7], [-0.045, 0.0245, 0.0]]

var heat := 0.0
## Light is laid over light here, and the Compatibility renderer adds it up as the screen shows it: the same ember, told to each in its own numbers.
var _ember := EMBER.srgb_to_linear() * 0.95 if RenderingServer.get_current_rendering_method() == "gl_compatibility" else Color("ff6a1c") * 1.1

static var _shape: ArrayMesh


## The edge of a thing held, null when it has none that glows. `near`: in first person, where things have an angle of view of their own.
static func of(item: String, near := false) -> EmberEdge:
	if item != OF:
		return null
	var e := EmberEdge.new()
	if _shape == null:
		_shape = _make()
	e.mesh = _shape
	e.cast_shadow = SHADOW_CASTING_SETTING_OFF
	e.gi_mode = GI_MODE_DISABLED
	e.visible = false
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.vertex_color_use_as_albedo = true
	m.disable_fog = true
	if near:
		OwnHands.bring_near(m)
	e.material_override = m
	return e


## Every frame. `cutting`: from the start of a swing until its blow has fallen.
func swing(cutting: bool, dt: float) -> void:
	heat = move_toward(heat, 1.0 if cutting else 0.0, dt / (RISE if cutting else FALL))
	visible = heat > 0.0
	if visible:
		var c := _ember * heat
		c.a = 1.0
		(material_override as StandardMaterial3D).albedo_color = c


static func _make() -> ArrayMesh:
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var wide := ACROSS.size()
	for face: float in [-1.0, 1.0]:
		for side: float in [-1.0, 1.0]:
			for o: Array in OUTLINE:
				for a: Array in ACROSS:
					var tip: bool = o[1] == 0.0
					var lit: float = o[2] * a[2]
					s.set_color(Color(lit, lit, lit))
					s.add_vertex(Vector3(0.0 if tip else side * (o[1] + a[0]), o[0] + (a[0] * 1.6 if tip else 0.0), face * a[1]))
	for strip in 4:
		for y in OUTLINE.size() - 1:
			for x in wide - 1:
				var i := (strip * OUTLINE.size() + y) * wide + x
				for k: int in [i, i + 1, i + wide, i + 1, i + wide + 1, i + wide]:
					s.add_index(k)
	return s.commit()
