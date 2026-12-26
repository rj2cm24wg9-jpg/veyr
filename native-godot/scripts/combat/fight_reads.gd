class_name FightReads
extends Node
## What a fight tells the player, as in the web game (combat/hero-guard.ts, parry-cue.ts, cues.ts): when to raise the shield, that
## a parry has opened the foe, what the answer did, why a guard failed, and what the fight paid. FightSigns draws it.
## It only reads the hero and the foes. `Player` has no feel of its own for a blow, so that is given here too; `Hero` has its own.

const HERO := {"feel": {"hold": 0.055, "shake": 0.1}, "riposte": {"hold": 0.12, "shake": 0.26, "motes": 26}} ## cues.ts
const CHEST := Vector3(0, 1.3, 0)
const FLINCH := 0.16 ## seconds a struck foe rocks back, to be seen only
const ROCK := 0.22
const MOST := 0.025 / 0.08 ## past this the view shakes no harder, whatever the blow (Game.ts, jolt)

static var read: Dictionary = GameData.table("guard").hero_guard
static var cue: Dictionary = GameData.table("guard").parry_cue
static var window: float = GameData.table("combat").riposte.RIPOSTE_WINDOW

var signs := FightSigns.new()

var _main: Main
var _him: Node3D ## Player, or the web game's Hero under its names
var _clock := 0.0
var _parried := -99.0
var _landed := -99.0
var _times := 1.0
var _missed := -99.0
var _why: Array = []
var _raised := -99.0
var _up := false
var _aimed := -99.0 ## when a blow was last in the air for us
var _until := 0.0
var _rocked: Dictionary[SliceFoe, float] = {}
var _xp := 0
var _paid := -99.0
var _told := -99.0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS # a menu stops the game, and what is drawn here has to go from under it
	_main = get_parent()
	_him = _main.player
	_main.hud.add_sign(signs)
	_him.connect(&"hurt_shown" if _him.has_signal(&"hurt_shown") else &"hurt", _on_met)
	if _him is Player:
		(_him as Player).struck.connect(_on_struck)
	_main.child_entered_tree.connect(func(n: Node) -> void:
		if n is SliceFoe:
			(n as SliceFoe).fell.connect(_on_fell))
	Foes.slain.connect(_on_slain)


# ------------------------------------------------------------------ what happens

func _on_met(n: int, how: String) -> void:
	match how:
		"parry":
			_parried = _clock
			_missed = -99.0
		"block":
			if _clock - _raised < float(read.TRIED):
				_miss("early")
		"hit":
			if n >= 3 and _clock - _aimed < float(read.LATE.parry):
				_miss("struck")
	if _him is Player:
		_feel(n, how)


func _miss(how: String) -> void:
	_why = read.WHY.parry[how]
	_missed = _clock


func _won(times: float) -> void:
	_landed = _clock
	_times = times


func _on_fell(f: SliceFoe) -> void:
	_rocked.erase(f)
	if f.boss_id: # a boss's pay has words of its own
		return
	_xp += int(GameData.foes[f.kind].xp)
	_paid = _clock


func _on_slain(f: Foe, by_us: bool) -> void:
	if by_us:
		_xp += int(GameData.foes.get(f.kind, {}).get("xp", 0))
		_paid = _clock


# ------------------------------------------------------------------ each frame

func _physics_process(dt: float) -> void:
	if get_tree().paused:
		return
	_clock += dt
	var guard: bool = _him.blocking
	if guard and not _up:
		_raised = _clock
	_up = guard
	_watch_hero()
	for f: SliceFoe in _rocked.keys():
		_rocked[f] -= dt
		if not is_instance_valid(f) or not f.alive():
			_rocked.erase(f)
			continue
		f._body.position.z = ROCK * maxf(0.0, _rocked[f] / FLINCH)
		if _rocked[f] <= 0.0:
			_rocked.erase(f)


