class_name Delve
extends Main
## The deep on its own, to play: godot --path native-godot res://scenes/deep.tscn
## It has a save file of its own and never reads or writes a journey's. Joining it to the village is main.gd's to do:
## a DeepSite, a Delver, and to_data() of the field under one new key of the save.

const SLOT := 51 ## no journey uses it
const AT := Vector3(0, 200, 0) ## high up: Player puts anyone below -20 back home

var site: DeepSite
var _light: Environment
var _layer := -1


func _ready() -> void:
	process_physics_priority = -10 # the rock is seen to before the hero moves on it
	site = DeepSite.new()
	site.position = AT
	add_child(site)
	_dark()
	player = (load("res://scenes/player.tscn") as PackedScene).instantiate()
	player.set_script(load("res://scripts/mining/delver.gd"))
	(player as Delver).deep = site
	add_child(player)
	player.set_first_person(false)
	hud = Hud.new()
	hud.player = player
	add_child(hud)
	var kept := SaveGame.read(SLOT) if saving else {}
	if kept.is_empty():
		player.give_starter()
		_open(DeepField.new(randi()))
		player.global_position = player.home
	else:
		restore(kept)
	if SaveGame.told:
		hud.say(SaveGame.told, 10.0)
	player.said.connect(hud.say)
	player.died.connect(_on_died)
	Pad.action.connect(_on_action)
	Pad.lost.connect(_on_pad_lost)
	hud.resumed.connect(show_screen.bind(""))
	hud.restarted.connect(_begin_again)
	hud.crafted.connect(_craft)
	hud.saved.connect(func() -> void:
		show_screen("")
		hud.say("Saved." if save() == OK else "That save belongs to a newer version of the game, or could not be written. Nothing was changed."))
	_hold()


func _process(dt: float) -> void:
	_since_save += dt
	if saving and _since_save > AUTOSAVE and player.hp > 0.0:
		save()
	_objective()


func _physics_process(_dt: float) -> void:
	site.follow(player.global_position)
	_hold()
	var l := site.layer_at(player.global_position)
	if l != _layer and player.is_physics_processing():
		_layer = l
		hud.say(DeepRock.LAYERS[l].name + ".")


func save() -> Error:
	_since_save = 0.0
	var err := SaveGame.write(SLOT, snapshot())
	var word := SaveGame.word(err)
	if word:
		hud.say(word, 8.0)
	return err


func snapshot() -> Dictionary:
	return {"player": player.to_data(), "deep": site.field.to_data()}


func restore(d: Dictionary) -> void:
	player.from_data(d.get("player", {}))
	var f := DeepField.new()
	var whole := f.from_data(d.get("deep", {}))
	_open(f)
	if not whole:
		# the rock is whole again, so nobody may be left standing inside it
		player.global_position = player.home
		hud.say("The deep has fallen in since you were last here.")


func _open(f: DeepField) -> void:
	site.use(f)
	player.home = site.landing()
	_layer = -1


## A hero is never let fall through rock that is not drawn yet.
func _hold() -> void:
	player.set_physics_process(site.ready_at(player.global_position))


func _on_action(a: String, down: bool) -> void:
	if a != "earth": # laying a stone is the Delver's
		super(a, down)


func _unhandled_key_input(e: InputEvent) -> void:
	# Earthworks has no key of its own in Pad yet
	if e is InputEventKey and e.physical_keycode == KEY_C and e.pressed and not e.echo:
		Pad.send("earth", true)
		Pad.send("earth", false)


func _near() -> Dictionary:
	return {}


func _objective() -> void:
	hud.objective("%s, %d m down" % [DeepRock.LAYERS[site.layer_at(player.global_position)].name, roundi(site.depth_of(player.global_position))])


func _on_died() -> void:
	hud.say("You wake where the shaft comes down.", 5.0)
	await get_tree().create_timer(2.5).timeout
	player.revive()


func _begin_again(_look := {}) -> void:
	show_screen("")
	if saving and (not SaveGame.is_shut(SLOT) and save() != OK or SaveGame.set_aside(SLOT) != OK):
		hud.say("The last delve could not be set aside, so nothing was changed.")
		return
	player.bag.from_data([])
	player.progress.from_data({})
	player.give_starter()
	_open(DeepField.new(randi()))
	player.revive()
	hud.say("New rock. The last delve is set aside in the saves folder.")


func _dark() -> void:
	_light = Environment.new()
	_light.background_mode = Environment.BG_COLOR
	_light.background_color = Color("120e1a")
	_light.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	_light.ambient_light_color = PaintedDusk.SHADE
	_light.ambient_light_energy = 0.6
	_light.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	_light.tonemap_exposure = 1.05 * Settings.part("brightness")
	_light.fog_enabled = true
	_light.fog_light_color = Color("1c1526")
	_light.fog_density = 0.035
	_light.glow_enabled = true
	_light.glow_intensity = 0.5
	var world_light := WorldEnvironment.new()
	world_light.environment = _light
	add_child(world_light)
	Settings.changed.connect(func(id: String) -> void:
		if id == "brightness":
			_light.tonemap_exposure = 1.05 * Settings.part("brightness"))
	# where the shaft comes down
	Kit.lamp(self, AT + Vector3(2.0, -7.4, 1.0), 2.6, 12.0)
