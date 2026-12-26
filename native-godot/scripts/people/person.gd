class_name Person
extends Node3D
## One of the five people of the game, on their feet, in whatever they wear and with whatever they hold. They stand at this
## node's place and look along its +Z, like every model of the game.
##
##   var p := Person.new(); add_child(p)
##   p.be(&"isolde")                              who they are
##   p.wear(PersonCut.code_of(bag.equipped))      five letters: head, chest, hands, legs, feet
##   p.hold("wpn_iron_sword", "arm_oak_shield")   item ids
##   p.move(ahead, aside)                         every frame: metres a second, as the body stands
##   p.guard(on)                                  every frame
##   p.act(&"light1", 0.42)                       once for each blow, dodge, cast …
##
## Dressing happens on a worker thread; until it is done they go on in what they had on.
## Godot is the game (Xbox first); how the bodies and moves were made is told in tools/heroes/README.md.

signal dressed

const GAITS: Array[StringName] = [&"walk", &"jog", &"run", &"sprint"]
const SPEEDS: Array[float] = [1.3, 2.6, 4.2, 6.4]
## what an item in the main hand is swung as
const HOLDS: Dictionary[String, StringName] = {
	"sword": &"one", "dagger": &"one", "mace": &"one", "greatsword": &"two", "pick": &"pick", "axe": &"axe",
	"staff": &"staff", "spear": &"spear", "bow": &"bow",
}
## held in both hands
const BOTH: Array[StringName] = [&"two", &"staff", &"spear", &"bow"]
## moves that take the legs along even while walking
const WHOLE: Array[StringName] = [&"dodge", &"dead"]
## where a weapon that is put away hangs, on someone who stands (STOW in the browser game's Game.ts)
const STOWED := Vector3(-0.18, 1.62, -0.22)
const ASLANT := -2.6
const BOX := AABB(Vector3(-0.8, -0.1, -0.8), Vector3(1.6, 2.3, 1.6))
const LYING := AABB(Vector3(-2.1, -0.3, -2.1), Vector3(4.2, 2.6, 4.2))
const BODY_SHADER := preload("res://shaders/people/body.gdshader")
const HAIR_SHADER := preload("res://shaders/people/hair.gdshader")
const SUIT_SHADER := preload("res://shaders/people/suit.gdshader")

var who: StringName = &""
var code := PersonCut.BARE
## which set of moves is in use: "one", "two_shield" …
var held: StringName = &""
var skeleton: Skeleton3D
var hand_r: Node3D
var hand_l: Node3D
var strap: Node3D

static var _suit_materials: Dictionary[String, ShaderMaterial] = {}
static var _graph: AnimationNodeBlendTree

var _choice := Vector3i(-1, -1, -1)
var _data: PersonData
var _moves: PersonMoves
var _pose: PersonPose
var _tree: AnimationTree
var _worn: MeshInstance3D
var _hair: MeshInstance3D
var _circlet: MeshInstance3D
var _body_material: ShaderMaterial
var _hair_material: ShaderMaterial
var _task := -1
var _job: PersonBuild
var _stale := false
var _going := Vector2.ZERO
var _want := Vector2.ZERO
var _guarding := false
var _riding := false
var _sat := 0.0


## Who they are; `choice`: skin, hair colour and coat (PersonLook), -1 for their own.
func be(person: StringName, choice := Vector3i(-1, -1, -1)) -> void:
	person = PersonLook.known(person)
	_choice = choice
	if person == who:
		_colour()
		return
	who = person
	_stand()
	_dress()


## What they have on: a letter each for head, chest, hands, legs and feet (PersonCut.SUITS), "-" for their own clothes.
func wear(letters: String) -> void:
	if letters == code:
		return
	code = letters
	if who != &"":
		_dress()


func busy() -> bool:
	return _task >= 0


## Waits until they are dressed. For loading screens and tests, never for play.
func wait_dressed() -> void:
	while _task >= 0:
		_done()


func _exit_tree() -> void:
	if _task >= 0:
		WorkerThreadPool.wait_for_task_completion(_task)
		_task = -1


# ------------------------------------------------------------------------------------------------------------- body

