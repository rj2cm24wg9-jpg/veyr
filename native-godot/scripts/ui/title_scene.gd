class_name TitleScene
extends Node3D
## The front of the game: a dusk hill with a lamp and the hero on it, and over that the title page. Everything else is a
## screen of the same menus the game uses, so the buttons do here what they do everywhere.

var menus := Menus.new()
## the figure on the hill, as the character screen has it now
var _figure: Node3D
var _looks: Dictionary = {}
var _camera := Camera3D.new()
var _close := 0.0
var _cloth := StandardMaterial3D.new()


func _ready() -> void:
	Play.playing = false
	# the colours are kept as they are painted on a screen, not as light
	_cloth.vertex_color_use_as_albedo = true
	_cloth.vertex_color_is_srgb = true
	_cloth.roughness = 0.92
	get_tree().paused = false
	_hill()
	_dim()
	menus.stops_time = false
	add_child(menus)
	for pair: Array in [["title", "title_screen"], ["slots", "slots_screen"], ["create", "create_screen"]]:
		var s: MenuScreen = (load("res://scripts/ui/screens/%s.gd" % pair[1]) as GDScript).new()
		menus.register(pair[0], s)
	menus._shade.color.a = 0.0
	menus.open("title")
	Events.screen_opened.connect(func(which: String) -> void:
		# the hill shows on the title and behind the mirror; other pages want a quiet ground
		menus._shade.color.a = 0.0 if which in ["title", "create"] else Menus.shade())


func _exit_tree() -> void:
	Pad.mode = "play"


## Puts a look on the figure: {body, skin, hair, hairColor, coat, beard}, as the shipping game keeps it.
func wear(look: Dictionary) -> void:
	if look == _looks and _figure:
		return
	_looks = look.duplicate()
	if _figure:
		_figure.queue_free()
	var t: Dictionary = GameData.table("console").look
	_figure = NpcBody.make({
		"skin": Color(str(t.skin[look.skin])).to_rgba32() >> 8, "hair": Color(str(t.hairColor[look.hairColor])).to_rgba32() >> 8,
		"coat": Color(str(t.coat[look.coat])).to_rgba32() >> 8, "hairStyle": ["tied", "short", "long", "bald"][look.hair],
		"frame": [0.9, 1.0, 1.12][look.body], "beard": look.beard == 1, "belt": 0x3c2a1c, "coatLong": true}, "")
	for m: MeshInstance3D in _figure.find_children("*", "MeshInstance3D", true, false):
		m.material_override = _cloth
	_figure.scale = Vector3.ONE * ([1.74, 1.8, 1.84][look.body] / 1.8)
	_figure.rotation.y = PI * 0.92
	_figure.position = Vector3(1.05, 0.02, 0)
	add_child(_figure)


## Nearer for the character screen, far for the title.
func come_close(yes: bool) -> void:
	_close = 1.0 if yes else 0.0


func _process(dt: float) -> void:
	var to := Vector3(1.75, 1.25, -3.1).lerp(Vector3(0.9, 1.5, -7.6), 1.0 - _close)
	_camera.position = _camera.position.lerp(to, 1.0 - exp(-7.0 * dt))


## Dark on the left and along the bottom, where the words are.
func _dim() -> void:
	var under := CanvasLayer.new()
	under.layer = 0
	add_child(under)
	for way: Array in [[Vector2(0, 0.5), Vector2(0.72, 0.5), 0.88], [Vector2(0.5, 1), Vector2(0.5, 0.78), 0.85]]:
		var g := Gradient.new()
		g.colors = PackedColorArray([Color(0.075, 0.055, 0.095, way[2]), Color(0.075, 0.055, 0.095, 0.0)])
		var t := GradientTexture2D.new()
		t.gradient = g
		t.fill_from = way[0]
		t.fill_to = way[1]
		var r := TextureRect.new()
		r.texture = t
		r.mouse_filter = Control.MOUSE_FILTER_IGNORE
		r.set_anchors_preset(Control.PRESET_FULL_RECT)
		under.add_child(r)


func _hill() -> void:
	var dusk := PaintedDusk.new()
	add_child(dusk)
	# softer than in the game, so that skin and coat are the colours that were chosen
	(dusk.find_child("Sun", true, false) as DirectionalLight3D).light_energy = 1.1
	_camera.fov = 48
	_camera.rotation = Vector3(deg_to_rad(-2.0), PI, 0)
	_camera.position = Vector3(0.9, 1.5, -7.6)
	add_child(_camera)
	_camera.make_current()
	var ground := Node3D.new()
	add_child(ground)
	Kit.put(ground, Kit.box(Vector3(160, 1, 160)), Vector3(0, -0.5, 40), Color("5b5636"))
	Kit.put(ground, Kit.box(Vector3(2.4, 0.04, 70)), Vector3(3.4, 0.0, 26), Color("8a5f45"), Vector3(0, 0.12, 0))
	for h: Array in [[-7.5, 15.0, 6.0, 5.0, -0.4, true], [9.5, 13.0, 5.4, 4.6, 0.5, false], [-1.5, 27.0, 6.0, 5.0, 0.2, true], [14.0, 25.0, 6.0, 5.0, 0.9, true]]:
		Kit.house(ground, Vector3(h[0], 0, h[1]), Vector2(h[2], h[3]), h[4], h[5])
	Kit.lamp(ground, Vector3(2.6, 0, 1.4))
	Kit.lamp(ground, Vector3(4.6, 0, 11.0))
	# one tree, many times
	var cone := Kit.tube(0.0, 1.5, 4.2, 7)
	var trees := MultiMesh.new()
	trees.transform_format = MultiMesh.TRANSFORM_3D
	trees.mesh = cone
	trees.instance_count = 90
	for i in 90:
		var a := i * 2.399
		var far := 30.0 + fmod(i * 7.31, 34.0)
		var at := Vector3(sin(a) * far, 1.6 + fmod(i * 1.7, 1.2), 34.0 + absf(cos(a)) * far * 0.7)
		trees.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * (1.0 + fmod(i * 0.37, 0.9))), at))
	var wood := MultiMeshInstance3D.new()
	wood.multimesh = trees
	wood.material_override = Kit.paint(Color("463d3a"))
	ground.add_child(wood)
