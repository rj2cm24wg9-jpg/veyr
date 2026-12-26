class_name Hero
extends Fighter
## Our own hero, ported from the web game's playerUpdate, attack, resolveSwing, hurtPlayer and updateCamera (Game.ts):
## the same speeds, costs, windows and reach. Feet and walls come from `Land`, numbers from `Growth` and `Outfit`, the bag
## and the sheet from `Game`. Third and first person, the stick or the mouse.

signal fell(killer: String)
signal woke
## A blow, a tool or a shot has reached the middle of its swing: gathering and mining listen.
signal swung(slot: String)

const RADIUS := 0.42
const STEP_UP := 0.65
const GRAVITY := 22.0
const JUMP := 6.6
const MOUSE := 0.0024
const LOCK_RANGE := 16.0
const CRIT := 1.75
const BARE := {"cut": 0.6, "stam": 1.3}
const SWINGS: Array[String] = ["light1", "light2", "light3", "heavy"]

var growth := Growth.new()
var outfit := Outfit.new()
var body: Node3D
var camera := Camera3D.new()
var first_person := false

var stamina := 100.0
var max_stamina := 100.0
var mana := 0.0
var max_mana := 0.0
var max_hp := 100.0
var hunger := 80.0
var velocity := Vector2.ZERO
var rise := 0.0
var grounded := true
var sprinting := false
var riding := false
## Seconds of fight left: no rest, no free running.
var combat := 0.0
## Off while a menu or a scene has the controller.
var controls := true

var action := ""
## Counts what was begun, so that a friend's machine can tell one swing from the next.
var acts := 0
var at := 0.0
var dur := 0.0
var lock_on: Target
var cam_yaw := 0.0
var cam_pitch := 0.3
## Held by a scene (a boss's entrance): the hero's camera leaves the view alone.
var camera_free := false
## Runs when the present action reaches its middle: a gather, a cast. Forgotten when the action is broken off.
var work := Callable()
## What a press of the attack button may do instead of a swing: Callable() -> bool, the newest first. Mining, building.
var tools: Array[Callable] = []

var _done := false
var _lands := 0.0
var _combo := 0
var _combo_t := 0.0
var _queued := false
var _holding := false
var _hold := 0.0
var _safe := 0.0
var _block_t := 0.0
var _tired := 0.0
var _rest := 0.0
var _knock := Vector2.ZERO
var _dodge := Vector2.ZERO
var _ember_wait := 0.0
var _riposte_until := 0.0
var _oath := 0.0
var _clock := 0.0
var _rush := 0.0
var _kindle := 0.0
var _slip := 0.0
var _stood := -1000.0
var _dodged := -10.0
var _chain := 0
var _dist := 5.8
var _look_t := 0.0
var _cam_at := Vector3.ZERO
var _snap := true
var _stride := 0.0
var _foot := 0
var _bob := 0.0
var _call := 0.0
var _steed: Node3D
var _bolts: Array[Dictionary] = []
var _ring: MeshInstance3D
var _hands: Node3D
var _state_shown := ""
var _held_shown := ""


func _ready() -> void:
	Fighter.mine = self
	id = Game.hero
	add_child(camera)
	camera.top_level = true
	camera.current = true
	camera.far = Settings.preset().far
	Game.changed.connect(_on_changed)
	Settings.changed.connect(func(what: String) -> void:
		if what == "preset":
			camera.far = Settings.preset().far)
	Pad.action.connect(_on_action)
	_make_body()
	_on_changed(&"sheet")
	stamina = max_stamina
	mana = max_mana


func _make_body() -> void:
	if ResourceLoader.exists("res://scripts/core/figure.gd"):
		var maker: GDScript = load("res://scripts/core/figure.gd")
		body = maker.make(&"hero", Game.sheet.get("look", {}))
	if body == null:
		body = MeshInstance3D.new()
		var shape := CapsuleMesh.new()
		shape.radius = 0.32
		shape.height = 1.78
		(body as MeshInstance3D).mesh = shape
		body.position.y = 0.89
	add_child(body)


## Put down somewhere: a new land, a shrine, a bed.
func place_at(where: Vector3, facing := NAN) -> void:
	global_position = Vector3(where.x, Land.floor_at(where.x, where.z, where.y if where.y else INF), where.z)
	velocity = Vector2.ZERO
	_knock = Vector2.ZERO
	rise = 0.0
	grounded = true
	if not is_nan(facing):
		yaw = facing
		cam_yaw = facing
	_snap = true
	lock_on = null
	_tell()


func flat() -> Vector2:
	return Vector2(global_position.x, global_position.z)


func eye() -> Vector3:
	return global_position + Vector3(0, 1.62, 0)


## Where the hero looks: along the view in first person, along the body otherwise.
func aim() -> Vector3:
	return -camera.global_basis.z if first_person else Vector3(sin(yaw), 0, cos(yaw))


func holding(family: String) -> bool:
	return outfit.family() == family


func busy() -> bool:
	return action != ""


func _on_changed(part: StringName) -> void:
	if part == &"bag" or part == &"sheet":
		outfit = Outfit.of(Game.bag)
		set_meta(&"hound_bell", outfit.wears("trk_hound_bell"))
		_dress()
	if part == &"sheet":
		shown_name = Game.sheet.get("name", "")
		growth = Growth.of(Game.sheet, Game.codex)
		var was := max_hp
		max_hp = float(Game.sheet.get("max_hp", 100)) + (0.0 if Game.shared() else growth.health)
		if max_hp > was and not dead and was > 0.0:
			Game.hp = minf(max_hp, Game.hp + max_hp - was)
		Game.hp = minf(Game.hp, max_hp)
		max_stamina = growth.stamina
		stamina = minf(stamina, max_stamina)
		var breath: float = Game.sheet.get("mana_max", 0)
		max_mana = breath + growth.mana if breath > 0.0 else 0.0


func _dress() -> void:
	if not body.has_method("wear"):
		return
	var looks: Dictionary = GameData.table("gear_looks")
	for slot: StringName in [&"head", &"chest", &"hands", &"legs", &"feet"]:
		var item := Game.worn(slot)
		body.wear(slot, StringName(_style(item.get("def", ""), looks)))
	var main: String = outfit.weapon.get("id", "")
	body.hold(&"hand_r", &"" if main == "wpn_fists" else StringName(main))
	body.hold(&"shield", StringName(outfit.off.get("id", "")))


