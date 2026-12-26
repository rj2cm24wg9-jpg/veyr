class_name BramBody
extends Node3D
## Bram as he is seen: a man grown into his own bark. The man and the bark are models (data/models.json), the antlers and the
## beard of roots are built here; how he holds and swings the maul is worked out each frame, on top of the walk he was given.
## In the body's own space +Z is ahead, his right hand is on -X, and he is as tall as Folk.TALL.

const TALL := 2.1 ## web/src/game/play/bosses/bram.ts BRAM_TALL
const WOOD := Color("4a3a28")
const GRIP := 0.08 ## how much of the handle stands out below his right fist; the model begins at its foot
## Where the right hand is, which way the maul points, lean, twist, how much the left hand helps, how low he crouches.
const CARRY := [Vector3(-0.3, 1.12, 0.3), Vector3(-0.15, 0.62, -0.77), 0.06, 0.0, 0.0, 0.0]
const LIFT := [
	[Vector3(-0.46, 1.42, 0.0), Vector3(-0.55, 0.75, -0.4), -0.08, -0.6, 0.8, 0.04],
	[Vector3(0.22, 1.36, 0.22), Vector3(0.75, 0.6, -0.3), -0.02, 0.6, 0.8, 0.04],
	[Vector3(-0.08, 1.74, 0.1), Vector3(0.0, 0.5, -0.86), -0.24, 0.0, 1.0, 0.0],
]
const LAND := [
	[Vector3(0.12, 0.92, 0.46), Vector3(0.6, -0.3, 0.74), 0.32, 0.6, 0.8, 0.1],
	[Vector3(-0.36, 0.96, 0.42), Vector3(-0.7, -0.25, 0.66), 0.28, -0.6, 0.8, 0.1],
	[Vector3(-0.06, 0.8, 0.5), Vector3(0.0, -0.42, 0.9), 0.55, 0.0, 1.0, 0.16],
]
const BRACE := [Vector3(-0.28, 0.98, 0.0), Vector3(0.25, 0.12, 0.96), 0.5, -0.35, 0.8, 0.12]
const REEL := [Vector3(-0.42, 0.82, 0.12), Vector3(-0.35, -0.75, 0.55), -0.22, 0.3, 0.0, 0.08]
const KNEEL := [Vector3(-0.1, 1.05, 0.42), Vector3(0.0, -1.0, 0.05), 0.42, 0.0, 1.0, 0.42]

var _folk: Folk
var _bones: Skeleton3D
var _maul := Node3D.new()
var _bark: StandardMaterial3D
var _at: Array = CARRY.duplicate()
var _id: Dictionary[String, int] = {}


func _ready() -> void:
	_folk = Folk.make("penn", TALL)
	add_child(_folk)
	_bones = _folk._bones
	_folk._clips.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	for i in _bones.get_bone_count():
		_id[_bones.get_bone_name(i)] = i
	_bark = _paint("bram_bark", 0.9)
	_bark.emission_enabled = true
	_bark.emission = Color.BLACK
	_bark.emission_energy_multiplier = 0.25
	var suit := (load("res://art/bosses/bram_bark.glb") as PackedScene).instantiate()
	for piece: Array in [["chest", "chest"], ["shoulder_l", "upperarm.l"], ["shoulder_r", "upperarm.r"], ["skirt", "hips"]]:
		var n := suit.find_child(piece[0], true, false) as MeshInstance3D
		var worn := MeshInstance3D.new()
		worn.mesh = n.mesh
		worn.material_override = _bark
		worn.visibility_range_end = Folk.SEEN
		_on(piece[1]).add_child(worn)
	suit.free()
	_grow(_on("head"))
	var held := (load("res://art/bosses/bram_maul.glb") as PackedScene).instantiate()
	var maul := MeshInstance3D.new()
	maul.mesh = Models.meshes(held)[0].mesh
	held.free()
	maul.material_override = _paint("bram_maul", 0.85)
	maul.visibility_range_end = Folk.SEEN
	maul.scale = Vector3.ONE * 0.72
	maul.position.y = -GRIP
	_maul.add_child(maul)
	_bones.add_child(_maul)


## Something worn on a bone, laid out where it is when the body is at rest.
func _on(bone: String) -> Node3D:
	var hung := BoneAttachment3D.new()
	_bones.add_child(hung)
	hung.bone_name = bone
	var n := Node3D.new()
	n.transform = _bones.get_bone_global_rest(_id[bone]).affine_inverse()
	hung.add_child(n)
	return n


