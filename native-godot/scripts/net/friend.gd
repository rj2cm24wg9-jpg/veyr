class_name Friend
extends AnimatableBody3D
## A friend's hero, as they last told us: drawn here, played on their console. The host's foes see and strike it like our
## own hero, and the blow is sent to its owner, who alone decides whether it was dodged, parried or taken.
## Who they are, what they wear, the ring at their feet and the name over them are the web game's (web/src/game/play/remote.ts).

signal struck(friend: Friend, foe: SliceFoe, damage: int)

## What a hero's report holds: place, facing, health, the most it can be, flags, the swing under way.
const REPORT := 8
enum { BLOCKING = 1, DODGING = 2, HANDS = 4, BROKEN = 8 }
## Above the flags, in the same number: how near their guard is to breaking, in so many steps.
const STRAIN := 16
const STEPS := 10
## A kept look, in the order it is sent in (PersonLook); -1 where nothing was chosen.
const LOOK: Array[String] = ["body", "hair", "beard", "skin", "hairColor", "coat"]
## Seconds without a word after which they are away: not drawn, and the party says so.
const LIVE := 6.0
## Metres from the eye: a name is plain to read up to the first and gone by the second. Whoever is down keeps theirs.
const NAME_NEAR := 9.0
const NAME_FAR := 16.0
## Seconds: "Up again" after they were helped, a job after its last swing, a fight after its last blow.
const UP_FOR := 3.0
const JOB_FOR := 1.2
const FIGHT_FOR := 2.5

var id := 0
var who := ""
var seat := 0
## 0 until the first report: foes leave alone whoever is not in the world yet.
var hp := 0.0
var max_hp := 100.0
var flags := 0
var held := ""
## Their last report as it came, for the host to pass on.
var heard := PackedFloat32Array()
## The same for who they are and what they wear: [LOOK's numbers, a letter for each piece of armour, main hand, off hand].
var dress: Array = []
var trail := NetTrail.new()
var figure: HeroFigure
var marks: HeroMarks

var _body := Node3D.new()
var _name := Label3D.new()
var _ring := FriendRing.new()
var _swing := 0.0
var _blow := 0
var _heard_at := 0.0
var _lies := false ## the body has been told that it is down
var _bare := false ## what they hold is put by: they kneel at something
var _near := 0.0
var _tag := Label3D.new()
var _fell_at := Vector3.INF
var _up := 0.0
var _job := ""
var _busy := 0.0
var _fight := 0.0
var _travel := 0.0
var _pace := 0.0


func _init() -> void:
	collision_layer = 4 # the hero's: foes walk round it, and nothing else does
	collision_mask = 0
	sync_to_physics = false
	visible = false


func _ready() -> void:
	var shape := CollisionShape3D.new()
	var c := CapsuleShape3D.new()
	c.radius = 0.38
	c.height = 1.8
	shape.shape = c
	shape.position.y = 0.9
	add_child(shape)
	add_child(_body)
	figure = HeroFigure.new()
	figure.rotation.y = PI # a person looks along +Z, a hero walks along its own -Z
	_body.add_child(figure)
	marks = HeroMarks.new(figure)
	figure.add_child(marks)
	_body.add_child(_ring)
	for l: Label3D in [_name, _tag]:
		l.position.y = 2.35
		l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		l.no_depth_test = true
		l.fixed_size = true
		l.pixel_size = 0.0011
		l.font = Ui.SERIF if l == _name else Ui.BOLD
		l.font_size = 44
		l.outline_size = 14
		l.outline_modulate = Ui.SOOT
		add_child(l)
	_tag.offset.y = 52.0 # over the name, however far off that is
	_name.text = who
	if dress:
		wear(dress)


func alive() -> bool:
	return hp > 0.0


## Somebody is still at the other end.
func live() -> bool:
	return Time.get_ticks_msec() / 1000.0 - _heard_at < LIVE


## What the party says of them beside their name.
func fares() -> String:
	return "away" if not live() else "down" if not alive() else ""


static func report(p: Player) -> PackedFloat32Array:
	var f := (BLOCKING if p.blocking else 0) | (DODGING if p.dodging() else 0) | (HANDS if p.hands else 0)
	f |= (BROKEN if p.marks.broken() else 0) | ceili(p.marks.strain * STEPS) * STRAIN
	var at := p.global_position
	return PackedFloat32Array([at.x, at.y, at.z, p.body.rotation.y, p.hp, p.progress.max_hp(), f, p.swing_left()])


## Who a hero is and what they wear, to be sent. `look`: what was chosen for them.
static func dress_of(look: Dictionary, bag: Inventory) -> Array:
	var numbers := PackedInt32Array()
	for key in LOOK:
		var n: Variant = look.get(key)
		numbers.append(int(n) if n is int or n is float else -1)
	return [numbers, PersonCut.code_of(bag.equipped), str(bag.equipped("main").get("id", "")), str(bag.equipped("off").get("id", ""))]


## Whether that is something this game can draw. It comes from another console.
static func can_wear(d: Variant) -> bool:
	if not d is Array or d.size() != 4 or not d[0] is PackedInt32Array or d[0].size() != LOOK.size() or not d[1] is String or d[1].length() != PersonCut.SLOTS.size():
		return false
	for i in PersonCut.SLOTS.size():
		var letter: String = d[1][i]
		if letter != "-" and not PersonCut.SUITS.has(letter) and not (i == 0 and letter == PersonCut.CIRCLET):
			return false
	return [d[2], d[3]].all(func(it: Variant) -> bool: return it is String and (it == "" or GameData.items.has(it)))