static func _style(id_: String, looks: Dictionary) -> String:
	if id_ == "" or id_ == "arm_cloth":
		return ""
	if looks.has(id_) and looks[id_] is String:
		return looks[id_]
	for style: String in ["leather", "hound", "bk", "grave", "steel", "iron"]:
		if style in id_:
			return style
	return "iron" if int(GameData.item(id_).get("tier", 0)) >= 2 else "leather"


# ------------------------------------------------------------------ buttons

func _unhandled_input(e: InputEvent) -> void:
	if not controls:
		return
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		look(-e.relative.x * MOUSE, e.relative.y * MOUSE)
	elif e is InputEventMouseButton:
		if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
			if e.pressed:
				Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		elif e.button_index == MOUSE_BUTTON_LEFT:
			Pad.send("attack", e.pressed)
		elif e.button_index == MOUSE_BUTTON_RIGHT:
			Pad.send("block", e.pressed)


func _on_action(a: String, down: bool) -> void:
	if a == "attack" and not down:
		_let_go()
		return
	if a == "block" and not down:
		blocking = false
		return
	if not down or not controls or dead or downed:
		return
	match a:
		"attack": _press()
		"block":
			if riding:
				dismount()
			else:
				blocking = true
				_block_t = 0.0
		"dodge": dodge()
		"interact":
			if riding:
				dismount()
			Near.use()
		"lock": lock_or_jump()
		"ember": cast_ember()
		"heal": quick_heal()
		"swap": swap()
		"steed": whistle()
		"perspective": set_first_person(not first_person)


func _press() -> void:
	if riding:
		dismount()
		return
	for i in range(tools.size() - 1, -1, -1):
		if tools[i].call():
			return
	if action == "" or action.begins_with("light"):
		_holding = true
		_hold = 0.0
		if action.begins_with("light"):
			attack(false)


func _let_go() -> void:
	if not _holding:
		return
	_holding = false
	if action == "charge":
		action = ""
		attack(true)
	elif action == "":
		attack(false)


func set_first_person(on: bool) -> void:
	first_person = on
	body.visible = not on
	if on:
		cam_pitch = clampf(cam_pitch, -1.2, 1.2)
	_snap = true


## Turns the view. `tilt` above 0 looks down.
func look(turn: float, tilt: float) -> void:
	turn *= Settings.part("look_speed") * (-1.0 if Settings.value("invert_x") else 1.0)
	tilt *= Settings.part("look_speed") * (-1.0 if Settings.value("invert_y") else 1.0)
	cam_yaw = wrapf(cam_yaw + turn, -PI, PI)
	cam_pitch = clampf(cam_pitch + tilt, -1.45 if first_person else -0.5, 1.45 if first_person else 1.15)
	if turn or tilt:
		_look_t = 0.0


# ------------------------------------------------------------------ acting

func start(what: String, seconds: float, lands := 2.0) -> void:
	acts += 1
	action = what
	at = 0.0
	dur = seconds
	_lands = lands
	_done = false
	work = Callable()


## Work with the hands: `then` runs part way through, unless something breaks it off.
func work_at(what: String, seconds: float, then: Callable, lands := 0.45) -> bool:
	if action != "" or dead or downed or riding:
		return false
	start(what, seconds, lands)
	work = then
	return true


func out_of_breath() -> void:
	Game.say("Out of breath")


func attack(heavy: bool) -> void:
	var w := outfit.weapon
	if action != "" and action != "charge":
		if action.begins_with("light") and at > dur * 0.45:
			_queued = true
		return
	var step := 0 if heavy else _combo % 3 + 1 if _combo_t > 0.0 else 1
	var slot := "heavy" if heavy else "light%d" % step
	var move := Moves.of(outfit.family(), slot)
	var cost := roundf(((float(w["stamHeavy"]) * 1.3 if heavy else float(w["stamLight"]) * 1.4) * float(move["stamina"]) + 2.0) * (1.0 + outfit.modifier("stam")))
	if stamina < cost * 0.5:
		out_of_breath()
		return
	stamina = maxf(0.0, stamina - cost)
	_tired = 0.7
	_soft_lock(4.8)
	_combo = step
	start(slot, move["dur"], Moves.LANDS[slot])
	Sound.swing(heavy, global_position)


func dodge() -> void:
	if riding:
		dismount()
		return
	if action == "dodge" or action == "hurt" and at < 0.15:
		return
	if action != "" and action != "charge" and action != "gather" and not (_done and at > dur * 0.5):
		return
	if stamina < 12.0:
		out_of_breath()
		return
	# a dagger steps instead of rolling: shorter, cheaper, fewer safe moments
	var quick := outfit.family() == "dagger"
	stamina = maxf(0.0, stamina - _roll_cost() * (0.6 if quick else 1.0))
	_tired = 0.6
	_holding = false
	var stick := _stick()
	var way := velocity
	if stick.length() < 0.2 or way.length() < 0.3:
		way = Vector2(sin(yaw), cos(yaw)) * (1.0 if stick.length() > 0.2 else -1.0)
	_dodge = way.normalized()
	if stick.length() > 0.2:
		yaw = atan2(_dodge.x, _dodge.y)
	start("dodge", 0.34 if quick else 0.46, 9.0)
	_safe = 0.24 if quick else 0.32
	Sound.play(&"dodge", global_position)
	Fx.burst(6, global_position + Vector3(0, 0.1, 0), 1.5, Color("9a8a70", 0.4), 0.6, 0.35, 0.5, 0.0)


func _roll_cost() -> float:
	return 20.0 * growth.roll_cost * (1.0 - growth.mark("roll"))


func lock_or_jump() -> void:
	if riding:
		return
	if lock_on:
		lock_on = null
		Sound.play(&"ui")
		return
	var seen := lock_candidates()
	if seen:
		lock_on = seen[0]
		Sound.play(&"ui")
	else:
		jump()


func jump() -> void:
	if grounded and action == "" and not blocking and stamina >= 6.0:
		stamina -= 6.0
		_tired = maxf(_tired, 0.3)
		rise = JUMP
		grounded = false
		Sound.play(&"dodge", global_position, 0.5)


