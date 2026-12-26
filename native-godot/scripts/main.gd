class_name Main
extends Node3D
## Puts the village, the hero, the foes and The Second Bell together, and saves.

## Each part of the game that looks after itself is a script here: made in this order, a child of Main, and found in `systems`
## by its file's name. A path that does not load is an error on every start and a failed test, never silence.
const SYSTEMS: Array[String] = [
	"res://scripts/dig/digging.gd",
	"res://scripts/dig/caves.gd",
]
## What the design has and the game does not, yet: its script, the ticket that brings it and that ticket's lane. `says` is told
## to a player who presses the button it is named after; `until` is what does the work meanwhile. The game starts without them and
## the log says so once. When a script comes, its row leaves this table: tests/core/test_systems.gd holds both lists to that.
const NOT_YET := {
	"build": {"says": "Building", "path": "res://scripts/build/builder.gd", "ticket": "GB-GODOT-43", "lane": 3},
	"earth": {"says": "Earthworks", "path": "res://scripts/dig/earthworks.gd", "ticket": "GB-GODOT-40", "lane": 3},
	"steed": {"says": "The steed", "path": "res://scripts/hero/steed.gd", "ticket": "GB-GODOT-46", "lane": 2, "until": "hero/hero.gd holds a first one"},
	"gear": {"says": "The equipment page", "path": "res://scripts/ui/screens/gear_screen.gd", "ticket": "GB-GODOT-01", "lane": 6},
	"map": {"says": "The map", "path": "res://scripts/ui/screens/map_screen.gd", "ticket": "GB-GODOT-01", "lane": 6},
	"ember magic": {"path": "res://scripts/hero/ember.gd", "ticket": "GB-GODOT-45", "lane": 2, "until": "hero/hero.gd throws it"},
	"techniques": {"path": "res://scripts/hero/techniques.gd", "ticket": "GB-GODOT-45", "lane": 2, "until": "hero/hero.gd holds the first ones"},
	"foe spawner": {"path": "res://scripts/foes/spawner.gd", "ticket": "GB-GODOT-12", "lane": 2, "until": "foes/foes.gd puts them in their places"},
	"two-player party": {"path": "res://scripts/net/party.gd", "ticket": "GB-GODOT-80", "lane": 6},
	"zone builder": {"path": "res://scripts/world/zone_scene.gd", "ticket": "GB-GODOT-10", "lane": 1},
}
## The bosses that have a fight here. The rest keep their place in the order.
const BUILT := {"cookie": "cookie", "bram": "bram"}
## The step card for the way to each of them after the first.
const ROADS := {
	"bram": {"title": "Find the Warden of the Giant Forest", "where": "At the ruined shrine, north of Hearthfen"},
}
const AUTOSAVE := 45.0
## A step forward is written at once, but not more often than this.
const SAVE_REST := 10.0
const SAVE_AGAIN := 15.0 ## seconds until the next try after a save that failed
## Tanic's quest is to make this, so a new journey does not begin with it in hand.
const TO_BE_MADE: Array[String] = ["wpn_stone_knife"]
const TALK_REACH := 3.2
## By hand, so that wood and flint can never crowd the ore out of a pack that nothing can be dropped from.
const GATHER_MOST := 10

## Tests turn this off, and save only where they say.
static var saving := true
static var slot := 1
static var _told := false

## File name without .gd -> the system's node.
var systems: Dictionary[String, Node] = {}
var world: Hearthfen
var player: Player
var hud: Hud
var boss: SliceFoe
var coop: Coop
var story: Story
var _clock := 0.0
var _since_save := 0.0
## What somebody is still saying, whose place it is said from, and what happens when it has all been heard.
var _lines: Array[String] = []
var _speaker := ""
var _spoken_at := Vector3.ZERO
var _then := Callable()
var _yes := ""
var _since_mark := 0.0
var _save_soon := false
var _steps := 0 ## a print of the quests, story and bosses behind us: when it changes there is something new to keep


