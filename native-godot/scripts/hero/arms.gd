class_name HeroArms
extends RefCounted
## What the hero's hands are doing: one action at a time, from its first frame to its last, and the blow in the middle.
##
## A press starts a light swing on the next physics frame. If the button is still down when the blade is drawn back, the
## swing waits there and becomes the heavy one: letting go looses it. A press during a swing is kept for the next.

const CHARGE := 0.25 ## held this long, the swing is a heavy one
const FULL := 0.35 ## and this long, the pose has nothing more to give
const SPILL := 0.5 ## held longer than this it falls by itself
const EARLY := 0.1 ## a swing this young can still be given up for a guard
const SHAKE_OFF := 0.12 ## and after this long a blow taken no longer keeps the hands from a guard or a roll
const CHAIN := 0.45
const KEPT := 0.3 ## a press too early is remembered this long

var hero: Hero
## "", "light1", "light2", "light3", "heavy", "charge", "cast", "dodge" or "hurt"
var action := ""
var at := 0.0
var dur := 0.0
var lands := 9.0
var landed := false
## seconds the attack button has been down in this swing
var drawn := 0.0
## "run" for a light blow struck out of a run, which some weapons have
var kind := ""
var pressing := false
## the blow being landed now, for a foe that wants to know more than its number:
## {heavy, family, crit, fire, slot, poise, riposte, opening}
var now: Dictionary = {}
var riposte_until := -1.0

var _combo := 0
var _chain := 0.0
var _queued := false
var _early := 0.0
var _early_dodge := 0.0
var _paid := 0.0
var _hits := 0
var _on_land: Callable
var _stagger: int = (Foe as GDScript).get_script_constant_map().get("STAGGER", -1)
var _rng := RandomNumberGenerator.new()


func _init(p_hero: Hero) -> void:
	hero = p_hero


func swinging() -> bool:
	return action.begins_with("light") or action == "heavy"


## 0 to 1 through the action
func part() -> float:
	return clampf(at / dur, 0.0, 1.0) if dur > 0.0 else 0.0


func charge() -> float:
	return clampf((drawn - CHARGE) / (FULL - CHARGE), 0.0, 1.0) if action == "charge" else 0.0


## Can the hands leave what they are doing? A swing lets go once its blow is spent.
func open() -> bool:
	return action == "" or action == "charge" or (landed and swinging() and at > dur * 0.5)


## Can a guard go up? As above, over a swing whose blow is spent, and over one that has hardly begun: its breath comes back.
func yields() -> bool:
	return open() or (swinging() and (landed or at < EARLY)) or _shaken_off()


## A blow taken is soon shaken off, a broken guard is not.
func _shaken_off() -> bool:
	return action == "hurt" and at > SHAKE_OFF and dur < 0.5


func give_way() -> void:
	if swinging() and not landed:
		hero.stamina = minf(hero.max_stamina(), hero.stamina + _paid)
	drop()


func press_attack() -> void:
	pressing = true
	if swinging():
		_queued = true
	elif action != "charge":
		_early = KEPT


func release_attack() -> void:
	pressing = false
	if action == "charge":
		_strike_heavy()


## Something else is in the hand now: a swing with the old weapon does not go on.
func changed() -> void:
	if swinging() or action == "charge":
		action = ""
	_chain = 0.0
	_queued = false


## An arrow found somebody.
func shot(f: Node3D, chain: float, slot: String) -> void:
	_hits = 0
	land_on(f, chain, slot)


func press_dodge() -> void:
	_early_dodge = KEPT


## Everything the hands were about to do is forgotten.
func drop() -> void:
	action = ""
	at = 0.0
	dur = 0.0
	landed = false
	pressing = false
	_queued = false
	_early = 0.0
	_early_dodge = 0.0
	_chain = 0.0
	_combo = 0


func start(name_: String, seconds: float, lands_at := 9.0, on_land := Callable()) -> void:
	action = name_
	at = 0.0
	dur = seconds
	lands = lands_at
	landed = false
	_on_land = on_land