func wear(d: Array) -> void:
	dress = d
	held = d[2]
	if figure:
		var look := {}
		for i in LOOK.size():
			look[LOOK[i]] = d[0][i]
		figure.be(look)
		figure.person.wear(d[1])
		_take_up()


## What they hold, unless they kneel at something: that is done with empty hands.
func _take_up() -> void:
	if figure and dress:
		figure.person.hold("" if _bare else dress[2], "" if _bare else dress[3])


func hear(r: PackedFloat32Array) -> void:
	var now := Time.get_ticks_msec() / 1000.0
	_heard_at = now
	trail.add(now, Vector3(r[0], r[1], r[2]), r[3])
	var had := hp
	max_hp = maxf(1.0, r[5])
	hp = clampf(r[4], 0.0, max_hp)
	var dodged := int(r[6]) & DODGING and not flags & DODGING
	var reached := int(r[6]) & HANDS and not flags & HANDS
	var let_go := flags & HANDS and not int(r[6]) & HANDS
	var broke := int(r[6]) & BROKEN and not flags & BROKEN
	flags = int(r[6])
	marks.strain = clampi(flags / STRAIN, 0, STEPS) / float(STEPS) if alive() else 0.0
	if _bare != (alive() and flags & HANDS > 0):
		_bare = not _bare
		_take_up()
	if not visible:
		global_position = trail.last
	if not alive():
		if not _lies: # and somebody who was down before we came lies there too
			figure.die()
			_lies = true
			marks.forget()
			_fell_at = trail.last
	elif _lies:
		figure.renew()
		_lies = false
		_up = UP_FOR if _fell_at.distance_to(trail.last) < 3.0 else 0.0 # or they woke somewhere else
	elif dodged:
		figure.play_for(&"dodge", Player.DODGE_TIME)
	elif reached:
		figure.play_for(&"gather", maxf(r[7], 0.7))
	elif let_go and _busy > JOB_FOR:
		figure.stop() # in the middle of it
	# a swing runs on by itself between reports
	elif r[7] > _swing + 0.05 and not flags & HANDS:
		_swing = minf(r[7], Player.SWING_TIME)
		_blow = (_blow + 1) % 2
		var pick: bool = GameData.item(held).get("family") == "pick"
		figure.play_for(&"mine" if pick else &"light1" if _blow else &"light2", Player.SWING_TIME, Player.HIT_AT)
		if pick:
			_at_work("Mining")
		else:
			fights()
	elif broke:
		figure.flash()
		marks.breaks()
	elif had > hp:
		figure.flash()
		if _swing <= 0.0 and not flags & BLOCKING:
			figure.play_for(&"hurt", 0.35)
	if flags & HANDS:
		_at_work("Tending" if r[7] > Player.SWING_TIME else _job if _job and _busy > 0.0 else "Gathering", r[7])


## They struck, or threw their ember.
func fights() -> void:
	_fight = FIGHT_FOR


func _at_work(job: String, more := 0.0) -> void:
	_job = job
	_busy = JOB_FOR + more


## What the tag over them reads, by the web game's rule (game/play/doing.ts, tagSays).
func tag() -> String:
	if not alive():
		return "Needs help"
	if _up > 0.0:
		return "Up again"
	return "Fighting" if _fight > 0.0 else _job if _busy > 0.0 and _pace < 2.5 else ""


## The same for the marker of somebody out of sight, which also says when they are on the move (cueSays).
func cue() -> String:
	return tag() if tag() else "Travelling" if _travel > 0.0 else ""


func _physics_process(dt: float) -> void:
	visible = live() and not trail.is_empty()
	if not visible:
		return
	var at := trail.where(Time.get_ticks_msec() / 1000.0)
	var step: Vector3 = at.pos - global_position
	global_position = at.pos
	_body.rotation.y = at.yaw
	_swing = maxf(0.0, _swing - dt)
	_up = maxf(0.0, _up - dt)
	_busy = maxf(0.0, _busy - dt)
	_fight = maxf(0.0, _fight - dt)
	_pace = Vector2(step.x, step.z).length() / dt
	_travel = 1.0 if _pace > 2.5 else maxf(0.0, _travel - dt)
	var going := Vector3(step.x, 0, step.z).limit_length(NetTrail.JUMP * dt) / dt
	going = going.rotated(Vector3.UP, -at.yaw)
	figure.stance = &"block" if flags & BLOCKING else &"idle"
	figure.set_move(-going.z, -going.x)


func _process(dt: float) -> void:
	if not visible:
		return
	var down := not alive()
	var eye := get_viewport().get_camera_3d()
	var far := eye.global_position.distance_to(global_position) if eye else 0.0
	_ring.show_for(far, down, _up / UP_FOR)
	_near += ((1.0 if down else 1.0 - smoothstep(NAME_NEAR, NAME_FAR, far)) - _near) * minf(1.0, dt * 6.0)
	_name.text = who + (" · down" if down else "")
	_name.modulate = Color("e8a08a" if down else "f4ead6", _near)
	_name.outline_modulate.a = _near
	_tag.text = tag()
	# what they are at is read as far as their ring is seen, much further than a name
	var fade := FriendRing.FADE_DOWN if down else FriendRing.FADE
	var plain := 1.0 - smoothstep(fade.x, fade.y, far)
	_tag.modulate = Color(FriendRing.DOWN.lightened(0.25) if down else FriendRing.UP if _up > 0.0 else Ui.GOLD, plain)
	_tag.outline_modulate.a = plain