func cast_ember() -> void:
	if not Game.flag("ember"):
		return
	if action != "":
		return
	var cast := _ember()
	if mana < float(cast["cost"]):
		Game.say("No breath for Ember")
		return
	if _ember_wait > 0.0:
		return
	mana -= float(cast["cost"])
	_ember_wait = cast["cd"]
	_soft_lock(14.0)
	start("cast", 0.5, Moves.LANDS["cast"])
	Sound.play(&"ember", global_position)


func _ember() -> Dictionary:
	var staff: Dictionary = GameData.table("combat")["staff"]
	return staff["BY_ID"].get(outfit.weapon.get("id", ""), staff["EMBER_BASE"])


func ember_damage() -> int:
	return roundi(14.0 * growth.ember * float(_ember()["power"]))


## The bandage first; without one, the weakest thing carried that heals.
func quick_heal() -> void:
	var best: Dictionary = {}
	for s: Dictionary in Game.bag:
		var d := GameData.item(s["def"])
		if d.get("kind", "") == "consumable" and int(d["heal"]) > 0:
			if s["def"] == "cons_bandage":
				best = s
				break
			if best.is_empty() or int(d["heal"]) < int(GameData.item(best["def"])["heal"]):
				best = s
	if best.is_empty():
		Game.say("Nothing to heal with. Craft bandages from fibre.")
	else:
		use(best["uid"])


## Uses a thing from the bag: food and bandages mend, gear is put on.
func use(uid: String) -> void:
	var before := Game.hp
	var def := ""
	for s: Dictionary in Game.bag:
		if s["uid"] == uid:
			def = s["def"]
	await Game.beat()
	var r := await Game.try_ask("use", {"uid": uid})
	if r.has("error"):
		return
	var heal := int(r.get("heal", 0))
	if heal > 0:
		Game.hp = minf(max_hp, before + heal)
		Fx.number("+%d" % heal, global_position + Vector3(0, 2.2, 0), "heal")
		Sound.play(&"pickup", global_position)
	var food: Dictionary = GameData.table("hunger")["hunger"]["FOODS"].get(def, {})
	if food:
		hunger = minf(100.0, hunger + float(food["nourish"]))


## Y: the other of the two weapons last held, or the next one in the bag.
func swap() -> void:
	if action != "" and action != "charge" or riding:
		return
	var now: String = outfit.weapon.get("id", "")
	var arms: Array = Game.bag.filter(func(s: Dictionary) -> bool: return GameData.item(s["def"]).get("slot", "") == "main" and not s.get("equipped", false))
	if arms.is_empty():
		Game.say("No second weapon")
		return
	var other: String = Game.codex.get("alt", "")
	var pick: Dictionary = arms[0]
	for s: Dictionary in arms:
		if s["def"] == other:
			pick = s
	Game.note("alt", now)
	_holding = false
	blocking = false
	if not (await Game.try_ask("equip", {"uid": pick["uid"]})).has("error"):
		Sound.play(&"ui")


# ------------------------------------------------------------------ the steed

func whistle() -> void:
	if riding or _call > 0.0:
		dismount()
		return
	if growth.level < 5:
		Game.say("No horse answers yet. At level 5 one will.")
	elif Zones.def(Land.zone).get("indoor", false):
		Game.say("No horse comes in here")
	elif combat > 0.0:
		Game.say("Not with foes about")
	else:
		_call = 0.7
		_holding = false
		Sound.bell(0.1, 784.0, global_position)
		Game.say("You whistle. Hooves on the road.")


func _mount() -> void:
	if combat > 0.0 or dead or action != "":
		return
	if _steed == null and body.has_method("wear"):
		_steed = body.get_script().make(&"steed")
		add_child(_steed)
	if _steed:
		_steed.visible = true
	riding = true
	blocking = false
	Fx.burst(10, global_position + Vector3(0, 0.1, 0), 2.0, Color("9a8a70", 0.4), 0.8, 0.4, 0.6, 0.0)


func dismount(thrown := false) -> void:
	_call = 0.0
	if not riding:
		return
	riding = false
	body.position.y = 0.0 if body.has_method("wear") else 0.89
	if _steed:
		_steed.visible = false
	if thrown:
		Game.say("You are thrown from the saddle!")


# ------------------------------------------------------------------ targets

func lock_candidates() -> Array[Target]:
	var out: Array[Target] = []
	var score: Dictionary = {}
	for t in Target.all:
		if not t.open() or t.calm:
			continue
		var to := Vector2(t.global_position.x, t.global_position.z) - flat()
		var d := to.length()
		if d > LOCK_RANGE or absf(t.global_position.y - global_position.y) > 5.0:
			continue
		var off := absf(angle_difference(cam_yaw, atan2(to.x, to.y)))
		if off > 1.3 and d > 4.0:
			continue
		out.append(t)
		score[t] = d + off * 6.0
	out.sort_custom(func(a: Target, b: Target) -> bool: return score[a] < score[b])
	return out


## The right stick flicked while a foe is held: the nearest foe on that side.
func switch_lock(right: bool) -> void:
	if lock_on == null:
		return
	var here := atan2(lock_on.global_position.x - global_position.x, lock_on.global_position.z - global_position.z)
	var best: Target = null
	var least := INF
	for t in lock_candidates():
		if t == lock_on:
			continue
		var turn := angle_difference(here, atan2(t.global_position.x - global_position.x, t.global_position.z - global_position.z))
		if (turn < -0.04 if right else turn > 0.04) and absf(turn) < least:
			least = absf(turn)
			best = t
	if best:
		lock_on = best
		Sound.play(&"ui")


func _soft_lock(reach: float) -> void:
	if lock_on:
		_face_now(lock_on.global_position)
		return
	if first_person:
		yaw = cam_yaw
		return
	var facing := atan2(velocity.x, velocity.y) if velocity.length() > 0.5 else yaw
	var best: Target = null
	var least := INF
	for t in Target.all:
		if not t.open() or t.calm:
			continue
		var to := Vector2(t.global_position.x, t.global_position.z) - flat()
		var off := absf(angle_difference(facing, atan2(to.x, to.y)))
		if to.length() > reach + t.radius or off > 1.9:
			continue
		if to.length() + off * 1.5 < least:
			least = to.length() + off * 1.5
			best = t
	if best:
		_face_now(best.global_position)