func _ready() -> void:
	Settings.apply_sound()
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
		player.give_starter(TO_BE_MADE)
	else:
		restore(kept)
	_steps = _print()
	world.wilds.focus = player
	coop = Coop.new()
	coop.main = self
	add_child(coop)
	story = Story.make(self)
	add_child(story)
	_make_systems()
	_call_foes()
	Net.said.connect(hud.say.bind(6.0))
	Net.knocked.connect(func(_id: int, _who: String) -> void: Pad.rumble(0.0, 0.3, 0.12))
	Net.heard.connect(hud.told)
	player.said.connect(hud.say)
	player.mined.connect(_on_mined)
	player.died.connect(_on_died)
	Pad.action.connect(_on_action)
	Pad.lost.connect(_on_pad_lost)
	hud.resumed.connect(show_screen.bind(""))
	hud.restarted.connect(_begin_again)
	hud.crafted.connect(_on_crafted)
	hud.story = story
	player.progress.changed.connect(_objective)
	player.progress.changed.connect(_note_step)
	player.bag.changed.connect(_objective)
	hud.saved.connect(func() -> void:
		show_screen("")
		hud.say("Saved." if save() == OK else "That save belongs to a newer version of the game, or could not be written. Nothing was changed."))
	_objective()
	# only for somebody who plays: tests and pictures look at the world from its first moment
	if saving and DisplayServer.get_name() != "headless":
		var curtain := Curtain.before("Hearthfen", player.camera, func() -> bool: return world.wilds.is_settled and player.figure.ready_to_show())
		curtain.lifted.connect(_tell_of_the_save)
		add_child(curtain)
	else:
		_tell_of_the_save()


func _tell_of_the_save() -> void:
	if SaveGame.told:
		hud.say(SaveGame.told, 10.0)


func _make_systems() -> void:
	var lost := absent(SYSTEMS)
	for path in SYSTEMS:
		if path in lost:
			push_error("%s does not load: the game goes on without it" % path)
			continue
		var id := path.get_file().get_basename()
		systems[id] = (load(path) as GDScript).new()
		systems[id].name = id.to_pascal_case()
		add_child(systems[id])
	if not _told:
		_told = true
		for line in missing():
			print("not in the game yet: ", line)


## Those of `paths` that cannot be made: no such file, or a script that does not compile.
static func absent(paths: Array[String]) -> Array[String]:
	return paths.filter(func(path: String) -> bool:
		var s := load(path) as GDScript if ResourceLoader.exists(path) else null
		return s == null or not s.can_instantiate())


## NOT_YET in words, a line for each.
static func missing() -> Array[String]:
	var out: Array[String] = []
	for id: String in NOT_YET:
		var row: Dictionary = NOT_YET[id]
		out.append("%s (%s), lane %d, %s%s" % [id, row.path.trim_prefix("res://scripts/"), row.lane, row.ticket, "; until then " + row.until if row.has("until") else ""])
	return out


func _process(dt: float) -> void:
	_clock += dt
	_since_save += dt
	if saving and _since_save > (SAVE_REST if _save_soon else AUTOSAVE) and _may_save():
		save()
	var here := player.global_position
	# the bell waits for whoever is speaking
	if _lines.is_empty() and _clock > float(GameData.story.firstToll) and here.distance_to(world.bell) < 32.0:
		_live("bell", "toll")
	if not _lines.is_empty() and here.distance_to(_spoken_at) > TALK_REACH + 2.0:
		break_off() # walked off in the middle: nothing was agreed
	elif not _lines.is_empty() and hud.quiet():
		_say_line() # something else was said over it
	if _since_mark > 0.5:
		_point()
	_since_mark += dt
	var near := _near()
	hud.prompt(near.get("label", ""))
	hud.boss(boss if is_instance_valid(boss) and boss.alive() and boss.state != SliceFoe.IDLE else null)


func _notification(what: int) -> void:
	if what in [NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_APPLICATION_PAUSED] and saving and coop and story:
		save()


## Not in the middle of a fall, unless we lie waiting for a friend: then what is kept has woken already (Coop.own).
func _may_save() -> bool:
	return player.hp > 0.0 or coop.rescue.down


func save() -> Error:
	_since_save = 0.0
	_save_soon = false
	return _saved(SaveGame.write(slot, snapshot()))


## Whoever asked for the save, the player reads it when it failed.
func _saved(err: Error) -> Error:
	if err != OK:
		_since_save = AUTOSAVE - SAVE_AGAIN
	var word := SaveGame.word(err)
	if word:
		hud.say(word, 8.0)
	return err


## A quest taken, a step done, a beat of the story, a boss beaten: worth keeping before the clock comes round.
func _note_step() -> void:
	var now := _print()
	if now != _steps:
		_steps = now
		_save_soon = true


func _print() -> int:
	var p := player.progress.to_data()
	return hash([p.get("quests"), p.get("sb"), p.get("marks"), p.get("flags")])


