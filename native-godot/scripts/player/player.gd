class_name Player
extends CharacterBody3D
## The hero: first and third person, stick or mouse look, melee, block and parry, dodge, target lock and digging.

signal mined(result: Dictionary, where: Vector3)
signal hurt(amount: int, how: String)
## A blow came in and the roll took us clear of it.
signal dodged
## A blow of ours landed; `times` is over 1 when it answered a parry.
signal struck(foe: SliceFoe, damage: int, times: float)
signal said(text: String)
signal died

const GRAVITY := 22.0
const LOOK_SPEED := 2.9 ## radians a second with the stick at its rim
const MOUSE := 0.0024
const DIG_RADIUS := 0.95
const LAY_OUT := 0.35 ## how far out from the wall a laid stone's middle is, as the Delver lays it
const DODGE_COST := 12.0
const DODGE_TIME := 0.42
const DODGE_SAFE := 0.3
const SWING_TIME := 0.42
const HIT_AT := 0.16
const EMBER_REACH := 14.0 ## how far off a foe the throw turns to
const FOOT_LIFT := 1.15 ## how high a ledge a run carries you up, so a dug pit is never a trap

@onready var yaw: Node3D = $Yaw
@onready var arm: SpringArm3D = $Yaw/Arm
@onready var camera: Camera3D = $Yaw/Arm/Camera
@onready var body: Node3D = $Body

var bag := Inventory.new()
var progress := Progress.new()
var site: DigSite
var deep: DeepSite ## the shaft mine, when the journey has joined it (Main)
var may_dig := true ## false while the rock before us is a friend's and they cannot be reached
var hp := 100.0
var stamina := 100.0
var felled_by := "" ## the name of whatever struck the last blow, if it has one
var mana := 0.0
var first_person := false
var controls := true
var blocking := false
var building := false ## the buttons place pieces: no blow, guard or dodge. Walking and looking go on
var block_time := 0.0
var lock_on: SliceFoe
var safe := 0.0 ## seconds in which nothing hurts: somebody has just pulled us up
var hands := false ## they are at something, so what holds the arm is no blow
var open_to_harm := 1.0 ## how much worse a blow is just now
var home := Vector3.ZERO
## Who was chosen at the title, as PersonLook keeps it; {} is Hallam as he comes. Friends are sent this (Coop).
var chosen_look: Dictionary = {}
var lowest := -20.0 ## whoever is under this has fallen out of the world and wakes at home; Digging opens the land under it

var _pitch := -0.18
var _swing := 0.0
var _landed := false
var _toward := Vector3.ZERO ## what the hands are at
var _dodge := 0.0
var _dodge_dir := Vector3.ZERO
var _tired := 0.0
var _ember_wait := 0.0
var _answer := 0.0 ## seconds left in which the next blow is a riposte
## Who we are on screen: one of the five people, in what the bag has equipped.
var figure: HeroFigure
var _blow := 0


func _ready() -> void:
	floor_block_on_wall = false
	arm.add_excluded_object(get_rid())
	figure = HeroFigure.new()
	figure.rotation.y = PI # a person looks along +Z, this body walks along its own -Z
	body.add_child(figure)
	# a lantern at the belt, for the dark of a tunnel
	var glow := OmniLight3D.new()
	glow.light_color = Kit.AMBER
	glow.light_energy = 1.1
	glow.omni_range = 6.0
	glow.position = Vector3(0, 1.3, 0)
	add_child(glow)
	bag.changed.connect(_dress)
	camera.fov = Settings.value("fov")
	camera.far = Settings.preset().far
	Settings.changed.connect(func(id: String) -> void:
		if id == "fov":
			camera.fov = Settings.value("fov")
		elif id == "preset":
			camera.far = Settings.preset().far)
	Pad.action.connect(_on_action)


