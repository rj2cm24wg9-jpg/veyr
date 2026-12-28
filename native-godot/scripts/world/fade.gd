class_name Fade
extends CanvasLayer
## Eyes shut, then open: the screen fades to black, what was asked for happens behind it, and the
## black lifts. The web game's fadeThen, at its own pace (fade moves 3.2 a second each way, so about
## a third of a second down and the same back). It takes no input and holds nothing: B finishes it
## at once, and it runs even while a screen holds the world, so it can never trap anybody.

const RATE := 3.2 ## of the whole fade, a second, as the web game has it

var _face := ColorRect.new()
var _to := 0.0
var _then := Callable()


func _init() -> void:
	# clear from birth: the Delve never adds its fade, and a ColorRect left white would read as busy
	_face.color = Color(0, 0, 0, 0)
	visible = false


func _ready() -> void:
	name = "Fade"
	process_mode = Node.PROCESS_MODE_ALWAYS
	layer = 95 # over the HUD and the curtain: eyes shut is eyes shut
	_face.set_anchors_preset(Control.PRESET_FULL_RECT)
	_face.color = Color(0, 0, 0, 0)
	_face.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_face)
	visible = false


## Fade to black, do `what` behind it, and lift. Asked again while fading, the new word stands.
func then(what: Callable) -> void:
	_then = what
	_to = 1.0
	visible = true


func busy() -> bool:
	return _to > 0.0 or _face.color.a > 0.0


## B, or impatience: what was to happen behind the black happens now, and the eyes open now.
func finish() -> void:
	if _then.is_valid():
		var what := _then
		_then = Callable()
		what.call()
	_to = 0.0
	_face.color.a = 0.0
	visible = false


func _process(dt: float) -> void:
	if not busy():
		return
	_face.color.a = move_toward(_face.color.a, _to, RATE * dt)
	if _face.color.a >= 1.0 and _then.is_valid():
		var what := _then
		_then = Callable()
		what.call()
		_to = 0.0
	if _face.color.a <= 0.0 and _to == 0.0:
		visible = false
