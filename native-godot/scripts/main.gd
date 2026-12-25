class_name Main
extends Node3D
## Puts the village, the hero, the foes and The Second Bell together, and saves.

## Buttons that are mapped but lead nowhere yet. Pressing one says so.
const NOT_YET := {"ember": "Ember", "steed": "The steed", "build": "Building", "earth": "Earthworks", "craft": "Crafting", "gear": "The equipment page", "map": "The map"}
## The bosses that have a fight here. The rest keep their place in the order.
const BUILT := {"cookie": "cookie"}
const AUTOSAVE := 60.0

## Tests turn this off, and save only where they say.
static var saving := true
static var slot := 1

var world: Hearthfen
var player: Player
var hud: Hud
var boss: SliceFoe
var coop: Coop
var _clock := 0.0
var _since_save := 0.0


func _ready() -> void:
	world = Hearthfen.new()
	add_child(world)
	player = (load("res://scenes/player.tscn") as PackedScene).instantiate()
	add_child(player)
	player.site = world.site
	player.home = world.spawn + Vector3(0, 0.1, 0)
	player.global_position = player.home
	player.set_first_person(false)
	hud = Hud.new()
	hud.player = player
	add_child(hud)
	var kept := SaveGame.read(slot) if saving else {}
	if kept.is_empty():
		player.give_starter()
	else:
		restore(kept)
	world.wilds.focus = player
	coop = Coop.new()
	coop.main = self
	add_child(coop)
	wake_foes()
	Net.said.connect(hud.say.bind(6.0))
	Net.heard.connect(hud.told)
	player.said.connect(hud.say)
	player.mined.connect(_on_mined)
	player.died.connect(_on_died)
	Pad.action.connect(_on_action)
	Pad.lost.connect(_on_pad_lost)
	hud.resumed.connect(show_screen.bind(""))
	hud.restarted.connect(_begin_again)
	hud.saved.connect(func() -> void:
		show_screen("")
		hud.say("Saved." if save() == OK else "That save belongs to a newer version of the game, or could not be written. Nothing was changed."))
	_objective()


func _process(dt: float) -> void:
	_clock += dt
	_since_save += dt
	if saving and _since_save > AUTOSAVE and player.hp > 0.0:
		save()
	var here := player.global_position
	if _clock > float(GameData.story.firstToll) and here.distance_to(world.bell) < 32.0:
		_live("bell", "toll")
	var near := _near()
	hud.prompt(near.get("label", ""))
	hud.boss(boss if is_instance_valid(boss) and boss.alive() and boss.state != SliceFoe.IDLE else null)


func _notification(what: int) -> void:
	if what in [NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_APPLICATION_PAUSED] and saving and player and player.hp > 0.0:
		save()


func save() -> Error:
	_since_save = 0.0
	return SaveGame.write(slot, snapshot())


func snapshot() -> Dictionary:
	return coop.own({"player": player.to_data(), "dig": world.site.field.to_data()})


func restore(d: Dictionary) -> void:
	player.from_data(d.get("player", {}))
	if not world.site.load_data(d.get("dig", {})):
		# the ground is whole again, so nobody may be left standing inside it
		player.global_position = player.home
		hud.say("The hill has filled in since you were last here.")


func show_screen(which: String) -> void:
	hud.open(which)
	hold()
	if which:
		player.controls = false
	else:
		# a frame later, so the press that closed the menu is not also a press in play
		get_tree().process_frame.connect(func() -> void: player.controls = hud.screen == "", CONNECT_ONE_SHOT)
	Pad.release_all()
	if DisplayServer.get_name() != "headless":
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if which else Input.MOUSE_MODE_CAPTURED


## An open screen stops the world, unless there are friends in it.
func hold() -> void:
	get_tree().paused = hud.screen != "" and not Net.shared()


func _on_action(a: String, down: bool) -> void:
	if not down:
		return
	if hud.screen != "":
		if hud.page_takes(a):
			return
		if a == "dodge" and (hud.screen == "options" or hud.screen == "together" and hud.came_from == "pause"): # back to where it was opened from
			hud.open("pause")
		elif a in ["pause", "dodge"] or a == hud.screen and hud.may_close(): # Menu, B, or the button that opened it
			show_screen("")
		elif a in ["hotNext", "hotPrevious"]:
			hud.turn(1 if a == "hotNext" else -1)
	elif a in ["bag", "journal", "pause"]:
		show_screen(a)
	elif a == "talk":
		if player.controls: # the Enter that sent a line must not open the page again
			show_screen("talk" if Net.shared() else "together")
	elif a == "interact":
		var near := _near()
		if not near.is_empty():
			near.act.call()
	elif NOT_YET.has(a):
		hud.say(NOT_YET[a] + " is not in the native prototype yet.")


