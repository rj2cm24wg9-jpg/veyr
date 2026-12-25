class_name Duelist
extends Boss
## A boss who stands like a man and fights with one great weapon: runs of blows, a rush down a lane, a leap. Bram, Finlay,
## Stevie and the Grave King are all built on it (web/src/game/play/bosses/bram.ts and finlay.ts).

## how many blows in a run, by phase
var runs: Array = [0, 2, 3, 4]
## added to its blows in each phase
var harder: Array = [0, 0, 2, 2]
## when it may rush and leap
var rush_from := 1
var leap_from := 2
## a heavy blow chips this; broken, it staggers. From bosstune.ts, {} for none
var poise: Dictionary = {}

var arm: Node3D
var off_arm: Node3D
var skull: Node3D
var _blow_n := 0
var _run := 2
var _bar := 0.0
var _bar_shut := 0.0
var _bar_rest := 0.0
var _side := 1.0


## The three first blows and the last of a run, which is longer and narrower.
func blows(dmg: Array, first: float, then: float) -> void:
	for i in 4:
		table["cut%d" % i] = {"how": How.STRIKE, "tell": first if i == 0 else then, "lock": 0.7, "turn": 5.0, "r": 3.1, "half": 1.05, "time": 0.3, "dmg": dmg[mini(i, dmg.size() - 1)], "knock": 1.6}
		table["last%d" % i] = {"how": How.STRIKE, "tell": then, "lock": 0.7, "turn": 5.0, "r": 3.4, "half": 0.75, "time": 0.3, "dmg": dmg[mini(i, dmg.size() - 1)], "knock": 2.8}


func _next(far: float) -> String:
	var r := randf()
	pause = 0.35 # nothing fits yet: look again shortly
	if phase >= rush_from and far > 5.0 and far < 14.0 and r < 0.45:
		return "rush"
	if phase >= leap_from and far > 3.5 and far < 13.0 and r >= 0.45 and r < 0.8:
		return "leap"
	if far < 3.4:
		_blow_n = 0
		_run = runs[phase]
		return "cut0"
	return ""


## It holds its range and circles you; the rush and the leap decide from there.
func _feet(far: float, dt: float) -> void:
	if randf() < dt * 0.4:
		_side = -_side
	if far > 13.0 or (far > near and far < 5.5) or phase < rush_from:
		super(far, dt)
	else:
		_speed_now = 1.2
		var way := Vector3(-cos(yaw), 0, sin(yaw)) * _side
		global_position = _inside(global_position + way * 1.2 * dt + forward() * 0.5 * dt, size.x + 0.4)


func _tell(k: float, dt: float) -> void:
	if move_id.begins_with("cut") or move_id.begins_with("last"):
		if k < 0.6 and span(foe_now.global_position - global_position) > 2.4:
			forward_by(2.2, dt)
	super(k, dt)


func _after(mv: Dictionary) -> void:
	if move_id.begins_with("cut"):
		_blow_n += 1
		use_move(("last%d" if _blow_n >= _run - 1 else "cut%d") % mini(_blow_n, 3))
		return
	if move_id.begins_with("last") and phase >= 2 and randf() < 0.35 and span(foe_now.global_position - global_position) > 4.0:
		use_move("rush")
		return
	if move_id.begins_with("last"):
		recover([0.0, 0.6, 0.35, 0.25][phase])
		return
	super(mv)


func hurt(f: Node3D, mv: Dictionary) -> String:
	return _give(f, (float(mv.dmg) + float(harder[phase])) * float(_tune.get("dmg", 1.0)) * might(), str(mv.get("guard", "parry")), float(mv.get("knock", 1.5)), global_position)


func _felt(_n: int, how: String, _behind: bool) -> void:
	if poise.is_empty() or _bar_shut > 0.0 or moment == "open":
		return
	_bar_rest = 0.0
	_bar = minf(_bar_most(), _bar) - float(poise.heavy if how in ["heavy", "blunt"] else poise.light)
	if _bar <= 0.0 and moment != "blow":
		_bar = _bar_most()
		_bar_shut = float(poise.immune)
		word("Poise broken!", 1.4)
		open_up(float(poise.stagger))


func _bar_most() -> float:
	return float(poise.max) * (1.0 + float(poise.grow) * (phase - 1))


func _fight(dt: float) -> void:
	if poise.is_empty():
		return
	_bar_shut -= dt
	_bar_rest += dt
	if _bar_rest > float(poise.regenAfter):
		_bar = minf(_bar_most(), _bar + float(poise.regen) * dt)


func _tidy() -> void:
	_bar = _bar_most() if not poise.is_empty() else 0.0
	_bar_shut = 0.0


# ------------------------------------------------------------------ a body

