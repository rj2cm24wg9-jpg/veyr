class_name HeroSound
extends Node
## What the slice's hero sounds like: steps on what is underfoot, the swing, the dodge, the shield, a wound, the pick in
## the rock, eating, a foe that is held in sight. It reads Player and changes nothing. (hero/hero.gd makes its own.)
## What only the words on the screen say (no breath, nothing to heal with) is silent, as in the web game.

const HAND := Vector3(0, 1.1, 0)
## A shield takes the blow and the arm still feels it (web: Game.ts hurtPlayer).
const GUARD: Dictionary[String, Array] = {"parry": [&"parry"], "block": [&"block", &"hurt"], "hit": [&"hurt"]}
## What the rock is, for Sound.mine; the deep's other ores ring like iron.
const ROCK := {
	DigField.STONE: "rock", DigField.COPPER: "copper", DigField.COAL: "rock", DigField.BEDROCK: "rock", DeepRock.RUBBLE: "rock",
}

var hero: Player
var world: Hearthfen

var _feet: VillageSound.Feet
var _swing := 0.0
var _dodge := 0.0
var _hp := 0.0
var _lock := 0 ## the foe that is held, by its instance id
var _worn: Array[String] = []
## What the pack held at the end of the last frame, item -> how many.
var _had: Dictionary[String, int] = {}
var _packed := false
var _refused := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_PAUSABLE
	_feet = VillageSound.Feet.new("hero", world)
	_hp = hero.hp
	_worn = _wearing()
	_had = _pack()
	hero.mined.connect(_on_mined)
	hero.hurt.connect(func(_n: int, how: String) -> void:
		for cue: StringName in GUARD[how]:
			Sound.play(cue, hero.global_position + HAND))
	hero.died.connect(func() -> void:
		Sound.play(&"death", hero.global_position + HAND))
	hero.said.connect(func(_text: String) -> void:
		_refused = true)
	hero.bag.changed.connect(_on_bag)


func _process(_dt: float) -> void:
	var at := hero.global_position
	if hero._swing > _swing: # up again at once: the arm began something new
		var pick := hero.holding_pick()
		if not hero._landed:
			Sound.play(&"swing_heavy" if pick else &"swing_light", at + HAND + hero.forward() * 0.5, 0.6 if pick else 1.0)
		elif hero is Delver: # a stone is set; in the village the hand only reaches down, for what is heard already
			Sound.play(&"thud", at + HAND + hero.forward())
	_swing = hero._swing
	if hero._dodge > _dodge:
		Sound.play(&"dodge", at)
	_dodge = hero._dodge
	if _dodge <= 0.0 and hero.hp > 0.0:
		_feet.go(at, hero.is_on_floor())
	if _packed:
		_packed = false
		var now := _pack()
		if hero.hp > _hp and _meals(now) < _meals(_had):
			Sound.play(&"pickup", at)
		_had = now
	_hp = hero.hp
	_hold()
	_refused = false


## A foe is held in sight, another is, or none by choice. One that falls or gets away is let go in silence.
func _hold() -> void:
	var now: int = hero.lock_on.get_instance_id() if is_instance_valid(hero.lock_on) else 0
	if now == _lock:
		return
	var was := instance_from_id(_lock) as SliceFoe if _lock else null
	if now or was and was.alive() and was.global_position.distance_to(hero.global_position) < 20.0 and hero.hp > 0.0:
		Hearing.click()
	_lock = now


func _on_bag() -> void:
	_packed = true
	if hero.bag.stacks.is_empty() and _had.size() > 1: # not eaten up: another journey begins
		_had = {}
	var now := _wearing()
	if now != _worn:
		_worn = now
		if Sound.since(&"craft") > 0.2: # what was just made goes into the hand with the hammer's last blow
			Hearing.click()


func _wearing() -> Array[String]:
	var out: Array[String] = []
	for s in hero.bag.stacks:
		if s.equipped:
			out.append(s.def)
	out.sort()
	return out


func _pack() -> Dictionary[String, int]:
	var out: Dictionary[String, int] = {}
	for s in hero.bag.stacks:
		out[s.def] = out.get(s.def, 0) + int(s.count)
	return out


func _meals(pack: Dictionary[String, int]) -> int:
	var n := 0
	for id in pack:
		if float(GameData.item(id).get("heal", 0.0)) > 0.0:
			n += pack[id]
	return n


func _on_mined(r: Dictionary, where: Vector3) -> void:
	var now := _pack()
	var full: bool = r.drops.keys().any(func(id: String) -> bool: return now.get(id, 0) - _had.get(id, 0) < int(r.drops[id]))
	if full:
		Sound.play(&"deny")
	if _refused and not full: # what was aimed at is too hard for this pick, though softer rock beside it may give way
		Sound.play(&"block", where, 0.5, 1.35)
	else:
		rock(r, where, hero.site)
	# stone falls out at every swing and is not worth a fuss
	if r.drops.keys().any(func(id: String) -> bool: return id != "mat_stone" and now.get(id, 0) > _had.get(id, 0)):
		Sound.play(&"pickup")


## A pick in the rock, ours or a friend's, rings of what it struck.
static func rock(r: Dictionary, where: Vector3, site: DigSite) -> void:
	var what := -1
	for m: int in r.broke:
		what = maxi(what, m)
	if what < 0 and site: # struck, and still standing
		what = site.field.material_near(site.to_local(where))
	if what == DigField.SOIL:
		Sound.step("dirt", where, true, 1.5)
		Sound.play(&"thud", where, 0.35, 1.3)
		return
	var kind: String = ROCK.get(what, "iron") if what >= 0 else "rock"
	Sound.mine(kind, where)
	if r.drops.keys().any(func(id: String) -> bool: return id != "mat_stone"):
		Sound.spent(kind, where)