func _face_now(p: Vector3) -> void:
	yaw = atan2(p.x - global_position.x, p.z - global_position.z)


# ------------------------------------------------------------------ blows

func _land_swing() -> void:
	swung.emit(action)
	var w := outfit.weapon
	var family := outfit.family()
	var heavy := action == "heavy"
	var move := Moves.of(family, action)
	var bow := family == "bow"
	var reaping := action == "light3" and growth.has("reaping") and not bow
	var reach := float(w["range"]) + float(move["reach"]) + (0.4 if reaping else 0.0)
	var arc := float(move["arc"]) * (1.5 if reaping else 1.0)
	var rush := _rush > _clock
	var riposte := (2.0 if w["id"] == "wpn_finlay_longsword" else 1.0) + growth.riposte if _oath > 0.0 else 1.0
	var answering := not heavy and _clock < _riposte_until
	if answering:
		riposte = maxf(riposte, 2.0 if family == "sword" else 1.6)
	var base := float(w["damage"]) * (1.6 if heavy else 1.0) * growth.power * (1.15 if outfit.whole_set("bk") else 1.0) * riposte \
		* growth.damage * (1.0 + outfit.modifier("dmg")) * (1.0 + growth.mark("bow") if bow else 1.0) * float(move["mul"])
	var struck: Array[Target] = []
	for t in Target.all:
		if t.open() and _in_swing(t, reach, arc):
			struck.append(t)
	if bow:
		# an arrow stops in the first it meets, a full draw goes through to a second
		struck.sort_custom(func(a: Target, b: Target) -> bool: return _gap(a) < _gap(b))
		struck.resize(mini(struck.size(), 2 if heavy else 1))
		var far := global_position.distance_to(struck[-1].global_position) if struck else reach
		Foes.shot(global_position + Vector3(0, 1.35, 0) + Vector3(sin(yaw), 0, cos(yaw)) * 0.6, global_position + Vector3(0, 1.2, 0) + Vector3(sin(yaw), 0, cos(yaw)) * far, "arrow")
	var hits := 0
	var any_crit := false
	for t in struck:
		var dmg := maxi(1, roundi(base * randf_range(0.92, 1.08)))
		if w["id"] == "wpn_smacko" and hits == 0 and (_chain + 1) % 4 == 0:
			dmg *= 2
			Fx.number("Smack!", t.global_position + Vector3(0, 2.6, 0), "crit")
		var crit := rush or randf() < growth.crit
		if crit:
			dmg = roundi(dmg * CRIT)
			any_crit = true
		var word := t.opening(global_position)
		if word != "" and word != "Opening":
			dmg = roundi(dmg * (2.0 if family == "dagger" and word == "Backstab" else 1.25) * growth.opening)
		else:
			word = ""
		dmg = maxi(1, roundi(dmg * (1.0 + growth.versus(t.kind) + (growth.mark("heavy") if heavy else 0.0))))
		var dealt := _strike(t, dmg, heavy, false)
		if dealt <= 0:
			continue
		if bow:
			Game.deed("arrow")
		if hits == 0:
			_chain += 1
		hits += 1
		var head := t.global_position + Vector3(0, t.height + 0.55, 0)
		Fx.number("%d!" % dealt if crit else str(dealt), head, "crit" if crit or heavy or action == "light3" or word != "" else "dmg")
		if word != "" and not crit:
			Fx.number(word, head + Vector3(0, 0.35, 0), "info")
		if crit:
			Fx.burst(16, t.global_position + Vector3(0, 1.3, 0), 6.0, Color("fff2a0"), 0.4, 0.2, 2.0, 5.0)
	if not hits:
		return
	if rush:
		_rush = 0.0
	if _kindle > _clock:
		_kindle = 0.0
		fire_burst(struck[0].global_position, 2.2, maxi(1, roundi(ember_damage() * 0.6)), "Kindled")
	_oath = 0.0
	if answering:
		_riposte_until = 0.0
	Sound.hit(heavy, global_position)
	if any_crit:
		Sound.play(&"crit", global_position)
	Fx.hold(0.09 if heavy else 0.055)
	Fx.shake_by(maxf(0.22 if heavy else 0.1, 0.18 if any_crit else 0.0))
	Pad.rumble(0.25 if heavy else 0.12, 0.7 if heavy else 0.4, 0.12 if heavy else 0.07)
	combat = 3.0


func _gap(t: Target) -> float:
	return global_position.distance_to(t.global_position) - t.radius


func _in_swing(t: Target, reach: float, arc: float) -> bool:
	var to := Vector2(t.global_position.x, t.global_position.z) - flat()
	var d := to.length()
	if d > reach + t.radius or absf(t.global_position.y - global_position.y) > 2.2 + t.height * 0.5:
		return false
	return d <= t.radius + 0.4 or absf(angle_difference(yaw, atan2(to.x, to.y))) <= arc


## One blow of ours on a target, with all that weapons and the realm make of it.
func _strike(t: Target, dmg: int, heavy: bool, fire: bool) -> int:
	if t is Foe:
		Foes.engage(t)
	var b := Blow.of(dmg, global_position, id, heavy, fire)
	b.family = outfit.family()
	var dealt := t.take(b)
	if dealt <= 0:
		return dealt
	combat = 3.0
	if not t.alive:
		_on_kill()
		return dealt
	if fire:
		return dealt
	var w: String = outfit.weapon.get("id", "")
	if heavy and (w == "wpn_smacko" or b.family == "mace"):
		t.stagger(1.4 if b.family == "mace" else 1.1)
	var u: Dictionary = GameData.table("combat")["uniques"]
	if w == u["LULLABY"]["id"] and randf() < float(u["LULLABY"]["chance"]):
		_hold_foe(t, u["LULLABY"])
	elif w == u["ROOTBOUND"]["id"] and heavy and randf() < float(u["ROOTBOUND"]["chance"]):
		_hold_foe(t, u["ROOTBOUND"])
	return dealt