## `Hero` keeps its riposte to itself: open until a moment, and nought once a blow has spent it.
func _watch_hero() -> void:
	if not _him is Hero:
		return
	var until := (_him as Hero)._riposte_until
	if until == 0.0 and _until > 0.0 and _clock - _parried <= window + 0.05:
		_won(2.0 if (_him as Hero).outfit.family() == "sword" else 1.6)
	_until = until


func _process(_dt: float) -> void:
	var shown: bool = _main.hud.screen == "" and _him.hp > 0.0
	signs.visible = shown
	if not shown:
		return
	signs.stars = stars()
	signs.tell(line())
	if _him is Player: # its camera knows nothing of Fx.shake
		var jolt := minf(MOST, Fx.shake) * 0.3
		_him.camera.h_offset = randf_range(-jolt, jolt)
		_him.camera.v_offset = randf_range(-jolt, jolt)


## Every blow in the air that would reach us: where its star stands, and 0 to 1 how far it has closed. Whole, a shield raised parries.
func stars() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f.state != SliceFoe.TELL or out.size() >= int(cue.FOES) or not _threatens(f):
			continue
		_aimed = _clock
		var k := closing(float(f._hit.tell) - f._clock)
		if k > 0.0:
			var to: Vector3 = (_him.global_position - f.global_position) * Vector3(1, 0, 1)
			out.append({"at": f.global_position + to.normalized() * 0.45 + Vector3(0, 1.05, 0), "closed": k})
	for f in Foes.all:
		if out.size() >= int(cue.FOES):
			break
		var left := _comes_in(f)
		if left < 0.0:
			continue
		_aimed = _clock
		var k := closing(left)
		if k > 0.0:
			var to: Vector3 = (_him.global_position - f.global_position) * Vector3(1, 0, 1)
			out.append({"at": f.global_position + to.normalized() * (f.radius + 0.1) + Vector3(0, 1.05, 0), "closed": k})
	return out


## Seconds until a blow of the land's own foes reaches us, or -1 for none a raised shield would parry (parry-cue.ts, readTell):
## shots and spells, which have a colour of their own, fall on a marked spot whoever stands there.
func _comes_in(f: Foe) -> float:
	if not f.alive or not f.state in [Foe.TELL, Foe.ACTIVE] or f.atk.is_empty() or f.atk.has("color") or f.atk.get("target", false) \
			or absf(_him.global_position.y - f.global_position.y) >= 2.5:
		return -1.0
	var here := Vector2(_him.global_position.x, _him.global_position.z)
	var off := here - f._origin()
	var d := off.length()
	var shape := int(f.atk.shape)
	if d >= float(f.atk.size) + 0.8:
		return -1.0
	if shape != 0 and d >= 0.6:
		var ahead := off.dot(Vector2(sin(f.yaw), cos(f.yaw))) / d
		if (ahead <= 0.0 or d * sqrt(1.0 - minf(1.0, ahead * ahead)) >= float(f.atk.get("width", 0.7)) + 0.8) if shape == 2 else ahead <= 0.5:
			return -1.0
	if shape != 2 or not (f.kind in ["horse", "wolf"] or f.atk.get("body", false)):
		return f.t if f.state == Foe.TELL else -1.0
	# a beast that strikes with its whole body hurts when it reaches us, not when its mark is full
	if f.state == Foe.ACTIVE:
		return -1.0 if f._spent else _flight(f, d)
	var air := _flight(f, d)
	return -1.0 if air < 0.0 else f.t + air


## Seconds from the leap until it reaches somebody `d` away, or -1 if it falls short (parry-cue.ts, flight).
static func _flight(f: Foe, d: float) -> float:
	const STEP := 1.0 / 60.0
	var v := 0.0
	var x := 0.0
	var at := 0.0
	while at < float(f.atk.active):
		if d - x < f.radius + 0.75:
			return at
		v = minf(float(f.atk.lunge), v + float(f.atk.lunge) * 8.0 * STEP)
		x += v * STEP
		v *= exp(-2.0 * STEP)
		at += STEP
	return -1.0


