class_name Hero
extends CharacterBody3D
## The hero: how it moves, what it can take, what it holds and how it is told what to do. What the hands do is in
## arms.gd, whom they do it to in aim.gd, the camera in view.gd, the body in figure.gd and the feel of a blow in feel.gd.
## `heading` is the way the view looks and `facing` the way the body stands: 0 is north (+Z), growing toward +X.

signal mined(result: Dictionary, where: Vector3)
signal hurt(amount: int, how: String)
signal died

const GRAVITY := 22.0
const LOOK_SPEED := 2.9 ## radians a second with the stick at its rim
const MOUSE := 0.0024
const DIG_RADIUS := 0.95
const DODGE_LEAST := 12.0
const DODGE_COST := 20.0
const DODGE_TIME := 0.46
const DODGE_SAFE := 0.32
const DODGE_SPEED := 9.0
const RUN_COST := 11.0 ## a second, and only with foes about
const RIM := 0.92
const SWING_TIME := 0.42 ## one blow of a pick
const FOOT_LIFT := 1.15 ## how high a ledge a run carries you up, so a dug pit is never a trap
const TURN := 12.0

@onready var yaw: Node3D = $Yaw
@onready var arm: SpringArm3D = $Yaw/Arm
@onready var camera: Camera3D = $Yaw/Arm/Camera
@onready var body: Node3D = $Body

var site: DigSite
var hp := 100.0
var stamina := 100.0
## what Ember burns
var breath := 30.0
var first_person := false
var controls := true:
	set(on):
		controls = on
		if not on and arms:
			arms.drop()
			running = false
var blocking := false
var block_time := 0.0
## the bow is up: the view is at the shoulder
var aiming := false
var running := false
var riding := false
var home := Vector3.ZERO
var heading := 0.0
var facing := 0.0
## seconds the hero has been in the world
var clock := 0.0
## seconds until a fight is over, and until a blow can land again
var fighting := 0.0
var safe := 0.0

var arms: HeroArms
var sight: HeroAim
var view: HeroView
var feel: HeroFeel
var marks: HeroMarks
var figure: HeroFigure
var techniques: Techniques
var steed: Steed
## the foe the view is held on, or null
var lock_on: Node3D:
	get:
		return sight.held if sight and is_instance_valid(sight.held) else null
	set(f):
		sight.held = f

var _pitch := -0.18
var _dodge_dir := Vector3.ZERO
var _tired := 0.0
var _whole := 0.0 ## seconds until wounds begin to close
var _go := Vector3.ZERO
var _push := Vector3.ZERO
var _falling := 0.0
var _stand := 1.0
var _rolled := -1.0
var _held := ["?", "?"]
## seconds left of the swing now being made
var _swing: float:
	get:
		return arms.dur - arms.at if arms.swinging() or arms.action == "work" else 0.0


func _ready() -> void:
	floor_block_on_wall = false
	arm.add_excluded_object(get_rid())
	arms = HeroArms.new(self)
	sight = HeroAim.new(self)
	marks = HeroMarks.new()
	feel = HeroFeel.new()
	feel.hero = self
	add_child(feel)
	figure = HeroFigure.new()
	body.add_child(figure)
	figure.build(self)
	view = HeroView.new(self)
	# a lantern at the belt, for the dark of a tunnel
	var glow := OmniLight3D.new()
	glow.light_color = Kit.AMBER
	glow.light_energy = 1.1
	glow.omni_range = 6.0
	glow.position = Vector3(0, 1.3, 0)
	add_child(glow)
	Pool.stock("arrow", Shot.arrow, 10)
	Events.view_changed.connect(func(_what: String) -> void: _show_held())
	Pad.action.connect(_on_action)
	set_first_person(false)


func give_starter() -> void:
	var kit: Dictionary = {}
	for s: Array in GameData.starter_items:
		kit[s[0]] = int(s[1])
	Game.ask("gather", {"drops": kit})
	for id: String in ["arm_stump_shield", "wpn_stone_knife"]:
		equip_def(id)


func equip_def(id: String) -> void:
	for s: Dictionary in Game.items():
		if s.def == id:
			Game.ask("equip", {"uid": s.uid})
			return


