class_name Folk
extends Node3D
## The body of one of Hearthfen's people: a sculpt with a skeleton, that stands, looks about, walks and talks. Made by
## tools/people from the models named in data/models.json. It faces -Z, its feet at the origin.

const TALL := 1.72 ## how tall every body is made
const STRIDE := 1.34 ## how fast the walk goes at that height, in metres a second
const RUNNING := 3.6 ## and the run, for the bodies that have one
const HURRY := 2.0 ## faster than this is a run (web/src/game/engine/gait.ts)
const SEEN := 95.0
const STILL := 45.0 ## past this nobody sees them breathe
const BLEND := 0.3

var state := ""

var _clips: AnimationPlayer
var _bones: Skeleton3D

static var _coats: Dictionary[String, StandardMaterial3D] = {}


## `kind`: the file's name. `coat`: the same body in other clothes.
static func make(kind: String, tall := TALL, coat := "") -> Folk:
	var f := Folk.new()
	f.name = "Folk"
	var body: Node3D = (load("res://art/people/%s.glb" % kind) as PackedScene).instantiate()
	body.rotation.y = PI
	f.scale = Vector3.ONE * tall / TALL
	f.add_child(body)
	f._clips = body.find_children("*", "AnimationPlayer", true, false)[0]
	f._bones = body.find_children("*", "Skeleton3D", true, false)[0]
	for n: MeshInstance3D in body.find_children("*", "MeshInstance3D", true, false):
		n.material_override = _coat(coat if coat else kind)
		n.visibility_range_end = SEEN
	for clip in f._clips.get_animation_list():
		f._clips.get_animation(clip).loop_mode = Animation.LOOP_LINEAR
	f.act("Idle")
	# not all in step with one another
	f._clips.seek(float(absi(kind.hash()) % 100) / 100.0 * f._clips.current_animation_length, true)
	return f


## Puts something in a hand, "l" or "r": its handle along Y, which points forward from a hanging arm.
func hold(side: String, thing: Node3D) -> void:
	var at := BoneAttachment3D.new()
	_bones.add_child(at)
	at.bone_name = "handslot." + side
	at.add_child(thing)


## Every frame: how fast it walks, or what it does where it stands.
func live(pace: float, standing := "Idle") -> void:
	if pace < 0.05:
		act(standing)
		return
	var runs := pace > HURRY and _clips.has_animation("Run")
	act("Run" if runs else "Walk", clampf(pace / ((RUNNING if runs else STRIDE) * scale.x), 0.4, 1.8))


func act(clip: String, speed := 1.0) -> void:
	_clips.speed_scale = speed
	if clip != state:
		_clips.play(clip, BLEND if state else 0.0)
	state = clip


## Far off, the body keeps the pose it is in and costs nothing to move.
func awake(yes: bool) -> void:
	if _clips.active != yes:
		_clips.active = yes


static func _coat(name_: String) -> StandardMaterial3D:
	if not _coats.has(name_):
		var m := StandardMaterial3D.new()
		var at := "res://art/people/%s_%%s.webp" % name_
		m.albedo_texture = load(at % "coat")
		m.cull_mode = BaseMaterial3D.CULL_DISABLED # cloth is one skin thick
		m.roughness = 0.9
		if ResourceLoader.exists(at % "relief"):
			m.normal_enabled = true
			m.normal_texture = load(at % "relief")
		if ResourceLoader.exists(at % "shine"):
			m.roughness = 1.0
			m.roughness_texture = load(at % "shine")
			m.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
			m.metallic = 1.0
			m.metallic_texture = m.roughness_texture
			m.metallic_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_BLUE
		_coats[name_] = m
	return _coats[name_]