func _hold_foe(t: Target, how: Dictionary) -> void:
	t.stagger(how["hold"])
	Fx.number(how["word"], t.global_position + Vector3(0, 2.6, 0), "info")


func _on_kill() -> void:
	if growth.has("bloodrush"):
		_rush = _clock + 5.0
		Fx.number("Bloodrush", global_position + Vector3(0, 2.6, 0), "crit")
	var heal := growth.kill_heal + (12.0 if outfit.weapon.get("id", "") == "wpn_grave_blade" else 0.0)
	if heal > 0.0 and not dead and Game.hp < max_hp:
		Game.hp = minf(max_hp, Game.hp + heal)
		Fx.number("+%d" % int(heal), global_position + Vector3(0, 2.3, 0), "heal")


## Fire around a point: burns every foe in reach.
func fire_burst(where: Vector3, reach: float, dmg: int, word: String) -> void:
	Fx.ring(where, reach, Color("ff8a30"), 0.45)
	Fx.burst(18, where + Vector3(0, 0.8, 0), 5.0, Color("ff8a30"), 0.5, 0.25, 1.5, 3.0)
	Sound.play(&"burn", where)
	if word:
		Fx.number(word, where + Vector3(0, 2.7, 0), "crit")
	for t: Target in Target.all.duplicate():
		if t.open() and t.global_position.distance_to(where) < reach + t.radius:
			_burn(t, dmg)


func _burn(t: Target, dmg: int) -> void:
	var d := _strike(t, dmg, false, true)
	if d > 0:
		Fx.number("%d fire" % d, t.global_position + Vector3(0, t.height + 0.4, 0), "crit")
		Game.deed("burn")


func _loose_ember() -> void:
	var f := Vector3(sin(yaw), 0, cos(yaw))
	if first_person:
		f = -camera.global_basis.z
	elif lock_on:
		f = (lock_on.global_position + Vector3(0, lock_on.height * 0.6, 0) - global_position - Vector3(0, 1.3, 0)).normalized()
	_bolts.append({"at": global_position + Vector3(0, 1.3, 0) + f * 0.8, "way": f * 19.0, "life": 0.9, "dmg": ember_damage()})
	if growth.has("kindled"):
		_kindle = _clock + 6.0
		Fx.number("Kindled", global_position + Vector3(0, 2.6, 0), "crit")


func _fly_bolts(dt: float) -> void:
	for i in range(_bolts.size() - 1, -1, -1):
		var b := _bolts[i]
		b["life"] -= dt
		b["at"] += b["way"] * dt
		var p: Vector3 = b["at"]
		Fx.burst(2, p, 0.6, Color("ff7a2a") if randf() < 0.5 else Color("ffc060"), 0.35, 0.35, 0.3, -1.0)
		var met: Target = null
		for t in Target.all:
			if t.open() and Vector2(p.x - t.global_position.x, p.z - t.global_position.z).length() < t.radius + 0.5 \
					and p.y > t.global_position.y - 0.3 and p.y < t.global_position.y + t.height + 0.5:
				met = t
				break
		if met:
			_burn(met, b["dmg"])
			if growth.wildfire > 0.0:
				Fx.ring(p, growth.wildfire, Color("ff8a30"), 0.45)
				for t: Target in Target.all.duplicate():
					if t != met and t.open() and t.global_position.distance_to(met.global_position) < growth.wildfire + t.radius:
						_burn(t, maxi(1, roundi(int(b["dmg"]) * 0.5)))
		if met or Land.solid(p.x, p.z, 0.05, p.y) or p.y < Land.floor_at(p.x, p.z, p.y) or b["life"] <= 0.0:
			if b["life"] > 0.0:
				Fx.burst(24, p, 5.0, Color("ff8a30"), 0.5, 0.3, 1.0, 2.0)
				Sound.play(&"burn", p)
			_bolts.remove_at(i)


# ------------------------------------------------------------------ being struck

func fair_game() -> bool:
	return super() and (controls or Game.shared())


func hurt(damage: float, from: Vector3, how: Dictionary = {}) -> bool:
	if not fair_game():
		return false
	var chest := global_position + Vector3(0, 1.8, 0)
	if _safe > 0.0:
		if action == "dodge" and _clock - _dodged > 0.6:
			_dodged = _clock
			Fx.number("Dodged", chest, "info")
			Game.deed("dodge")
			if growth.has("slipstream"):
				_slip = _clock + 2.5
				stamina = minf(max_stamina, stamina + _roll_cost())
				Fx.number("Slipstream", chest + Vector3(0, 0.6, 0), "info")
			if growth.has("cinderstep"):
				fire_burst(global_position, 2.5, maxi(1, roundi(10.0 * growth.ember)), "Cinder Step")
		return false
	var d := damage
	var to := Vector2(from.x, from.z) - flat()
	var source: Target = how.get("source")
	if blocking and absf(angle_difference(yaw, atan2(to.x, to.y))) < 1.75 and not how.get("unblockable", false):
		if _block_t < 0.22 + growth.mark("parry") and how.get("parryable", false) and source:
			_parry(source)
			return false
		d = roundf(d * (0.3 if outfit.shield else BARE["cut"]))
		stamina -= damage * (0.9 if outfit.shield else BARE["stam"]) * (0.5 if outfit.whole_set("bk") else 1.0) * growth.block_cost
		_tired = 0.8
		Sound.play(&"block", global_position)
		Fx.burst(8, global_position + Vector3(sin(yaw) * 0.6, 1.2, cos(yaw) * 0.6), 3.0, Color("ffe0b0"), 0.3, 0.15)
		Fx.shake_by(0.03)
		Pad.rumble(0.3, 0.2, 0.08)
		if stamina <= 0.0:
			stamina = 0.0
			blocking = false
			d = damage
			Game.say("Guard broken")
			start("hurt", 0.9)
			_holding = false
	if d > 0.0:
		d = maxf(1.0, roundf(d * (1.0 - outfit.cut) * (1.0 - growth.mark("guard"))))
	if growth.has("laststand") and d >= Game.hp and Game.hp > 1.0 and _clock - _stood > 180.0:
		_stood = _clock
		d = Game.hp - 1.0
		_safe = maxf(_safe, 1.5)
		Game.say("Last Stand. Not this time. On your feet.")
		Fx.ring(global_position, 2.5, Color("fff0c0"), 0.6)
		Sound.play(&"reward")
	Game.hp -= d
	if riding:
		dismount(true)
	combat = 4.0
	_rest = 6.0
	Pad.rumble(minf(1.0, 0.35 + d * 0.02), 0.4, 0.16)
	Fx.number("−%d" % int(d), chest, "hurt")
	Sound.play(&"hurt", global_position)
	Fx.flash(Color("8a1010"), minf(0.35, 0.12 + d * 0.01))
	Fx.shake_by(0.18 + d * 0.01)
	_knock -= to.normalized() * float(how.get("knock", 1.0)) * 4.0
	if action in ["", "charge", "gather"]:
		start("hurt", 0.35)
		_holding = false
	if body.has_method("flash"):
		body.flash()
	if Game.hp <= 0.0:
		_fall(source.kind if source else str(how.get("src", "")))
	return true


