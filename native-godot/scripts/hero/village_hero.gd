class_name VillageHero
extends Hero
## The hero of the web game in today's village: `Hero` under the names the game, the HUD, the story and the consoles of
## friends know from `Player`. Health is `Game.hp`; the bag and what was lived are what Main puts in `bag` and `progress`.
## Cookie is still a `SliceFoe`: he is a `Target` here through his `OldFoe`, until slice 7 of GB-GODOT-01.

signal mined(result: Dictionary, where: Vector3)
## Everything the player is told, the realm's refusals too.
signal said(text: String)
signal died
## A blow has been met: what it took, and "parry", "dodge", "block" or "hit".
signal hurt_shown(amount: int, how: String)
## Another place of the hotbar is stood on.
signal chose

const DIG_SECONDS := 0.7 ## one stroke at the rock, and where in it the pick lands
const DIG_LANDS := 0.45
const REACH_DOWN := 0.62 ## and the hand closes at the same part of it
const DUSK := 19.0 ## the hour the village is lit for
const HORSE := "res://scripts/hero/steed.gd" ## its body, not here yet (GB-GODOT-46); Main says so to whoever whistles

var bag: Inventory = Inventory.new(): set = _set_bag
var progress: Progress = Progress.new()
var site: DigSite
## Off while the rock belongs to a friend's console that has not let us in yet.
var may_dig := true
var building := false ## the buttons place pieces: no blow, guard or dodge. Walking and looking go on
var felled_by := "" ## the name of whatever struck the last blow, if it has one
var _whose := ""
## Which way we look when we wake at home.
var home_yaw := 0.0
var hp: float:
	get:
		return Game.hp
	set(v):
		Game.hp = v
var figure: Figure:
	get:
		return body as Figure

## They kneel at something or reach for it. What is held is put by meanwhile: people do that with empty hands (people/person.gd).
var hands: bool:
	get:
		return action == "gather" and _looks != &"mine"

## The item the hotbar stands on, "" for none.
var _on_bar := "":
	set(v):
		if v != _on_bar:
			_on_bar = v
			chose.emit()
var _stands: AnimatableBody3D
var _put_by := false ## what is held is out of the hands just now


func _ready() -> void:
	super()
	bag.changed.connect(_on_bag)
	Game.said.connect(said.emit)
	fell.connect(func(_killer: String) -> void: died.emit())
	tools.append(_dig_ahead)
	_stand_in_the_way()


## What a ray or a piece being placed has to look past.
func get_rid() -> RID:
	return _stands.get_rid()


## Foes walk round the hero, who is moved by `Land` and not by the physics of bodies.
func _stand_in_the_way() -> void:
	_stands = AnimatableBody3D.new()
	_stands.sync_to_physics = false
	_stands.collision_layer = 4
	_stands.collision_mask = 0
	var shape := CollisionShape3D.new()
	var c := CapsuleShape3D.new()
	c.radius = 0.35
	c.height = 1.7
	shape.shape = c
	shape.position.y = 0.85
	_stands.add_child(shape)
	add_child(_stands)


func _set_bag(to: Inventory) -> void:
	if bag and bag.changed.is_connected(_on_bag):
		bag.changed.disconnect(_on_bag)
	bag = to
	if is_node_ready():
		bag.changed.connect(_on_bag)
		_on_bag()


func _on_bag() -> void:
	_on_changed(&"bag")


## A bag the realm keeps has a uid on every stack; a plain one is all there is.
func _of_the_realm() -> bool:
	return not bag.stacks.is_empty() and bag.stacks[0].has("uid")


func carried() -> Array:
	return Game.bag if _of_the_realm() else bag.stacks


# ------------------------------------------------------------------ where it looks

## Along the view, level.
func forward() -> Vector3:
	return Vector3(sin(cam_yaw), 0, cos(cam_yaw))


func aim() -> Vector3:
	return -camera.global_basis.z


## `tilt` above 0 looks up, as `Player` has it.
func look(turn: float, tilt: float) -> void:
	turn_view(turn, -tilt)


func face(dir: Vector3) -> void:
	yaw = atan2(dir.x, dir.z)
	cam_yaw = yaw
	_snap = true