## A plain shape for a friend's hero, until Friend wears a HeroFigure too. Returns the hand that holds things.
static func build(on: Node3D, cloak: Color) -> Node3D:
	Kit.put(on, Kit.tube(0.24, 0.34, 0.95, 9), Vector3(0, 0.95, 0), Color("4d4a3a"))
	Kit.put(on, Kit.tube(0.27, 0.27, 0.09, 9), Vector3(0, 0.86, 0), Kit.GOLD)
	Kit.put(on, Kit.tube(0.2, 0.46, 1.15, 9), Vector3(0, 0.9, 0.12), cloak)
	for s: float in [-0.14, 0.14]:
		Kit.put(on, Kit.box(Vector3(0.17, 0.55, 0.22)), Vector3(s, 0.27, 0), Kit.SOOT)
	Kit.put(on, Kit.ball(0.18), Vector3(0, 1.58, 0), Color("c99a78"))
	Kit.put(on, Kit.tube(0.05, 0.27, 0.42, 9), Vector3(0, 1.72, 0.05), cloak)
	var hand := Node3D.new()
	hand.position = Vector3(0.36, 1.1, -0.12)
	on.add_child(hand)
	return hand


## `without`: what this journey has the hero find or make instead.
func give_starter(without: Array[String] = []) -> void:
	for s: Array in GameData.starter_items:
		if without.has(s[0]):
			continue
		bag.add(s[0], int(s[1]))
	for id: String in ["arm_stump_shield", "wpn_stone_knife"]:
		for i in bag.stacks.size():
			if bag.stacks[i].def == id:
				bag.equip(i)


func forward() -> Vector3:
	return Vector3.FORWARD.rotated(Vector3.UP, yaw.rotation.y)


func aim() -> Vector3:
	return -camera.global_basis.z


func holding_pick() -> bool:
	return bag.equipped("main").get("family", "") == "pick"


func set_first_person(on: bool) -> void:
	first_person = on
	arm.spring_length = 0.0 if on else 4.2
	arm.position = Vector3.ZERO if on else Vector3(0.95, 0.3, 0)
	body.visible = not on


func look(turn: float, tilt: float) -> void:
	turn *= Settings.part("look_speed") * (-1.0 if Settings.value("invert_x") else 1.0)
	tilt *= Settings.part("look_speed") * (-1.0 if Settings.value("invert_y") else 1.0)
	yaw.rotation.y = wrapf(yaw.rotation.y + turn, -PI, PI)
	_pitch = clampf(_pitch + tilt, -1.35, 1.2)
	arm.rotation.x = _pitch


func face(dir: Vector3) -> void:
	yaw.rotation.y = atan2(-dir.x, -dir.z)


func _unhandled_input(e: InputEvent) -> void:
	if not controls:
		return
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		look(-e.relative.x * MOUSE, -e.relative.y * MOUSE)
	elif e is InputEventMouseButton:
		if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
			if e.pressed:
				Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		elif e.button_index == MOUSE_BUTTON_LEFT:
			Pad.send("attack", e.pressed)
		elif e.button_index == MOUSE_BUTTON_RIGHT:
			Pad.send("block", e.pressed)


func _on_action(a: String, down: bool) -> void:
	if not down or not controls or hp <= 0.0 or building and a != "perspective":
		return
	match a:
		"dodge": dodge()
		"swap": swap()
		"heal": heal()
		"ember": cast_ember()
		"lock": toggle_lock()
		"perspective": set_first_person(not first_person)
		"hotNext": step_hotbar(1)
		"hotPrevious": step_hotbar(-1)


