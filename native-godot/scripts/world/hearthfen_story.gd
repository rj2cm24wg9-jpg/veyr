extends Node
## The Second Bell in Hearthfen: what can be looked at, and what it says. It opens and closes no boss.

var _clock := 0.0


func _ready() -> void:
	var w: Hearthfen = Game.world
	var words: Dictionary = GameData.story.words
	Game.offer(Interact.make(w.wife, _wife_words, _wife, 3.2))
	Game.offer(Interact.make(w.digging, func() -> String: return "An old digging" if _can("lunch") else "", func() -> void: _live("lunch", "lunch", 10.0), 2.6))
	Game.offer(Interact.make(w.lid, func() -> String: return "Search the wheel ruts" if _can("lid") else "", func() -> void: _live("lid", "found"), 2.2))
	Game.offer(Interact.make(w.bell, "The bell", func() -> void: Game.say("\n".join(words.rope), "plain", 7.0), 2.6))
	Events.mined.connect(_on_mined)
	Events.boss_ended.connect(func(_b: Node3D, _won: bool) -> void: tell_objective())
	tell_objective.call_deferred()


func _process(dt: float) -> void:
	_clock += dt
	if _clock > float(GameData.story.firstToll) and _can("bell") and Game.hero.global_position.distance_to(Game.world.bell) < 32.0:
		_live("bell", "toll")


func tell_objective() -> void:
	if not Game.view.get("beats", []).has("knocks"):
		Events.objective.emit("Take a pick to the copper hill at the end of the quarry road")
	elif not Game.has_flag("cookie"):
		Events.objective.emit("Answer Cookie, in the ring north of Hearthfen")
	else:
		Events.objective.emit("")


func _wife_words() -> String:
	if _can("home"):
		return "Give her the lid"
	return "Look up at the door" if _can("hand") else "The miner's wife"


func _wife() -> void:
	if _can("home"):
		_live("home", "home")
	elif _can("hand"):
		_live("hand", "hand")
	else:
		Game.realm.progress.live("bowl")
		Game.say("\n".join(GameData.story.wife), "plain", 9.0)


## The first ore broken is answered from below.
func _on_mined(r: Dictionary, _where: Vector3) -> void:
	if (r.broke.has(DigField.COPPER) or r.broke.has(DigField.IRON)) and _can("knocks"):
		Game.realm.progress.live("knocks")
		Game.refresh("beat")
		Game.say("%s\n%s" % [GameData.story.words.knocks, GameData.story.words.bank], "plain", 7.0)
		tell_objective()


func _can(beat: String) -> bool:
	return Game.realm is LocalRealm and Game.realm.progress.can_live(beat)


func _live(beat: String, word: String, seconds := 6.0) -> void:
	if _can(beat):
		Game.realm.progress.live(beat)
		Game.refresh("beat")
		var said: Variant = GameData.story.words[word]
		Game.say("\n".join(said) if said is Array else str(said), "plain", seconds)
		tell_objective()
