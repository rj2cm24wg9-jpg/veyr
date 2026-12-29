class_name Main
extends Node3D
## Puts the village, the hero, the foes and The Second Bell together, and saves.

## Each part of the game that looks after itself is a script here: made in this order, a child of Main, and found in `systems`
## by its file's name. A path that does not load is an error on every start and a failed test, never silence.
const SYSTEMS: Array[String] = [
	"res://scripts/dig/digging.gd",
	"res://scripts/dig/caves.gd",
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
## A step forward is written at once, but not more often than this.
const SAVE_REST := 10.0
const SAVE_AGAIN := 15.0 ## seconds until the next try after a save that failed
## Tanic's quest is to make this, so a new journey does not begin with it in hand.
const TO_BE_MADE: Array[String] = ["wpn_stone_knife"]
const TALK_REACH := 2.4
const GATHER_REACH := 2.2
## The land all of this stands in, by the web game's name.
const ZONE := "over"
## By hand, so that wood and flint can never crowd the ore out of a pack that nothing can be dropped from.
const GATHER_MOST := 10

## Tests turn this off, and save only where they say.
static var saving := true
static var slot := 1
static var _told := false

## File name without .gd -> the system's node. One with a `near(here) -> Dictionary` is asked what X would do there.
var systems: Dictionary[String, Node] = {}
var world: Hearthfen
var deep: DeepSite ## the shaft mine under the hill, joined to the journey
var _deep_layer := -1
var _mine_return := Vector3.ZERO
var _deep_dark: Environment
var _sun: DirectionalLight3D
var player: Player
var hud: Hud
var boss: SliceFoe
var coop: Coop
var story: Story
var second_bell: SecondBell:
	get: return systems.get("second_bell")
## How long the hero has stood by the bell that has not rung yet: The Second Bell counts it.
var _clock: float:
	get: return second_bell.near_bell
	set(to): second_bell.near_bell = to
## What the hero has built, and the recipes they know. The Builder draws it.
var home := Home.new()
var _since_save := 0.0
## What somebody is still saying, whose place it is said from, and what happens when it has all been heard.
var _lines: Array[String] = []
var _since_mark := 0.0 ## seconds since the map was told where the hero is
var _speaker := ""
var _spoken_at := Vector3.ZERO
var _then := Callable()
var _yes := ""
var _save_soon := false
var _steps := 0
var _coach_clock := 0.0 ## seconds this sitting, for the first-fight coach's gap between lessons
## A journey was kept in the slot when the game began: the title offers to continue it.
var _kept_journey := false ## a print of the quests, story and bosses behind us: when it changes there is something new to keep
var _cold: SliceFoe ## the deathless knight, while the cold open stands; null the rest of the journey
var _cold_t := 0.0
## The night director's foes standing now, by slot key (data/night_spawns.json), and when each slot's
## foe last died: a killed slot rests before it wakes again, as the web director has it.
var _night_foes: Dictionary = {}
var _night_died: Dictionary = {}
var _night_t := 0.0 ## seconds until the director is asked again: once a second, as the web game asks
var _cold_from := Vector3.ZERO
var _fade := Fade.new() ## eyes shut and open again, as the web game's fadeThen; the cold open comes and goes behind it
## The world's hour (PaintedDusk holds it): 6.6 for a new game, cut to 23.5 and 7.5 by the cold open,
## kept in the save as the web realm keeps it, and the host's while visiting.
var hour: float:
	get: return _dusk_light().hour if _dusk_light() else 6.6
	set(to): _cold_light(to)
## The world's day (PaintedDusk holds it): 1 for a new game, as the web realm's world begins,
## counted at midnight and at an evening slept through, kept in the save, the host's while
## visiting. 0 is a journey from before the count was kept, and is never shown.
var day: int:
	get: return _dusk_light().day if _dusk_light() else 0
	set(to):
		if _dusk_light():
			_dusk_light().day = maxi(to, 0)


func _ready() -> void:
	Settings.apply_sound()
	world = Hearthfen.new()
	add_child(world)
	deep = DeepSite.new()
	deep.position = Vector3(0, 200, 0) # high up, as in the Delve: nobody falls out of it into the village
	add_child(deep)
	Kit.lamp(deep, Vector3(2.0, -7.4, 1.0), 2.6, 12.0) # where the shaft comes down
	player = (load("res://scenes/player.tscn") as PackedScene).instantiate()
	add_child(player)
	player.site = world.site
	player.deep = deep
	player.home = world.spawn + Vector3(0, 0.1, 0)
	player.global_position = player.home
	player.set_first_person(false)
	hud = Hud.new()
	hud.player = player
	hud.world_hour = func() -> float: return hour
	hud.world_day = func() -> int: return day if Net.shared() else 0 # Day N is the shared world's, as in the web HUD
	add_child(hud)
	add_child(_fade)
	var kept := SaveGame.read(slot) if saving else {}
	_kept_journey = not kept.is_empty()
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
	player.died.connect(_on_died)
	player.hurt.connect(func(_n: int, how: String) -> void:
		if how == "hit":
			_coach("hurt"))
	player.struck.connect(func(_f: SliceFoe, _n: int, _t: float) -> void: _coach("hit"))
	player.dodged.connect(func() -> void: _coach("dodged"))
	Pad.action.connect(_on_action)
	Pad.lost.connect(_on_pad_lost)
	hud.resumed.connect(show_screen.bind(""))
	hud.restarted.connect(_begin_again)
	hud.continued.connect(func() -> void:
		show_screen("")
		_tell_of_the_save())
	hud.chose_hero.connect(_choose_hero)
	hud.to_title.connect(_leave_to_title)
	hud.crafted.connect(_craft)
	hud.story = story
	hud.home = home
	hud.chart = chart
	hud.radar = radar
	player.progress.changed.connect(_objective)
	player.progress.changed.connect(_note_step)
	player.bag.changed.connect(_objective)
	home.changed.connect(func() -> void:
		if _has_bed():
			player.progress.mark("shelter")
		_objective())
	if _has_bed():
		player.progress.mark("shelter")
	hud.saved.connect(func() -> void:
		show_screen("")
		hud.say("Saved." if save() == OK else "That save belongs to a newer version of the game, or could not be written. Nothing was changed."))
	_objective()
	# only for somebody who plays: tests and pictures look at the world from its first moment
	if saving and DisplayServer.get_name() != "headless":
		var curtain := Curtain.before("Hearthfen", player.camera, func() -> bool: return world.wilds.is_settled and player.figure.ready_to_show())
		curtain.lifted.connect(_show_title)
		add_child(curtain)
	else:
		_tell_of_the_save()


func _tell_of_the_save() -> void:
	if SaveGame.told:
		hud.say(SaveGame.told, 10.0)


## The cold open (web Game.ts startCold): a brand-new solo hero meets a deathless knight on the Kingsroad,
## falls, runs or outlasts 45 seconds, and wakes in Hearthfen marked. Real display only, like the title:
## tests and pictures look at the village from its first moment. Never on Continue, never for a guest.
func _maybe_cold_open() -> bool:
	if not saving or DisplayServer.get_name() == "headless" or coop.visiting or Net.shared():
		return false
	var p := player.progress
	if p.level() > 1 or not p.kills.is_empty() or p.marks.has("talked") or p.marks.has("cold_open"):
		return false
	_fade.then(start_cold_open) # as the web game enters a world: black, then the Kingsroad
	return true


func start_cold_open() -> void:
	var anchors: Dictionary = GameData.table("hearthfen_anchors").anchors
	var gate := Vector3(anchors.gate[0], 0.0, anchors.gate[2])
	var at := gate + Vector3(12.0, 0.0, 0.0) # web: the hero gate.x-12, the knight gate.x-4, mirrored
	at.y = world.wilds.shape.height(at.x, at.z) + 0.1
	player.velocity = Vector3.ZERO
	player.global_position = at
	player.yaw.rotation.y = PI / 2.0 # facing the knight, down the road
	player.body.rotation.y = PI / 2.0
	var knight_at := gate + Vector3(4.0, 0.0, 0.0)
	knight_at.y = world.wilds.shape.height(knight_at.x, knight_at.z) + 0.1
	_cold = _spawn("undead_knight", knight_at)
	_cold.state = SliceFoe.CHASE
	_cold_t = 0.0
	_cold_from = at
	# night on the road, as the web game's startCold cuts its clock to 23.5 behind the black:
	# the day keys' own dark sky and faint sun, not the deep's gloom. The clock runs from there.
	_cold_light(23.5)
	hud.finished("THE KINGSROAD, AT NIGHT", "Something dead is standing on the bridge.", "", 9.0)
	_objective()


## However it ends, you wake by the bed in Hearthfen and nothing is counted against you. The waking
## is behind the fade, as the web game's endCold has it; headless, it is at once, so tests and
## pictures are never held behind black. B finishes the fade, or skips the scene into it.
func end_cold_open() -> void:
	if not _cold:
		return
	var knight := _cold
	_cold = null
	player.hp = maxf(player.hp, 1.0) # web endCold: standing, barely, while the eyes shut
	player.safe = 5.0
	if DisplayServer.get_name() == "headless":
		_wake_from_cold(knight)
	else:
		_fade.then(_wake_from_cold.bind(knight))


func _wake_from_cold(knight: SliceFoe) -> void:
	coop.forget(knight)
	knight.remove_from_group("foes")
	knight.queue_free()
	# morning, as the web game's endCold cuts the clock to 7.5 behind the black: the sun is up
	# when the eyes open, and the clock runs on from half past seven.
	_cold_light(7.5)
	var bed: Array = GameData.table("hearthfen_anchors").anchors.bed
	player.velocity = Vector3.ZERO
	player.global_position = Vector3(bed[0], bed[1] + 0.1, bed[2] + 0.6)
	player.yaw.rotation.y = 0.4
	player.body.rotation.y = 0.4
	player.hp = player.progress.max_hp()
	player.stamina = player.progress.max_stamina()
	player.safe = 5.0 # cold_open_wake_iframes
	player.figure.renew()
	player.progress.mark("cold_open")
	hud.finished("THE MARCH MARKS YOU", "You should have died on that bridge. You woke in Hearthfen instead.", "", 9.0)
	_objective()
	if saving:
		save()


## The light that keeps the world's hour.
func _dusk_light() -> PaintedDusk:
	return world.get_node_or_null("PaintedDusk") as PaintedDusk if world else null


## The clock is cut to an hour of the web game's day (23.5 on the road, 7.5 on waking).
func _cold_light(h: float) -> void:
	if _dusk_light():
		_dusk_light().set_hour(h)


## The clock runs as the web game's does: alone, only in play (an open screen stops the world, so
## this is not called then); with friends in the world it keeps running behind menus, but never
## behind the title or the choosing of a hero. In the deep it runs too: the gloom is the camera's.
func _run_clock(dt: float) -> void:
	if hud and hud.screen in ["title", "heroes"]:
		return
	if _dusk_light():
		_dusk_light().advance(dt)

## The title stands over Hearthfen: continue the kept journey, or choose a hero and begin another.
func _show_title() -> void:
	if _dusk_light():
		_dusk_light().look_at_hour(PaintedDusk.TITLE_HOUR) # the title stands in its own morning, as the web game's does
	var who := PersonLook.of(player.chosen_look)
	hud.journey_kept = _kept_journey
	hud.journey = "%s, the %s — level %d" % [str(who).capitalize(), PersonLook.NAMES[who], player.progress.level()]
	show_screen("title")
	_tell_of_the_save()


## A hero chosen at the title. Where a journey is kept, choosing is the explicit word: it is saved and set aside first.
func _choose_hero(who: StringName) -> void:
	var look := PersonLook.CAST[who].duplicate()
	look["who"] = str(who)
	if _kept_journey:
		_begin_again(look)
	else:
		player.be(look)
		_kept_journey = true
		show_screen("")
		if saving:
			save()
		if not _maybe_cold_open():
			hud.say("%s walks into Hearthfen." % str(who).capitalize())


## Pause's way out: the journey is saved, then the title stands again. Nothing is set aside.
func _leave_to_title() -> void:
	if saving and save() != OK:
		hud.say("That journey could not be saved, so it stays open.")
		return
	Net.leave()
	_kept_journey = true
	_show_title()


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


## Down the shaft the deep is kept drawn round the hero, who is never let fall through rock that is not there yet,
## and each layer says its name as it is come into, as in the Delve.
func _physics_process(_dt: float) -> void:
	if not player or player.global_position.y <= 100.0:
		return
	deep.follow(player.global_position)
	player.set_physics_process(deep.ready_at(player.global_position))
	var layer := deep.layer_at(player.global_position)
	if layer != _deep_layer and player.is_physics_processing():
		_deep_layer = layer
		hud.say(DeepRock.LAYERS[layer].name + ".")


## The mine mouth, where the design puts it (data/mining_rules.json), standing on the land there.
func mine_mouth() -> Vector3:
	var at := GameData.from_web(111.0, 60.0)
	at.y = world.wilds.shape.height(at.x, at.z)
	return at


func _enter_mine() -> void:
	_mine_return = player.global_position
	player.velocity = Vector3.ZERO
	player.global_position = deep.landing()
	_deep_layer = -1
	_deep_light(true)
	hud.say("Down the shaft. The way back up is where you land.", 6.0)


func _leave_mine() -> void:
	player.velocity = Vector3.ZERO
	player.global_position = _mine_return if _mine_return != Vector3.ZERO else mine_mouth() + Vector3.UP
	player.set_physics_process(true)
	_deep_layer = -1
	_deep_light(false)
	hud.say("Back under the sky.", 4.0)


## Your bedroll in Hearthfen, where the cold open wakes you (data/hearthfen_anchors.json).
func bedroll_at() -> Vector3:
	var bed: Array = GameData.table("hearthfen_anchors").anchors.bed
	return Vector3(bed[0], bed[1], bed[2])


## Your first chest beside the bedroll (data/hearthfen_anchors.json, the web game's own place).
func chest_at() -> Vector3:
	var at: Array = GameData.table("hearthfen_anchors").anchors.chest
	return Vector3(at[0], at[1], at[2])


## Open it once, as the web game has it: two bandages, two fibre, one wood, and it stays shut
## until the bandages fit under the healing cap — then it is spent for this hero, in their own
## progress, so a guest opens their own chest and never takes the host's. What will not fit of
## the rest is left behind, and said so, as the web loot says it.
func _open_first_chest() -> void:
	if player.progress.marks.has("chest"):
		return
	if player.bag.room_for("cons_bandage") < 2:
		hud.say("You can carry only %d healing items." % GameData.heal_cap, 5.0)
		Sound.play(&"deny")
		return
	player.progress.mark("chest")
	var left := 0
	for got: Array in [["cons_bandage", 2], ["mat_fibre", 2], ["mat_wood", 1]]:
		var took := player.bag.add(got[0], int(got[1]))
		left += int(got[1]) - took
		if took > 0:
			Fx.number("+%d %s" % [took, GameData.item(got[0]).name], chest_at() + Vector3(0, 1.3, 0), "xp")
	if left > 0:
		hud.say("You can carry only %d healing items. %d left behind." % [GameData.heal_cap, left], 5.0)
	Sound.play(&"reward")
	if saving:
		save()


## Rest at the bedroll, as the web game has it: eyes shut behind the fade (a second tap while they
## shut does nothing), and headless at once, so tests and pictures are never held behind black.
func _rest_at_bedroll() -> void:
	if _fade.busy():
		return
	if DisplayServer.get_name() == "headless":
		_wake_rested()
	else:
		_fade.then(_wake_rested)


## Mended, whatever the hour. The clock is cut only when nobody else is about — past six in the
## evening or before six in the morning to 6.6, else two hours on — because with friends it
## belongs to everyone: a guest keeps the host's hour, and a host with friends about does not
## move it under them. An evening slept through is a new day, as vm_rest counts it; the small
## hours slept to morning are the same day already. Alone, the new hour and day are kept in the
## save with the mending.
func _wake_rested() -> void:
	player.hp = player.progress.max_hp()
	player.stamina = player.progress.max_stamina()
	player.mana = player.progress.max_mana()
	player.figure.renew()
	hud.say("You rest. Mended.", 5.0)
	if Net.shared():
		hud.say("Others are about. The world's clock keeps its own time.", 6.0)
	else:
		if hour > 18.0 and day > 0:
			day += 1
		hour = 6.6 if hour > 18.0 or hour < 6.0 else hour + 2.0
	if saving:
		save()


## The deep has no sky: the camera's own light goes to the Delve's gloom and the sun is put out, until the hero returns.
func _deep_light(on: bool) -> void:
	if _dusk_light():
		_dusk_light().sun_out = on
	if on:
		if _deep_dark == null:
			_deep_dark = Environment.new()
			_deep_dark.background_mode = Environment.BG_COLOR
			_deep_dark.background_color = Color("120e1a")
			_deep_dark.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
			_deep_dark.ambient_light_color = PaintedDusk.SHADE
			_deep_dark.ambient_light_energy = 0.6
			_deep_dark.tonemap_mode = Environment.TONE_MAPPER_FILMIC
			_deep_dark.tonemap_exposure = 1.05 * Settings.part("brightness")
			_deep_dark.fog_enabled = true
			_deep_dark.fog_light_color = Color("1c1526")
			_deep_dark.fog_density = 0.035
			_deep_dark.glow_enabled = true
			_deep_dark.glow_intensity = 0.5
		player.camera.environment = _deep_dark
		for l: DirectionalLight3D in get_tree().root.find_children("*", "DirectionalLight3D", true, false):
			if l.visible:
				_sun = l
				_sun.visible = false
				break
	else:
		player.camera.environment = null
		if is_instance_valid(_sun):
			_sun.visible = true
		_sun = null


func _process(dt: float) -> void:
	_run_clock(dt)
	_tend_night(dt)
	_coach_clock += dt
	if _cold:
		_cold_t += dt
		if _cold_t > 45.0 or player.global_position.distance_to(_cold_from) > 30.0:
			end_cold_open()
	if not player.progress.coach.has("tell") and player.progress.level() <= 3:
		for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
			if f.alive() and f.state == SliceFoe.TELL and f.global_position.distance_to(player.global_position) < 12.0:
				_coach("tell")
				break
	_since_save += dt
	if saving and _since_save > (SAVE_REST if _save_soon else AUTOSAVE) and _may_save():
		save()
	var here := player.global_position
	if not _lines.is_empty() and here.distance_to(_spoken_at) > TALK_REACH + 2.0:
		break_off() # walked off in the middle: nothing was agreed
	elif not _lines.is_empty() and hud.quiet():
		_say_line() # something else was said over it
	_since_mark += dt
	if _since_mark > 0.5:
		_since_mark = 0.0
		player.progress.walked(ZONE, -here.x, -here.z)
	_point()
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
	var d := {"player": player.to_data(), "dig": world.site.field.to_data(), "home": home.to_data(), "deep": deep.field.to_data(), "hour": hour, "day": day}
	if player.hp <= 0.0: # kept as if they had woken in the village already
		d.player.hp = player.progress.max_hp()
		d.player.pos = [player.home.x, player.home.y, player.home.z]
	return coop.own(d)


func restore(d: Dictionary) -> void:
	# the world's hour and day, as the web realm keeps them; an older save has no hour and begins
	# at 6.6, and no day is ever guessed for it — the count stands at 0, unshown, until a new journey
	var kept_hour: Variant = d.get("hour")
	hour = float(kept_hour) if (kept_hour is float or kept_hour is int) and is_finite(float(kept_hour)) else 6.6
	var kept_day: Variant = d.get("day")
	day = int(kept_day) if (kept_day is float or kept_day is int) and is_finite(float(kept_day)) and float(kept_day) >= 1.0 else 0
	player.from_data(SaveGame.part(d, "player", {}))
	var deep_field := DeepField.new()
	if deep_field.from_data(SaveGame.part(d, "deep", {})): # an older save has no deep: the rock stays whole
		deep.use(deep_field)
	home.from_data(SaveGame.part(d, "home", {}))
	if not world.site.load_data(SaveGame.part(d, "dig", {})):
		# the ground is whole again, so nobody may be left standing inside it
		player.global_position = player.home
		hud.say("The hill has filled in since you were last here.")


func show_screen(which: String) -> void:
	if which == "" and _dusk_light():
		_dusk_light().set_hour(hour) # back in the world: its own hour's light, not the title's
	elif which in ["title", "heroes"] and _dusk_light():
		_dusk_light().look_at_hour(PaintedDusk.TITLE_HOUR)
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
	if a == "dodge" and _fade.busy():
		_fade.finish() # B opens the eyes at once: the fade never holds anybody
		return
	if hud.screen != "":
		if hud.screen in ["title", "heroes"]:
			if a == "dodge":
				hud.back() # heroes back to the title; at the title itself B goes nowhere and nothing is lost
		elif hud.page_takes(a) or a == "dodge" and hud.back(): # a page's own button, or one screen back where there is one
			pass
		elif a in ["pause", "dodge"] or a == hud.screen and hud.may_close(): # Menu, B, or the button that opened it
			show_screen("")
		elif a in ["hotNext", "hotPrevious"]:
			hud.turn(1 if a == "hotNext" else -1)
	elif _cold and a == "dodge": # B on the Kingsroad: skip the scene and wake, as running off would end it
		end_cold_open()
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
	elif a == "earth" and player.hp > 0.0 and player.controls:
		show_screen("earth") # earthworks: backfill with soil in hand, or lay stone (Hud "earth")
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
				out.append(there.merged({"at": here + player.forward() * 0.5}))
	if here.y > 100.0:
		if here.distance_to(deep.landing()) < 3.5:
			out.append({"at": deep.landing(), "label": "Climb back up", "act": _leave_mine})
	elif here.distance_to(mine_mouth()) < 3.5:
		out.append({"at": mine_mouth(), "label": "Enter the mine", "act": _enter_mine})
	if here.y <= 100.0 and here.distance_to(bedroll_at()) < 2.0: # the web game's bedroll reach
		out.append({"at": bedroll_at(), "tall": 0.4, "wide": 1.0, "label": "Rest (your bedroll)", "act": _rest_at_bedroll})
	if here.y <= 100.0 and not player.progress.marks.has("chest") and here.distance_to(chest_at()) < 1.8: # the web game's chest reach, once
		out.append({"at": chest_at(), "tall": 0.6, "wide": 0.9, "label": "Open your chest", "act": _open_first_chest})
	for n in world.nodes:
		if n.left > 0 and here.distance_to(n.global_position) < GATHER_REACH:
			out.append({"at": n.global_position, "tall": 0.65, "wide": 0.48, "label": n.words(), "act": _gather.bind(n)})
	return out


## Standing up to the noticeboard and looking at it, by the live game's rule (world/noticeboard-sight.ts): 3.4 m from the eye,
## or 2.6 m more than the camera trails behind.
func _at_the_board() -> bool:
	var eye := player.camera.global_transform
	var to := (world.board - eye.origin) * Vector3(1, 0, 1)
	var ahead := to.dot((-eye.basis.z * Vector3(1, 0, 1)).normalized())
	return ahead > 0.4 and ahead < maxf(3.4, player.arm.spring_length + 2.6) and to.length_squared() - ahead * ahead < 4.0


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
	if not player.reach_down():
		return
	n.take()
	player.bag.add(n.item, 1, must)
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
	if player.bag.equipped("main").is_empty():
		for i in player.bag.stacks.size():
			if player.bag.stacks[i].def == r.out and player.bag.equip(i):
				break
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
	_night_foes.clear() # the director wakes its own again from the hour and the hero's place
	_night_died.clear()
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		coop.forget(f)
		f.remove_from_group("foes")
		f.queue_free()
	for at in world.foe_spots:
		_spawn("goblin", at)
	_call_boss()


## The night director (ticket 42): after dusk the roads of Hearthfen's land are not empty — a warg in the
## glade, spiders in the deep wood, bats, the dead at the old shrine, some nights a wraith; the bear
## stands at any hour. Asked once a second, as the web game asks its director; only the land that stands
## here is tended (the other lands' slots wait for their lands, as the web game waits for a built zone).
## Whoever's world it is runs it: a guest sees them as the host's foes, judged and told like the goblins —
## Godot has no realm seed to wait for, so the web game's shared-realm hold does not apply here.
func _tend_night(dt: float) -> void:
	if coop.visiting or _cold or hud.screen in ["title", "heroes"] or player.global_position.y > 100.0:
		return # a guest's host tends it; the title, the Kingsroad and the deep are not the night roads
	_night_t -= dt
	if _night_t > 0.0:
		return
	_night_t = 1.0
	var now := Time.get_ticks_msec() / 1000.0
	for key: String in _night_foes.keys():
		if not is_instance_valid(_night_foes[key]):
			_night_foes.erase(key)
	var active := {}
	var lost_at := float(GameData.table("night").director.LOST_AT)
	for key: String in _night_foes:
		var f: SliceFoe = _night_foes[key]
		if f.alive():
			active[key] = f.state != SliceFoe.IDLE \
				and f.global_position.distance_to(player.global_position) < lost_at
	var here := player.global_position
	var night := NightDirector.night_of(day, hour)
	var plan := NightDirector.plan(GameData.rows("night_spawns"), hour, ZONE,
		Vector2(-here.x, -here.z), now, active, _night_died,
		func(group: String) -> float: return NightDirector.roll(night, group))
	for key: String in plan.rest:
		_rest_night(key)
	for slot: Dictionary in plan.wake:
		if not _night_foes.has(slot.key):
			var at := GameData.from_web(slot.x, slot.z)
			at.y = maxf(0.0, world.wilds.shape.height(at.x, at.z))
			world.wilds.make_solid(at) # the ground is there when it stands, however far from the hero
			_night_foes[slot.key] = _spawn(slot.kind, at)


## A night foe taken back: dawn, or the hero gone far. Nobody is paid for it, and friends are told it
## is gone, as with any foe taken away.
func _rest_night(key: String) -> void:
	var f: SliceFoe = _night_foes.get(key)
	_night_foes.erase(key)
	if is_instance_valid(f):
		_send_away(f)


## A first-fight lesson, said once on the HUD line (Progress.note_coach decides whether).
func _coach(event: String) -> void:
	if not hud.quiet():
		return # a lesson never talks over what the game is already saying; it waits for its next moment
	var line := player.progress.note_coach(event, _coach_clock)
	if line:
		hud.say(line, 6.0)


func _on_fell(f: SliceFoe) -> void:
	for key: String in _night_foes:
		if _night_foes[key] == f: # a night slot remembers when its foe died, and rests before it wakes again
			_night_died[key] = Time.get_ticks_msec() / 1000.0
			_night_foes.erase(key)
			break
	if f.boss_id == "" and f.kind == "called":
		return
	_coach("kill")
	if f.boss_id == "":
		player.progress.gain(int(GameData.foes[f.kind].xp))
		story.fell(f)
		if int(GameData.foes[f.kind].xp) > 0: # a boss's toys pay nothing
			Fx.number("+%d XP" % int(GameData.foes[f.kind].xp), f.global_position + Vector3(0, 1.8, 0), "xp")
		if f.kind in NightDirector.KINDS:
			_night_loot(f)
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


## What a night foe leaves (web Game.ts onMobHit/loot): each row of its loot table is rolled once, what fits
## goes in the pack and is named over the body, crowns go to the purse as cave crowns do, and what will not
## fit is left behind and said so. Each hero rolls their own, as each already gains the foe's XP whole here;
## the web realm's split among those who fought it is not built in this co-op yet. Nothing is stored: the
## pack and purse are already kept in the save, and an old journey simply has none of it yet.
func _night_loot(f: SliceFoe) -> void:
	var left := 0
	var row := 0
	for drop: Array in GameData.foe(f.kind).get("loot", []):
		if randf() >= float(drop[2]):
			continue
		var id: String = drop[0]
		var n := int(drop[1])
		var got := n
		if id == "coin_crown":
			player.progress.crowns += n
		else:
			got = player.bag.add(id, n)
			left += n - got
		if got > 0:
			Fx.number("+%d %s" % [got, GameData.item(id).name],
				f.global_position + Vector3(0, 1.8 + 0.32 * row, 0), "heal")
			row += 1
	if left > 0:
		hud.say("Your pack is full. %d left behind." % left, 5.0)


func _on_died() -> void:
	if _cold: # struck down on the Kingsroad: nothing is counted against you
		end_cold_open()
		return
	break_off()
	if not coop.fell(): # a friend may still pull us up
		hud.say("You fell. %s" % (
				"Felled by %s." % player.felled_by if player.felled_by else "The forest keeps what it takes. Not you. Not yet."), 2.5)
		wake()


## Up again in the village, after a while on the ground.
func wake(after := 2.5) -> void:
	if after > 0.0:
		await get_tree().create_timer(after).timeout
	if player.hp <= 0.0: # or something else has woken them since
		hud.say("You wake in Hearthfen. Nothing lost.", 5.0)
		player.revive()
		_save_soon = true


func _begin_again(look := {}) -> void:
	show_screen("")
	Net.leave() # it is our own world that begins again, not a friend's, and not under a friend's feet
	if saving and (not SaveGame.is_shut(slot) and save() != OK or SaveGame.set_aside(slot) != OK):
		hud.say("The last journey could not be set aside, so nothing was changed.")
		return
	Net.new_code()
	coop._fallen.clear()
	player.bag.from_data([])
	player.progress.from_data({})
	home.from_data({})
	player.give_starter(TO_BE_MADE)
	if not look.is_empty():
		player.be(look)
	player.revive()
	world.site.load_data({})
	deep.use(DeepField.new(randi())) # a new journey, whole rock
	_deep_light(false)
	hour = 6.6 # a new game begins at 6.6, as the web game's does; the cold open cuts it from there
	day = 1 # and on its first day, as a new web world does
	for n in world.nodes:
		n.renew()
	_lines.clear()
	hud.hush(true)
	boss = null
	story.begin()
	_call_foes()
	second_bell.begin()
	_objective()
	_kept_journey = true
	if saving:
		save()
	if not _maybe_cold_open():
		hud.say("A new journey. The last one is set aside in the saves folder.")


func _objective() -> void:
	hud.step(_next())


func _has_bed() -> bool:
	return home.plot.pieces.any(func(piece: Dictionary) -> bool: return piece.kind == "bed")


## The shelter guide leads to your own homestead, so it only stands in your own world: a guest is led by the road.
func _shelter_card() -> Dictionary:
	return {} if coop.visiting else FirstLoop.shelter_card(player.progress, player.bag, home)


## The card to show: the quest the player follows, else the first loop, else the shelter guide, else the road.
func _next() -> Dictionary:
	if _cold: # the opening scene: nothing about Hearthfen's errands belongs on screen
		return {"title": "The Kingsroad, at night", "where": "Something dead is standing on the bridge"}
	var next := _road()
	for card: Dictionary in [_shelter_card(), FirstLoop.card(player.progress, player.bag), story.picked_card(), story.card()]:
		if not card.is_empty():
			next = card
	# as in the live game, a line under the task while The Second Bell's light stands within a walk
	if second_bell and second_bell.words and not next.is_empty():
		var lit: String = GameData.story.light[second_bell.words]
		next.where = "%s\n%s" % [next.where, lit] if next.get("where", "") else lit
	return next


## After the first loop: what the road holds next.
func _road() -> Dictionary:
	var p := player.progress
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
	if not story.picked_card().is_empty():
		hud.mark(story.picked_place())
		return
	if not _shelter_card().is_empty() and FirstLoop.card(player.progress, player.bag).is_empty():
		hud.mark(story.places.ground(Vector2(GameData.table("home").x, GameData.table("home").z)))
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
	var p := player.progress
	p.walked(ZONE, -player.global_position.x, -player.global_position.z)
	var marks: Array[Dictionary] = []
	var put := func(k: String, label: String, at: Vector3) -> void: marks.append({"k": k, "label": label, "x": -at.x, "z": -at.z})
	put.call("me", "", player.global_position)
	marks[0].yaw = _on_chart(player.forward())
	_point()
	if hud.goal() != null:
		put.call("goal", str(_next().get("title", "")), hud.goal())
	var seen := Survey.read(p.survey.get(ZONE, ""))
	var folk: Array = [["tanic", world.tanic], ["edda", world.wife]]
	for v: Villager in story.people.values():
		folk.append([v.id, v.global_position])
	for f: Array in folk:
		if Survey.seen(seen, GameData.table("zones")[ZONE].bounds, -f[1].x, -f[1].z):
			put.call("npc", "The miner's wife" if f[0] == "edda" else str(GameData.npc(f[0]).name), f[1])
	for f: Friend in coop.friends.values():
		if f.live():
			put.call("ally", f.who, f.global_position)
	return {"zone": ZONE, "survey": p.survey.get(ZONE, ""), "marks": marks}


## The minimap's blips and the place under it (web Game.ts radar + regionAt): what stands within 46 m of the
## hero, in metres right and ahead turned with the camera — shrines, folk, foes, the boss, friends, and the
## goal clamped to the rim however far it lies. Only what this game truly carries: no portals or glints here yet.
## In the deep the place is the layer's own name, and only what stands at the hero's own depth is drawn.
func radar() -> Dictionary:
	var here := player.global_position
	var eye := -player.camera.global_basis.z
	var yaw := atan2(-eye.x, -eye.z) # the camera's bearing in the web game's coordinates, mirrored as chart's are
	var pts: Array = []
	var add := func(at: Vector3, kind: String, clamp_rim := false) -> void:
		if absf(at.y - here.y) > 50.0:
			return # another depth of the world: the deep under the village, or the village over the deep
		var dx := -(at.x - here.x)
		var dz := -(at.z - here.z)
		var d := Vector2(dx, dz).length()
		if d > Minimap.RANGE:
			if not clamp_rim:
				return
			d = Minimap.RANGE
		var rel := atan2(dx, dz) - yaw
		pts.append([snappedf(sin(rel) * d, 0.1), snappedf(cos(rel) * d, 0.1), kind])
	if here.y <= 100.0:
		for sh: Dictionary in GameData.rows("shrines"):
			if sh.zone == ZONE:
				add.call(GameData.from_web(float(sh.x), float(sh.z)), "s")
	var folk: Array = [world.tanic, world.wife]
	for v: Villager in story.people.values():
		folk.append(v.global_position)
	for at: Vector3 in folk:
		add.call(at, "n")
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f.alive() and f != boss:
			var def: Dictionary = GameData.table("foes").get(f.kind, {})
			add.call(f.global_position, "a" if def.get("flees", false) else "e" if f.kind in ELITES else "m")
	if is_instance_valid(boss) and boss.alive():
		add.call(boss.global_position, "b")
	for f: Friend in coop.friends.values():
		if f.live():
			add.call(f.global_position, "f")
	_point()
	if hud.goal() != null:
		add.call(hud.goal(), "o", true)
	return {"place": place_name(), "yaw": yaw, "pts": pts}


## The web game's elite kinds, drawn larger and orange on the radar (Game.ts ELITES).
const ELITES: Array[String] = ["kennelmaster", "horse", "standard_bearer", "grave_confessor", "witch"]


## Where the hero stands, in the web game's words: the region's title from the exported layout, or the deep
## layer's name down the shaft. Nothing is named that the web game does not name.
func place_name() -> String:
	var here := player.global_position
	if here.y > 100.0:
		return DeepRock.LAYERS[deep.layer_at(here)].name
	return region_title(-here.x, -here.z)


## The web game's regionAt and REGION_TITLE (world/layout.ts), on the exported layout's own numbers.
static func region_title(x: float, z: float) -> String:
	var layout: Dictionary = GameData.table("layout").layout
	var reg := "forest"
	if x > float(layout.DUN_X) - 100.0:
		reg = "nursery" if z > float(layout.DUN.galleryZ1) else "dungeon"
	elif x > float(layout.GATE.x) + 2.0:
		reg = "kingdom"
	elif x > float(layout.RIVER_X) - 10.0:
		reg = "gate" if x > float(layout.GATE.x) - 14.0 else "bridge"
	elif Vector2(x - float(layout.VILLAGE.x), z - float(layout.VILLAGE.z)).length() < float(layout.VILLAGE.r) + 4.0:
		reg = "hearthfen"
	elif z > 150.0:
		reg = "castle"
	elif x > 40.0 and z < 30.0:
		reg = "bridge"
	return str(layout.REGION_TITLE[reg][0])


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