func _physics_process(dt: float) -> void:
	var live := controls and hp > 0.0
	var stick := Input.get_vector("move_left", "move_right", "move_forward", "move_back") if live else Vector2.ZERO
	if live:
		var turn := Pad.look_stick()
		var speed_ := LOOK_SPEED * (Settings.part("aim_speed") if blocking else 1.0) * dt
		look(-turn.x * speed_, -turn.y * speed_ * 0.75)
	_hold_lock(dt)
	_guard(live and not building and Pad.held("block"), dt)
	var want := Vector3(stick.x, 0, stick.y).rotated(Vector3.UP, yaw.rotation.y)
	var running := live and Pad.held("sprint") and stick.length() > 0.3 and stamina > 0.0 and not blocking
	var speed := GameData.sprint_speed if running else GameData.walk_speed
	if blocking or _swing > 0.0:
		speed *= 0.45
	_tired = maxf(0.0, _tired - dt)
	safe = maxf(0.0, safe - dt)
	_ember_wait = maxf(0.0, _ember_wait - dt)
	_answer = maxf(0.0, _answer - dt)
	mana = minf(progress.max_mana(), mana + 3.0 * dt)
	if running:
		_spend(7.0 * dt, 0.3)
	elif _tired <= 0.0:
		stamina = minf(progress.max_stamina(), stamina + (10.0 if blocking else 32.0) * dt)
	var flat := want * speed
	if _dodge > 0.0:
		_dodge -= dt
		flat = _dodge_dir * 9.0
	velocity.x = move_toward(velocity.x, flat.x, 40.0 * dt)
	velocity.z = move_toward(velocity.z, flat.z, 40.0 * dt)
	velocity.y = 0.0 if is_on_floor() and velocity.y <= 0.0 else velocity.y - GRAVITY * dt
	if live and is_on_floor() and is_on_wall() and want.length() > 0.3:
		_climb(want.normalized())
	move_and_slide()
	if global_position.y < lowest:
		global_position = home
		velocity = Vector3.ZERO
	_attack(live and not building, dt)
	var way := want if lock_on == null and _swing <= 0.0 and not blocking else forward()
	if hands and _toward:
		way = _toward
	if _dodge > 0.0:
		way = _dodge_dir
	if way.length() > 0.1:
		body.rotation.y = lerp_angle(body.rotation.y, atan2(-way.x, -way.z), 1.0 - exp((-30.0 if _dodge > 0.0 else -14.0) * dt))
	var going := Vector3(velocity.x, 0, velocity.z).rotated(Vector3.UP, -body.rotation.y)
	figure.stance = &"block" if blocking else &"idle"
	figure.set_move(-going.z, -going.x)


## A low ledge ahead with room above it: hop onto it.
func _climb(dir: Vector3) -> void:
	if get_wall_normal().dot(dir) > -0.3:
		return
	var up := Vector3.UP * FOOT_LIFT
	if test_move(global_transform, up) or test_move(global_transform.translated(up), dir * 0.5):
		return
	velocity.y = sqrt(2.0 * GRAVITY * (FOOT_LIFT + 0.1))


func _guard(on: bool, dt: float) -> void:
	on = on and _dodge <= 0.0 and _swing <= 0.0
	block_time = block_time + dt if on and blocking else 0.0
	blocking = on


func dodge() -> bool:
	if _dodge > 0.0 or stamina < DODGE_COST:
		return false
	var stick := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	_dodge_dir = Vector3(stick.x, 0, stick.y).rotated(Vector3.UP, yaw.rotation.y).normalized() if stick.length() > 0.2 else -forward()
	_dodge = DODGE_TIME
	figure.play_for(&"dodge", DODGE_TIME)
	_spend(DODGE_COST, 0.6)
	return true


func swing_left() -> float:
	return maxf(0.0, _swing)


func dodging() -> bool:
	return _dodge > DODGE_TIME - DODGE_SAFE


func _attack(live: bool, dt: float) -> void:
	if _swing > 0.0:
		_swing -= dt
		if hands and _swing <= 0.0:
			_put_by(false)
		if not _landed and _swing <= SWING_TIME - HIT_AT:
			_landed = true
			strike()
	elif live and Pad.held("attack") and _dodge <= 0.0 and not blocking:
		var cost: float = _weapon().stamLight
		if stamina >= cost * 0.5:
			_spend(cost * (0.5 if holding_pick() else 1.0), 0.5)
			_swing = SWING_TIME
			_landed = false
			_blow = (_blow + 1) % 2
			figure.play_for(&"mine" if holding_pick() else &"light1" if _blow else &"light2", SWING_TIME, HIT_AT)