func snapshot() -> Dictionary:
	var d := {"player": player.to_data(), "dig": world.site.field.to_data()}
	if player.hp <= 0.0: # kept as if they had woken in the village already
		d.player.hp = player.progress.max_hp()
		d.player.pos = [player.home.x, player.home.y, player.home.z]
	return coop.own(d)


func restore(d: Dictionary) -> void:
	player.from_data(SaveGame.part(d, "player", {}))
	if not world.site.load_data(SaveGame.part(d, "dig", {})):
		# the ground is whole again, so nobody may be left standing inside it
		player.global_position = player.home
		hud.say("The hill has filled in since you were last here.")


func show_screen(which: String) -> void:
	hud.open(which)
	hold()
	if which:
		player.controls = false
	else:
		# once this frame is done, so the press that closed the menu is not also a press in play
		get_tree().create_timer(0.0).timeout.connect(func() -> void: player.controls = hud.screen == "")
	Pad.release_all()
	if DisplayServer.get_name() != "headless":
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if which else Input.MOUSE_MODE_CAPTURED


## Whatever was being said to us is over.
func break_off() -> void:
	if not _lines.is_empty():
		_lines.clear()
		hud.hush()


## An open screen stops the world, unless there are friends in it.
func hold() -> void:
	get_tree().paused = hud.screen != "" and not Net.shared()
	hud.held()


func _on_action(a: String, down: bool) -> void:
	if not down:
		return
	if hud.screen != "":
		if hud.page_takes(a) or a == "dodge" and hud.back(): # a page's own button, or one screen back where there is one
			pass
		elif a in ["pause", "dodge"] or a == hud.screen and hud.may_close(): # Menu, B, or the button that opened it
			show_screen("")
		elif a in ["hotNext", "hotPrevious"]:
			hud.turn(1 if a == "hotNext" else -1)
	elif a == "pause" and not Net.asking.is_empty(): # somebody waits at the door
		show_screen("together")
	elif a in ["bag", "craft", "journal", "pause"]:
		show_screen(a)
	elif a == "talk":
		if player.controls: # the Enter that sent a line must not open the page again
			show_screen("talk" if Net.shared() else "together")
	elif a == "interact" and player.hp > 0.0 and player.controls:
		var near := _near()
		if not near.is_empty():
			near.act.call()
	elif NOT_YET.has(a):
		hud.say(NOT_YET[a].says + " is not in the native prototype yet.")


## The controller switched off or ran flat: the game waits.
func _on_pad_lost() -> void:
	if hud.screen == "":
		show_screen("pause")


## What X would do here.
func _near() -> Dictionary:
	var p := player.progress
	var here := player.global_position
	if player.hp <= 0.0:
		return {}
	var fallen := coop.rescue.near()
	if not fallen.is_empty():
		return fallen
	if not _lines.is_empty():
		return {"label": "Go on" if _lines.size() > 1 else _yes, "act": _next_line}
	var tanic := here.distance_to(world.tanic) < TALK_REACH
	# while the first loop waits on Tanic, nobody talks over him
	var somebody := {} if tanic and _stage() in ["read", "speak", "return"] else story.near(tanic or here.distance_to(world.wife) < 3.2)
	if not somebody.is_empty():
		return somebody
	if tanic:
		return {"label": "Show Tanic your knife" if _stage() == "return" else "Speak to Tanic", "act": _tanic}
	if here.distance_to(world.board) < 3.0:
		return {"label": "Read the noticeboard", "act": func() -> void:
			show_screen("board")
			p.mark("read")
			_objective()}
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
	for s: Node in systems.values():
		if s.has_method(&"near"):
			var there: Dictionary = s.call(&"near", here)
			if not there.is_empty():
				return there
	var best: GatherNode = null
	for n in world.nodes:
		if n.left > 0 and here.distance_to(n.global_position) < (2.4 if best == null else here.distance_to(best.global_position)):
			best = n
	if best != null:
		return {"label": best.words(), "act": _gather.bind(best)}
	return {}


# ------------------------------------------------------------------ the first loop

func _stage() -> String:
	return FirstLoop.card(player.progress, player.bag).get("stage", "")


