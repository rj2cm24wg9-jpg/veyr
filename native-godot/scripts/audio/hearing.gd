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
## Recordings whose licence for this game is still to be confirmed (CLAUDE.md, "ElevenLabs music held"): in the package,
## not played. The game's own themes and the CC0 pieces play instead. Take a name out and it is heard.
const HELD: Array[String] = ["veyrmarch_chronicle", "the_forgotten_kingdom", "war_of_the_veyrmarch", "the_grave_kings_awakening"]

var _clicked := 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_volumes()
	Settings.changed.connect(func(id: String) -> void:
		if VOLUMES.has(id):
			_volumes())
	add_child(SoundCaptions.new())
	get_tree().node_added.connect(_on_added)
	Net.heard.connect(func(who: String, _text: String) -> void:
		if who != Net.my_name: # a friend wrote, or somebody came or went
			Sound.play(&"ui", null, 1.0, 1.35))


## Surroundings follow Effects in Sound until they are set themselves, so they are looked at after them.
func _volumes() -> void:
	for id: String in VOLUMES:
		var to: float = Settings.part(id) * VOLUMES[id][1]
		if not is_equal_approx(Sound.volume(VOLUMES[id][0]), to):
			Sound.set_volume(VOLUMES[id][0], to)


func _on_added(n: Node) -> void:
	# deferred: what was added is still making its own children
	if n is Main:
		_hold()
		_attach.call_deferred(n, VillageSound)
	elif n is SliceFoe:
		_attach.call_deferred(n, FoeSound)
	elif n is Friend:
		_attach.call_deferred(n, FriendSound)
	elif n is FriendBolt:
		_thrown.call_deferred(n)
	elif n is BaseButton and not (n as BaseButton).pressed.is_connected(click):
		(n as BaseButton).pressed.connect(click)


func _attach(to: Variant, listener: GDScript) -> void:
	if is_instance_valid(to): # and not gone again in the same frame
		(to as Node).add_child(listener.new())


## A friend's ember leaves their hand.
func _thrown(b: Variant) -> void:
	if is_instance_valid(b):
		Sound.play(&"ember", (b as FriendBolt).global_position)


## One small click for a menu, however many things happen in it at once.
func click(gain := 1.0, pitch := 1.0) -> void:
	if Engine.get_process_frames() - _clicked < 4:
		return
	_clicked = Engine.get_process_frames()
	Sound.play(&"ui", null, gain, pitch)


func _hold() -> void:
	var cues := Sound.soundtrack.music_cues
	for c in cues.duplicate():
		for id in HELD:
			if c.playlist.has(id):
				c.playlist.remove_at(c.playlist.find(id))
		if c.playlist.is_empty():
			cues.erase(c)
