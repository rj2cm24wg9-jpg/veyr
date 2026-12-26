class_name Rescue
extends Node
## Down, not dead, while a friend is about. A hero whose health is gone lies where they fell. A friend within reach holds the
## button for three seconds and they stand again; or the time runs out, or they choose to wake in the village.
## The host decides who lies there and who may help (Downed). Each console looks after its own hero: it stands up when told
## to, and wakes by itself when no word comes any more. Numbers: the notes' (Combat, 18.2); words: the web game's (Game.ts).

const NEAR := 2.6 ## the web offers it this near. The rule allows 3 m, so that a last step still on its way is no refusal
const STAY := 1.0 ## a rescuer who moves further than this has let go
const HURT_MORE := 1.25 ## a blow is worse for whoever kneels
const A_MOMENT := 0.8 ## before a button wakes us: it was pressed for the fight
const PATIENCE := 2.0 ## how long after our time is out we wait for the host to say so
const LIE := 2.5 ## as long as a fall alone lasts
const SPARE := 0.05 ## knelt a little over, so that the host's clock has it too
const STILL := 1.0 ## metres a second: slower than this is standing, and one can kneel
const GOLD := Color("ffd28a")
const REFUSED := {
	"cooldown": "You have only just pulled %s up.", "pool": "No more can be pulled up in this fight.", "far": "Get closer to %s.",
}

var coop: Coop
var rule := Downed.new() ## the host's
## What the host last told of everybody who lies there (Downed.lying), run on from then.
var lying: Dictionary = {}
var down := false
var whole := Downed.BLEED[0] ## the seconds we had when we fell
var helping := 0 ## whom we kneel by, or are about to

var _left := 0.0
var _lain := 0.0
var _known := false ## the host has heard that we fell
var _knelt := -1.0 ## seconds we have knelt, below 0 until the host lets us
var _need := 0.0
var _asked := false ## for the end of it
var _again := 0.0 ## seconds until we ask once more, the host's clock being behind ours
var _from := Vector3.ZERO
var _press := false ## the button went down and nobody has been knelt by for it yet
var _view := FriendHud.new()


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_view.rescue = self
	add_child(_view)
	coop.main.player.hurt.connect(func(n: int, _how: String) -> void:
		if helping and n > 0 and not _asked:
			_let_go("Your hands are knocked from them."))
	Pad.action.connect(_on_action)


## A button pressed a moment too soon, in the middle of a swing or on the way there, counts as long as it is held.
func _on_action(a: String, on: bool) -> void:
	if a == "interact":
		_press = on and helping == 0 and coop.main.player.controls


## Our own hero's health is gone.
func fall() -> void:
	_let_go()
	down = true
	whole = Downed.BLEED[0]
	_left = whole
	_lain = 0.0
	_known = false
	if coop.main.hud.screen:
		_say_fallen()
	_ask("down")


## The seconds we still have, and how far along whoever kneels by us is: 0..1.
func left() -> float:
	return maxf(0.0, _left)


## Up in the village now, rather than wait for somebody.
func wake() -> void:
	if down:
		_over()
		_ask("rose")


## What the card reads while we lie there, or the bar while we help.
func look() -> String:
	return _view.reads()


## Whoever lies there within reach: what the button would do.
func near() -> Dictionary:
	if helping:
		return {"label": "", "act": func() -> void: pass}
	var p := coop.main.player
	var best: Friend = null
	var far := NEAR
	for id: int in lying:
		var f: Friend = coop.friends.get(id)
		if f and f.live() and lying[id][1] == 0 and p.global_position.distance_to(f.global_position) < far:
			best = f
			far = p.global_position.distance_to(f.global_position)
	return {"label": "Revive %s (hold)" % best.who, "act": _kneel_by.bind(best.id)} if best else {}


## How far along we are at pulling somebody up, 0..1.
func done() -> float:
	return clampf(_knelt / (_need + SPARE), 0.0, 1.0) if _knelt >= 0.0 else 0.0


# ------------------------------------------------------------------ the network comes and goes

## Somebody left. Whom they were helping lies there still.
func parted(id: int) -> void:
	rule.gone(id)
	if helping == id:
		_let_go()


## We are back in our friend's world, under another number: they have to hear again that we lie here.
func back() -> void:
	if down:
		_known = false
		coop.stand_here() # in a boss's ring it is another fall
		_ask("down", 0, maxf(_left, 0.1))


## No shared world any more. A guest goes home and is woken there; a host wakes as somebody alone does.
func closed() -> void:
	_let_go()
	rule = Downed.new()
	lying = {}
	if down and not coop.visiting:
		_over()
	down = false