func is_on_floor() -> bool:
	return grounded


# ------------------------------------------------------------------ buttons

func _on_action(a: String, down: bool) -> void:
	if building and down and a != "perspective":
		return
	super(a, down)
	if not down or not controls or dead or downed:
		return
	match a:
		"hotNext": step_hotbar(1)
		"hotPrevious": step_hotbar(-1)


func lock_or_jump() -> void:
	toggle_lock()


func toggle_lock() -> void:
	if lock_on == null and lock_candidates().is_empty():
		Game.say("Nothing to hold in view")
	else:
		super.lock_or_jump()


## The place on the hotbar that is stood on, or -1.
func hot() -> int:
	for i in mini(Inventory.HOTBAR, bag.stacks.size()):
		if bag.stacks[i].def == _on_bar:
			return i
	return -1


## The next place with a weapon or tool, which is taken in hand, or with food or a bandage, which is only stood on. Armour is no
## thing of the hotbar's (web: systems/hotbar.ts hotbarUsable): it is put on in the backpack.
func step_hotbar(way: int) -> void:
	var n := mini(Inventory.HOTBAR, bag.stacks.size())
	var at_ := hot()
	var from := at_ if at_ >= 0 else -1 if way > 0 else n
	for k in range(1, n + 1):
		var i := posmod(from + way * k, n)
		if i != at_ and GameData.item(bag.stacks[i].def).get("kind", "") in ["weapon", "consumable"]:
			select(i)
			return


## Stands on a place of the hotbar. Food or a bandage already stood on is used.
func select(i: int) -> void:
	if i < 0 or i >= mini(Inventory.HOTBAR, bag.stacks.size()):
		return
	var s := bag.stacks[i]
	var d := GameData.item(s.def)
	if hot() == i and d.get("kind", "") == "consumable":
		_spend_on_us(s)
		return
	_on_bar = s.def
	if d.get("slot", "none") != "none":
		_take_up(i)


## The food or bandage stood on, or {}.
func at_hand() -> Dictionary:
	var i := hot()
	return bag.stacks[i] if i >= 0 and GameData.item(bag.stacks[i].def).get("kind", "") == "consumable" else {}


## X with nothing in front: what is at hand is used. False if there is nothing.
func use_selected() -> bool:
	var s := at_hand()
	if s.is_empty():
		return false
	_spend_on_us(s)
	return true


## Y: from sword to pick and back, as this village has it. (The web's pad takes the next weapon of the hotbar, of either kind.)
func swap() -> void:
	if action != "" and action != "charge" or riding:
		return
	var i := bag.next_main(not holding_pick())
	if i >= 0:
		_on_bar = bag.stacks[i].def
		_take_up(i)


func _take_up(i: int) -> void:
	if bag.equip(i):
		Sound.play(&"ui")


func quick_heal() -> void:
	heal()


func heal() -> bool:
	var s := mender()
	if s.is_empty():
		Game.say("Nothing to heal with. Craft bandages from fibre.")
		return false
	return _spend_on_us(s)


## A thing of the bag that is eaten or bound on, whichever it is. False for what is neither.
func consume(i: int) -> bool:
	var s := bag.stacks[i]
	if GameData.item(s.def).get("kind", "") == "consumable":
		_spend_on_us(s)
		return true
	if s.has("uid") and GameData.table("hunger").hunger.FOODS.has(s.def):
		eat_raw(s.uid, s.def)
		return true
	return false


func _spend_on_us(s: Dictionary) -> bool:
	var why := refusal(s.def)
	if why != "":
		Game.say(why)
		return false
	if s.has("uid"):
		use(s.uid)
		return true
	var n := int(GameData.item(s.def).heal)
	if not bag.take(s.def, 1):
		return false
	hp = minf(max_hp, hp + n)
	Fx.number("+%d" % n, global_position + Vector3(0, 2.2, 0), "heal")
	Sound.play(&"pickup", global_position)
	return true


# ------------------------------------------------------------------ the pick and the hands

func holding_pick() -> bool:
	return outfit.family() == "pick"