## The controller switched off or ran flat: the game waits.
func _on_pad_lost() -> void:
	if hud.screen == "":
		show_screen("pause")
	hud.say("The controller is not connected.", 6.0)


## What X would do here.
func _near() -> Dictionary:
	var p := player.progress
	var here := player.global_position
	if here.distance_to(world.wife) < 3.2:
		if p.can_live("home"):
			return {"label": "Give her the lid", "act": func() -> void: _live("home", "home")}
		if p.can_live("hand"):
			return {"label": "Look up at the door", "act": func() -> void: _live("hand", "hand")}
		return {"label": "The miner's wife", "act": func() -> void:
			p.live("bowl")
			hud.say("\n".join(GameData.story.wife), 9.0)
			_objective()}
	if here.distance_to(world.digging) < 2.6 and p.can_live("lunch"):
		return {"label": "An old digging", "act": func() -> void:
			p.live("lunch")
			hud.say("\n".join(GameData.story.words.lunch), 10.0)
			_objective()}
	if here.distance_to(world.lid) < 2.2 and p.can_live("lid"):
		return {"label": "Search the wheel ruts", "act": func() -> void: _live("lid", "found")}
	if here.distance_to(world.bell) < 2.6:
		return {"label": "The bell", "act": func() -> void: hud.say("\n".join(GameData.story.words.rope), 7.0)}
	return {}


func _live(beat: String, word: String) -> bool:
	if not player.progress.live(beat):
		return false
	hud.say(str(GameData.story.words[word]), 6.0)
	_objective()
	return true


## The first ore broken is answered from below.
func _on_mined(r: Dictionary, _where: Vector3) -> void:
	if r.broke.has(DigField.COPPER) or r.broke.has(DigField.IRON):
		if player.progress.live("knocks"):
			hud.say("%s\n%s" % [GameData.story.words.knocks, GameData.story.words.bank], 7.0)
			_objective()


## The foes of our own world, as they stand at the start.
func wake_foes() -> void:
	for at in world.foe_spots:
		_spawn("goblin", at)
	_call_boss()


func _spawn(kind: String, at: Vector3, id := "") -> SliceFoe:
	var f := SliceFoe.make(kind, at, player, id)
	f.fell.connect(_on_fell)
	add_child(f)
	coop.know(f)
	return f


func _call_boss() -> void:
	var id := player.progress.next_boss()
	if BUILT.has(id):
		boss = _spawn(BUILT[id], world.ring, id)


func _on_fell(f: SliceFoe) -> void:
	if f.boss_id == "":
		player.progress.gain(int(GameData.foes[f.kind].xp))
		return
	for r: Array in player.progress.defeat(f.boss_id):
		player.bag.add(r[0], int(r[1]))
	hud.say("%s has fallen." % GameData.bosses[f.boss_id].name, 6.0)
	if saving:
		save()
	if not coop.visiting: # there the host calls the next
		_call_boss()
	_objective()


func _on_died() -> void:
	hud.say("You wake in Hearthfen.", 5.0)
	await get_tree().create_timer(2.5).timeout
	player.revive()


func _begin_again() -> void:
	show_screen("")
	Net.leave() # it is our own world that begins again, not a friend's, and not under a friend's feet
	if saving and (save() != OK or SaveGame.set_aside(slot) != OK):
		hud.say("The last journey could not be set aside, so nothing was changed.")
		return
	player.bag.from_data([])
	player.progress.from_data({})
	player.give_starter()
	player.revive()
	world.site.load_data({})
	if is_instance_valid(boss):
		coop.forget(boss)
		boss.queue_free()
	_call_boss()
	_clock = 0.0
	_objective()
	hud.say("A new journey. The last one is set aside in the saves folder.")


func _objective() -> void:
	var p := player.progress
	if not p.beats.has("knocks"):
		hud.objective("Take a pick to the copper hill at the end of the quarry road")
	elif not p.flags.has("cookie"):
		hud.objective("Answer Cookie, in the ring north of Hearthfen")
	elif p.next_boss():
		hud.objective("Next: %s (not in the native prototype yet)" % GameData.bosses[p.next_boss()].name)
	else:
		hud.objective("")
