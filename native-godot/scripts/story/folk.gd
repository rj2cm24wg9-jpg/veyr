class_name Folk
extends Node3D
## The body of one of Hearthfen's people: a sculpt with a skeleton, that stands, looks about, walks and talks. Made by
## tools/people from the models named in art/ASSETS.md. It faces -Z, its feet at the origin.

const TALL := 1.72 ## how tall every body is made
const STRIDE := 1.34 ## how fast the walk goes at that height, in metres a second
const SEEN := 95.0
const STILL := 45.0 ## past this nobody sees them breathe
const BLEND := 0.3
## Owed to the makers of the models, and shown under Controls.
const CREDIT := "Made with\nTanic, Penn, Corrin, Edda, Wren, the miner's wife and the camp's fire and hides: models created with Meshy (meshy.ai), CC BY 4.0, changed for this game. Mara, Mabry, Captain Bramble and Sera: Mint (mint.gg), CC0. Rocks: Poly Haven, CC0."

var state := ""

var _clips: AnimationPlayer
var _bones: Skeleton3D
var _talking := 0.0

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


## Speaks for a while, unless walking.
func talk(seconds: float) -> void:
	_talking = seconds


## Every frame: how fast it walks (0 stands) and whether somebody is there to look at.
func live(dt: float, pace: float, company := false) -> void:
	_talking = maxf(0.0, _talking - dt)
	if pace > 0.05:
		act("Walk", pace / (STRIDE * scale.x))
	else:
		act("Talk" if _talking > 0.0 else ("Look" if company else "Idle"))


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