func forward() -> Vector3:
	return Vector3(sin(heading), 0, cos(heading))


## The way the body stands, which is where a blow goes.
func ahead() -> Vector3:
	return Vector3(sin(facing), 0, cos(facing))


func aim() -> Vector3:
	return -camera.global_basis.z


func eye() -> Vector3:
	return global_position + Vector3.UP * (HeroView.EYE + lift())


## How far the saddle lifts the hero.
func lift() -> float:
	return steed.seat() if riding and steed else 0.0


func tilt() -> float:
	return _pitch


func speed() -> float:
	return Vector2(velocity.x, velocity.z).length()


func family() -> String:
	return weapon().family


func holding_pick() -> bool:
	return family() == "pick"


func set_first_person(on: bool) -> void:
	first_person = on
	figure.see_through_eyes(on)
	body.visible = not on
	view.snap()


## Turns the view: `turn` to the left, `tilt` upward, radians.
func look(turn: float, tilt_: float) -> void:
	heading = wrapf(heading + turn, -PI, PI)
	yaw.rotation.y = heading + PI # a camera looks down its own -Z
	_pitch = clampf(_pitch + tilt_, -1.35, 1.2)
	arm.rotation.x = _pitch


## Turns the hero and the view together.
func face(dir: Vector3) -> void:
	heading = atan2(dir.x, dir.z)
	turn_to(heading)
	look(0, 0)


## The body alone.
func turn_to(way: float) -> void:
	facing = wrapf(way, -PI, PI)


func turn_to_place(at: Vector3) -> void:
	turn_to(atan2(at.x - global_position.x, at.z - global_position.z))


## Which way the hero means to go: the stick, or where the body already stands.
func going() -> float:
	var stick := Pad.move()
	if stick.length() > 0.2:
		var to := from_stick(stick)
		return atan2(to.x, to.z)
	return heading if first_person else facing


func _unhandled_input(e: InputEvent) -> void:
	if not controls:
		return
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		var k := MOUSE * Settings.num("mouse") / 100.0
		look(-e.relative.x * k, -e.relative.y * k)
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
		arms.release_attack()
	if not down or not controls or hp <= 0.0:
		return
	if riding and a in ["attack", "block", "dodge"]:
		return # the steed answers: the hero gets down first
	match a:
		"attack": arms.press_attack()
		"dodge": arms.press_dodge()
		"sprint":
			if not Settings.on("hold_sprint") and Pad.method == "pad":
				running = not running
		"swap": swap()
		"heal": heal()
		"lock": toggle_lock()
		"perspective": set_first_person(not first_person)
		"hotNext": step_hotbar(1)
		"hotPrevious": step_hotbar(-1)


func _physics_process(dt: float) -> void:
	clock += dt
	fighting = maxf(0.0, fighting - dt)
	safe = maxf(0.0, safe - dt)
	_tired = maxf(0.0, _tired - dt)
	_whole = maxf(0.0, _whole - dt)
	var live := controls and hp > 0.0
	var stick := Pad.move() if live else Vector2.ZERO
	if live:
		_look_about(dt)
	sight.follow(dt)
	arms.step(dt, live)
	_guard(live and Pad.held("block"), dt)
	_run(live, stick)
	_move(from_stick(stick).normalized() if stick.length() > 0.08 else Vector3.ZERO, minf(1.0, stick.length()), dt)
	_turn_body(dt)
	_recover(dt)
	view.step(dt)
	body.rotation.y = lerp_angle(body.rotation.y, facing, 1.0 - exp(-22.0 * dt))
	figure.pose(dt)


func _look_about(dt: float) -> void:
	var turn := Pad.look(aiming or blocking)
	if turn != Vector2.ZERO:
		view.idle = 0.0
		look(-turn.x * LOOK_SPEED * dt, turn.y * LOOK_SPEED * 0.62 * dt)
	elif aiming and arms.pressing:
		sight.assist(dt)