func _parry(source: Target) -> void:
	source.stagger(1.3)
	if growth.has("shockguard"):
		Fx.ring(global_position, 3.0, Color("fff0c0"), 0.4)
		for t in Target.all:
			if t != source and t.open() and t.global_position.distance_to(global_position) < 3.0 + t.radius:
				t.stagger(0.9)
	if outfit.weapon.get("id", "") == "wpn_finlay_longsword" or growth.riposte > 0.0:
		_oath = 3.0
	_riposte_until = _clock + 0.8
	Sound.play(&"parry", global_position)
	Pad.rumble(0.3, 0.9, 0.09)
	Game.deed("parry")
	Fx.burst(20, global_position + Vector3(sin(yaw) * 0.7, 1.3, cos(yaw) * 0.7), 6.0, Color("fff0c0"), 0.4, 0.2)
	Fx.number("Parried!", global_position + Vector3(0, 2.2, 0), "crit")
	Fx.hold(0.12)
	Fx.shake_by(0.15)


func _fall(killer: String) -> void:
	Game.hp = 0.0
	dead = true
	blocking = false
	_holding = false
	lock_on = null
	start("dead", 99.0, 99.0)
	Sound.play(&"death", global_position)
	if body.has_method("die"):
		body.die(&"stay")
	fell.emit(killer)


## Pulled up by a friend where they lay, with some of their health.
func raise_up(part: float, spared: float) -> void:
	var at_ := stamina
	stand_up()
	Game.hp = maxf(1.0, roundf(max_hp * part))
	stamina = maxf(at_, max_stamina * 0.4)
	_safe = spared
	Fx.burst(24, global_position + Vector3.UP, 3.0, Color("ffd28a"), 1.0, 0.2, 2.0, -0.5)
	Sound.bell(0.12, 523.0, global_position)


## What we wear and hold, for friends to see.
func worn_looks() -> Dictionary:
	var looks: Dictionary = GameData.table("gear_looks")
	var out := {"main": outfit.weapon.get("id", ""), "off": outfit.off.get("id", ""), "bell": get_meta(&"hound_bell", false)}
	for part_: String in ["head", "chest", "hands", "legs", "feet"]:
		out[part_] = _style(Game.worn(part_).get("def", ""), looks)
	if out["main"] == "wpn_fists":
		out["main"] = ""
	return out


## On their feet again: rested, where the world put them.
func stand_up() -> void:
	dead = false
	downed = false
	action = ""
	_state_shown = ""
	Game.hp = max_hp
	stamina = max_stamina
	mana = max_mana
	hunger = maxf(hunger, 50.0)
	_knock = Vector2.ZERO
	_safe = 1.0
	if body.has_method("renew"):
		body.renew()
	woke.emit()


# ------------------------------------------------------------------ every step

func _stick() -> Vector2:
	return Input.get_vector("move_left", "move_right", "move_forward", "move_back") if controls and not dead and not downed else Vector2.ZERO


func _physics_process(dt: float) -> void:
	if Land.travelling:
		return
	_clock += dt
	_time(dt)
	var stick := _stick()
	stick.y = -stick.y
	var lean := minf(1.0, stick.length())
	var f := Vector2(sin(cam_yaw), cos(cam_yaw))
	var way := (f * stick.y + Vector2(-f.y, f.x) * stick.x).normalized()
	var can_move := true
	var pace := 1.0
	if action != "":
		at += dt
		var k := at / dur
		match action:
			"dodge":
				can_move = false
			"charge":
				pace = 0.35
			"gather", "hurt", "dead":
				can_move = false
			"cast":
				pace = 0.3
			_:
				can_move = k > 0.7
				pace = 0.35
				if not _done and at >= dur * _lands * 0.95:
					_knock += Vector2(sin(yaw), cos(yaw)) * (2.4 if action == "heavy" else 1.5)
		if not _done and at >= dur * _lands:
			_done = true
			if action in SWINGS:
				_land_swing()
			elif action == "cast":
				_loose_ember()
			elif work.is_valid():
				var then := work
				work = Callable()
				then.call()
		if action != "dead" and action != "" and at >= dur:
			var light := action.begins_with("light")
			action = ""
			if light:
				_combo_t = 0.45
				if _queued:
					_queued = false
					attack(false)
	if _call > 0.0:
		_call -= dt
		if _call <= 0.0:
			_mount()
	var fighting := combat > 0.0
	var run := lean > 0.92 and lock_on == null or Pad.held("sprint")
	sprinting = run and not riding and (not fighting or stamina > 5.0) and action == "" and not blocking and lean > 0.3 and controls
	var gallop := run and riding and (not fighting or stamina > 5.0)
	var want := 0.0
	if can_move and lean > 0.08:
		if riding:
			want = 10.8 if gallop else 7.6 * lean
		else:
			want = (GameData.sprint_speed if sprinting else GameData.walk_speed * minf(1.0, lean * 1.25)) * pace * (1.2 if _slip > _clock else 1.0)
		if blocking:
			want = minf(want, 2.0)
		if Land.water_at(global_position.x, global_position.z) > 0.3:
			want *= 0.7
		if outfit.loads > GameData.load_limit:
			want *= 0.76
	if fighting and want > 0.0 and (sprinting or gallop):
		stamina = maxf(0.0, stamina - (11.0 * (1.0 - growth.mark("sprint")) if sprinting else 6.0) * dt)
		_tired = 0.4
	velocity = velocity.lerp(way * want, 1.0 - exp(-dt * (10.0 if want > 0.0 else 14.0)))
	_walk(dt)
	_turn(dt)
	_mend(dt)
	_fly_bolts(dt)
	_step_sounds(dt)
	_tell()