## The wood that came out of his head, and roots for a beard.
func _grow(head: Node3D) -> void:
	for s: float in [-1.0, 1.0]:
		Kit.put(head, Kit.tube(0.025, 0.05, 0.42, 6), Vector3(s * 0.17, 1.8, 0.0), WOOD, Vector3(-0.2, 0, -s * 0.7))
		Kit.put(head, Kit.tube(0.0, 0.03, 0.34, 5), Vector3(s * 0.3, 2.06, -0.04), WOOD, Vector3(-0.1, 0, s * 0.1))
		Kit.put(head, Kit.tube(0.0, 0.026, 0.26, 5), Vector3(s * 0.38, 1.96, 0.03), WOOD, Vector3(0.4, 0, -s * 1.05))
		Kit.put(head, Kit.tube(0.0, 0.024, 0.2, 5), Vector3(s * 0.2, 1.93, 0.06), WOOD, Vector3(0.7, 0, s * 0.2))
		Kit.put(head, Kit.ball(0.06), Vector3(s * 0.15, 1.72, 0.0), Kit.MOSS)
		Kit.put(head, Kit.tube(0.022, 0.0, 0.26, 5), Vector3(s * 0.045, 1.37, 0.13), WOOD.lightened(0.08), Vector3(-0.15, 0, s * 0.16))
	Kit.put(head, Kit.tube(0.03, 0.0, 0.34, 5), Vector3(0, 1.34, 0.145), WOOD.lightened(0.08), Vector3(-0.15, 0, 0))
	for i in 7: # a ring of twigs over the brow
		var a := lerpf(-1.5, 1.5, i / 6.0)
		Kit.put(head, Kit.tube(0.0, 0.03, 0.2, 5), Vector3(sin(a) * 0.125, 1.69, cos(a) * 0.125), WOOD, Vector3(0.45 * cos(a), 0, -0.45 * sin(a)))
	Still.join(head)


static func _paint(name_: String, rough: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = load("res://art/bosses/%s_coat.webp" % name_)
	m.roughness = rough
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	return m


## How brightly the sap burns under the bark.
func glow(c: Color) -> void:
	if _bark.emission != c:
		_bark.emission = c


## A frame of him: how fast he walks, the hold he is going to, and how quickly he gets there.
func live(dt: float, pace: float, to: Array, quick: float, kneel := 0.0) -> void:
	if pace > 0.05:
		_folk.act("Walk", pace / (Folk.STRIDE * _folk.scale.x))
	else:
		_folk.act("Idle")
	_folk._clips.advance(dt)
	var k := 1.0 - exp(-quick * dt)
	for i in _at.size():
		_at[i] = lerp(_at[i], to[i], k)
	var maul: Vector3 = (_at[1] as Vector3).normalized()
	_folk.position.y = -float(_at[5]) * _folk.scale.y
	_turn("spine", Quaternion(Vector3.UP, _at[3] * 0.5) * Quaternion(Vector3.RIGHT, _at[2] * 0.5))
	_turn("chest", Quaternion(Vector3.UP, _at[3] * 0.5) * Quaternion(Vector3.RIGHT, _at[2] * 0.5))
	_turn("head", Quaternion(Vector3.RIGHT, 0.5 * kneel - _at[2] * 0.6 * (1.0 - kneel)))
	_reach("upperarm.r", "lowerarm.r", "hand.r", _at[0], Vector3(-0.7, -0.6, -0.4), 1.0)
	_reach("upperarm.l", "lowerarm.l", "hand.l", _at[0] + maul * 0.2, Vector3(0.7, -0.6, -0.4), _at[4])
	var low: float = _at[5]
	if low > 0.02: # the feet stay on the ground
		var one := smoothstep(0.2, 0.42, low)
		_reach("upperleg.l", "lowerleg.l", "foot.l", Vector3(0.15, 0.12 + low, lerpf(0.08, 0.32, one)), Vector3(0.1, 0.1, 1), 1.0)
		_reach("upperleg.r", "lowerleg.r", "foot.r", Vector3(-0.15, 0.12 + low, lerpf(-0.06, -0.42, one)), Vector3(-0.1, -0.2, 1), 1.0)
	var fist := _bones.get_bone_global_pose(_id["handslot.r"]).origin
	var side := maul.cross(Vector3.RIGHT if absf(maul.x) < 0.8 else Vector3.BACK).normalized()
	_maul.transform = Transform3D(Basis(side, maul, side.cross(maul)), fist)


## Turns a bone, as seen from the whole body.
func _turn(bone: String, by: Quaternion) -> void:
	var i := _id[bone]
	_bones.set_bone_pose_rotation(i, _above(i).inverse() * by * _bones.get_bone_global_pose(i).basis.get_rotation_quaternion())


func _above(i: int) -> Quaternion:
	return _bones.get_bone_global_pose(_bones.get_bone_parent(i)).basis.get_rotation_quaternion()


## Bends a limb so that its end comes to `to`, the joint toward `bend`.
func _reach(upper: String, lower: String, end: String, to: Vector3, bend: Vector3, much: float) -> void:
	if much < 0.02:
		return
	var from := _bones.get_bone_global_pose(_id[upper]).origin
	var a := from.distance_to(_bones.get_bone_global_pose(_id[lower]).origin)
	var b := _bones.get_bone_global_pose(_id[lower]).origin.distance_to(_bones.get_bone_global_pose(_id[end]).origin)
	var way := to - from
	var far := clampf(way.length(), absf(a - b) + 0.02, a + b - 0.01)
	way = way.normalized()
	var along := (a * a + far * far - b * b) / (2.0 * far)
	var out := (bend - way * bend.dot(way)).normalized() * sqrt(maxf(0.0, a * a - along * along))
	_aim(upper, lower, way * along + out, much)
	var elbow := _bones.get_bone_global_pose(_id[lower]).origin
	_aim(lower, end, from + way * far - elbow, much)


func _aim(bone: String, next: String, way: Vector3, much: float) -> void:
	var g := _bones.get_bone_global_pose(_id[bone])
	var now := (_bones.get_bone_global_pose(_id[next]).origin - g.origin).normalized()
	_turn(bone, Quaternion.IDENTITY.slerp(Quaternion(now, way.normalized()), much))