func _guard(on: bool, dt: float) -> void:
	aiming = on and family() == "bow" and arms.action != "dodge" and not riding
	on = on and family() != "bow" and arms.yields() and not riding
	if on and arms.action != "":
		arms.give_way() # a guard goes up over a charge, or a swing whose blow is spent
	if on and not blocking:
		var foe := sight.soft(going())
		if foe:
			turn_to_place(foe.global_position)
		elif first_person:
			turn_to(heading)
	block_time = block_time + dt if on and blocking else 0.0
	blocking = on


## L3 starts a run and it lasts until the stick comes back; or the rim of the stick runs, if the player likes it so.
func _run(live: bool, stick: Vector2) -> void:
	var lean := stick.length()
	if Settings.on("hold_sprint") or Pad.method == "keys":
		running = live and Pad.held("sprint")
	if lean < 0.3 or not live:
		running = false
	if Settings.on("edge_run") and live and lock_on == null:
		running = running or lean > RIM
		if lean <= RIM and not Pad.held("sprint"):
			running = false


func _move(want: Vector3, lean: float, dt: float) -> void:
	var ground := is_on_floor()
	var a := arms.action
	var pace := 0.0
	var spent := fighting > 0.0 and stamina <= 5.0
	var run := running and a == "" and not blocking and not aiming and not spent
	if riding:
		pace = steed.pace(lean, (running or lean > RIM) and not spent)
		if pace > GameData.sprint_speed * 1.2 and fighting > 0.0:
			spend(steed.tires() * dt, 0.4)
	elif want != Vector3.ZERO and a != "dodge":
		pace = GameData.sprint_speed if run else GameData.walk_speed * minf(1.0, lean * 1.25)
		match a:
			"": pass
			"charge": pace *= 0.35
			"cast", "hurt", "work": pace *= 0.3
			_: pace *= 0.35 if arms.part() > 0.7 else 0.12
		if blocking or aiming:
			pace = minf(pace, 2.0)
		if techniques:
			pace *= techniques.speed_mul()
		if Game.world and Game.world.water_at(global_position.x, global_position.z) - global_position.y > 0.3:
			pace *= 0.7
		if run and fighting > 0.0:
			spend(RUN_COST * (1.0 - marks.share("sprint")) * dt, 0.4)
	var way := ahead() if riding and pace > 0.0 else want
	# quick to start and quicker to stop; in the air there is little to push against
	_go = _go.lerp(way * pace, 1.0 - exp(-dt * ((10.0 if pace > 0.0 else 14.0) if ground else 2.5)))
	if a == "dodge":
		_go = _dodge_dir * DODGE_SPEED * (1.0 - arms.part() * 0.55)
	velocity.x = _go.x + _push.x
	velocity.z = _go.z + _push.z
	_push *= exp(-dt * 9.0)
	if not ground:
		_falling = maxf(_falling, -velocity.y)
	velocity.y = 0.0 if ground and velocity.y <= 0.0 else velocity.y - GRAVITY * dt
	if ground and is_on_wall() and lean > 0.3 and a in ["", "dodge"]:
		_vault(way)
	move_and_slide()
	if is_on_wall():
		_go = Vector3(velocity.x, 0, velocity.z)
	if is_on_floor() and not ground:
		_land()
	if global_position.y < -20.0:
		global_position = home
		velocity = Vector3.ZERO
		_go = Vector3.ZERO


func _land() -> void:
	if _falling > 5.0:
		feel.land(_falling)
		if _falling > 12.0 and arms.action != "hurt":
			arms.drop()
			arms.start("hurt", 0.3)
	_falling = 0.0


## Something low ahead with room above it: hop onto it, or over it, no higher than it needs.
func _vault(dir: Vector3) -> void:
	if dir == Vector3.ZERO or get_wall_normal().dot(dir) > -0.3:
		return
	for high: float in [0.45, 0.8, FOOT_LIFT]:
		var up := Vector3.UP * high
		if test_move(global_transform, up):
			return
		if not test_move(global_transform.translated(up), dir * 0.5):
			velocity.y = sqrt(2.0 * GRAVITY * (high + 0.1))
			_go = dir * maxf(3.0, _go.length())
			return