func _time(dt: float) -> void:
	_safe = maxf(0.0, _safe - dt)
	_combo_t = maxf(0.0, _combo_t - dt)
	_ember_wait = maxf(0.0, _ember_wait - dt)
	_tired = maxf(0.0, _tired - dt)
	_rest = maxf(0.0, _rest - dt)
	_oath = maxf(0.0, _oath - dt)
	combat = maxf(0.0, combat - dt)
	for foe in Foes.all:
		if foe.victim == self and foe.state in [Foe.CHASE, Foe.TELL, Foe.ACTIVE]:
			combat = maxf(combat, 1.0)
			break
	if blocking:
		_block_t += dt
	if _holding:
		_hold += dt
		if _hold > 0.25 and action == "" and controls:
			start("charge", 99.0, 99.0)


func _walk(dt: float) -> void:
	var p := global_position
	var go := (velocity + _knock) * dt
	if action == "dodge":
		go = _dodge * 9.0 * (1.0 - at / dur * 0.55) * dt
	_knock *= exp(-dt * 9.0)
	var to := Vector2(p.x, p.z) + go
	if Land.barred(to.x, to.y):
		to = Vector2(p.x, p.z)
	to = Land.push_out(to.x, to.y, RADIUS, p.y)
	var b: Dictionary = Zones.def(Land.zone).get("bounds", {})
	if b:
		var edge := 0.5 if Zones.def(Land.zone).get("indoor", false) else 6.0
		to.x = clampf(to.x, float(b.minX) + edge, float(b.maxX) - edge)
		to.y = clampf(to.y, float(b.minZ) + edge, float(b.maxZ) - edge)
	var ground := Land.floor_at(to.x, to.y, p.y)
	# a ledge higher than a step is a wall, unless we are above it
	if ground > p.y + STEP_UP:
		var slid := Vector2(p.x, to.y)
		if Land.floor_at(slid.x, slid.y, p.y) > p.y + STEP_UP:
			slid = Vector2(to.x, p.z)
			if Land.floor_at(slid.x, slid.y, p.y) > p.y + STEP_UP:
				slid = Vector2(p.x, p.z)
		to = slid
		ground = Land.floor_at(to.x, to.y, p.y)
	var y := p.y
	if grounded and rise <= 0.0 and ground > y - STEP_UP:
		y = ground
	else:
		rise -= GRAVITY * dt
		y += rise * dt
		grounded = y <= ground
		if grounded:
			y = ground
			rise = 0.0
	global_position = Vector3(to.x, y, to.y)
	velocity_flat = Vector3(velocity.x, 0, velocity.y)


func _turn(dt: float) -> void:
	var free := action in ["", "charge", "cast"]
	var held := lock_on != null and not riding and not sprinting and free
	if first_person and not riding and not held and action in ["", "charge"]:
		yaw = cam_yaw
	elif held:
		yaw = rotate_toward(yaw, atan2(lock_on.global_position.x - global_position.x, lock_on.global_position.z - global_position.z), dt * 12.0)
	elif velocity.length() > 0.3 and free:
		yaw = rotate_toward(yaw, atan2(velocity.x, velocity.y), dt * (5.5 if riding else 12.0))


func _mend(dt: float) -> void:
	var rules: Dictionary = GameData.table("hunger")["hunger"]
	var state := "well_fed" if hunger >= 75.0 else "satisfied" if hunger >= 40.0 else "hungry" if hunger >= 15.0 else "starving"
	var fed: Dictionary = rules["EFFECTS"][state]
	if _tired <= 0.0 and not (sprinting and combat > 0.0):
		stamina = minf(max_stamina, stamina + (10.0 if blocking else 32.0) * dt * (1.25 if outfit.whole_set("hound") else 1.0) * outfit.regen * growth.regen * float(fed["stamRegen"]))
	if max_mana > 0.0:
		mana = minf(max_mana, mana + (1.2 if combat > 0.0 else 3.0) * dt)
	if dead or downed:
		return
	if combat <= 0.0 and _rest <= 0.0 and Game.hp < max_hp:
		Game.hp = minf(max_hp, Game.hp + 2.0 * float(fed["hpRegen"]) * dt)
	if controls:
		hunger = maxf(0.0, hunger - float(rules["HUNGER_DRAIN"]) / 60.0 * (float(rules["HUNGER_COMBAT"]) if combat > 0.0 else 1.0) * dt)
	if float(fed["bleed"]) > 0.0 and Game.hp > ceilf(max_hp * 0.25):
		Game.hp -= float(fed["bleed"]) * dt


func _step_sounds(dt: float) -> void:
	var v := velocity.length()
	_bob += v * dt
	if not grounded or v < 1.0 or riding or action == "dodge":
		return
	var long := 1.6 if sprinting else 1.15
	_stride += v * dt / long
	if int(_stride) != _foot:
		_foot = int(_stride)
		Sound.step(str(Land.surface_at(global_position.x, global_position.z)), global_position, sprinting)
		if sprinting and randf() < 0.5 and not first_person:
			Fx.burst(1, global_position + Vector3(0, 0.1, 0), 0.4, Color("9a8a70", 0.35), 0.7, 0.35, 0.5, 0.0)


func _tell() -> void:
	Game.zone = Land.zone if Land.zone else Game.zone
	Game.place = global_position
	Game.yaw = yaw


# ------------------------------------------------------------------ the view

func _process(dt: float) -> void:
	if controls and not dead:
		var turn := Input.get_vector("look_left", "look_right", "look_up", "look_down")
		if turn != Vector2.ZERO:
			var m := turn.length()
			turn *= 0.35 + 0.65 * m * m
			var slow := Settings.part("aim_speed") if blocking else 1.0
			if lock_on and absf(turn.x) > 0.8:
				_flick(turn.x > 0.0)
			look(-turn.x * 2.9 * slow * dt, turn.y * 1.7 * slow * dt)
		else:
			_flicked = false
	if body.has_method("wear"):
		_pose()
	else:
		body.rotation.y = yaw
	if not camera_free:
		_view(dt)
	_show_ring()
	Sound.listen(camera.global_position, -camera.global_basis.z)


