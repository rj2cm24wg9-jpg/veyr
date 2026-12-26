class_name Main
extends Node3D
## Puts the village, the hero, the foes and The Second Bell together. The journey itself - who we are, what we carry, what was
## done - is Game's and its realm's (scripts/core/game.gd): here it is opened, asked and shown.

## Each part of the game that looks after itself is a script here: made in this order, a child of Main, and found in `systems`
## by its file's name. A path that does not load is an error on every start and a failed test, never silence.
const SYSTEMS: Array[String] = [
	"res://scripts/dig/digging.gd",
	"res://scripts/dig/caves.gd",
	"res://scripts/dig/earthworks.gd",
	"res://scripts/story/second_bell.gd",
	"res://scripts/build/builder.gd",
	"res://scripts/combat/fight_reads.gd",
]
## What the design has and the game does not, yet: its script, the ticket that brings it and that ticket's lane. `says` is told
## to a player who presses the button it is named after; `until` is what does the work meanwhile. The game starts without them and
## the log says so once. When a script comes, its row leaves this table: tests/core/test_systems.gd holds both lists to that.
const NOT_YET := {
	"steed": {"says": "The steed", "path": "res://scripts/hero/steed.gd", "ticket": "GB-GODOT-46", "lane": 2, "until": "hero/hero.gd holds a first one"},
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
const SAVE_AGAIN := 15.0 ## seconds until the next try after a save that failed
## A step forward is written at once, but not more often than this.
const SAVE_REST := 10.0
## Tanic's quest is to make this, so a new journey does not begin with it in hand.
const TO_BE_MADE: Array[String] = ["wpn_stone_knife"]
## What the web game calls somebody who has not said their name. The title screen asks for one (GB-GODOT-01, slice 8).
const NAMELESS := "Walker"
## The village's part of a journey, beside the realm's own tables: the hill as it was dug, and where exactly we stood.
const KEEPER := "village"
## By its path: two scripts that name each other are never let go, nor the letters they hold.
const TITLE := "res://scenes/title.tscn"
const FILLED_IN := "The hill has filled in since you were last here."
## How near one stands to talk and to gather (web/src/game/Game.ts).
const TALK_REACH := 2.4
const GATHER_REACH := 2.2
## The land all of this stands in, by the web game's name.
const ZONE := "over"
## By hand, so that wood and flint can never crowd the ore out of a pack. Neither this nor "You already have one." is the web
## game's: both go when things can be dropped and sold here (GB-GODOT-01, slice 4).
const GATHER_MOST := 10

## Tests turn this off, and save only where they say.
static var saving := true
static var slot := 0
## What the title was told to call who wakes in an empty place.
static var newcomer := ""
static var _told := false

## File name without .gd -> the system's node. One with a `near(here) -> Dictionary` is asked what X would do there.
var systems: Dictionary[String, Node] = {}
var world: Hearthfen
## What the hero stands on and walks against.
var land: HomeLand
## The hero: a VillageHero here, the deep's own Delver there (scripts/mining/delve.gd).
var player: Node3D
var hud: Hud
var boss: SliceFoe
## Metres from where a friend's foe falls within which it pays us too (the web's _fought_beside).
const BESIDE := 30.0
## The web game's wolf that stands ten metres from the ring. Cookie waits there only until his castle is built, so it stays away as
## long as he stands, or a first fight would be against both.
const BY_THE_RING := "w1"
var coop: Coop
var story: Story
var second_bell: SecondBell:
	get: return systems.get("second_bell")
## How long the hero has stood by the bell that has not rung yet: The Second Bell counts it.
var _clock: float:
	get: return second_bell.near_bell
	set(to): second_bell.near_bell = to
## What the hero has built, and the recipes they know. The Builder draws it.
var home := JourneyHome.new()
var _since_save := 0.0
## What somebody is still saying, whose place it is said from, and what happens when it has all been heard.
var _lines: Array[String] = []
var _since_mark := 0.0 ## seconds since the map was told where the hero is
var _speaker := ""
var _spoken_at := Vector3.ZERO
var _then := Callable()
var _yes := ""
var _save_soon := false
var _steps := 0 ## a print of the quests, story and bosses behind us: when it changes there is something new to keep
var _shut := false ## our journey does not open just now: nothing is written until the game is started anew, or a new one is asked for
var _news := "" ## what the player has to hear about their save


func _ready() -> void:
	Settings.apply_sound()
	world = Hearthfen.new()
	add_child(world)
	land = HomeLand.under(world, self)
	_open_journey()
	var hero := VillageHero.new()
	player = hero
	hero.site = world.site
	hero.home = land.anchors["wake"]
	hero.home_yaw = HomeLand.WAKE_YAW + Zones.turn()
	var carried := JourneyBag.new()
	var lived := JourneyProgress.new()
	carried.follow_game()
	lived.follow_game()
	home.follow_game()
	hero.bag = carried
	hero.progress = lived
	world.wilds.focus = hero
	add_child(hero)
	hero.set_first_person(false)
	hud = Hud.new()
	hud.player = player
	add_child(hud)
	var kept: Variant = Game.kept(KEEPER)
	restore(kept if kept is Dictionary else {})
	_ungrow()
	_steps = _print()
	coop = Coop.new()
	coop.main = self
	add_child(coop)
	story = Story.make(self)
	add_child(story)
	_make_systems()
	_call_foes()
	# whoever is asked for it needs the hero and the hill, so not before now
	Game.keepers[KEEPER] = snapshot
	Net.said.connect(hud.say.bind(6.0))
	Net.knocked.connect(func(_id: int, _who: String) -> void: Pad.rumble(0.0, 0.3, 0.12))
	Net.heard.connect(hud.told)
	Game.paid.connect(_show_pay)
	Foes.slain.connect(_on_slain)
	Game.wrote.connect(_on_wrote)
	player.said.connect(hud.say) # and what Game has to say with it
	player.died.connect(_on_died)
	Pad.action.connect(_on_action)
	Pad.lost.connect(_on_pad_lost)
	hud.resumed.connect(show_screen.bind(""))
	hud.restarted.connect(_begin_again)
	hud.leaving.connect(_to_title)
	hud.crafted.connect(_craft)
	hud.story = story
	hud.home = home
	hud.chart = chart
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
	if _news:
		hud.say(_news, 10.0)


func _exit_tree() -> void:
	if world == null: # the deep, which has no journey
		return
	(player.bag as JourneyBag).let_go()
	(player.progress as JourneyProgress).let_go()
	home.let_go()
	Game.keepers.erase(KEEPER)
	_put_away()


## Writes the journey and goes back to the title. When it cannot be written the player is told, and stays.
func _to_title() -> void:
	if Game.keeps and save() != OK:
		show_screen("")
		hud.say("The journey could not be saved, so you are still here.")
		return
	Net.leave()
	show_screen("")
	get_tree().paused = false
	get_tree().change_scene_to_file(TITLE)


## Closes the journey without writing it: what is worth keeping has been written before.
func _put_away() -> void:
	Game.keeps = false
	Game.leave()


## Goes on with the journey in our slot, or begins one there. Nothing that is on the disk is ever written over by this.
func _open_journey() -> void:
	Game.keeps = saving
	# tests run faster than life
	Game.game_time = not saving or DisplayServer.get_name() == "headless"
	match Game.state_of(slot) if saving else &"nothing":
		&"good", &"mended":
			var wrong := Game.open(slot)
			_news = Game.told
			if wrong == "":
				return
			_set_aside_unread()
		&"damaged":
			_set_aside_unread()
		&"newer":
			_news = "This journey belongs to a newer version of the game. It is left as it is, and what you do now is not saved."
			Game.keeps = false
		&"shut":
			_news = SaveGame.STAYS_SHUT
			_shut = true
			Game.keeps = false
		&"empty":
			if slot == 0 and _take_up_old(): # a place chosen for somebody new is theirs
				return
			if slot == 0 and SaveGame.is_shut(OldJourney.SLOT):
				_shut = true # a journey begun and kept now would stand before the old one for ever
				Game.keeps = false
	_new_journey()


func _set_aside_unread() -> void:
	_news = "This journey cannot be read. It is set aside, and a new one begins."
	Game.keeps = Game.set_aside(slot) == OK


## The journey of a package from before, if there is one.
func _take_up_old() -> bool:
	var old := OldJourney.read()
	_news = OldJourney.told
	if old.is_empty():
		return false
	var wrong := Game.adopt(slot, old)
	if wrong:
		push_warning("the old journey was not taken up: " + wrong)
		_news = "The journey from before could not be taken up. It is left where it is, and a new one begins."
	return wrong == ""


func _new_journey() -> void:
	var wrong := Game.begin(slot, newcomer if newcomer else NAMELESS, {}, aid())
	newcomer = ""
	if wrong:
		push_error("no journey could be begun: " + wrong)


## Gear a new journey is helped with until its opening gives it (GB-GODOT-13): the web game's starter kit, without what is to be made.
static func aid() -> Array:
	return GameData.starter_items.filter(func(s: Array) -> bool: return not TO_BE_MADE.has(s[0]))


## What was gathered has not grown again.
func _ungrow() -> void:
	for n in world.nodes:
		var was: Variant = Game.nodes.get(n.id)
		var wait := Game.until(was.regrow_at) if was is Dictionary else 0.0
		if wait > 0.0:
			n.keep(int(was.left), wait)
		else:
			n.renew()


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
	_since_save += dt
	if saving and _since_save > (SAVE_REST if _save_soon else AUTOSAVE) and _may_save():
		keep()
	var here := player.global_position
	if not _lines.is_empty() and here.distance_to(_spoken_at) > TALK_REACH + 2.0:
		break_off() # walked off in the middle: nothing was agreed
	elif not _lines.is_empty() and hud.quiet():
		_say_line() # something else was said over it
	_since_mark += dt
	if _since_mark > 0.5:
		_since_mark = 0.0
		player.progress.walked_on(ZONE, -here.x, -here.z)
	_point()
	var near := _near()
	var at_hand: Dictionary = player.at_hand() if player is VillageHero and near.is_empty() and player.hp > 0.0 else {}
	hud.prompt("Use %s" % GameData.item(at_hand.def).name if at_hand else str(near.get("label", "")))
	hud.boss(boss if is_instance_valid(boss) and boss.alive() and boss.state != SliceFoe.IDLE else null)


## Game writes a journey by itself when the console puts us aside. The deep has none.
func _notification(what: int) -> void:
	if what in [NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_APPLICATION_PAUSED] and saving and player and _may_save() and not Game.playing():
		save()


## Not in the middle of a fall, unless we lie waiting for a friend: whoever opens that journey wakes at the bedroll (`restore`).
func _may_save() -> bool:
	return player.hp > 0.0 or coop != null and coop.rescue.down


## Writes the journey and waits for the disk.
func save() -> Error:
	_make_ready()
	if not Game.keeps:
		return ERR_FILE_UNRECOGNIZED
	Game.save(true) # once: a second time would push the older copy out of its .bak
	return Game.written


## The same without waiting.
func keep() -> void:
	_make_ready()
	Game.save()


## Whoever asked for the save, the player reads it when it failed.
func _on_wrote(err: Error) -> void:
	if err != OK:
		_since_save = AUTOSAVE - SAVE_AGAIN
	var word := SaveGame.word(err)
	if word:
		hud.say(word, 8.0)


func _make_ready() -> void:
	_since_save = 0.0
	_save_soon = false
	player.keep_hunger()
	Game.beat()
	Game.stir()


## A quest taken, a step done, a beat of the story, a boss beaten: worth keeping before the clock comes round.
func _note_step() -> void:
	var now := _print()
	if now != _steps:
		_steps = now
		_save_soon = true


func _print() -> int:
	var p: Progress = player.progress
	return hash([p.quests, p.beats, p.marks, p.flags])


## The village's part of the journey, in the directions of the tables. While we visit a friend it is our own, not theirs.
func snapshot() -> Dictionary:
	var stands: bool = player.hp > 0.0
	var stood: Vector3 = player.global_position if stands else player.home
	var at := Zones.web(stood)
	return coop.own({
		"pos": [at.x, stood.y, at.y], "yaw": wrapf(float(player.yaw if stands else player.home_yaw) - Zones.turn(), -PI, PI),
		"first": player.first_person, "dig": world.site.field.to_data(),
	})


## Lays the hill as it was and sets us down where we were: on the south road if it is new, at the bedroll if it does not say. Who lay there gets up.
func restore(d: Dictionary) -> void:
	player.read_hunger() # before anybody is stood up, which writes it down
	# a new journey comes up the south road, as in the web game; the bedroll is for whoever fell
	var at: Vector3 = world.spawn if d.is_empty() else player.home
	var facing: float = opening_yaw() if d.is_empty() else player.home_yaw
	var pos: Variant = d.get("pos")
	if pos is Array and pos.size() == 3 and pos.all(func(x: Variant) -> bool: return (x is float or x is int) and is_finite(x)):
		at = Zones.here(Vector2(pos[0], pos[2])) + Vector3(0, pos[1], 0)
		facing = float(SaveGame.part(d, "yaw", 0.0)) + Zones.turn()
	var whole := world.site.load_data(SaveGame.part(d, "dig", {}), at)
	if not d.is_empty() and (not whole or land.is_deep_in_rock(at)):
		# the ground is whole again, so nobody may be left standing inside it
		at = player.home
		facing = player.home_yaw
		_news += ("\n" if _news else "") + FILLED_IN
		hud.say(FILLED_IN)
	if player.hp <= 0.0:
		player.revive()
	set_down(at, facing)
	if d.get("first") is bool:
		player.set_first_person(d.first)


## Which way whoever is new looks: up the road into the village.
static func opening_yaw() -> float:
	return float(GameData.table("layout").layout.SPAWN.yaw) + Zones.turn()


## The game itself puts us somewhere.
func set_down(at: Vector3, facing: float) -> void:
	player.set_down(at, facing)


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
	elif systems.has("builder") and (systems["builder"] as Builder).takes(a):
		pass
	elif a in ["bag", "craft", "gear", "journal", "map", "pause"]:
		show_screen(a)
	elif a == "talk":
		if player.controls: # the Enter that sent a line must not open the page again
			show_screen("talk" if Net.shared() else "together")
	elif a == "interact" and player.hp > 0.0 and player.controls:
		var near := _near()
		if not near.is_empty():
			near.act.call()
		elif player is VillageHero:
			player.use_selected()
	elif NOT_YET.has(a):
		hud.say(NOT_YET[a].says + " is not in the native prototype yet.")


## The controller switched off or ran flat: the game waits.
func _on_pad_lost() -> void:
	if hud.screen == "":
		show_screen("pause")


## What X would do here: of all that is in reach the one that `Reach` puts first.
func _near() -> Dictionary:
	if player.hp <= 0.0:
		return {}
	var fallen := coop.rescue.near()
	if not fallen.is_empty():
		return fallen
	if player.building:
		return {}
	if not _lines.is_empty():
		return {"label": "Go on" if _lines.size() > 1 else _yes, "act": _next_line}
	var best := {}
	var least := INF
	for thing in _in_reach(player.global_position):
		var off := Reach.score(player, thing.at, thing.get("tall", 1.6), thing.get("wide", 0.78))
		if off < least:
			least = off
			best = thing
	# as in the live game, the board is read when nothing else is in reach
	if best.is_empty() and _at_the_board():
		return {"label": "Read the noticeboard", "act": func() -> void:
			show_screen("board")
			player.progress.mark("read")
			_objective()}
	return best


## Everything there is to do from here, each {at, label, act}, and its size where that is not a stone's.
func _in_reach(here: Vector3) -> Array[Dictionary]:
	var out := story.in_reach()
	for part: Node in systems.values():
		if part.has_method(&"near"):
			var there: Dictionary = part.call(&"near", here)
			if not there.is_empty():
				out.append(there.merged({"at": here + player.forward() * 0.5, "tall": 2.4})) # what has no place of its own is in front of us, higher than our eyes
	for n in world.nodes:
		if n.left > 0 and here.distance_to(n.global_position) < GATHER_REACH:
			out.append({"at": n.global_position, "tall": 0.65, "wide": 0.48, "label": n.words(), "act": _gather.bind(n)})
	return out


## Standing up to the noticeboard and looking at it, by the live game's rule (world/noticeboard-sight.ts): 3.4 m from the eye,
## or 2.6 m more than the camera trails behind.
func _at_the_board() -> bool:
	var eye: Transform3D = player.camera.global_transform
	var to := (world.board - eye.origin) * Vector3(1, 0, 1)
	var ahead := to.dot((-eye.basis.z * Vector3(1, 0, 1)).normalized())
	return ahead > 0.4 and ahead < maxf(3.4, eye.origin.distance_to(player.eye()) + 2.6) and to.length_squared() - ahead * ahead < 4.0


# ------------------------------------------------------------------ the first loop

func _stage() -> String:
	return FirstLoop.card(player.progress, player.bag).get("stage", "")


func _gather(n: GatherNode) -> void:
	if n.tier > 1 and not player.bag.stacks.any(func(s: Dictionary) -> bool: return GameData.item(s.def).get("family", "") == "pick" and int(GameData.item(s.def).tier) >= n.tier):
		hud.say(Story.said("gather", 8))
		Sound.play(&"deny")
		return
	if player.bag.count_of(n.item) >= GATHER_MOST:
		hud.say("You carry enough %s." % str(GameData.item(n.item).name).to_lower())
		Sound.play(&"deny")
		return
	var must := FirstLoop.owed(n.item, player.progress, player.bag) > 0 or QuestBook.owed(player.progress, player.bag, n.item) > 0
	if player.bag.room_for(n.item, must) < 1:
		hud.say("Your pack is full.")
		Sound.play(&"deny")
		return
	player.reach_down(_close_on.bind(n))


## The hand has reached it.
func _close_on(n: GatherNode) -> void:
	if n.left <= 0: # a friend was quicker
		return
	var r := Game.at_once("gather", {"node": n.id})
	if r.has("error"):
		hud.say(str(r.error))
		Sound.play(&"deny")
		return
	n.take()
	_point() # the bag has changed already, while this one still looked full
	var name_: String = GameData.item(n.item).name
	Fx.number("+1 " + name_, n.global_position + Vector3(0, 1.3, 0), "xp")
	Fx.burst(8, n.global_position + Vector3(0, 0.4, 0), 2.0, Color(Hud.GOLD, 0.7), 0.5, 0.14)
	Sound.mine(n.item)
	Pad.rumble(0.1, 0.25, 0.08)
	if n.item == "mat_copper":
		second_bell.struck(Vector2(-n.position.x, -n.position.z))


## So many of one thing. The page stays for the next.
func _craft(r: Dictionary, times: int) -> void:
	for i in times:
		_on_crafted(r)
	show_screen("craft")


func _make(r: Dictionary) -> String:
	return (systems["builder"] as Builder).make(r) if systems.has("builder") else player.bag.craft(r)


func _on_crafted(r: Dictionary) -> void:
	# what is worn does not stack: spare ones would fill the pack and leave no room for what a boss gives
	var spare: bool = GameData.item(r.out).get("slot", "none") != "none" and player.bag.count_of(r.out) > 0
	var why := "You already carry one." if spare else _make(r)
	if why:
		hud.say(why)
		Sound.play(&"deny")
		return
	Sound.play(&"craft")
	_save_soon = true
	show_screen("")
	var in_hand: bool = player.bag.equipped("main").get("id", "") == r.out
	if r.has("improves"):
		hud.say("%s: done." % r.name, 5.0)
		return
	hud.say(str(r.name) + Story.said("craftOnce", 5) + (Story.said("craftOnce", 6) if in_hand else ""), 5.0)
	if r.out == "wpn_stone_knife":
		Sound.play(&"quest")
		get_tree().create_timer(1.8).timeout.connect(func() -> void:
			if _lines.is_empty():
				hud.say(Story.said("craftOnce", 7), 5.0))


func _tanic() -> void:
	var said: Dictionary = GameData.table("npc_reactions").content.MORE_LINES
	match _stage():
		"read", "speak":
			_talk("Tanic", world.tanic, said.tanicHello, func() -> void:
				player.progress.mark("talked")
				hud.say(Story.said("talkTo", 2), 5.0)
				Sound.play(&"quest"))
		"return":
			_talk("Tanic", world.tanic, said.tanicKnife + [Story.said("talkTo", 3)] + said.tanicAfter, _first_loop_done)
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
	# the live game names its own flame button here
	hud.say("%s · %s" % [Story.said("talkTo", 4).get_slice(" · ", 0), Pad.label("ember")], 6.0)
	Sound.play(&"reward")
	Fx.ring(player.global_position, 3.0, Color("ff8a30"), 0.8)
	Fx.burst(24, player.global_position + Vector3.UP, 3.0, Color("ffb45e"), 0.9, 0.2, 2.0, 2.0)
	Pad.rumble(0.3, 0.6, 0.25)
	if saving:
		keep()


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


## At somebody's counter.
func trade(shop: String) -> void:
	hud.shop = ShopPage.at(shop)
	show_screen("shop")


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
	var id: String = player.progress.next_boss()
	for built: String in BUILT:
		BossFoe.homes[built] = lair(built)
	if BUILT.has(id):
		boss = _spawn(BUILT[id], lair(id), id)


## Everyone who can be fought, in their places. In a friend's world the host says who stands there.
func _call_foes() -> void:
	for f in Foes.all:
		coop.forget(f)
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		coop.forget(f)
		f.remove_from_group("foes")
		f.queue_free()
	Foes.away.assign([BY_THE_RING] if player.progress.next_boss() == "cookie" else [])
	Foes.fill(HomeLand.ZONE)
	_call_boss()


## A foe of the land fell. It pays whoever fought it, and whoever stood by a friend who did.
func _on_slain(f: Foe, by_us: bool) -> void:
	if not by_us and f.global_position.distance_to(player.global_position) > BESIDE:
		return
	story.fell(f) # a step it ends is over before the kill counts
	var r := Game.at_once("felled", {"kind": f.kind})
	if r.get("xp_gained", 0) > 0:
		Fx.number("+%d XP" % int(r.xp_gained), f.global_position + Vector3(0, 1.8, 0), "xp")
	Game.gained(r)


func _on_fell(f: SliceFoe) -> void:
	if f.boss_id == "": # what a boss called up pays nothing
		return
	# bosses are beaten in their order: a friend's further on is not ours yet
	if player.progress.next_boss() == f.boss_id and Game.at_once("felled", {"boss": f.boss_id}).get("granted", false):
		story.hand_over(GameData.bosses[f.boss_id].rewards)
	var told: Dictionary = GameData.table("game_screens").Game.REWARD_TEXT.get(f.boss_id, {})
	hud.say("%s\n%s" % [told.title, told.sub] if told else "%s has fallen." % GameData.bosses[f.boss_id].name, 9.0)
	if saving:
		keep()
	if not coop.visiting: # there the host calls the next
		_call_boss()
		if Foes.away:
			Foes.away.clear()
			for s: Dictionary in GameData.rows("mob_spawns"):
				if s.key == BY_THE_RING:
					var at := Zones.here(Vector2(s.x, s.z))
					Foes.add(s.key, s.kind, Vector2(at.x, at.z))
	_objective()


## What came out of a foe, over the hero who gets it.
func _show_pay(what: Dictionary) -> void:
	var up := 2.0
	for d: Dictionary in what.get("drops", []):
		Fx.number("+%d %s" % [int(d.n), GameData.item(d.item).name], player.global_position + Vector3(0, up, 0), "xp")
		up += 0.3


func _on_died() -> void:
	break_off()
	if not coop.fell(): # a friend may still pull us up
		hud.say("You fell. %s" % (
				"Felled by %s." % player.felled_by if player.felled_by else "The forest keeps what it takes. Not you. Not yet."), 2.5)
		wake()


## Up again in the village, after a while on the ground.
func wake(after := 2.5) -> void:
	if after > 0.0:
		await get_tree().create_timer(after).timeout
	if player.hp <= 0.0 and not coop.rescue.down: # or something else has woken them since, and they may lie there again
		player.revive()
		hud.say("Hearthfen. Still breathing.", 5.0)
		_save_soon = true


func _begin_again() -> void:
	show_screen("")
	Net.leave() # it is our own world that begins again, not a friend's, and not under a friend's feet
	if saving and (not _shut and save() != OK or Game.set_aside(slot) != OK):
		hud.say("The last journey could not be set aside, so nothing was changed.")
		return
	newcomer = Game.sheet.get("name", "") # the same one, from nothing
	Net.new_code()
	coop._fallen.clear()
	_shut = false
	Game.keepers.erase(KEEPER)
	_put_away()
	Game.keeps = saving
	_new_journey()
	_lines.clear()
	hud.hush(true)
	player.read_hunger()
	player.stand_up()
	if player is VillageHero:
		player.dismount()
	restore({})
	_ungrow()
	Game.keepers[KEEPER] = snapshot
	boss = null
	story.begin()
	_call_foes()
	second_bell.begin()
	_objective()
	keep()
	hud.say("A new journey. The last one is set aside in the saves folder.")


func _objective() -> void:
	hud.step(_next())


## The card to show: the quest the player follows, else the first loop, else the road.
func _next() -> Dictionary:
	var next := _road()
	for card: Dictionary in [FirstLoop.card(player.progress, player.bag), story.card()]:
		if not card.is_empty():
			next = card
	# as in the live game, a line under the task while The Second Bell's light stands within a walk
	if second_bell and second_bell.words and not next.is_empty():
		var lit: String = GameData.story.light[second_bell.words]
		next.where = "%s\n%s" % [next.where, lit] if next.get("where", "") else lit
	return next


## After the first loop: what the road holds next.
func _road() -> Dictionary:
	var p: Progress = player.progress
	if not p.beats.has("knocks"):
		var lead: PackedStringArray = str(GameData.story.leads.edge.text).split(", and ")
		return {"title": lead[0], "where": lead[1][0].to_upper() + lead[1].substr(1)}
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


## Puts the mark over the place the step is about, or over whoever it is about as they walk; for things to gather, over the
## nearest that still has some.
func _point() -> void:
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
				at = story.places.ground(second_bell.copper)
			elif BUILT.has(player.progress.next_boss()) and _waits(player.progress.next_boss()):
				at = lair(player.progress.next_boss())
	hud.mark(at)


## What the map shows: ourselves, where the step on the card is, the people on ground we have walked, and friends.
func chart() -> Dictionary:
	var p: Progress = player.progress
	p.walked_on(ZONE, -player.global_position.x, -player.global_position.z)
	var marks: Array[Dictionary] = []
	var put := func(k: String, label: String, at: Vector3) -> void: marks.append({"k": k, "label": label, "x": -at.x, "z": -at.z})
	put.call("me", "", player.global_position)
	marks[0].yaw = _on_chart(player.forward())
	_point()
	if hud.goal() != null:
		put.call("goal", str(_next().get("title", "")), hud.goal())
	var seen := Survey.read(p.survey.get(ZONE, ""))
	for v: Villager in story.people.values():
		if Survey.seen(seen, GameData.table("zones")[ZONE].bounds, -v.global_position.x, -v.global_position.z):
			put.call("npc", str(GameData.npc(v.id).name), v.global_position)
	for f: Friend in coop.friends.values():
		if f.live():
			put.call("ally", f.who, f.global_position)
	return {"zone": ZONE, "survey": p.survey.get(ZONE, ""), "marks": marks}


## Which way the arrow points on a map with the web game's east on the right.
static func _on_chart(way: Vector3) -> float:
	return atan2(-way.x, -way.z)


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