func _turn_body(dt: float) -> void:
	var a := arms.action
	var foe := lock_on
	if first_person and not riding:
		facing = heading
	elif riding:
		var stick := Pad.move()
		if stick.length() > 0.1:
			var to := from_stick(stick)
			facing = rotate_toward(facing, atan2(to.x, to.z), steed.turn_rate() * dt)
	elif aiming or (family() == "bow" and a == "charge"):
		facing = rotate_toward(facing, heading, 20.0 * dt)
	elif foe and not (running and a == "") and a not in ["dodge", "hurt"]:
		facing = rotate_toward(facing, atan2(foe.global_position.x - global_position.x, foe.global_position.z - global_position.z), TURN * dt)
	elif a in ["", "charge", "cast"] and not blocking:
		if Vector2(_go.x, _go.z).length() > 0.3:
			facing = rotate_toward(facing, atan2(_go.x, _go.z), TURN * dt)
	elif arms.swinging() and not arms.landed or blocking:
		# a swing or a guard can still be leaned a little toward where the stick points
		if Pad.move().length() > 0.3:
			facing = rotate_toward(facing, going(), 2.5 * dt)


func _recover(dt: float) -> void:
	var fed := _fed()
	if _tired <= 0.0 and not (running and fighting > 0.0):
		stamina = minf(max_stamina(), stamina + (10.0 if blocking else 32.0) * fed.x * dt)
	if fighting <= 0.0 and _whole <= 0.0 and hp > 0.0 and hp < max_hp():
		hp = minf(max_hp(), hp + 2.0 * fed.y * dt)


## What a full or an empty belly does to breath (x) and to closing wounds (y).
func _fed() -> Vector2:
	var food := float(Game.view.get("food", 100.0))
	if food >= 75.0:
		return Vector2(1.1, 1.5)
	if food >= 40.0:
		return Vector2.ONE
	return Vector2(0.85, 0.5) if food >= 15.0 else Vector2(0.7, 0.0)


## Rolls away, or steps if a dagger is held: the way the stick leans, or straight back.
func dodge() -> bool:
	if riding or not arms.open() and arms.action != "hurt":
		return false
	if stamina < DODGE_LEAST:
		Game.say("Out of breath", "plain", 1.2)
		return false
	var stick := Pad.move()
	_dodge_dir = from_stick(stick).normalized() if stick.length() > 0.2 else -ahead()
	var quick: Dictionary = Moves.table().quickstep
	var dagger := family() == "dagger"
	spend(DODGE_COST * (float(quick.staminaMul) if dagger else 1.0) * (1.0 - marks.share("roll")), 0.6)
	var held := arms.pressing
	arms.drop()
	arms.pressing = held
	arms.start("dodge", float(quick.duration) if dagger else DODGE_TIME)
	safe = maxf(safe, float(quick.iframe) if dagger else DODGE_SAFE)
	blocking = false
	if stick.length() > 0.2 and lock_on == null and not first_person and not dagger:
		turn_to(atan2(_dodge_dir.x, _dodge_dir.z))
	return true


## A lean of the stick (x right, y forward) as a way in the world, seen from the camera.
func from_stick(v: Vector2) -> Vector3:
	return forward() * v.y + Vector3(-cos(heading), 0, sin(heading)) * v.x


## Knocked, or carried by its own blow, metres a second at first.
func push(v: Vector3) -> void:
	_push += v


func max_hp() -> float:
	return float(Game.view.get("max_hp", 100))


func max_stamina() -> float:
	return float(Game.view.get("max_stamina", 100))


func max_breath() -> float:
	return 30.0 + 2.0 * (Game.level() - 1)


func dodging() -> bool:
	return arms.action == "dodge" and safe > 0.0


## Draws done, the string goes: an arrow along the view.
func loose(slot: String) -> void:
	var w := weapon()
	var m := Moves.of("bow", slot)
	var reach := float(w.range) + float(m.reach)
	var from := eye() + ahead() * 0.5 + Vector3.DOWN * 0.2
	(Pool.take("arrow") as Shot).loose(from, sight.line(from, reach), float(Moves.table().arrowSpeed), reach, 0.28, 2 if slot == "heavy" else 1, _arrow_met.bind(slot, float(m.dmgMul)))
	Pad.rumble(0.15, 0.55, 0.09)
	feel.kick(0.05)