func _stand() -> void:
	for n: Node in [skeleton, _tree]:
		if n != null:
			remove_child(n)
			n.queue_free()
	_data = load(PersonBuild.ART + who + ".res")
	_moves = load(PersonBuild.ART + who + "_moves.res")
	skeleton = Skeleton3D.new()
	skeleton.name = "Skeleton"
	var skin := Skin.new()
	for i: int in _data.joints.size():
		skeleton.add_bone(_data.joints[i])
		var on := _data.parents[i]
		if on >= 0:
			skeleton.set_bone_parent(i, on)
		var rest := Transform3D(Basis.IDENTITY, _data.rests[i] - (_data.rests[on] if on >= 0 else Vector3.ZERO))
		skeleton.set_bone_rest(i, rest)
		skeleton.set_bone_pose_position(i, rest.origin)
		if i < PersonPose.JOINTS:
			skin.add_named_bind(_data.joints[i], Transform3D(Basis.IDENTITY, -_data.rests[i]))
	add_child(skeleton)
	_worn = _instance(skin, true)
	_hair = _instance(skin, false)
	_body_material = ShaderMaterial.new()
	_body_material.shader = BODY_SHADER
	_hair_material = ShaderMaterial.new()
	_hair_material.shader = HAIR_SHADER
	_colour()
	hand_r = _socket("GripR")
	hand_l = _socket("GripL")
	strap = _socket("Shield")
	_back = Node3D.new()
	_back.position = STOWED - _data.rests[_data.joints.find("Spine2")]
	_back.rotation.z = ASLANT
	_socket("Spine2").add_child(_back)
	var had := [_main, _off, _away]
	_away = ""
	_away_thing = null
	_main = ""
	_off = ""
	_main_thing = null
	_off_thing = null
	_circlet = MeshInstance3D.new()
	_circlet.mesh = _data.circlet
	_circlet.visible = false
	_socket("Head").add_child(_circlet)
	_pose = PersonPose.new()
	_pose.name = "Pose"
	skeleton.add_child(_pose)
	_pose.know(_data)
	_tree = AnimationTree.new()
	_tree.name = "Moves"
	add_child(_tree)
	_tree.root_node = ^".."
	if _graph == null:
		_graph = _make_graph()
	_tree.tree_root = _graph
	held = &""
	_take(&"bare")
	hold(had[0], had[1])
	stow(had[2])
	_tree.active = true


func _instance(skin: Skin, shadow: bool) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.skin = skin
	m.custom_aabb = BOX
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	skeleton.add_child(m)
	m.skeleton = ^".."
	return m


func _socket(bone: String) -> BoneAttachment3D:
	var b := BoneAttachment3D.new()
	b.name = "On" + bone
	b.bone_name = bone
	skeleton.add_child(b)
	return b


func _colour() -> void:
	if _body_material == null:
		return
	var t := PersonLook.tints(who, _choice)
	_body_material.set_shader_parameter(&"tint", t)
	_hair_material.set_shader_parameter(&"tint", t)


# --------------------------------------------------------------------------------------------------------- dressing

func _dress() -> void:
	if _task >= 0:
		_stale = true
		return
	_job = PersonBuild.new(who, code)
	_task = WorkerThreadPool.add_task(_job.run, true, "dress " + who)


func _done() -> void:
	WorkerThreadPool.wait_for_task_completion(_task)
	_task = -1
	var j := _job
	_job = null
	if _stale:
		_stale = false
		_dress()
		if j.who != who:
			return
	var of: String = j.who
	for k: String in ["base", "normal", "orm"]:
		_body_material.set_shader_parameter(_slot(k), j.picture(of, k))
	_hair_material.set_shader_parameter(&"base", j.picture(of, "hair"))
	_worn.mesh = j.worn
	for i: int in j.worn.get_surface_count():
		_worn.set_surface_override_material(i, _body_material if i == 0 else _suit_material(j.suits[i - 1], j))
	_hair.mesh = j.hair
	if j.hair != null:
		_hair.set_surface_override_material(0, _hair_material)
	_circlet.visible = j.code.begins_with(PersonCut.CIRCLET)
	dressed.emit()


static func _slot(kind: String) -> StringName:
	return &"bumps" if kind == "normal" else StringName(kind)


static func _suit_material(letter: String, j: PersonBuild) -> ShaderMaterial:
	if not _suit_materials.has(letter):
		var m := ShaderMaterial.new()
		m.shader = SUIT_SHADER
		for k: String in ["base", "normal", "orm"]:
			m.set_shader_parameter(_slot(k), j.picture(PersonBuild.PICTURES[letter], k))
		_suit_materials[letter] = m
	return _suit_materials[letter]