static func closing(left: float) -> float:
	var whole: float = read.PARRY_WINDOW
	return 1.0 if left <= whole else maxf(0.0, 1.0 - (left - whole) / float(cue.LEAD))


func _threatens(f: SliceFoe) -> bool:
	return absf(_him.global_position.y - f.global_position.y) < 2.0 \
		and CombatRules.in_arc(f.global_position, f._look, _him.global_position, float(f._hit.size) + 0.8, PI / 3)


## What the plaque says now: {tone, title, note, fill}, or {} for nothing. The words and times are the web game's.
func line() -> Dictionary:
	if _missed > maxf(_parried, _landed) and _clock - _missed < float(read.ERRED):
		return {"tone": "miss", "title": _why[0], "note": _why[1], "fill": -1.0}
	var since := _clock - _parried
	if _landed >= _parried and _clock - _landed < float(read.LANDED):
		return {"tone": "won", "title": "Riposte ×%s" % String.num(_times, 1).trim_suffix(".0"), "note": "", "fill": -1.0}
	if _landed < _parried and since < window:
		return {"tone": "open", "title": "Strike now", "note": "Parried: your next light blow hits harder", "fill": 1.0 - since / window}
	if _landed < _parried and since < float(read.TOLD):
		return {"tone": "mark", "title": "Parried", "note": "", "fill": -1.0}
	return _spoils()


## What the fight paid, once the blows have stopped.
func _spoils() -> Dictionary:
	if _xp == 0:
		return {}
	if _clock - _aimed < float(read.QUIET):
		_told = -99.0
		return {}
	if _told < 0.0:
		if _clock - _paid < float(read.FALLING):
			return {}
		_told = _clock
	_told = maxf(_told, _paid)
	if _clock - _told >= float(read.STANDS):
		_xp = 0
		_told = -99.0
		return {}
	return {"tone": "won", "title": "Spoils", "note": "+%d XP" % _xp, "fill": -1.0}


# ------------------------------------------------------------------ the feel of it, for Player: the web game's numbers

func _on_struck(f: SliceFoe, n: int, times: float) -> void:
	var answer := times > 1.0
	if answer:
		_won(times)
	var how: Dictionary = HERO.riposte if answer else HERO.feel
	Fx.number(str(n), f.global_position + Vector3(0, float(f._def.height) + 0.55, 0), "crit" if answer else "dmg")
	if answer:
		Fx.burst(how.motes, f.global_position + CHEST, 6.0, Color("ffa62e"), 0.4, 0.2, 2.0, 5.0)
	_hold(how.hold)
	Fx.shake_by(how.shake)
	Pad.rumble(0.25 if answer else 0.12, 0.7 if answer else 0.4, 0.12 if answer else 0.07)
	if f.alive() and not f.boss_id:
		_rocked[f] = FLINCH


func _feel(n: int, how: String) -> void:
	var ahead: Vector3 = _him.global_position + (_him as Player).forward() * 0.7 + CHEST
	match how:
		"parry":
			Fx.burst(20, ahead, 6.0, Color("fff0c0"), 0.4, 0.2)
			_hold(0.12)
			Fx.shake_by(0.15)
			Pad.rumble(0.3, 0.9, 0.09)
		"block":
			Fx.burst(8, ahead, 3.0, Color("ffe0b0"), 0.3, 0.15)
			Fx.shake_by(0.03)
			Pad.rumble(0.3, 0.2, 0.08)
		"hit":
			Fx.flash(Color("8a1010"), minf(0.35, 0.12 + n * 0.01))
			Fx.shake_by(minf(1.0, 0.18 + n * 0.01))
			Pad.rumble(minf(1.0, 0.35 + n * 0.02), 0.4, 0.16)
	if n > 0:
		Fx.number("−%d" % n, _him.global_position + Vector3(0, 2.0, 0), "hurt")


## One console's clock may not stop for the others.
func _hold(seconds: float) -> void:
	if not Net.shared():
		Fx.hold(seconds)
