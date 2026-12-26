extends Node
## Autoload. Joins the sound engine to the game that is being played: the player's volumes, the words for what is heard
## (SoundCaptions), a click for every button, and a VillageSound for each Main that opens, which listens to it.
## Main, Player, Friend, SliceFoe and Hud know nothing of this. Nothing of it is sent between consoles either: each hears
## what it sees. The full hero and foes call Sound themselves: when they take the scene over, _on_added, VillageSound,
## HeroSound, FriendSound and FoeSound go, and the volumes and the words stay.

## A setting -> the volume it moves, and how far that is up at 100%: the settings' defaults give the web game's mix.
const VOLUMES := {
	"vol_master": ["master", 1.0], "vol_music": ["music", 0.875], "vol_effects": ["sfx", 0.8],
	"vol_ambience": ["ambience", 0.8], "vol_speech": ["voice", 1.0], "vol_chat": ["chat", 1.0],
}

## What a button does may have a sound of its own: then that is the sound of the button.
const ANSWERS: Array[StringName] = [&"craft", &"deny", &"reward", &"quest", &"pickup"]

var _clicked := 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_volumes()
	Settings.changed.connect(func(id: String) -> void:
		if VOLUMES.has(id):
			_volumes())
	add_child(SoundCaptions.new())
	get_tree().node_added.connect(_on_added)
	# the scene the game starts with is in the tree before any autoload is ready, and is not announced again
	for n in get_tree().root.find_children("*", "", true, false):
		_on_added(n)


## Surroundings follow Effects in Sound until they are set themselves, so they are looked at after them.
func _volumes() -> void:
	for id: String in VOLUMES:
		var to: float = Settings.part(id) * VOLUMES[id][1]
		if not is_equal_approx(Sound.volume(VOLUMES[id][0]), to):
			Sound.set_volume(VOLUMES[id][0], to)


func _on_added(n: Node) -> void:
	# deferred: what was added is still making its own children
	if n is Main:
		_attach.call_deferred(n, VillageSound)
	elif n is SliceFoe:
		_attach.call_deferred(n, FoeSound)
	elif n is Friend:
		_attach.call_deferred(n, FriendSound)
	elif n is FriendBolt:
		_thrown.call_deferred(n)
	elif n is BaseButton and not (n as BaseButton).pressed.is_connected(_pressed):
		(n as BaseButton).pressed.connect(_pressed)


func _attach(to: Variant, listener: GDScript) -> void:
	if is_instance_valid(to): # and not gone again in the same frame
		(to as Node).add_child(listener.new())


## A friend's ember leaves their hand.
func _thrown(b: Variant) -> void:
	if is_instance_valid(b):
		Sound.play(&"ember", (b as FriendBolt).global_position)


func _pressed() -> void:
	_answered.call_deferred()


func _answered() -> void:
	if ANSWERS.all(func(cue: StringName) -> bool: return Sound.since(cue) > 0.05):
		click()


## One small click for a menu, however many things happen in it at once.
func click() -> void:
	if Engine.get_process_frames() - _clicked < 4:
		return
	_clicked = Engine.get_process_frames()
	Sound.play(&"ui")