## The moment a swing lands: whoever is in its arc, and if nobody is and a pick is held, the rock it points at.
func strike() -> void:
	var w := _weapon()
	var times := CombatRules.riposte(w.get("family", "")) if _answer > 0.0 else 1.0
	var met := false
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f.alive() and CombatRules.in_arc(global_position, forward(), f.global_position, float(w.range) + f.radius + 0.35, 0.95):
			var n := CombatRules.strike(w.damage, false, progress.power() * times)
			f.take_hit(n, global_position)
			_answer = 0.0
			struck.emit(f, n, times)
			met = true
	if holding_pick() and not met:
		var hit := rock_ahead()
		if not hit.is_empty():
			mine(hit.position, hit.normal)


func rock_ahead() -> Dictionary:
	var from := camera.global_position
	# from the eye, not the shoulder camera: rock behind the hero is never in reach
	var eye := global_position + Vector3.UP * 1.6
	var far := from.distance_to(eye) + GameData.reach
	var q := PhysicsRayQueryParameters3D.create(from, from + aim() * far, 3, [get_rid()])
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	if hit.is_empty() or not (hit.collider as CollisionObject3D).get_collision_layer_value(2):
		return {}
	return hit if eye.distance_to(hit.position) <= GameData.reach else {}


func mine(where: Vector3, normal: Vector3) -> Dictionary:
	if not may_dig:
		said.emit("The rock waits for your friend.")
		return {"removed": 0, "drops": {}}
	if deep and global_position.y > 100.0: # down the shaft: the deep's rock, as the Delver bites it
		var deep_tier := int(_weapon().tier)
		var deep_mat := deep.field.material_near(deep.to_local(where - normal * 0.15))
		var deep_r := deep.dig_at(where - normal * 0.3, DIG_RADIUS, deep_tier)
		if DeepRock.bite(deep_mat, deep_tier) <= 0.0:
			said.emit("The rock here goes no deeper." if deep_mat == DeepRock.BEDROCK else "Your pick skates off the %s. It wants a better one." % DeepRock.ORE[deep_mat])
		var deep_full := false
		for id: String in deep_r.drops:
			var n := int(deep_r.drops[id])
			var got := bag.add(id, mini(n, QuestBook.owed(progress, bag, id)), true)
			deep_full = got + bag.add(id, n - got) < n or deep_full
		if deep_full:
			said.emit("Your pack is full.")
		progress.add_soil_points(int(deep_r.get("soil_points", 0)))
		mined.emit(deep_r, where)
		return deep_r
	# a little into the rock, so the bite is out of the wall and not out of the air in front
	var at := where - normal * 0.3
	var tier := int(_weapon().tier)
	var mat := site.field.material_near(site.to_local(where - normal * 0.15))
	var r := site.dig_at(at, DIG_RADIUS, tier)
	# softer rock at the edge of the bite may still give, so it is what was aimed at that decides
	if DigField.bite(mat, tier) <= 0.0:
		said.emit("The rock here goes no deeper." if mat == DigField.BEDROCK else "Your pick skates off the %s. It wants a better one." % DigField.ORE[mat])
	var full := false
	for id: String in r.drops:
		var n := int(r.drops[id])
		var got := bag.add(id, mini(n, QuestBook.owed(progress, bag, id)), true)
		full = got + bag.add(id, n - got) < n or full
	if full:
		said.emit("Your pack is full.")
	progress.add_soil_points(int(r.get("soil_points", 0)))
	mined.emit(r, where)
	return r


## Earthworks (GB-GODOT-40): fill set against the rock ahead — stone from the bag (a step, a wall, a
## bridge begun) or soil dug up and kept in hand, put back where somebody dug. Down the shaft it is the
## deep's rock; on the surface, the land's (DigLand refuses protected places).
func lay_stone() -> bool:
	return lay_earth("stone")


func lay_earth(fill: String) -> bool:
	if global_position.y > 100.0 and not deep:
		return false
	var hit := rock_ahead()
	if hit.is_empty():
		said.emit("Nothing to set %s against." % fill)
		return false
	return lay_earth_at(hit.position + hit.normal * LAY_OUT, fill)