func step(dt: float, live: bool) -> void:
	_early = maxf(0.0, _early - dt)
	_early_dodge = maxf(0.0, _early_dodge - dt)
	_chain = maxf(0.0, _chain - dt)
	if not live:
		pressing = false
		_early = 0.0
		_early_dodge = 0.0
	if _early_dodge > 0.0 and (open() or _shaken_off()):
		_early_dodge = 0.0
		if hero.dodge():
			return
	# still held after a blow fell by itself: draw back for the next
	if pressing and action == "" and drawn >= SPILL:
		_early = KEPT
	if action == "" and live and not hero.blocking and not hero.riding:
		if (_early > 0.0 or pressing) and _work():
			_early = 0.0
		elif _early > 0.0 or (pressing and hero.holding_pick()):
			_early = 0.0
			_strike_light()
	if action == "":
		return
	var hit := dur * lands
	if action == "charge":
		drawn += dt
		if drawn >= SPILL and hero.family() != "bow":
			_strike_heavy()
		return
	if pressing and not landed and action.begins_with("light") and not hero.holding_pick():
		drawn += dt
		if at + dt >= hit:
			at = hit
			if drawn >= CHARGE:
				start("charge", 1.0)
			return
	at += dt
	if not landed and at >= hit:
		landed = true
		if swinging():
			strike()
		elif _on_land.is_valid():
			_on_land.call()
	if at >= dur:
		var was := action
		action = ""
		if was.begins_with("light"):
			_chain = CHAIN
			if _queued and live:
				_queued = false
				_strike_light()
		_queued = false


## Wood, ore and herbs in reach are worked by the attack button too, for as long as it is held.
func _work() -> bool:
	var i := Game.nearest
	if i == null or not i.work or hero.fighting > 0.0 or not i.act.is_valid():
		return false
	if hero.sight.soft(hero.facing) != null:
		return false
	Game.interact()
	if action == "":
		pressing = false # it answered with words: once is enough
	return true


func _strike_light() -> void:
	var slot: String = "light%d" % ((_combo % 3) + 1 if _chain > 0.0 or _queued else 1)
	kind = "run" if slot == "light1" and hero.running and hero.speed() >= float(Moves.table().specials.runSpeed) and Moves.has(hero.family(), "run") else ""
	if not _begin(slot):
		pressing = false
		return
	_combo = int(slot.right(1))
	drawn = 0.0
	hero.view.idle = 0.0


func _strike_heavy() -> void:
	# the light swing that became this one is given back: a heavy blow costs what a heavy blow costs
	hero.stamina = minf(hero.max_stamina(), hero.stamina + _paid)
	var bow := hero.family() == "bow"
	action = ""
	kind = ""
	if _begin("heavy") and bow:
		at = dur * lands # the string is already back
	_combo = 0


func _begin(slot: String) -> bool:
	var w := hero.weapon()
	var cost := Moves.cost(w, slot, kind)
	if hero.stamina < cost * 0.5:
		Game.say("Out of breath", "plain", 1.2)
		return false
	_paid = minf(cost, hero.stamina)
	hero.spend(cost, 0.7)
	start(slot, Moves.seconds(w.family, slot, kind), Moves.LANDS[slot])
	if w.family == "bow" or hero.first_person or (w.family == "pick" and not hero.rock_ahead().is_empty()):
		hero.turn_to(hero.heading)
	else:
		var foe := hero.sight.soft(hero.going())
		if foe:
			hero.turn_to_place(foe.global_position)
		else:
			hero.turn_to(hero.going())
	if w.family != "bow" and w.family != "pick":
		hero.push(hero.ahead() * (2.4 if slot == "heavy" else 1.5) * (float(Moves.of(w.family, slot, kind).lunge) if kind == "run" else 1.0))
	return true


## The moment a swing lands: rock if a pick is held and rock is what it points at, otherwise whatever is in the arc.
func strike() -> void:
	var w := hero.weapon()
	if w.family == "pick":
		var rock := hero.rock_ahead()
		if not rock.is_empty():
			hero.feel.hold(0.03)
			hero.feel.kick(0.07)
			Pad.rumble(0.3, 0.35, 0.07)
			hero.mine(rock.position, rock.normal)
			return
	if w.family == "bow":
		hero.loose(action)
		return
	var m := Moves.of(w.family, action, kind)
	var t: Techniques = hero.techniques
	var reach := float(w.range) + float(m.reach) + (t.reach_add(action) if t else 0.0)
	var arc := float(m.arc) * (t.arc_mul(action) if t else 1.0)
	hero.figure.slash(reach, arc, action)
	_hits = 0
	var first: Node3D
	for f: Node3D in Game.foes.duplicate():
		if HeroAim.fights(f) and _in_reach(f, reach, arc):
			land_on(f, float(m.dmgMul), action)
			if first == null:
				first = f
	if _hits > 0 and t:
		t.landed(first)