func _arrow_met(foe: Node3D, slot: String, chain: float) -> void:
	if foe:
		arms.shot(foe, chain * marks.bonus("bow"), slot)
		marks.note("arrow")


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
	# a little into the rock, so the bite is out of the wall and not out of the air in front
	var at := where - normal * 0.3
	var tier := int(weapon().tier)
	var mat := site.field.material_near(site.to_local(where - normal * 0.15))
	var r := site.dig_at(at, DIG_RADIUS, tier)
	# softer rock at the edge of the bite may still give, so it is what was aimed at that decides
	if DigField.bite(mat, tier) <= 0.0:
		Game.say("The rock here goes no deeper." if mat == DigField.BEDROCK else "Your pick skates off the %s. It wants a better one." % DigField.ORE[mat])
	if not r.drops.is_empty():
		var got: Dictionary = Game.realm.ask(Game.member, "gather", {"drops": r.drops})
		Game.refresh("bag")
		if not got.get("left", {}).is_empty():
			Game.say("Your pack is full.")
	mined.emit(r, where)
	Events.mined.emit(r, where)
	return r


## A blow coming in. Returns "dodge", "parry", "block" or "hit".
func take_hit(damage: int, from: Vector3) -> String:
	if hp <= 0.0:
		return "dodge"
	if safe > 0.0:
		# one roll counts once, however many blades it passes through
		if arms.action == "dodge" and clock > _rolled:
			_rolled = clock + 0.6
			marks.note("dodge")
			feel.clean_roll()
			Events.hero_struck.emit(0, "dodge", from)
		return "dodge"
	fighting = 4.0
	var t := Moves.table()
	var guarded := blocking and CombatRules.in_arc(global_position, ahead(), from, 99.0, 1.75)
	if guarded and block_time <= CombatRules.PARRY_WINDOW + marks.share("parry"):
		_parried(from)
		return "parry"
	var n := damage
	var how := "hit"
	if guarded:
		var shield := not Game.equipped("off").is_empty()
		var bare: Dictionary = t.greatBlock if family() == "greatsword" else t.bareBlock
		spend(damage * (0.9 if shield else float(bare.stam)), 0.8)
		if stamina > 0.0:
			how = "block"
			n = CombatRules.strike(damage, false, 1.0, true, true) if shield else maxi(1, roundi(damage * float(bare.cut)))
		else:
			how = "break"
			blocking = false
			Game.say("Guard broken", "bad", 1.5)
	# a greatsword's great blow, once begun, is not turned aside
	var set_on := family() == "greatsword" and arms.action == "heavy" and arms.part() >= float(t.hyper.from)
	n = maxi(1, roundi(n * (float(t.hyper.damage) if set_on else 1.0) * (1.0 - marks.share("guard")) * (1.0 - _armour())))
	if techniques:
		n = techniques.last_stand(hp, n)
	hp = maxf(0.0, hp - n)
	_whole = 6.0
	if not set_on:
		push((global_position - from).slide(Vector3.UP).normalized() * (1.5 if how == "block" else 4.0))
	if hp <= 0.0:
		arms.drop()
	elif how == "break":
		arms.drop()
		arms.start("hurt", float(t.riposte.guardBreak))
	elif how == "hit" and arms.action in ["", "charge", "work"]:
		arms.drop()
		arms.start("hurt", 0.35)
	if how == "block":
		Pad.rumble(0.35, 0.3, 0.1)
		feel.blow(0.2, global_position, 0.0, 0.05)
	else:
		Pad.rumble(minf(1.0, 0.35 + n * 0.02), 0.4, 0.16)
		feel.blow(minf(1.0, 0.4 + n * 0.02), global_position, 0.0, 0.18 + n * 0.01)
	hurt.emit(n, how)
	Events.hero_struck.emit(n, how, from)
	if hp <= 0.0:
		lock_on = null
		died.emit()
	return how