## The fill itself, at a place already chosen: judged by what is in hand, the body and the rock.
func lay_stone_at(where: Vector3) -> bool:
	return lay_earth_at(where, "stone")


func lay_earth_at(where: Vector3, fill: String) -> bool:
	if _swing > 0.0 or (global_position.y > 100.0 and not deep):
		return false
	if not may_dig:
		said.emit("The rock waits for your friend.")
		return false
	if fill == "soil" and progress.soil < 1:
		said.emit("No soil in hand. Digging soil banks it.")
		return false
	if fill != "soil" and bag.count_of("mat_stone") < 1:
		said.emit("No stone to lay.")
		return false
	var material := DeepRock.SOIL if fill == "soil" else DeepRock.RUBBLE
	var body_box := AABB(global_position - Vector3(0.6, 0.05, 0.6), Vector3(1.2, 2.0, 1.2))
	var r: Dictionary = deep.lay_at(where, body_box, material) if global_position.y > 100.0 else (site as DigLand).lay_at(where, body_box, material)
	if not r.changed:
		said.emit(str(r.get("why", "")) if r.get("why", "") else ("Aim at an excavated cell." if fill == "soil" else "No room for a stone there."))
		return false
	if fill == "soil":
		progress.soil -= 1
		progress.changed.emit()
	else:
		bag.take("mat_stone", 1)
	_swing = SWING_TIME
	_landed = true
	figure.play_for(&"mine", SWING_TIME, HIT_AT)
	return true


## What the panel promises before anything is spent, in words: the points one unit would set
## against the rock ahead and its price, or why it would set none. Nothing is laid or paid.
func earth_preview(fill: String) -> String:
	var hit := rock_ahead()
	if hit.is_empty():
		return "Nothing ahead to set %s against." % fill
	return earth_preview_at(hit.position + hit.normal * LAY_OUT, fill)


func earth_preview_at(where: Vector3, fill: String) -> String:
	var material := DeepRock.SOIL if fill == "soil" else DeepRock.RUBBLE
	var body_box := AABB(global_position - Vector3(0.6, 0.05, 0.6), Vector3(1.2, 2.0, 1.2))
	var points := 0
	if global_position.y > 100.0:
		points = deep.preview_at(where, body_box, material) if deep else 0
	else:
		var seen: Dictionary = (site as DigLand).preview_at(where, body_box, material)
		if seen.why:
			return str(seen.why)
		points = int(seen.points)
	if points == 0:
		return "Aim at an excavated cell." if fill == "soil" else "No room for a stone there."
	var have := progress.soil if fill == "soil" else bag.count_of("mat_stone")
	var word := "%s would set %d point%s for 1 %s." % ["Backfill" if fill == "soil" else "Lay", points, "" if points == 1 else "s", fill]
	return word if have >= 1 else word + " No %s in hand." % fill


## A blow coming in, and whose. Returns "dodge", "parry", "block" or "hit".
func take_hit(damage: int, from: Vector3, whose := "") -> String:
	if hp <= 0.0 or dodging() or safe > 0.0:
		if hp > 0.0 and dodging():
			dodged.emit()
		return "dodge"
	var facing := CombatRules.in_arc(global_position, forward(), from, 99.0, 1.3)
	if blocking and facing and block_time <= CombatRules.PARRY_WINDOW:
		_answer = float(GameData.table("combat").riposte.RIPOSTE_WINDOW)
		hurt.emit(0, "parry")
		return "parry"
	var shield := not bag.equipped("off").is_empty()
	var held_off := blocking and facing and stamina > 0.0
	var n := CombatRules.strike(damage, false, 1.0, held_off, shield, _defence())
	if open_to_harm != 1.0:
		n = maxi(1, roundi(n * open_to_harm))
	if held_off:
		_spend(damage * 0.9, 0.7)
	hp = maxf(0.0, hp - n)
	var how := "block" if held_off else "hit"
	hurt.emit(n, how)
	if how == "hit":
		figure.flash()
	if hp <= 0.0:
		felled_by = whose
		lock_on = null
		if hands:
			_put_by(false)
		figure.die()
		died.emit()
	elif how == "hit" and _swing <= 0.0:
		figure.play_for(&"hurt", 0.35)
	return how