func _gather(n: GatherNode) -> void:
	if player.bag.count_of(n.item) >= GATHER_MOST:
		hud.say("You carry enough %s." % str(GameData.item(n.item).name).to_lower())
		Sound.play(&"deny")
		return
	var must := FirstLoop.owed(n.item, player.progress, player.bag) > 0 or QuestBook.owed(player.progress, player.bag, n.item) > 0
	if player.bag.room_for(n.item, must) < 1:
		hud.say("Your pack is full.")
		Sound.play(&"deny")
		return
	if not player.reach_down():
		return
	n.take()
	player.bag.add(n.item, 1, must)
	var name_: String = GameData.item(n.item).name
	Fx.number("+1 " + name_, n.global_position + Vector3(0, 1.3, 0), "xp")
	Fx.burst(8, n.global_position + Vector3(0, 0.4, 0), 2.0, Color(Hud.GOLD, 0.7), 0.5, 0.14)
	Sound.mine(n.item)
	Pad.rumble(0.1, 0.25, 0.08)


func _on_crafted(r: Dictionary) -> void:
	# what is worn does not stack: spare ones would fill the pack and leave no room for what a boss gives
	var spare: bool = GameData.item(r.out).slot != "none" and player.bag.count_of(r.out) > 0
	var why := "You already carry one." if spare else player.bag.craft(r)
	if why:
		hud.say(why)
		Sound.play(&"deny")
		return
	Sound.play(&"craft")
	_save_soon = true
	if player.bag.equipped("main").is_empty():
		for i in player.bag.stacks.size():
			if player.bag.stacks[i].def == r.out and player.bag.equip(i):
				break
	show_screen("")
	hud.say("%s made." % r.name, 5.0)


func _tanic() -> void:
	var said: Dictionary = GameData.table("npc_reactions").content.MORE_LINES
	match _stage():
		"read", "speak":
			_talk("Tanic", world.tanic, said.tanicHello, func() -> void: player.progress.mark("talked"))
		"return":
			_talk("Tanic", world.tanic, said.tanicKnife + [GameData.table("npc_reactions").content.LINES.learned], _first_loop_done)
		"gather", "make":
			_talk("Tanic", world.tanic, [said.tanicHello[2]])
		_:
			_talk("Tanic", world.tanic, said.tanicCookie if player.progress.flags.has("cookie") else said.tanicAfter)


func _first_loop_done() -> void:
	if not player.progress.finish_first_loop():
		return
	player.mana = player.progress.max_mana()
	var level := story.new_level()
	var next: String = _next().title
	hud.finished("First notice done", FirstLoop.data().PAY, ("%s. Next: %s" % [level, next]) if level else "Next: " + next)
	Sound.play(&"reward")
	Fx.ring(player.global_position, 3.0, Color("ff8a30"), 0.8)
	Fx.burst(24, player.global_position + Vector3.UP, 3.0, Color("ffb45e"), 0.9, 0.2, 2.0, 2.0)
	Pad.rumble(0.3, 0.6, 0.25)
	if saving:
		save()


func _talk(who: String, at: Vector3, lines: Array, then := Callable(), yes := "Done") -> void:
	_lines.assign(lines)
	_speaker = who
	_spoken_at = at
	_then = then
	_yes = yes
	_say_line()


func _say_line() -> void:
	hud.say(_lines[0], 3600.0, _speaker)


func _next_line() -> void:
	_lines.pop_front()
	if not _lines.is_empty():
		_say_line()
		return
	hud.hush()
	if _then.is_valid():
		_then.call()
	_objective()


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


func _spawn(kind: String, at: Vector3, id := "") -> SliceFoe:
	var f := SliceFoe.make(kind, at, player, id)
	f.fell.connect(_on_fell)
	add_child(f)
	coop.know(f)
	if f is BossFoe:
		_listen(f)
		f.calls.connect(_boss_calls)
		f.sends_away.connect(_send_away)
	return f


## What a boss says is read on every console.
func _listen(b: BossFoe) -> void:
	b.said.connect(func(line: String) -> void: hud.say(line, 5.0, b.boss_id.capitalize()))


func _boss_calls(b: BossFoe, kind: String, at: Vector3) -> void:
	var f := _spawn(kind, at)
	f.state = SliceFoe.CHASE
	b.friends_here.append(f)


func _send_away(f: SliceFoe) -> void:
	coop.forget(f)
	f.remove_from_group("foes")
	f.queue_free()


## Where a boss waits.
func lair(id: String) -> Vector3:
	return world.places.get(id, world.ring)


func _call_boss() -> void:
	var id := player.progress.next_boss()
	for built: String in BUILT:
		BossFoe.homes[built] = lair(built)
	if BUILT.has(id):
		boss = _spawn(BUILT[id], lair(id), id)


## Everyone who can be fought, in their places.
func _call_foes() -> void:
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		coop.forget(f)
		f.remove_from_group("foes")
		f.queue_free()
	for at in world.foe_spots:
		_spawn("goblin", at)
	_call_boss()