## Boots, a long coat, a broad chest, a head and two arms; `tall` is to the crown. What it wears is up to each boss.
func body(tall: float, broad: float, coat: Color, cloth: Color, skin: Color) -> void:
	var u := tall / 2.0
	for s: float in [-1.0, 1.0]:
		Kit.put(figure, Kit.box(Vector3(0.24, 0.9, 0.28) * u), Vector3(s * 0.19 * broad, 0.45, 0) * u, cloth)
		Kit.put(figure, Kit.box(Vector3(0.27, 0.16, 0.42) * u), Vector3(s * 0.19 * broad, 0.08, 0.06) * u, Kit.SOOT)
	Kit.put(figure, Kit.tube(0.27 * broad * u, 0.43 * broad * u, 0.85 * u, 10), Vector3(0, 0.75, -0.03) * u, coat)
	Kit.put(figure, Kit.tube(0.36 * broad * u, 0.27 * broad * u, 0.62 * u, 10), Vector3(0, 1.32, 0) * u, coat.lightened(0.06))
	Kit.put(figure, Kit.tube(0.29 * broad * u, 0.3 * broad * u, 0.1 * u, 10), Vector3(0, 1.02, 0) * u, Kit.GOLD)
	skull = Node3D.new()
	skull.position = Vector3(0, 1.66, 0.02) * u
	figure.add_child(skull)
	Kit.put(skull, Kit.ball(0.19 * u), Vector3(0, 0.14, 0.02) * u, skin)
	for s: float in [-1.0, 1.0]:
		Kit.put(skull, Kit.ball(0.03 * u), Vector3(s * 0.075, 0.17, 0.185) * u, Kit.AMBER, Vector3.ZERO, 2.2)
		var a := Node3D.new()
		a.position = Vector3(s * 0.42 * broad, 1.52, 0) * u
		figure.add_child(a)
		Kit.put(a, Kit.ball(0.17 * u), Vector3.ZERO, coat)
		Kit.put(a, Kit.tube(0.11 * u, 0.09 * u, 0.72 * u, 8), Vector3(0, -0.38, 0) * u, coat.lightened(0.04))
		Kit.put(a, Kit.ball(0.1 * u), Vector3(0, -0.76, 0) * u, skin)
		if s < 0.0: # its own right hand, facing +Z
			arm = a
		else:
			off_arm = a


## The hand that holds the weapon: +Z runs along the weapon.
func hand(tall: float) -> Node3D:
	var h := Node3D.new()
	h.position = Vector3(0, -0.76, 0) * tall / 2.0
	arm.add_child(h)
	return h


func _pose(k: float, dt: float) -> void:
	var step := sin(clock * 6.0) if _speed_now > 0.0 else 0.0
	var lean := Vector3(0.05, 0, step * 0.05)
	var up := -0.55 + step * 0.1
	var off := -0.3 - step * 0.25
	var drop := 0.0
	var nod := 0.0
	match moment:
		"asleep":
			up = 0.0
			off = 0.0
			nod = 0.45
		"intro":
			nod = 0.45 * (1.0 - k)
			up = -1.6 * sin(PI * k)
		"tell":
			lean = Vector3(-0.22 * k, (0.9 if _blow_n % 2 == 0 else -0.9) * k, 0)
			up = lerpf(-0.8, -2.9, k)
			off = -1.2 * k
			if move_id == "rush":
				lean = Vector3(0.45 * k, 0.5 * k, 0)
				up = lerpf(-0.6, 0.9, k)
			elif move_id == "leap":
				lean = Vector3(0.3 * k, 0, 0)
				drop = -0.35 * k
				up = -2.9 * k
		"blow":
			var swung := minf(1.0, k * 3.0)
			lean = Vector3(0.35, lerpf(0.9 if _blow_n % 2 == 0 else -0.9, -0.5 if _blow_n % 2 == 0 else 0.5, swung), 0)
			up = lerpf(-2.9, -0.75, swung)
			if move_id == "rush":
				lean = Vector3(0.6, 0, 0)
				up = -1.5
			elif move_id == "leap":
				lean = Vector3(0.4 * k, 0, 0)
				up = lerpf(-3.0, -0.8, k * k)
		"open":
			drop = -0.38
			lean = Vector3(0.4, 0, sin(clock * 3.0) * 0.06)
			nod = 0.5
			up = -0.5
		"change":
			lean = Vector3(-0.3, 0, sin(clock * 40.0) * 0.02)
			up = -2.6
			off = -2.6
			nod = -0.4
		"fallen": # one knee, the weapon planted, head bowed
			drop = -0.5 * minf(1.0, k * 3.0)
			lean = Vector3(0.3 * minf(1.0, k * 3.0), 0, 0)
			nod = 0.7 * k
			up = -0.35
			off = -0.2
		_:
			var own := _own_pose(k)
			if not own.is_empty():
				lean = own.get("lean", lean)
				up = own.get("up", up)
				off = own.get("off", off)
				nod = own.get("nod", nod)
	var e := minf(1.0, dt * (22.0 if moment == "blow" else 12.0))
	figure.rotation = figure.rotation.lerp(lean, e)
	figure.position.y = lerpf(figure.position.y, drop * size.y * 0.5, e)
	arm.rotation.x = lerpf(arm.rotation.x, up, e)
	off_arm.rotation.x = lerpf(off_arm.rotation.x, off, e)
	skull.rotation.x = lerpf(skull.rotation.x, nod, e)


## How it stands in a moment of its own: any of {lean, up, off, nod}.
func _own_pose(_k: float) -> Dictionary:
	return {}