## Throws the ember: at the foe that is held, else at the nearest one ahead, else where the hero looks.
func cast_ember() -> bool:
	if not progress.marks.has("ember"):
		said.emit("You carry no ember. Tanic has one to give.")
		return false
	var base: Dictionary = GameData.table("combat").staff.EMBER_BASE
	if _ember_wait > 0.0 or _dodge > 0.0 or _swing > 0.0:
		return false
	if mana < float(base.cost):
		said.emit("No breath for Ember.")
		return false
	mana -= float(base.cost)
	_ember_wait = base.cd
	var from := global_position + Vector3.UP * 1.3
	var way := aim() if first_person else forward()
	var at := lock_on
	var best := EMBER_REACH
	for f: SliceFoe in get_tree().get_nodes_in_group("foes") if at == null and not first_person else []:
		var far := f.global_position.distance_to(global_position)
		if f.alive() and far < best and CombatRules.in_arc(global_position, forward(), f.global_position, EMBER_REACH, 0.7):
			best = far
			at = f
	if at != null:
		way = at.global_position + Vector3.UP * 0.9 - from
	# at arm's length, unless something stands between: then it bursts on that
	var out := from + way.normalized() * 0.7
	if get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(from, out, 3, [get_rid()])):
		out = from
	EmberBolt.loose(get_parent(), out, way, roundi(EmberBolt.HURT * float(base.power)))
	Sound.play(&"ember")
	Pad.rumble(0.2, 0.3, 0.1)
	return true


## The hands reach down for something. False while they are busy.
func reach_down() -> bool:
	if _swing > 0.0 or _dodge > 0.0 or blocking:
		return false
	busy(SWING_TIME)
	figure.play_for(&"gather", 0.7)
	return true


## The hands are at something for so long, and the body turns to it: nothing is struck, held off or thrown meanwhile.
## 0 lets go of it.
func busy(seconds: float, toward := Vector3.ZERO) -> void:
	_swing = seconds
	_landed = true
	_toward = toward * Vector3(1, 0, 1)
	_put_by(seconds > 0.0)
	if hands:
		figure.play_for(&"gather", seconds)
	else:
		figure.stop()


## What is held is out of the way while the hands are at something: people kneel and reach with empty hands only.
func _put_by(away: bool) -> void:
	hands = away
	if away:
		figure.hold(&"main", &"")
		figure.hold(&"shield", &"")
	else:
		_dress()


func swap() -> void:
	var i := bag.next_main(not holding_pick())
	if i >= 0:
		bag.equip(i)


func step_hotbar(way: int) -> void:
	var n := mini(Inventory.HOTBAR, bag.stacks.size())
	var at := 0
	for i in n:
		if bag.stacks[i].equipped and GameData.item(bag.stacks[i].def).slot == "main":
			at = i
	for k in range(1, n + 1):
		var i := posmod(at + way * k, n)
		if GameData.item(bag.stacks[i].def).get("slot", "") == "main":
			bag.equip(i)
			return


## A bandage first; without one, the weakest thing carried that heals.
func heal() -> bool:
	if hp >= progress.max_hp():
		return false
	var best := {}
	var left := -1
	for s in bag.stacks:
		var d := GameData.item(s.def)
		if d.get("kind", "") != "consumable" or d.heal <= 0:
			continue
		left += int(s.count)
		if best.is_empty() or best.id != "cons_bandage" and (s.def == "cons_bandage" or d.heal < best.heal):
			best = {"id": s.def, "heal": d.heal, "name": d.name}
	if best.is_empty():
		said.emit("Nothing to heal with. Craft bandages from fibre.")
		return false
	hp = minf(progress.max_hp(), hp + best.heal)
	bag.take(best.id, 1)
	said.emit("%s used. %d of %d healing items left." % [best.name, left, GameData.heal_cap])
	return true


