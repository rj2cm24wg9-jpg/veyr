class_name FoeSound
extends Node
## What one SliceFoe sounds like, from where it stands. A goblin shrieks when it sees somebody, snarls before a blow,
## swings, and has a last cry; its steps are heard. Cookie is a toy and nothing about him breathes: he rings to call, his
## key ticks before the peck, his beak squeaks. The night kinds cry in their own voices (web mobs.ts: the cry
## its kind carries, creatureTell, creatureStrike, die), so a warg is never heard as a goblin. It is a child of
## the foe and only reads it. (foes/foe.gd makes its own.)
## The web game has the shriek, the swing, the blow, the bell and the squeak. The rest is asked for by the design notes and
## the audio brief: a wind-up that can be heard, movement, a death.

## A body reaches the ground this long after it falls (combat/foe.gd).
const FALLS := 0.45
## On a guest's console our own blow is heard at once; the host's word on it comes within this long.
const ANSWER := 0.5
## At the end of its leash a foe turns back and comes on again many times a second (combat/foe.gd): only one that had been
## calm for so long has seen somebody anew.
const CALM := 5.0
## Seconds from one tick of Cookie's key to the next.
const KEY := 0.13
## An ember that bursts so near was thrown at this foe.
const SCORCHED := 3.0

var foe: SliceFoe

var _feet: VillageSound.Feet
var _state := SliceFoe.IDLE
var _hp := 0.0
var _most := 0.0
var _phase := 1
var _struck := false
var _answer := 0.0
var _down := 0.0
var _calm := CALM
var _tick := 0.0
var _burnt := INF ## seconds since an ember burst on it
var _move := ""
var _dizzy := false
var _spin_s := 0.0


func _ready() -> void:
	foe = get_parent()
	var main := foe.get_parent() as Main
	_feet = VillageSound.Feet.new("foe:%d" % foe.get_instance_id(), main.world if main else null)
	_state = foe.state
	_hp = foe.hp
	_most = foe.max_hp
	_phase = VillageSound._phase(foe)
	foe.asked.connect(func(_foe: SliceFoe, _damage: int, _from: Vector3) -> void:
		_struck = true)
	Sound.heard.connect(_on_heard)


func _exit_tree() -> void:
	Sound.forget(_feet.id)


func _on_heard(cue: StringName, at: Variant) -> void:
	if cue == &"burn" and (at == null or foe.global_position.distance_to(at) < SCORCHED): # our own is told without a place
		_burnt = 0.0


func _process(dt: float) -> void:
	var at := foe.global_position
	var mouth := at + Vector3.UP * float(foe._def.height) * 0.8
	_wounds(dt, mouth)
	if foe.kind == "cookie":
		_cookie(dt, mouth)
	elif foe.kind == "bram": # his blows sound from combat/bram.gd; here are his steps
		if foe.alive():
			_feet.go(at, foe.state != SliceFoe.STRIKE, 1.0)
	else:
		if foe.state != _state:
			if foe.kind in ["soldier", "mouse"]:
				_toy(mouth)
			elif foe.kind in NightDirector.KINDS:
				_night(at, mouth)
			else:
				_goblin(at, mouth)
		if foe.alive(): # one that the host moves, or that nobody has woken yet, never touches the ground here
			_feet.go(at, foe.puppet or foe.is_on_floor() or not foe.is_physics_processing(), 0.7)
	_calm = _calm + dt if foe.state == SliceFoe.IDLE else 0.0
	_state = foe.state
	if not foe.alive() and _down < FALLS:
		_down += dt
		if _down >= FALLS:
			Sound.play(&"thud", at, 1.0 if foe.kind == "cookie" else 0.6, 0.85 if foe.kind == "cookie" else 1.25)


func _wounds(dt: float, mouth: Vector3) -> void:
	_answer -= dt
	# a boss has less health again when a friend leaves: that is no wound
	var told := foe.hp < _hp and is_equal_approx(foe.max_hp, _most)
	if (_struck or told and _answer <= 0.0) and _burnt > 0.1: # the ember has a sound of its own
		Sound.hit(false, mouth)
	_burnt += dt
	if _struck:
		_answer = ANSWER
	elif told:
		_answer = 0.0
	_struck = false
	_hp = foe.hp
	_most = foe.max_hp


func _goblin(at: Vector3, mouth: Vector3) -> void:
	match foe.state:
		SliceFoe.CHASE:
			if _calm >= CALM:
				Sound.cry("shriek", mouth)
		SliceFoe.TELL:
			Sound.play(&"growl", mouth, 0.7, 1.5)
		SliceFoe.STRIKE:
			Sound.swing(false, at + Vector3.UP * 0.8)
		SliceFoe.DEAD:
			Sound.play(&"shriek", mouth, 0.8, 0.72)