var _flicked := false


func _flick(right: bool) -> void:
	if not _flicked:
		_flicked = true
		switch_lock(right)


## The body's clip, told to it only when it changes.
func _pose() -> void:
	body.rotation.y = yaw
	if dead:
		return
	var v := velocity.length()
	var back := velocity.dot(Vector2(sin(yaw), cos(yaw))) < -0.2 * v and v > 0.3
	if riding and _steed:
		_steed.rotation.y = yaw
		_steed.set_move(v)
		body.position.y = 0.92
		body.set_move(0.0)
		body.stance = &"ride"
		return
	body.set_move(-v if back else v)
	body.stance = &"block" if blocking and action == "" else &"idle_combat" if combat > 0.0 else &"idle"
	var key := action + str(_combo) + str(_clock - at if action else 0.0).left(8)
	if key == _state_shown:
		return
	_state_shown = key
	match action:
		"":
			body.stop()
		"dodge":
			body.play_for(&"dodge", dur)
		"hurt":
			body.play_for(&"guard_break" if dur > 0.5 else &"hurt", dur)
		"charge", "gather", "cast":
			body.play_for(StringName(action), dur if action != "charge" else 0.4)
		_:
			body.play_for(StringName(action), dur)


func _view(dt: float) -> void:
	_hold_view(dt)
	var fov: float = Settings.value("fov")
	camera.near = 0.045 if first_person else 0.15
	camera.fov = lerpf(camera.fov, (fov if first_person else fov - 8.0) + (3.0 if sprinting else 0.0), 1.0 - exp(-dt * 12.0))
	if first_person:
		var sway := minf(1.0, velocity.length() / 4.0) * sin(_bob * 2.6) * 0.026 * Settings.part("shake")
		camera.global_position = global_position + Vector3(0, (2.4 if riding else 1.62) + sway, 0)
		camera.global_basis = Basis.from_euler(Vector3(-cam_pitch + minf(0.025, Fx.shake * 0.08), PI + cam_yaw, 0))
		return
	_look_t += dt
	# the view drifts round behind a hero who runs with the stick alone
	if _look_t > 1.6 and velocity.length() > 0.5 and action == "" and lock_on == null:
		var off := angle_difference(cam_yaw, atan2(velocity.x, velocity.y))
		if absf(off) < 2.6:
			cam_yaw += off * minf(1.0, dt * 0.9)
	if _look_t > 2.5 and cam_pitch < 0.22:
		cam_pitch += (0.3 - cam_pitch) * minf(1.0, dt * 1.2)
	var indoor: bool = Zones.def(Land.zone).get("indoor", false)
	var far := 7.4 if lock_on and lock_on.height > 2.5 else 5.4 if indoor else 5.8
	_dist += (far - _dist) * minf(1.0, dt * 2.0)
	var from := global_position + Vector3(0, 2.4 if riding else 1.55, 0)
	var back := Vector3(-sin(cam_yaw) * cos(cam_pitch), sin(cam_pitch), -cos(cam_yaw) * cos(cam_pitch))
	var side := Vector3(-cos(cam_yaw), 0, sin(cam_yaw)) * 0.45
	var d := _dist
	var s := 0.6
	while s <= _dist:
		var p := from + back * s
		if Land.solid(p.x, p.z, 0.22, p.y) or Land.floor_at(p.x, p.z, p.y) > p.y + 0.2:
			d = maxf(0.6, s - 0.35)
			break
		s += 0.3
	var at_ := from + back * d + side * minf(1.0, d / 3.0)
	at_.y = maxf(at_.y, Land.floor_at(at_.x, at_.z, at_.y) + 0.5)
	if data_roof(at_) > 0.5:
		at_.y = minf(at_.y, data_roof(at_) + Land.floor_at(at_.x, at_.z) - 0.3)
	_cam_at = at_ if _snap else _cam_at.lerp(at_, 1.0 - exp(-dt * 10.0))
	_snap = false
	var jolt := Vector3(randf() - 0.5, randf() - 0.5, 0) * Fx.shake * 0.6 if Fx.shake > 0.0 else Vector3.ZERO
	camera.global_position = _cam_at + jolt
	var look_to := from + side * 0.9
	if camera.global_position.distance_squared_to(look_to) > 0.01:
		camera.look_at(look_to)
	body.visible = d > 1.0


func data_roof(p: Vector3) -> float:
	return Land.data.cover_at(p.x, p.z) if Land.data and Zones.def(Land.zone).get("indoor", false) else 0.0


## Keeps the view on the foe that is held, and lets go when it falls or is left behind.
func _hold_view(dt: float) -> void:
	if lock_on == null:
		return
	if not is_instance_valid(lock_on) or not lock_on.open() or lock_on.global_position.distance_to(global_position) > LOCK_RANGE + 4.0 or dead:
		var fallen := is_instance_valid(lock_on) and not lock_on.alive
		lock_on = null
		if fallen and not dead:
			var next := lock_candidates()
			if next and next[0].global_position.distance_to(global_position) < 9.0:
				lock_on = next[0]
		return
	var to := lock_on.global_position - global_position
	cam_yaw += angle_difference(cam_yaw, atan2(to.x, to.z)) * minf(1.0, dt * 5.0)
	var tilt := atan2(1.62 - to.y - minf(1.6, lock_on.height * 0.6), maxf(0.4, Vector2(to.x, to.z).length())) if first_person else 0.3
	cam_pitch += (tilt - cam_pitch) * minf(1.0, dt * (5.0 if first_person else 2.0))
	_look_t = 0.0


func _show_ring() -> void:
	if lock_on == null:
		if _ring:
			Fx.free_mark(_ring)
			_ring = null
		return
	if _ring == null:
		_ring = Fx.mark()
	Fx.show_mark(_ring, 4, lock_on.global_position, 0.0, lock_on.radius + 0.55, 0.6, 0.0, Color("ff6a3a", 0.9))


func _exit_tree() -> void:
	super()
	if _ring:
		Fx.free_mark(_ring)
