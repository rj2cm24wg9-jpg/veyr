class_name HurtEdge
extends TextureRect
## The edges of the picture redden for half a second when a blow lands, and slowly come and go while health is low
## (web: App.tsx, .vm-vignette). A plain picture, not a shader, and not drawn at all while there is nothing to tell.

const FLASH := 0.5
const LOW := 0.3 ## of full health
const BEAT := 1.2

var hero: Node3D ## a VillageHero, or the deep's Player
var _left := 0.0
var _clock := 0.0


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.4, 1.0])
	g.colors = PackedColorArray([Color8(140, 20, 10, 0), Color8(140, 20, 10, 255)])
	var t := GradientTexture2D.new()
	t.gradient = g
	t.width = 256
	t.height = 256
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(0.5 + sqrt(0.5), 0.5) # the corners, as the web draws it
	texture = t
	visible = false
	hero.connect(&"hurt_shown" if hero.has_signal(&"hurt_shown") else &"hurt", func(n: int, _how: String) -> void:
		if n > 0:
			_left = FLASH)


func _process(dt: float) -> void:
	if get_tree().paused:
		return
	_left = maxf(0.0, _left - dt)
	var low: bool = hero.hp > 0.0 and hero.hp / hero.progress.max_hp() < LOW
	_clock = fmod(_clock + dt, BEAT) if low else 0.0
	modulate.a = 0.55 if _left > 0.0 else 0.4 * (0.5 - 0.5 * cos(TAU * _clock / BEAT))
	visible = modulate.a > 0.01