func _dig_ahead() -> bool:
	return holding_pick() and not rock_ahead().is_empty() and work_at("gather", DIG_SECONDS, strike, DIG_LANDS, &"mine")


## Nobody rides a horse that cannot be seen.
func whistle() -> void:
	if riding or ResourceLoader.exists(HORSE):
		super()


## The moment a swing lands: whoever is in its arc, and if nobody is and a pick is held, the rock it points at.
func strike() -> void:
	if holding_pick() and not _meets():
		var hit := rock_ahead()
		if not hit.is_empty():
			mine_at(hit.position, hit.normal)
			return
	var was := action
	if not was in SWINGS:
		action = "light1"
	_land_swing()
	action = was if not was in SWINGS else action


func _meets() -> bool:
	var move := Moves.of(outfit.family(), action if action in SWINGS else "light1")
	var reach := float(outfit.weapon["range"]) + float(move["reach"])
	return Target.all.any(func(t: Target) -> bool: return t.open() and _in_swing(t, reach, float(move["arc"])))


func rock_ahead() -> Dictionary:
	var from := camera.global_position
	# from the eye, not the shoulder camera: rock behind the hero is never in reach
	var eye_ := eye()
	var far := from.distance_to(eye_) + GameData.reach
	var hit := get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(from, from + aim() * far, 3))
	if hit.is_empty() or not (hit.collider as CollisionObject3D).get_collision_layer_value(2):
		return {}
	return hit if eye_.distance_to(hit.position) <= GameData.reach else {}


## One bite out of the rock. What it broke goes into the bag by the realm's rule, or not at all: the result says how much
## `got` there, how much the bag was too `full` for, and whether the pick `skated`. (`mine` is taken: it is `Fighter`'s word
## for our own hero.)
func mine_at(where: Vector3, normal: Vector3) -> Dictionary:
	if site == null or not may_dig:
		if site:
			Game.say("The rock waits for your friend.")
		return {"removed": 0, "drops": {}}
	var tier := int(outfit.weapon.get("tier", 0))
	var mat := site.field.material_near(site.to_local(where - normal * 0.15))
	# a little into the rock, so the bite is out of the wall and not out of the air in front
	var r := site.dig_at(where - normal * 0.3, Player.DIG_RADIUS, tier)
	r.merge({"got": {}, "full": 0, "skated": DigField.bite(mat, tier) <= 0.0})
	# softer rock at the edge of the bite may still give, so it is what was aimed at that decides
	if r.skated:
		Game.say("The rock here goes no deeper." if mat == DigField.BEDROCK else "Your pick skates off the %s. It wants a better one." % DigField.ORE[mat])
	if not r.drops.is_empty():
		_tell()
		Game.beat() # the realm measures from where it last heard us
		var answer := Game.at_once("land_ore" if site is DigLand and (site as DigLand).in_land(where) else "hill_ore", {"broke": r.drops})
		if answer.has("error"):
			Game.say(str(answer.error))
		else:
			r.got = answer.got
			r.full = int(answer.full)
			if r.full > 0:
				Game.say("Your pack is full.")
	mined.emit(r, where)
	return r


## The hands reach down for something, and `then` close on it. False while they are busy.
func reach_down(then := Callable()) -> bool:
	return not blocking and work_at("gather", REACH_DOWN * (1.0 - growth.mark("forage")), then if then.is_valid() else func() -> void: pass)


## On one knee by somebody for so long from now, turned to them: no blow, no shield and no step meanwhile. 0 gets up again.
func kneel(seconds: float, toward := Vector3.ZERO) -> void:
	if hands:
		action = ""
		work = Callable()
	if seconds > 0.0 and work_at("gather", seconds, func() -> void: pass, 1.0) and Vector2(toward.x, toward.z).length() > 0.05:
		yaw = atan2(toward.x, toward.z)


## Seconds left of a swing, or of what the hands are at, for a friend's console.
func swing_left() -> float:
	if hands:
		return maxf(0.0, dur - at)
	return clampf(dur - at, 0.0, Player.SWING_TIME) if action in SWINGS or action == "gather" else 0.0