# ------------------------------------------------------------------ every frame

func _process(dt: float) -> void:
	for id: int in lying:
		lying[id][0] = maxf(0.0, lying[id][0] - dt)
		lying[id][2] += dt if lying[id][1] else 0.0
	if Net.is_host():
		rule.now += dt
		_judge()
	if down:
		_lie(dt)
	if helping:
		_kneel(dt)
	elif _press and coop.main.player.hp > 0.0:
		var there := near()
		if there:
			there.act.call()


func _lie(dt: float) -> void:
	_lain += dt
	_left -= dt
	var main := coop.main
	if main.hud.screen:
		if main.hud.quiet():
			_say_fallen()
	elif main.player.controls: # whoever lies there can look round for who is coming
		var turn := Pad.look_stick() * Player.LOOK_SPEED * dt
		main.player.look(-turn.x, -turn.y * 0.75)
	# `controls` comes back a frame after a screen closes, so the press that closed it wakes nobody
	if _lain > A_MOMENT and main.hud.screen == "" and main.player.controls and (Input.is_action_just_pressed(Pad.raw(0)) or Input.is_action_just_pressed(&"key_interact")):
		wake()
	elif _left < (-PATIENCE if _heard() else 0.0):
		wake()


## An open screen hides the card and does not stop the world, so it is said there.
func _say_fallen() -> void:
	coop.main.hud.say("You fell. A companion can reach you and pull you up.")


## Whether the host can be asked.
func _heard() -> bool:
	return Net.is_host() or Net.state == Net.GUEST and coop.arrived


## Our time here is over: up in the village.
func _over() -> void:
	down = false
	# whoever has only just fallen sees that they fell
	coop.main.wake(maxf(0.0, LIE - _lain))


func _kneel_by(id: int) -> void:
	var p := coop.main.player
	if helping or p.swing_left() > 0.0 or not p.is_on_floor() or Vector2(p.velocity.x, p.velocity.z).length() > STILL:
		return # and again next frame, while the button is held
	helping = id
	_press = false
	_knelt = -1.0
	_asked = false
	_again = 0.0
	_from = p.global_position
	_ask("start", id)


func _kneel(dt: float) -> void:
	var p := coop.main.player
	var f: Friend = coop.friends.get(helping)
	if not _heard():
		_let_go()
	elif f == null or not lying.has(helping):
		_let_go("You cannot reach %s now." % Net.name_of(helping))
	elif _asked: # it is done, and the host is about to say so: a button let go now takes nothing back
		if _again > 0.0:
			_again -= dt
			if _again <= 0.0:
				_ask("finish", helping)
	elif not Pad.held("interact") or p.global_position.distance_to(_from) > STAY:
		_let_go("You let go.")
	elif _knelt >= 0.0:
		_knelt += dt
		if _knelt >= _need + SPARE:
			_asked = true
			_ask("finish", helping)


## `says`: why, if it is not plain to see.
func _let_go(says := "") -> void:
	if helping == 0:
		return
	_ask("cancel", helping)
	_rise()
	if says:
		coop.main.hud.say(says)


func _rise() -> void:
	helping = 0
	coop.main.player.open_to_harm = 1.0
	if _knelt >= 0.0:
		coop.main.player.busy(0.0)
	_knelt = -1.0


# ------------------------------------------------------------------ asking the host

func _ask(verb: String, target := 0, had := 0.0) -> void:
	if Net.is_host():
		asked(1, verb, target, had)
	else:
		Net.send(&"aid", [verb, target, had])


## On the host: somebody's question, our own among them.
func asked(who: int, verb: String, target: int, had: float) -> void:
	var r := {}
	match verb:
		"down":
			r = rule.down(who, _in_ring(who), _here().any(func(id: int) -> bool: return id != who), had)
		"start":
			r = rule.start(who, target, _between(who, target), _here().size())
		"finish":
			r = rule.finish(who, target, _between(who, target))
			if r.ok:
				_answer(target, "up", who, r)
		"cancel":
			rule.cancel(who, target)
		"rose":
			rule.rose(who)
	if r:
		Net.note("%s: %s %s: %s" % [Net.name_of(who), verb, Net.name_of(target) if target else "", r.get("why", "yes")])
		_answer(who, verb, target, r)
	_tell()


func _answer(who: int, verb: String, target: int, r: Dictionary) -> void:
	if who == 1:
		answered(verb, target, r)
	else:
		Net.send(&"aid", [verb, target, r], who)