# ------------------------------------------------------------------------------------------------------------ moves

## What is in the hands, as item ids; "" for nothing.
func hold(main: String, off: String) -> void:
	var family := str(GameData.item(main).get("family", ""))
	var set_: StringName = HOLDS.get(family, &"bare")
	var bow := set_ == &"bow"
	# a bow takes both hands: what was on the arm is put away
	if bow:
		off = ""
	if off != "":
		set_ = StringName(set_ + "_shield")
	_take(set_)
	if main != _main:
		_main = main
		_main_thing = _hang(_main_thing, hand_l if bow else hand_r, main)
	if off != _off:
		_off = off
		_off_thing = _hang(_off_thing, strap, off)


## The weapon carried on the back, as an item id; "" for none.
func stow(item: String) -> void:
	if item != _away:
		_away = item
		_away_thing = _hang(_away_thing, _back, item)


var _main := ""
var _off := ""
var _away := ""
var _back: Node3D
## the moves that swing what the hand holds
const CUTS: Array[StringName] = [&"light1", &"light2", &"light3", &"heavy"]
var _away_thing: Held
var _main_thing: Held
var _off_thing: Held


## What the weapon hand holds, null when that is nothing.
func in_hand() -> Held:
	return _main_thing


func _hang(was: Held, on: Node3D, item: String) -> Held:
	if was != null:
		was.queue_free()
	if item == "" or on == null:
		return null
	var it := Held.make(GameData.item(item))
	on.add_child(it)
	return it


func _take(set_: StringName) -> void:
	if set_ == held or _moves == null or not _moves.holds.has(set_):
		return
	if held != &"":
		_pose.ease_over(0.18)
		_tree.remove_animation_library(&"")
	held = set_
	_tree.add_animation_library(&"", _moves.holds[set_])
	_pose.stance = _clip(&"guard")
	_pose.drawn = _clip(&"heavy")
	_pose.both = held in BOTH
	_pose.move = null


func _clip(name_: StringName) -> Animation:
	var lib := _moves.holds[held]
	return lib.get_animation(name_) if lib.has_animation(name_) else null


## How fast the body goes, metres a second: ahead and to its left, as it stands.
func move(ahead: float, aside: float) -> void:
	_want = Vector2(aside, ahead)


func guard(on: bool) -> void:
	_guarding = on


## What a guard has gone through, every frame, 0 to 1 each: see PersonPose. Only our own hero shows it (HeroMarks).
func brace(strain: float, sweep: float, answer: float, open: float) -> void:
	_pose.strain = strain
	_pose.sweep = sweep
	_pose.answer = move_toward(_pose.answer, answer, 0.12)
	_pose.open = open


func ride(on: bool) -> void:
	_riding = on


## One move from its beginning to its end, over `seconds` (0: as long as it was made): light1 light2 light3 heavy dodge hurt
## gather mine fell cast dead.
## `lands`: the second in which the blow falls, for rules that count it; the move is fitted to them, never they to it.
func act(name_: StringName, seconds: float, lands := -1.0) -> void:
	var a := _clip(name_)
	if a == null:
		return
	_pose.ease_over(0.07 if name_ != &"dead" else 0.12)
	_pose.move = a
	_pose.at = 0.0
	_pose.whole = WHOLE.has(name_)
	_stays = name_ == &"dead"
	_cuts = name_ in CUTS
	var main := float(a.get_meta(&"seconds", a.length)) if not _stays else a.length
	seconds = main if seconds <= 0.0 else maxf(seconds, 0.05)
	_acted = 0.0
	_long = seconds
	_ends = main
	_falls = main * float(a.get_meta(&"strike", 0.5))
	_lands = lands if lands > 0.0 and lands < seconds else seconds * _falls / main
	_worn.custom_aabb = LYING if _stays else BOX
	_hair.custom_aabb = _worn.custom_aabb


var _acted := 0.0 ## seconds since the move began
var _long := 1.0 ## how long it may take, and when its blow falls
var _lands := 0.5
var _ends := 1.0 ## the same two in the move's own time
var _falls := 0.5
var _stays := false
var _cuts := false


## Where in the move they are: its blow falls when the rules say so, and a little of the way back follows its end.
func _in_move() -> float:
	if _acted < _lands:
		return _acted / _lands * _falls
	if _acted < _long:
		return _falls + (_acted - _lands) / (_long - _lands) * (_ends - _falls)
	return _ends + _acted - _long