## A night kind in its own voice (web mobs.ts): it cries what its kind carries when it sees somebody — the warg's
## howl is named over it, as the web game names it — and before a blow only where the web game warns: spider and
## bat and ooze in their cry, the archer's bowstring drawn, a hound's growl. The bear's one blow here is its swipe,
## which the web game does not roar for; the wraith wails only when it comes and when it blinks to your
## flank. The archer's arrow twangs; a hound yelps as it falls; the rest fall silent, as there.
func _night(at: Vector3, mouth: Vector3) -> void:
	var cry: String = GameData.foe(foe.kind).get("cry", "")
	match foe.state:
		SliceFoe.CHASE:
			if _calm >= CALM and cry != "":
				Sound.cry(cry, mouth)
				if foe.kind == "warg":
					Fx.number("Howl", at + Vector3.UP * (float(foe._def.height) + 0.8), "info")
		SliceFoe.TELL:
			if foe.kind == "skel_archer":
				Sound.play(&"draw", mouth)
			elif foe.kind in ["warg", "gravewolf"]:
				Sound.play(&"growl", mouth)
			elif foe.kind == "wraith" and foe.blinked:
				Sound.cry(cry, mouth) # it blinked to your flank: the wail is the warning
			elif cry in ["chitter", "screech", "gurgle"]:
				Sound.cry(cry, mouth)
		SliceFoe.STRIKE:
			if foe.kind == "skel_archer":
				Sound.play(&"twang", mouth)
			else:
				Sound.swing(false, at + Vector3.UP * 0.8)
		SliceFoe.DEAD:
			if foe.kind in ["warg", "gravewolf"]:
				Sound.play(&"yelp", mouth)


## What Cookie calls out of the box is tin and springs.
func _toy(mouth: Vector3) -> void:
	match foe.state:
		SliceFoe.TELL, SliceFoe.STRIKE:
			Sound.play(&"clack", mouth, 0.5, 1.3)
		SliceFoe.DEAD:
			Sound.play(&"clack", mouth, 0.8, 0.7)


func _cookie(dt: float, mouth: Vector3) -> void:
	var boss := foe as BossFoe
	var move: String = boss.move if boss else ""
	if foe.state == SliceFoe.TELL:
		_tick -= dt
		if _tick <= 0.0:
			_tick += KEY
			Sound.play(&"clack", mouth, 0.5, 1.6)
	else:
		_tick = 0.0
	# a move beginning is heard as itself, so the tell can be read by ear
	if move != _move and foe.state == SliceFoe.TELL:
		match move:
			"call": Sound.bell(0.35, 880.0, mouth) # he rings for his toys
			# tin and springs only: the beak squeaks on the strike, and a toy has no arm to swing
			"slide": Sound.play(&"clack", mouth, 0.7, 0.8)
			"spin": Sound.play(&"clack", mouth, 0.6, 1.2)
			"beam": Sound.bell(0.15, 880.0, mouth)
			"slam": Sound.play(&"clack", mouth, 0.8, 0.65)
	if foe.state == SliceFoe.STRIKE and move == "spin":
		_spin_s -= dt
		if _spin_s <= 0.0:
			_spin_s += 0.45 # the move's own every
			Sound.play(&"clack", mouth, 0.6, 1.2)
	else:
		_spin_s = 0.0
	if foe.state != _state:
		if foe.state == SliceFoe.CHASE and _calm >= CALM:
			Sound.bell(0.2, 660.0, mouth)
		elif foe.state == SliceFoe.STRIKE:
			match move:
				"slide":
					Sound.play(&"thud", mouth, 0.7, 0.9)
					Sound.play(&"clack", mouth, 0.7, 0.7)
				"beam": Sound.play(&"burn", mouth, 0.8, 1.0)
				"slam": Sound.play(&"thud", mouth, 0.9, 0.8)
				_: Sound.play(&"squeak", mouth)
		elif foe.state == SliceFoe.DEAD:
			Sound.play(&"squeak", mouth, 0.9, 0.6)
			Sound.play(&"clack", mouth, 0.8, 0.7)
	var dizzy: bool = boss.dizzy if boss else false
	if dizzy and not _dizzy:
		Sound.play(&"squeak", mouth, 0.8, 0.75) # springs running down: strike now
	_dizzy = dizzy
	_move = move
	var now := VillageSound._phase(foe)
	if now > _phase and foe.alive():
		Sound.play(&"squeak", mouth)
	_phase = now