func _parried(from: Vector3) -> void:
	arms.riposte_until = clock + (3.0 if weapon().id == "wpn_finlay_longsword" else float(Moves.table().riposte.window))
	Pad.rumble(0.3, 0.9, 0.09)
	feel.blow(0.7, eye() + ahead() * 0.7, 0.12, 0.15)
	marks.note("parry")
	hurt.emit(0, "parry")
	Events.hero_struck.emit(0, "parry", from)


## The next main-hand item after the one held: a weapon if a pick is held, else a pick.
func swap() -> void:
	_next_main(1, func(d: Dictionary) -> bool: return (d.family == "pick") != holding_pick(), Game.items().size())


func step_hotbar(way: int) -> void:
	_next_main(way, func(_d: Dictionary) -> bool: return true, mini(Inventory.HOTBAR, Game.items().size()))


func _next_main(way: int, want: Callable, n: int) -> void:
	var all := Game.items()
	var at := 0
	for i in n:
		if all[i].equipped and GameData.item(all[i].def).get("slot", "") == "main":
			at = i
	for k in range(1, n + 1):
		var i := posmod(at + way * k, n)
		var d := GameData.item(all[i].def)
		if d.get("slot", "") == "main" and not all[i].equipped and want.call(d):
			Game.ask("equip", {"uid": all[i].uid})
			return


func heal() -> bool:
	if hp >= max_hp():
		return false
	for s: Dictionary in Game.items():
		var d := GameData.item(s.def)
		if d.get("kind", "") == "consumable" and d.heal > 0:
			return use(s.uid)
	Game.say("Nothing to heal with.")
	return false


## Eats, drinks or binds one of a stack.
func use(uid: String) -> bool:
	Game.realm.ask(Game.member, "save_health", {"hp": hp})
	var r: Dictionary = Game.realm.ask(Game.member, "use", {"uid": uid})
	if r.has("error"):
		Game.say(r.error)
		return false
	hp = float(r.get("hp", hp))
	Game.refresh("bag")
	return true


## One blow at a tree, a stone or a bush, this many seconds long. What it yields is the world's business.
func work_swing(seconds: float) -> void:
	if arms.open():
		var held := arms.pressing
		arms.drop()
		arms.pressing = held
		arms.start("work", seconds, 0.5, func() -> void:
			Pad.rumble(0.35, 0.3, 0.07)
			feel.kick(0.06))


func toggle_lock() -> void:
	sight.toggle()


func revive() -> void:
	hp = max_hp()
	stamina = max_stamina()
	breath = max_breath()
	arms.drop()
	fighting = 0.0
	velocity = Vector3.ZERO
	_go = Vector3.ZERO
	_push = Vector3.ZERO
	global_position = home
	view.snap()


func weapon() -> Dictionary:
	var w := Game.equipped("main")
	return w if not w.is_empty() else GameData.item("wpn_fists")


func spend(n: float, wait: float) -> void:
	stamina = maxf(0.0, stamina - n)
	_tired = maxf(_tired, wait)


## The share of a blow that armour takes: sixty defence halves it.
func _armour() -> float:
	var n := 0.0
	for slot: String in ["head", "chest", "hands", "legs", "feet"]:
		n += float(Game.equipped(slot).get("defence", 0))
	return n / (n + 60.0)


func _show_held() -> void:
	var main := Game.equipped("main")
	var off := Game.equipped("off")
	var now := [main.get("id", ""), off.get("id", "")]
	if now != _held:
		_held = now
		arms.changed()
		figure.wear(main, off)


func to_data() -> Dictionary:
	return {"pos": [global_position.x, global_position.y, global_position.z], "heading": heading, "hp": hp, "first": first_person, "breath": breath}


func from_data(d: Dictionary) -> void:
	var p: Array = d.get("pos", [])
	if p.size() == 3:
		global_position = Vector3(p[0], p[1], p[2])
	heading = float(d.get("heading", 0.0))
	turn_to(heading)
	look(0, 0)
	hp = clampf(float(d.get("hp", 100.0)), 1.0, max_hp())
	_whole = 6.0
	stamina = max_stamina()
	breath = clampf(float(d.get("breath", max_breath())), 0.0, max_breath())
	set_first_person(bool(d.get("first", false)))