## Back on their feet, whatever they were doing.
func stop() -> void:
	if _pose == null or _pose.move == null:
		return
	_pose.ease_over(0.15)
	_pose.move = null
	_stays = false
	_worn.custom_aabb = BOX
	_hair.custom_aabb = BOX


## They light up for a moment: a blow went home.
func flash(seconds: float) -> void:
	_lit = seconds
	_light(1.0)


var _lit := 0.0


func _light(much: float) -> void:
	for m: MeshInstance3D in [_worn, _hair, _circlet]:
		if m != null:
			m.set_instance_shader_parameter(&"struck", much)


func _process(dt: float) -> void:
	if _task >= 0 and WorkerThreadPool.is_task_completed(_task):
		_done()
	if _tree == null:
		return
	if _lit > 0.0:
		_lit -= dt
		if _lit <= 0.0:
			_light(0.0)
	_going = _going.lerp(_want, 1.0 - exp(-12.0 * dt))
	var speed := _going.length()
	var back := _going.y < -0.1 and _going.y < -0.35 * absf(_going.x)
	# the legs go where the feet go: ahead, or, stepping back, the other way round
	var way := atan2(_going.x, _going.y) if not back else atan2(-_going.x, -_going.y)
	var walking := smoothstep(0.05, 0.7, speed)
	_pose.turn = lerpf(_pose.turn, clampf(way, -1.15, 1.15) * walking, 1.0 - exp(-14.0 * dt))
	_pose.still = 1.0 - walking
	_pose.raised = move_toward(_pose.raised, 1.0 if _guarding else 0.0, dt / (0.12 if _guarding else 0.18))
	if _pose.move != null:
		_acted += dt
		_pose.at = _in_move()
		if _pose.at >= _pose.move.length and not _stays:
			_pose.move = null
	if _main_thing != null and _main_thing.edge != null:
		_main_thing.edge.swing(_cuts and _pose.move != null and _acted < _lands + EmberEdge.LINGERS, dt)
	_sat = move_toward(_sat, 1.0 if _riding else 0.0, dt / 0.25)
	_tree.set(&"parameters/gait/blend_position", _place_of(speed))
	_tree.set(&"parameters/pace/scale", (speed / clampf(speed, SPEEDS[0], SPEEDS[-1])) * (-1.0 if back else 1.0))
	_tree.set(&"parameters/go/blend_amount", walking)
	_tree.set(&"parameters/sit/blend_amount", _sat)


## Where between two gaits a speed lies, so that the feet keep to the ground: a mix of two steps is as long, and takes as
## long, as the mix of their lengths and times.
func _place_of(speed: float) -> float:
	for i: int in range(1, SPEEDS.size()):
		if speed < SPEEDS[i]:
			var slow := _clip(GAITS[i - 1]).length * maxf(0.0, speed - SPEEDS[i - 1])
			var fast := _clip(GAITS[i]).length * (SPEEDS[i] - speed)
			return lerpf(SPEEDS[i - 1], SPEEDS[i], slow / maxf(slow + fast, 0.0001))
	return SPEEDS[-1]


static func _make_graph() -> AnimationNodeBlendTree:
	var t := AnimationNodeBlendTree.new()
	var gait := AnimationNodeBlendSpace1D.new()
	gait.min_space = SPEEDS[0]
	gait.max_space = SPEEDS[-1]
	gait.sync_mode = AnimationNodeBlendSpace1D.SYNC_MODE_CYCLIC_MUTABLE
	for i: int in GAITS.size():
		gait.add_blend_point(_play(GAITS[i]), SPEEDS[i], -1, GAITS[i])
	t.add_node(&"gait", gait)
	t.add_node(&"pace", AnimationNodeTimeScale.new())
	t.add_node(&"idle", _play(&"idle"))
	t.add_node(&"ride", _play(&"ride"))
	t.add_node(&"go", AnimationNodeBlend2.new())
	t.add_node(&"sit", AnimationNodeBlend2.new())
	t.connect_node(&"pace", 0, &"gait")
	t.connect_node(&"go", 0, &"idle")
	t.connect_node(&"go", 1, &"pace")
	t.connect_node(&"sit", 0, &"go")
	t.connect_node(&"sit", 1, &"ride")
	t.connect_node(&"output", 0, &"sit")
	return t


static func _play(name_: StringName) -> AnimationNodeAnimation:
	var a := AnimationNodeAnimation.new()
	a.animation = name_
	return a