## The host's answer to us.
func answered(verb: String, target: int, r: Dictionary) -> void:
	var ok: bool = r.get("ok") == true
	var who := Net.name_of(target)
	match verb:
		"down":
			_known = ok
			if ok:
				_left = clampf(float(r.get("bleed", r.get("bleed_left", _left))), 0.0, Downed.BLEED[0])
				whole = maxf(_left, 1.0)
			elif down:
				_over()
		"start":
			if target != helping:
				return
			if not ok:
				_rise()
				var words: String = REFUSED.get(r.get("why"), "You cannot reach %s now.")
				coop.main.hud.say(words % who if words.contains("%s") else words)
				Sound.play(&"deny")
				return
			_need = clampf(float(r.get("need", Downed.NEED[0])), 1.0, 10.0)
			_knelt = 0.0
			coop.main.player.open_to_harm = HURT_MORE
			coop.main.player.busy(_need + 0.3, coop.friends[target].global_position - coop.main.player.global_position)
		"finish":
			if target != helping:
				return
			if r.get("why") == "too_soon": # their console stood still for a moment: again shortly, not every frame
				_again = 0.3
				coop.main.player.busy(0.6)
				return
			_rise()
			if ok:
				coop.main.hud.say("You pull %s to their feet." % who)
				_shine(coop.friends[target].global_position)
			else:
				coop.main.hud.say(("It did not take. %s is still down." if lying.has(target) else "You cannot reach %s now.") % who)
		"up":
			if not down:
				return # they woke a moment ago
			down = false
			coop.main.player.stand_up(clampf(float(r.get("hp_frac", 0.3)), 0.05, 1.0), clampf(float(r.get("iframe", 2.0)), 0.0, 3.0))
			coop.main.hud.say("%s pulls you to your feet." % who)
			_shine(coop.main.player.global_position)
			Pad.rumble(0.3, 0.6, 0.25)


func _shine(at: Vector3) -> void:
	Fx.burst(24, at + Vector3.UP, 3.0, GOLD, 1.0, 0.2, 2.0, -0.5)
	Sound.bell(0.12, 523.0, at)


## What the host says of everybody who lies there.
func told(all: Dictionary) -> void:
	var held := by()
	lying = all
	if not down or not _known:
		return
	var mine: Array = all.get(Net.me(), [])
	if mine.is_empty():
		_over() # bled out, or nobody is left standing
		return
	_left = mine[0]
	if by() and by() != held:
		Pad.rumble(0.0, 0.3, 0.12) # somebody has you


## Who kneels by us, or 0. While our own connection is gone, nobody does.
func by() -> int:
	var who := int(lying[Net.me()][1]) if down and lying.has(Net.me()) else 0
	return who if coop.friends.has(who) else 0


# ------------------------------------------------------------------ the host's view

## Everybody who could help, or be helped: ourselves and the friends we hear from, or who have only just come (back).
func _here() -> Array[int]:
	var out: Array[int] = [1]
	for id: int in coop.friends:
		var f: Friend = coop.friends[id]
		if f.live() or f.trail.is_empty():
			out.append(id)
	return out


func _place(who: int) -> Vector3:
	if who == 1:
		return coop.main.player.global_position
	var f: Friend = coop.friends.get(who)
	return f.trail.last if f and not f.trail.is_empty() else Vector3.INF


## Over the ground, as the realm measures.
func _between(a: int, b: int) -> float:
	var to := _place(a) - _place(b)
	return Vector2(to.x, to.z).length() if to.is_finite() else INF


## A boss led away from its ground walks home hurt, and that is the same fight. It is over when it has settled or is dead.
func _fight() -> bool:
	var boss := coop.main.boss
	return is_instance_valid(boss) and boss.alive() and (boss.state != SliceFoe.IDLE or boss.hp < boss.max_hp)


func _in_ring(who: int) -> bool:
	if not _fight():
		return false
	var to := _place(who) - coop.main.lair(coop.main.boss.boss_id)
	return Vector2(to.x, to.z).length() <= float(GameData.bosses[coop.main.boss.boss_id].reach)


func _judge() -> void:
	if lying.is_empty() and not rule.anybody():
		return
	if not _fight():
		rule.fight_over()
	var here := _here()
	if here.any(rule.is_down) and here.all(rule.is_down):
		rule.over()
	# a time that ran out, or a helper who is gone: nobody has said so yet
	var all := rule.lying()
	if all.keys() != lying.keys() or all.keys().any(func(id: int) -> bool: return all[id][1] != lying[id][1]):
		_tell()


func _tell() -> void:
	var all := rule.lying()
	Net.send(&"lying", all)
	told(all)