func _pose() -> void:
	_put_by_or_take_up()
	super()


func _put_by_or_take_up() -> void:
	if _put_by != hands:
		_put_by = hands
		_dress()


func _take_in_hand(main: StringName, off: StringName) -> void:
	super(&"" if _put_by else main, &"" if _put_by else off)


## Nothing can touch the hero just now.
func dodging() -> bool:
	return action == "dodge" and _safe > 0.0


# ------------------------------------------------------------------ foes

## A world with friends in it does not stop for our menus.
func fair_game() -> bool:
	return exposed and not dead and not downed and (controls or Net.shared())


## A blow coming in, from Cookie or from the console that moves the foes. Returns "dodge", "parry", "block" or "hit".
## `whose` is its name, if it has one.
func take_hit(damage: int, from: Vector3, whose := "") -> String:
	_whose = whose
	hurt(damage, from, {"parryable": true, "source": _who_strikes(from)})
	_whose = ""
	return met_with


func hurt(damage: float, from: Vector3, how: Dictionary = {}) -> bool:
	var had := hp
	var did := super(damage, from, how)
	hurt_shown.emit(ceili(maxf(0.0, had - hp)), met_with)
	return did


## A blow comes from where its foe stands.
func _who_strikes(from: Vector3) -> Target:
	var best: Target = null
	var least := 1.0
	for t in Target.all:
		if (t is OldFoe or t is Foe) and t.open() and t.global_position.distance_to(from) < least:
			least = t.global_position.distance_to(from)
			best = t
	return best


func _time(dt: float) -> void:
	super(dt)
	for t in Target.all:
		if t is OldFoe and (t as OldFoe).is_after(self):
			combat = maxf(combat, 1.0)


func boss_here() -> Target:
	for t in Target.all:
		if t is OldFoe and t.key and t.open() and not t.unaware():
			return t
	return null


## A tunnel has no sky either, in the hill or under the land.
func gloom() -> float:
	if site and site.is_inside_tree() and not (site is DigLand and (site as DigLand).in_land(global_position) and not (site as DigLand).is_below(global_position)):
		var over := site.to_local(global_position + Vector3(0, 2.2, 0))
		for i in 12:
			if site.field.solid(over + Vector3(0, i * DigField.CELL, 0)):
				return 1.0
	return super()


## One long dusk until the village's days come (GB-GODOT-01, slice 6): the lantern keeps to what is seen.
func night() -> float:
	return night_at(DUSK)


func underfoot() -> StringName:
	return Land.data.underfoot(global_position) if Land.data is HomeLand else super()


# ------------------------------------------------------------------ falling, rising, being kept

func _fall(killer: String) -> void:
	felled_by = _whose if _whose else str(GameData.foes.get(killer, {}).get("name", ""))
	action = ""
	_put_by_or_take_up() # whoever falls has what they carry beside them, and the body lies down after that
	super(killer)


## A friend pulled us up where we lie. The realm is our own console's and has not seen them, so it is told how well we are.
func stand_up(part := 1.0, safe := 1.0) -> void:
	if dead and part < 1.0:
		Game.beat() # it may not have heard yet that we fell
		Game.at_once("pulled_up", {"part": part})
	super(part, safe)


## Wakes at home, whole. The realm counts the fall, and forgets where we lay.
func revive() -> void:
	if dead or hp <= 0.0: # a journey kept while they lay there opens with nobody fallen yet
		Game.at_once("died")
	stand_up()
	set_down(home, home_yaw)


## The game itself puts us somewhere, and the realm has to know that nobody walked there.
func set_down(where: Vector3, facing: float) -> void:
	place_at(where, facing)
	var at_ := Zones.web(global_position)
	Game.at_once("set_down", {"zone": Game.zone, "x": Zones.world_x(Game.zone, at_.x), "z": at_.y})


## Where the hero is and what they carry. The journey itself is kept by `Game`.
func to_data() -> Dictionary:
	return {
		"pos": [global_position.x, global_position.y, global_position.z], "yaw": yaw, "hp": hp,
		"first": first_person, "bag": bag.to_data(), "progress": progress.to_data(),
	}
