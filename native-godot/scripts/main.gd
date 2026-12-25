class_name Main
extends Node3D
## Puts the world, the hero and the systems together, and saves. What each system does is its own business: it is a node
## with a script in SYSTEMS, added here if the script is there, that listens to Events and uses Play.

const SYSTEMS: Array[String] = [
	"res://scripts/gfx/gfx.gd", "res://scripts/gfx/effects.gd", "res://scripts/gfx/frame_report.gd",
	"res://scripts/world/daylight.gd", "res://scripts/world/weather.gd", "res://scripts/world/gathering.gd", "res://scripts/world/survival.gd", "res://scripts/world/travel.gd",
	"res://scripts/foes/spawner.gd", "res://scripts/bosses/boss_keeper.gd", "res://scripts/npc/people.gd", "res://scripts/npc/quests.gd",
	"res://scripts/build/builder.gd", "res://scripts/dig/digging.gd",
	"res://scripts/hero/ember.gd", "res://scripts/hero/techniques.gd", "res://scripts/hero/steed.gd",
	"res://scripts/net/party.gd",
	"res://scripts/world/hearthfen_story.gd",
	"res://scripts/ui/hud.gd", "res://scripts/ui/menus.gd", "res://scripts/ui/wheel.gd",
]
const AUTOSAVE := 60.0

## Tests turn this off, and save only where they say.
static var saving := true
static var slot := 1
## Who a new journey is about, as the character screen left it: {"name": ..., "look": {body, skin, hair, hairColor, coat, beard}}
static var newcomer: Dictionary = {}

var world: Hearthfen
var hero: Hero
## script name without .gd -> the node
var systems: Dictionary = {}
var _since_save := 0.0


func _ready() -> void:
	world = Hearthfen.new()
	add_child(world)
	hero = (load("res://scenes/hero.tscn") as PackedScene).instantiate()
	var kept := SaveGame.read(slot) if saving else {}
	Play.open_realm(kept.get("realm", {}))
	Play.world = world
	Play.hero = hero
	hero.site = world.site
	hero.home = world.spawn + Vector3(0, 0.1, 0)
	add_child(hero)
	hero.global_position = hero.home
	for path in SYSTEMS:
		if ResourceLoader.exists(path):
			var s: Node = (load(path) as GDScript).new()
			s.name = path.get_file().get_basename().to_pascal_case()
			systems[path.get_file().get_basename()] = s
			add_child(s)
	if kept.is_empty():
		if not newcomer.is_empty() and Play.realm.has_method("new_member"):
			Play.realm.new_member(Play.member, newcomer)
			Play.refresh("all")
		hero.give_starter()
	else:
		restore(kept)
	hero.died.connect(_on_died)
	Pad.action.connect(_on_action)
	Play.playing = true
	Events.zone_entered.emit(Play.zone)


func _exit_tree() -> void:
	Play.playing = false
	Play.offers.clear()
	Play.foes.clear()
	Play.hero = null
	Play.world = null
	Spare.recall()


func _process(dt: float) -> void:
	_since_save += dt
	if saving and _since_save > AUTOSAVE and hero.hp > 0.0:
		save()


func _notification(what: int) -> void:
	if what in [NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_APPLICATION_PAUSED] and saving and hero and hero.hp > 0.0:
		save()


func save() -> Error:
	_since_save = 0.0
	return SaveGame.write(slot, snapshot())


## Each system keeps its own part of the save, under its own name, if it has to_data() and from_data().
func snapshot() -> Dictionary:
	Play.ask("save_health", {"hp": hero.hp})
	var d := {"realm": Play.realm.to_data(), "hero": hero.to_data(), "dig": world.site.field.to_data(), "zone": Play.zone, "hour": Play.hour, "day": Play.day}
	for id: String in systems:
		if systems[id].has_method("to_data"):
			d[id] = systems[id].to_data()
	return d


func restore(d: Dictionary) -> void:
	Play.hour = float(d.get("hour", Play.hour))
	Play.day = int(d.get("day", 1))
	hero.from_data(d.get("hero", {}))
	if not world.site.load_data(d.get("dig", {})):
		# the ground is whole again, so nobody may be left standing inside it
		hero.global_position = hero.home
		Play.say("The hill has filled in since you were last here.")
	for id: String in systems:
		if systems[id].has_method("from_data") and d.has(id):
			systems[id].from_data(d[id])


## Begins again in this slot. The journey so far is set aside, never deleted.
func begin_again() -> bool:
	if saving and (save() != OK or SaveGame.set_aside(slot) != OK):
		return false
	get_tree().paused = false
	get_tree().reload_current_scene.call_deferred()
	return true


func _on_action(a: String, down: bool) -> void:
	if not down or not Play.playing:
		return
	match a:
		"interact": Play.interact()
		"bag", "craft", "gear", "journal", "map", "pause": Events.screen_wanted.emit(a, {})


func _on_died() -> void:
	Events.hero_fell.emit()
	await get_tree().create_timer(2.5).timeout
	if is_instance_valid(hero):
		hero.revive()
		Events.hero_rose.emit()