func _on_fell(f: SliceFoe) -> void:
	if f.boss_id == "" and f.kind == "called":
		return
	if f.boss_id == "":
		player.progress.gain(int(GameData.foes[f.kind].xp))
		story.fell(f)
		if int(GameData.foes[f.kind].xp) > 0: # a boss's toys pay nothing
			Fx.number("+%d XP" % int(GameData.foes[f.kind].xp), f.global_position + Vector3(0, 1.8, 0), "xp")
		return
	for r: Array in player.progress.defeat(f.boss_id):
		player.progress.owe(r[0], int(r[1]))
	story.hand_over()
	hud.say("%s has fallen." % GameData.bosses[f.boss_id].name, 6.0)
	if saving:
		save()
	if not coop.visiting: # there the host calls the next
		_call_boss()
	_objective()


func _on_died() -> void:
	break_off()
	if not coop.fell(): # a friend may still pull us up
		wake()


## Up again in the village, after a while on the ground.
func wake(after := 2.5) -> void:
	hud.say("You wake in Hearthfen.", 5.0)
	if after > 0.0:
		await get_tree().create_timer(after).timeout
	if player.hp <= 0.0: # or something else has woken them since
		player.revive()
		_save_soon = true


func _begin_again() -> void:
	show_screen("")
	Net.leave() # it is our own world that begins again, not a friend's, and not under a friend's feet
	if saving and (not SaveGame.is_shut(slot) and save() != OK or SaveGame.set_aside(slot) != OK):
		hud.say("The last journey could not be set aside, so nothing was changed.")
		return
	Net.new_code()
	coop._fallen.clear()
	player.bag.from_data([])
	player.progress.from_data({})
	player.give_starter(TO_BE_MADE)
	player.revive()
	world.site.load_data({})
	for n in world.nodes:
		n.renew()
	_lines.clear()
	hud.hush(true)
	boss = null
	story.begin()
	_call_foes()
	_clock = 0.0
	_objective()
	hud.say("A new journey. The last one is set aside in the saves folder.")
	if saving:
		save()


func _objective() -> void:
	hud.step(_next())
	_point()


## The card to show: the quest the player follows, else the first loop, else the road.
func _next() -> Dictionary:
	for card: Dictionary in [story.card(), FirstLoop.card(player.progress, player.bag)]:
		if not card.is_empty():
			return card
	return _road()


## After the first loop: what the road holds next.
func _road() -> Dictionary:
	var p := player.progress
	if not p.beats.has("knocks"):
		return {"title": "Take a pick to the copper hill", "where": "At the end of the quarry road"}
	if not p.flags.has("cookie"):
		return {"title": "Answer Cookie", "where": "In the ring north of Hearthfen" if _cookie_here() else "He waits in your own world"}
	if BUILT.has(p.next_boss()):
		var road: Dictionary = ROADS[p.next_boss()].duplicate()
		if not _waits(p.next_boss()):
			road.where = "He waits in your own world"
		return road
	if p.next_boss():
		return {"title": "Next: %s" % GameData.bosses[p.next_boss()].name, "where": "Not in the native prototype yet"}
	return {}


## Puts the mark over the place the step is about; for things to gather, over the nearest that still has some.
func _point() -> void:
	_since_mark = 0.0
	if not story.card().is_empty():
		hud.mark(story.place())
		return
	var card := FirstLoop.card(player.progress, player.bag)
	var at: Variant = null
	match card.get("stage", ""):
		"read":
			at = world.board
		"speak", "return":
			at = world.tanic
		"gather":
			at = nearest(card.item)
		"":
			if not player.progress.beats.has("knocks"):
				at = GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y) + Vector3(0, 5, 0)
			elif BUILT.has(player.progress.next_boss()) and _waits(player.progress.next_boss()):
				at = lair(player.progress.next_boss())
	hud.mark(at)


## In the world of a friend who has beaten him nobody stands in the ring.
func _cookie_here() -> bool:
	return _waits("cookie")


func _waits(id: String) -> bool:
	return not coop.visiting or is_instance_valid(boss) and boss.alive() and boss.boss_id == id


## The nearest place that still has some of an item to pick up, or null.
func nearest(item: String) -> Variant:
	var at: Variant = null
	for n in world.nodes:
		if n.item == item and n.left > 0 and (at == null or n.global_position.distance_to(player.global_position) < player.global_position.distance_to(at)):
			at = n.global_position
	return at