func _in_reach(f: Node3D, reach: float, arc: float) -> bool:
	var to := f.global_position - hero.global_position
	var far := Vector2(to.x, to.z).length()
	var r := HeroAim.girth(f)
	if far > reach + r or absf(to.y) > 2.4:
		return false
	return far <= r + 0.4 or absf(angle_difference(hero.facing, atan2(to.x, to.z))) <= arc


## One blow on one foe, priced as the web game prices it.
func land_on(f: Node3D, chain: float, slot: String, fire := 0) -> void:
	var data := Moves.table()
	var w := hero.weapon()
	var heavy := slot == "heavy"
	var t: Techniques = hero.techniques
	var crit: bool = fire == 0 and ((t != null and t.rush()) or _rng.randf() < float(data.crit.chance))
	var open := _opening(f) if fire == 0 else ""
	var rip := 1.0
	if fire == 0 and not heavy and w.family != "bow" and hero.clock < riposte_until:
		rip = 2.0 if w.id == "wpn_finlay_longsword" else float(data.riposte.sword if w.family == "sword" else data.riposte.other)
	var n := float(fire)
	if fire == 0:
		n = CombatRules.strike(w.damage, heavy) * Game.power() * chain * rip * _rng.randf_range(0.92, 1.08)
		n *= hero.marks.versus(str(f.get("kind"))) * (hero.marks.bonus("heavy") if heavy else 1.0)
		if crit:
			n *= float(data.crit.mul)
		if open:
			n *= float(data.backstab) if open == "Backstab" and w.family == "dagger" else 1.25
	var dmg := maxi(1, roundi(n))
	if fire == 0 and _can_finish(f, data.finish):
		dmg = maxi(dmg, ceili(float(f.get("hp"))))
		hero.safe = maxf(hero.safe, float(data.finish.safe))
		open = "Finisher"
	now = {"heavy": heavy, "family": w.family, "crit": crit, "fire": fire > 0, "slot": slot, "poise": int(Moves.of(w.family, slot, kind).poise) if fire == 0 else 1, "riposte": rip > 1.0, "opening": open}
	var place := HeroAim.chest(f)
	var stop := HeroFeel.LONGEST if rip > 1.0 else Moves.hold(w.family, slot, crit)
	hero.feel.mine = true
	if f.get_method_argument_count(&"take_hit") > 2:
		# it tells everybody about the blow itself
		f.call(&"take_hit", dmg, hero.global_position, _word(w.family, heavy, fire > 0))
	else:
		f.call(&"take_hit", dmg, hero.global_position)
		Events.foe_struck.emit(f, dmg, "crit" if crit or open != "" or rip > 1.0 else "hit", place)
		if fire == 0:
			Events.impact.emit(clampf(stop / HeroFeel.LONGEST, 0.0, 1.0), place)
	hero.feel.mine = false
	hero.fighting = 3.0
	_hits += 1
	if fire > 0:
		return
	if rip > 1.0:
		riposte_until = -1.0
	if _hits == 1:
		hero.feel.hold(stop)
		hero.feel.kick((0.26 if rip > 1.0 else (0.22 if heavy else 0.1)) + (0.08 if crit else 0.0))
		Pad.rumble(0.75 if heavy else 0.35, 0.5, 0.06 + stop)


## An opening by craft: a foe that reels, or a blade in its back before it has turned.
func _opening(f: Node3D) -> String:
	if _reeling(f):
		return "Reeling"
	var from := hero.global_position - f.global_position
	from.y = 0.0
	var way := Vector3(sin(f.rotation.y), 0, cos(f.rotation.y))
	return "Backstab" if from.length() > 0.05 and from.normalized().dot(way) < -0.45 else ""


func _reeling(f: Node3D) -> bool:
	return f is Foe and f.state == _stagger


## A blow's kind, in the words a foe knows.
static func _word(family: String, heavy: bool, fire: bool) -> String:
	if fire:
		return "ember"
	if family == "bow":
		return "shot"
	if heavy:
		return "blunt" if family == "mace" else "heavy"
	return "cut"


func _can_finish(f: Node3D, rule: Dictionary) -> bool:
	return _reeling(f) and str(f.get("boss_id")) in ["", "<null>"] and rule.kinds.has(str(f.get("kind"))) and float(f.get("hp")) < float(f.get("max_hp")) * float(rule.below)