func toggle_lock() -> void:
	if lock_on != null:
		lock_on = null
		return
	var best := 16.0
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		var far := f.global_position.distance_to(global_position)
		if f.alive() and far < best and CombatRules.in_arc(global_position, forward(), f.global_position, 16.0, 0.9):
			best = far
			lock_on = f


func _hold_lock(dt: float) -> void:
	if lock_on == null:
		return
	if not is_instance_valid(lock_on) or not lock_on.alive() or lock_on.global_position.distance_to(global_position) > 20.0:
		lock_on = null
		return
	var to := lock_on.global_position - global_position
	yaw.rotation.y = lerp_angle(yaw.rotation.y, atan2(-to.x, -to.z), 1.0 - exp(-10.0 * dt))


func revive() -> void:
	hp = progress.max_hp()
	stamina = progress.max_stamina()
	mana = progress.max_mana()
	figure.renew()
	global_position = home
	velocity = Vector3.ZERO


## On our feet where we lie, with a part of our health, and nothing hurts for some seconds.
func stand_up(part: float, seconds: float) -> void:
	hp = maxf(1.0, roundf(progress.max_hp() * part))
	safe = seconds
	figure.renew()


func _weapon() -> Dictionary:
	var w := bag.equipped("main")
	return w if not w.is_empty() else GameData.item("wpn_fists")


func _defence() -> float:
	var n := 0.0
	for slot: String in ["head", "chest", "hands", "legs", "feet"]:
		n += float(bag.equipped(slot).get("defence", 0))
	return n


func _spend(n: float, wait: float) -> void:
	stamina = maxf(0.0, stamina - n)
	_tired = maxf(_tired, wait)


func _dress() -> void:
	if not hands: # else as soon as they are free
		figure.dress(bag.equipped)


## Puts a weapon's plain shape in a friend's hand in place of what was there, and returns it.
static func put_in_hand(hand: Node3D, was: Node3D, w: Dictionary) -> Node3D:
	if was:
		was.queue_free()
	var it := Node3D.new()
	hand.add_child(it)
	if w.is_empty():
		return it
	var pick: bool = w.family == "pick"
	Kit.put(it, Kit.tube(0.025, 0.03, 0.75 if pick else 0.24, 6), Vector3(0, 0.15 if pick else 0.0, 0), Kit.TIMBER)
	Kit.put(it, Kit.box(Vector3(0.05, 0.07, 0.62) if pick else Vector3(0.03, 0.55, 0.08)), Vector3(0, 0.5 if pick else 0.38, 0), Kit.STONE)
	return it


## Be the chosen one of the five.
func be(chosen: Dictionary) -> void:
	chosen_look = chosen.duplicate()
	if figure:
		figure.be(chosen_look)


func to_data() -> Dictionary:
	return {
		"pos": [global_position.x, global_position.y, global_position.z], "yaw": yaw.rotation.y, "hp": hp,
		"first": first_person, "bag": bag.to_data(), "progress": progress.to_data(), "look": chosen_look.duplicate(),
	}


func from_data(d: Dictionary) -> void:
	be(SaveGame.part(d, "look", {})) # a journey saved before there was a choice is Hallam
	bag.from_data(SaveGame.part(d, "bag", []))
	progress.from_data(SaveGame.part(d, "progress", {}))
	var p: Array = SaveGame.part(d, "pos", [])
	if p.size() == 3 and p.all(func(n: Variant) -> bool: return n is float and is_finite(n)):
		global_position = Vector3(p[0], p[1], p[2])
	yaw.rotation.y = float(SaveGame.part(d, "yaw", 0.0))
	hp = clampf(float(SaveGame.part(d, "hp", 100.0)), 1.0, progress.max_hp())
	stamina = progress.max_stamina()
	mana = progress.max_mana()
	set_first_person(SaveGame.part(d, "first", false))
