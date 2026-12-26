class_name Curtain
extends CanvasLayer
## What stands before the world while it is being made ready. The first picture of a land makes the graphics card's
## programs for everything in it, which holds the game still; the far hills arrive a little later. The curtain is drawn
## first, alone, so that this wait has a picture, and it lifts when the land stands. Behind it everything a first fight
## or a friend's coming would draw for the first time is drawn once, so that neither stops the game.

signal lifted

const ALONE := 2 ## pictures of the curtain by itself, before the world is drawn at all
const CALM := 6 ## pictures of the finished land before it is shown
const SHORTEST := 1.1 ## seconds from the rehearsal: its number is gone after one, and a title that only flickers is a fault
const LONGEST := 8.0 ## it never stays longer than this, whatever the land does
const LIFT := 0.6
const SKY: Array[Color] = [Color("17132a"), Color("3a2c56"), Color("a65c4c"), Color("e39a55")]

var _ready_yet: Callable
var _eye: Camera3D
var _place := ""
var _drawn := 0
var _calm := 0
var _waited := 0.0
var _rehearsed := 0.0
var _lifting := false
var _face := Control.new()
var _props: Node3D
var _friend: HeroFigure
var _size := 0.0 ## the picture's own, while it is drawn smaller


## `is_ready` answers whether the land stands; `eye` is the camera the world is seen through.
static func before(place: String, eye: Camera3D, is_ready: Callable) -> Curtain:
	var c := Curtain.new()
	c._place = place
	c._eye = eye
	c._ready_yet = is_ready
	return c


func _ready() -> void:
	name = "Curtain"
	process_mode = Node.PROCESS_MODE_ALWAYS
	layer = 90 # over the HUD and its flashes, under the frame rate
	_face.set_anchors_preset(Control.PRESET_FULL_RECT)
	_face.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_face.draw.connect(paint.bind(_face))
	add_child(_face)
	var words := VBoxContainer.new()
	words.set_anchors_preset(Control.PRESET_FULL_RECT)
	words.alignment = BoxContainer.ALIGNMENT_CENTER
	words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_face.add_child(words)
	for w: Array in [["Veyrmarch", 72, Ui.BONE], [_place, 28, Ui.GOLD]]:
		var l := Label.new()
		l.text = w[0]
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.add_theme_font_size_override("font_size", w[1])
		l.add_theme_color_override("font_color", w[2])
		l.add_theme_font_override("font", Ui.SERIF)
		words.add_child(l)
	get_viewport().disable_3d = true


func _exit_tree() -> void:
	get_viewport().disable_3d = false
	_own_size()


func _process(dt: float) -> void:
	# one long picture is the wait itself, and must not use up the time the land has left
	_waited += minf(dt, 0.1)
	if _lifting:
		_face.modulate.a -= dt / LIFT
		if _face.modulate.a <= 0.0:
			lifted.emit()
			queue_free()
		return
	_drawn += 1
	if _drawn == ALONE + 1:
		get_viewport().disable_3d = false
		_rehearsed = _waited
		_rehearse()
		_size = Perf.scale_now
		Perf.set_picture(Settings.preset().low)
	elif _drawn > ALONE + 1:
		_calm = _calm + 1 if _ready_yet.call() and (_friend == null or _friend.ready_to_show()) else 0
		if _calm == 1:
			_own_size()
	if _calm >= CALM and _waited - _rehearsed > SHORTEST or _waited > LONGEST:
		_lifting = true
		_own_size()
		_friend = null
		if _props:
			_props.queue_free()


## A busy graphics card is given a smaller picture (Perf), and programs of its own draw that. So the land is drawn small
## first and at its own size after, both behind the curtain, or the first change of size would hold the game still.
func _own_size() -> void:
	if _size > 0.0:
		Perf.set_picture(_size)
		_size = 0.0


## Sparks, a ring, a number and the ember's own fire and light, once, in front of the camera. They touch nothing.
func _rehearse() -> void:
	if not is_instance_valid(_eye):
		return
	var at := _eye.global_position - _eye.global_basis.z * 3.0
	Fx.burst(1, at, 0.1, Color.WHITE, 0.2, 0.1, 0.0, 0.0)
	Fx.ring(at, 0.5, Color.WHITE, 0.2)
	Fx.number("0", at)
	_props = Node3D.new()
	add_child(_props)
	_props.global_position = at
	Kit.put(_props, Kit.ball(0.05), Vector3.ZERO, Color("ff8a30"), Vector3.ZERO, 6.0)
	var glow := OmniLight3D.new()
	glow.omni_range = 5.0
	_props.add_child(glow)
	# what is seen of a friend who comes to play, and no more: a Friend would be heard as well. Every suit of armour is drawn
	# by the same programs, and a name by the number's
	_friend = HeroFigure.new()
	_friend.position.y = -1.0
	_props.add_child(_friend)
	_friend.person.wear("lllll")
	var ring := FriendRing.new()
	_friend.add_child(ring)
	ring.show_for(3.0, false)


## Dusk over a ridge of pines, the same every time.
static func paint(face: Control) -> void:
	var s := face.size
	var low := s.y * 0.78
	# painted over: the smooth round edge that the button pictures in the menus use
	face.draw_circle(s * 0.5, 4.0, SKY[0], true, -1.0, true)
	for i in SKY.size() - 1:
		var top := low * i / (SKY.size() - 1)
		var end := low * (i + 1) / (SKY.size() - 1)
		face.draw_polygon([Vector2(0, top), Vector2(s.x, top), Vector2(s.x, end), Vector2(0, end)], [SKY[i], SKY[i], SKY[i + 1], SKY[i + 1]])
	for ridge: Array in [[0.70, 0.045, Color("6d3f58"), 0.055, 1.7], [0.78, 0.035, Color("1c1526"), 0.10, 0.6]]:
		var line := PackedVector2Array()
		for i in 65:
			var t := i / 64.0
			line.append(Vector2(t * s.x, _height(ridge, t) * s.y))
		var land := line.duplicate()
		land.append_array([s, Vector2(0, s.y)])
		face.draw_colored_polygon(land, ridge[2])
		for i in 34:
			var t := fposmod(i * 0.6180 + ridge[4], 1.0)
			var tall: float = ridge[3] * (0.55 + 0.45 * fposmod(i * 0.387, 1.0)) * s.y
			var foot := Vector2(t * s.x, _height(ridge, t) * s.y + 4.0)
			for k in 3:
				var up := foot - Vector2(0, tall * (0.12 + 0.26 * k))
				var wide := tall * (0.26 - 0.06 * k)
				face.draw_colored_polygon([up + Vector2(-wide, 0), up + Vector2(wide, 0), up - Vector2(0, tall * 0.42)], ridge[2])


static func _height(ridge: Array, t: float) -> float:
	return ridge[0] + ridge[1] * (sin(t * 7.0 + ridge[4]) + 0.5 * sin(t * 17.0 + ridge[4] * 3.0))
