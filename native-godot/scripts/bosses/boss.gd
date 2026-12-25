class_name Boss
extends Brawler
## A boss: phases by health, a table of moves, and a warning on the floor for every one of them. A move is
##   {how, tell, dmg, guard, ...}: `tell` seconds of warning, following you for the first `lock` of it at `turn` radians
##   a second. `guard` is what answers it: "parry" (parry or block), "block", or "none" (only a dodge or being elsewhere).
## and then, by `how`:
##   STRIKE one blow in a fan (r, half)        RUSH a run along a lane (speed, time, r, w)
##   LEAP a jump onto a marked circle (r, time) WHIRL a turning blow round it, again and again (r, time, every)
##   RAY a line that is struck at once (len, w) WAVE a ring that runs outward (speed): dodge through it
##   ACT no blow: the boss's own _act(id) is called
## Afterwards it stands `open` seconds (struck for more) or rests `rest`. Subclasses fill `table`, choose the next move
## in _next(), and draw themselves in _build() and _pose().

enum How { STRIKE, RUSH, LEAP, WHIRL, RAY, WAVE, ACT }

const PAUSE := [0.0, 0.6, 0.4, 0.3] ## breath between moves, by phase
const LEFT_ALONE := 3.0 ## seconds with nobody near before the fight is over
const BLOCKS := "boss_block"

var table: Dictionary = {}
var phase := 1
## where in the health bar the next phases begin
var steps: Array = [0.66, 0.33]
var phase_names: Array[String] = []
var greeting := ""
var speeds: Array = [0.0, 2.3, 2.9, 2.9]
var near := 2.6 ## how close it walks up
var size := Vector2(0.9, 2.4) ## of its body: how wide (radius), how tall
var own_hp := 0.0
var word_height := 3.5
var parry_open := 1.7 ## seconds it stands open after a parry
## "asleep", "intro", "walk", "tell", "blow", "open", "change", "hop", "fallen", or one of the boss's own
var moment := "asleep"
var t := 0.0
var dur := 1.0
var move_id := ""
var centre := Vector3.ZERO
var ring_r := 11.0
var lift := 0.0
var pause := 0.5
## where a leap or a circle is meant to land
var spot := Vector3.ZERO
var figure: Node3D
var clock := 0.0
## circles waiting to land: {at, r, t, all, dmg, guard, mark, chase, block, word}
var falling: Array[Dictionary] = []
var adds: Array[BossAdd] = []
var foe_now: Node3D

var _mv: Dictionary = {}
var _sign: FloorMark
var _from := Vector3.ZERO
var _from_lift := 0.0
var _hop_lift := 0.0
var _struck: Array[Node3D] = []
var _beat := 0.0
var _wave := 0.0
var _choose_in := 0.0
var _alone := 0.0
var _press_in := 0.0
var _queue: Array[Dictionary] = []
var _tune: Dictionary = {}
var _party := 1
var _word: Label3D
var _word_left := 0.0
var _speed_now := 0.0


## Things every boss borrows, made while the land is loading.
static func stock() -> void:
	FloorMark.stock()
	Spare.stock(BLOCKS, func() -> Node:
		var n := Node3D.new()
		Kit.put(n, Kit.box(Vector3.ONE * 1.3), Vector3(0, 0.65, 0), Color("8e3b32"))
		Kit.put(n, Kit.box(Vector3(1.36, 0.16, 1.36)), Vector3(0, 0.2, 0), Kit.GOLD)
		Kit.put(n, Kit.box(Vector3(1.36, 0.16, 1.36)), Vector3(0, 1.1, 0), Kit.GOLD)
		return n, 4)


var _giving := false
var _parried := false
## what the realm paid for its fall
var paid: Dictionary = {}


func _ready() -> void:
	def = GameData.bosses[boss_id]
	kind = boss_id
	title = def.name
	height = size.y
	stock()
	max_hp = _health(1)
	hp = max_hp
	radius = size.x
	centre = global_position
	add_to_group("foes")
	tree_exiting.connect(leave)
	figure = Node3D.new()
	add_child(figure)
	_word = Label3D.new()
	_word.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_word.font_size = 64
	_word.outline_size = 18
	_word.pixel_size = 0.007
	_word.modulate = Color("f0d9a0")
	_word.position.y = word_height
	_word.no_depth_test = true
	_word.visible = false
	add_child(_word)
	_build()
	_retune()
	_settle()


## Its health against so many. `own_hp` stands in for a boss the game's table gives none.
func _health(fighting_it: int) -> float:
	return CombatRules.boss_hp({"hp": def.get("hp", own_hp), "scale": def.get("scale", 0.6)}, fighting_it)


# ------------------------------------------------------------------ what a boss fills in

func _build() -> void:
	pass


## The next move, by how far off its foe is, or "" to go on walking.
func _next(_far: float) -> String:
	return ""


## The body, every frame. `k` is how far the moment has come, 0 to 1.
func _pose(_k: float, _dt: float) -> void:
	pass


func _act(_id: String) -> void:
	pass


## A new phase has begun. Call super to stand still for a moment first.
func _on_phase(n: int) -> void:
	go("change", 1.6)
	word(phase_names[n] if n < phase_names.size() else "", 2.4)


## Runs every frame while the fight is on.
func _fight(_dt: float) -> void:
	pass


## A moment of the boss's own (anything begun with go() that is not in the list above).
func _special(_k: float, _dt: float) -> void:
	recover(0.0)


## What a blow really costs it. `how` is Brawler's word for the blow; `behind`: it came from the back.
func _price(amount: float, _how: String, _behind: bool) -> float:
	return amount * (1.3 if moment == "open" else 1.0)


## A blow has landed on it (poise, a guard broken, a word).
func _felt(_n: int, _how: String, _behind: bool) -> void:
	pass


## Put away whatever the fight set out.
func _tidy() -> void:
	pass


# ------------------------------------------------------------------ the fight

func fighting() -> bool:
	return state != DEAD and moment != "asleep"


## The heroes who can be hurt here.
func fighters() -> Array[Node3D]:
	var out: Array[Node3D] = []
	for f in Fighter.all:
		if f.fair_game() and span(f.global_position - centre) < reach():
			out.append(f)
	return out


func reach() -> float:
	return ring_r + 3.0


func _physics_process(dt: float) -> void:
	clock += dt
	if _word_left > 0.0:
		_word_left -= dt
		_word.visible = _word_left > 0.0
	if moment == "asleep":
		if Play.hero and Game.hp > 0.0 and span(Play.hero.global_position - centre) < ring_r:
			wake()
		_place(dt)
		_pose(0.0, dt)
		return
	t -= dt
	var k := clampf(1.0 - maxf(t, 0.0) / dur, 0.0, 1.0)
	if state == DEAD:
		_pose(k, dt)
		return
	_look_round(dt)
	_speed_now = 0.0
	if foe_now:
		if moment != "intro" and moment != "change":
			_press(dt)
		_fight(dt)
		_moment(k, dt)
	_fall(dt)
	_place(dt)
	_pose(k, dt)


## Who it is after: the nearest, kept for two seconds. With nobody left near, the fight is over and starts afresh.
func _look_round(dt: float) -> void:
	_choose_in -= dt
	if _choose_in > 0.0 and foe_now and is_instance_valid(foe_now) and foe_now.fair_game() and span(foe_now.global_position - centre) < reach():
		return
	var all := fighters()
	_choose_in = 2.0 if not all.is_empty() else 0.0
	foe_now = null
	var best := INF
	for f in all:
		var d := span(f.global_position - global_position)
		if d < best:
			best = d
			foe_now = f
	if all.size() > _party:
		_party = mini(all.size(), 4)
		var share := hp / max_hp
		max_hp = _health(_party)
		hp = roundf(max_hp * share)
		_retune()
	_alone = _alone + maxf(dt, 0.0) if all.is_empty() else 0.0
	if _alone > LEFT_ALONE:
		reset()


func wake() -> void:
	_party = 1
	go("intro", 2.2)
	Events.boss_began.emit(self)
	if greeting:
		Events.subtitle.emit(str(def.name), greeting, 4.0)


func _moment(k: float, dt: float) -> void:
	match moment:
		"intro":
			turn_to(foe_now.global_position, 2.0, dt)
			if t <= 0.0:
				recover(0.0)
		"walk":
			_walk(dt)
		"tell":
			_tell(k, dt)
		"blow":
			_blow(k, dt)
		"open", "change":
			if t <= 0.0:
				recover(0.2)
		"hop":
			_arc(k, _hop_lift, 3.0)
			turn_to(foe_now.global_position, 3.0, dt)
			if t <= 0.0:
				_hopped()
		_:
			_special(k, dt)


func _walk(dt: float) -> void:
	if _phase_due():
		return
	var to := foe_now.global_position
	var far := span(to - global_position)
	turn_to(to, 3.6, dt)
	pause -= dt
	if pause <= 0.0:
		var id := _next(far)
		if id:
			use_move(id)
			return
	if lift <= 0.01:
		_feet(far, dt)


## How it goes about while it waits for its next move.
func _feet(far: float, dt: float) -> void:
	if far > near:
		forward_by(speeds[phase], dt)


## A phase never cuts a blow short: what the floor shows always comes.
func _phase_due() -> bool:
	var next := phase + 1
	if phase <= steps.size() and hp < max_hp * float(steps[phase - 1]):
		phase = next
		_retune()
		_unmark()
		_on_phase(next)
		return true
	return false


func use_move(id: String) -> void:
	move_id = id
	_mv = table[id]
	_struck.clear()
	go("tell", float(_mv.tell))
	state = CHASE if _mv.how == How.ACT else TELL
	if _mv.has("word"):
		word(_mv.word, 1.2)
	spot = _inside(foe_now.global_position, 1.4)
	if _mv.how != How.ACT:
		_sign = FloorMark.lend()
		_draw(0.0)


func _tell(k: float, dt: float) -> void:
	if k < float(_mv.get("lock", 0.6)):
		if _mv.how == How.LEAP:
			spot = spot.lerp(_inside(foe_now.global_position, 1.4), minf(1.0, dt * 5.0))
		else:
			turn_to(foe_now.global_position, float(_mv.get("turn", 4.0)), dt)
	if _mv.how == How.LEAP:
		turn_to(spot, 6.0, dt)
	_draw(k)
	if t > 0.0:
		return
	if _mv.how == How.ACT:
		_act(move_id)
		if moment == "tell":
			recover(float(_mv.get("rest", 0.5)))
		return
	if _mv.how != How.LEAP:
		_unmark()
	go("blow", float(_mv.get("time", 0.3)))
	state = STRIKE if _mv.how == How.STRIKE else TELL # still coming while it runs, turns or flies
	_from = global_position
	_from_lift = lift
	_beat = 0.0
	_wave = 0.8
	if _mv.how == How.WAVE:
		_sign = FloorMark.lend()
	if _mv.how == How.STRIKE:
		_swing()


## One blow in a fan, struck once.
func _swing() -> void:
	for f in fighters():
		if CombatRules.in_arc(global_position, forward(), f.global_position, float(_mv.r), float(_mv.half)):
			if hurt(f, _mv) == "parry" and _mv.get("guard", "parry") == "parry":
				word("Parried!", 1.2)
				open_up(parry_open)
				return
	Events.impact.emit(0.25, global_position)


func _blow(k: float, dt: float) -> void:
	match int(_mv.how):
		How.RUSH:
			var stopped := forward_by(float(_mv.speed), dt)
			_once(float(_mv.r))
			if stopped and _mv.has("bump"):
				Events.impact.emit(0.4, global_position)
				word("Dizzy!", 1.4)
				open_up(float(_mv.bump))
				return
			if stopped:
				t = 0.0
		How.LEAP:
			_arc(k, 0.0, float(_mv.get("high", 3.0)))
			_draw(1.0)
			if t <= 0.0:
				_unmark()
				global_position = Vector3(spot.x, global_position.y, spot.z)
				lift = 0.0
				_once(float(_mv.r))
				Events.impact.emit(0.7, global_position)
		How.WHIRL:
			turn_to(foe_now.global_position, 1.5, dt)
			_beat -= dt
			if _beat <= 0.0:
				for f in fighters():
					if span(f.global_position - global_position) < float(_mv.r):
						hurt(f, _mv)
						_beat = float(_mv.every)
		How.RAY:
			var way := forward()
			for f in fighters():
				var to := f.global_position - global_position
				var along := to.x * way.x + to.z * way.z
				if along > 0.0 and along < float(_mv.len) and absf(to.x * way.z - to.z * way.x) < float(_mv.w):
					_hurt_once(f)
		How.WAVE:
			_wave += float(_mv.speed) * dt
			_sign.ring(ground(), _wave)
			for f in fighters():
				if span(f.global_position - global_position) < _wave and not _struck.has(f):
					_struck.append(f)
					if hurt(f, _mv) == "dodge":
						word("Through!", 1.0)
	if t > 0.0:
		return
	_unmark()
	_after(_mv)


func _after(mv: Dictionary) -> void:
	if mv.has("open"):
		word(str(mv.get("open_word", "Dizzy!")), 1.4)
		open_up(float(mv.open))
	else:
		recover(float(mv.get("rest", 1.0)))


## A hop() has come down.
func _hopped() -> void:
	recover(0.3)


## It stands there and can be struck for more.
func open_up(seconds: float) -> void:
	_unmark()
	go("open", seconds)
	state = RECOVER


func recover(seconds: float) -> void:
	_unmark()
	go("walk", 0.0)
	pause = (seconds + PAUSE[phase] + randf() * 0.4) * float(_tune.get("pace", 1.0))


func go(what: String, seconds: float) -> void:
	moment = what
	t = seconds
	dur = maxf(seconds, 0.001)
	state = CHASE


## A jump that hurts nobody: onto something, or off it.
func hop(to: Vector3, up: float, seconds: float) -> void:
	_unmark()
	_from = global_position
	_from_lift = lift
	_hop_lift = up
	spot = to
	go("hop", seconds)


# ------------------------------------------------------------------ blows

func hurt(f: Node3D, mv: Dictionary) -> String:
	return _give(f, float(mv.dmg) * float(_tune.get("dmg", 1.0)) * might(), str(mv.get("guard", "parry")), float(mv.get("knock", 1.5)), global_position)


## How hard its blows are here and now.
func might() -> float:
	return 1.0


## A blow no guard answers comes "from behind": the hero's own rule then prices it as unguarded.
func _give(f: Node3D, amount: float, guard: String, knock: float, from: Vector3) -> String:
	var n := maxi(1, roundi(amount))
	var away: Vector3 = f.global_position - from
	away.y = 0.0
	# never thrown out of the ring: leaving it is the hero's own choice
	if away.dot(f.global_position - centre) > 0.0:
		knock = minf(knock, maxf(0.0, ring_r - span(f.global_position - centre)))
	_giving = true
	_parried = false
	var hit: bool = f.hurt(float(n), from, {"parryable": guard == "parry", "unblockable": guard == "none", "knock": knock, "source": self, "src": boss_id})
	_giving = false
	return "parry" if _parried else ("hit" if hit else "miss")


func _hurt_once(f: Node3D) -> void:
	if not _struck.has(f):
		_struck.append(f)
		hurt(f, _mv)


func _once(r: float) -> void:
	for f in fighters():
		if span(f.global_position - global_position) < r:
			_hurt_once(f)


## A circle on the floor and what comes down in it. `chase`: seconds it still follows `f` for.
func drop_on(at: Vector3, r: float, seconds: float, dmg: float, guard := "none", block := false, f: Node3D = null, chase := 0.0) -> Dictionary:
	var d := {"at": at, "r": r, "t": seconds, "all": seconds, "dmg": dmg, "guard": guard, "mark": FloorMark.lend(), "block": Spare.take(BLOCKS) if block else null, "who": f, "chase": chase}
	if d.block:
		d.block.global_position = at + Vector3.UP * 60.0
	falling.append(d)
	return d


func _fall(dt: float) -> void:
	for i in range(falling.size() - 1, -1, -1):
		var d := falling[i]
		d.t -= dt
		if d.chase > 0.0 and d.who and is_instance_valid(d.who):
			d.chase -= dt
			d.at = d.at.lerp(_inside(d.who.global_position, 1.4), minf(1.0, dt * 7.0))
		(d.mark as FloorMark).circle(d.at, d.r, 1.0 - maxf(d.t, 0.0) / float(d.all))
		if d.block:
			d.block.global_position = d.at + Vector3.UP * maxf(0.0, d.t / 0.35) * 11.0
		if d.t > 0.0:
			continue
		falling.remove_at(i)
		Spare.give(d.mark)
		if d.block:
			Spare.give_after(d.block, 0.9)
		Events.impact.emit(0.3, d.at)
		for f in fighters():
			if span(f.global_position - d.at) < float(d.r):
				_give(f, float(d.dmg), str(d.guard), 2.4, d.at)


## The blow that reaches whoever stands back: see web/src/game/data/bosstune.ts.
func _press(dt: float) -> void:
	for i in range(_queue.size() - 1, -1, -1):
		_queue[i].t -= dt
		if _queue[i].t <= 0.0:
			var q: Dictionary = _queue[i]
			_queue.remove_at(i)
			if is_instance_valid(q.who) and q.who.fair_game():
				drop_on(ground_at(q.who.global_position), float(q.r), float(q.wait), float(q.dmg))
	if _tune.is_empty() or phase < int(_tune.press.from):
		return
	_press_in += dt
	var p: Dictionary = _tune.press
	if _press_in < float(p.every) or not _queue.is_empty() or moment in ["open", "hop"]:
		return
	_press_in = 0.0
	var all := fighters()
	var here := global_position
	var way := -1.0 if p.pattern == "far" else 1.0
	all.sort_custom(func(a: Node3D, b: Node3D) -> bool: return way * span(a.global_position - here) < way * span(b.global_position - here))
	word(str(p.text), 1.6)
	for k in mini(int(p.targets), all.size()):
		for c in int(p.chain):
			_queue.append({"t": c * float(p.gap) + k * 0.15, "who": all[k], "r": p.r, "wait": p.t, "dmg": p.dmg})


func _retune() -> void:
	var all: Dictionary = GameData.table("boss_moves").get("tune", {})
	if all.has(boss_id):
		_tune = all[boss_id][_party - 1][phase - 1]


# ------------------------------------------------------------------ being struck

func take_hit(amount: float, from: Vector3, how := "cut") -> int:
	if state == DEAD or moment in ["intro", "change", "hop"]:
		return 0
	if moment == "asleep":
		wake()
		return 0
	var to := from - global_position
	var behind := absf(angle_difference(yaw, atan2(to.x, to.z))) > 2.1
	var asked := _price(amount, how, behind)
	var n := maxi(1, roundi(asked))
	hp = maxf(1.0, hp - n) # it falls when the realm says so
	_tell_realm(how)
	var at := global_position + Vector3(0, minf(1.7, size.y * 0.7), 0) + to.normalized() * size.x
	Events.foe_struck.emit(self, n, "crit" if asked > amount * 1.05 else ("block" if asked < amount * 0.95 else "hit"), at)
	Events.impact.emit(0.55 if how in ["heavy", "blunt"] else 0.25, at)
	if state != DEAD:
		_felt(n, how, behind)
	return n


## Every blow is the realm's to price: its health is the one that counts, and the realm pays for the fall.
func _tell_realm(how: String) -> void:
	var r: Dictionary = await Game.ask("boss_hit", {"boss": boss_id, "heavy": how in ["heavy", "blunt"], "fire": how == "fire"})
	if r.has("error") or not r.has("hp") or state == DEAD:
		return
	hp = maxf(1.0, max_hp * float(r.hp) / maxf(1.0, float(r.max)))
	if r.dead:
		paid = r
		_die()


## Tells the realm that a fight begins, and that we are in it.
func _open_in_realm() -> void:
	await Game.beat()
	await Game.ask("boss_rules")
	await Game.ask("encounter_join", {"boss": boss_id, "x": Zones.world_x(Game.zone, Game.place.x), "z": Game.place.z})
	await Game.ask("boss_reset", {"boss": boss_id})


## The hero's parry comes back through here in the middle of our own blow; whoever dealt it then answers for it.
func stagger(seconds: float) -> void:
	if _giving:
		_parried = true
	else:
		open_up(seconds)


func _die() -> void:
	_clear()
	state = DEAD
	moment = "fallen"
	t = 3.0
	dur = 3.0
	alive = false
	hp = 0.0
	remove_from_group("foes")
	lift = 0.0
	_place(0.0)
	fell.emit(self)
	Events.foe_fell.emit(self)


## The hero left, or fell: it goes back to its place, whole.
func reset() -> void:
	_clear()
	_settle()
	Events.boss_ended.emit(self, false)
	Play.say("%s goes back to its place, whole again." % title, "plain", 4.0)


## Made ahead of its turn, so that calling it costs nothing: out of sight and out of the fight until come_forth().
func wait_unseen() -> void:
	Play.foes.erase(self)
	remove_from_group("foes")
	collision_layer = 0
	hide()
	process_mode = Node.PROCESS_MODE_DISABLED


func come_forth() -> void:
	process_mode = Node.PROCESS_MODE_INHERIT
	show()
	collision_layer = 8
	add_to_group("foes")
	Play.foes.append(self)


func _settle() -> void:
	moment = "asleep"
	state = IDLE
	phase = 1
	hp = max_hp
	_party = 1
	_alone = 0.0
	_press_in = 0.0
	lift = 0.0
	foe_now = null
	global_position = centre
	yaw = PI
	_retune()


func _clear() -> void:
	_unmark()
	for d in falling:
		Spare.give(d.mark)
		if d.block:
			Spare.give(d.block)
	falling.clear()
	_queue.clear()
	for a in adds:
		a.park()
	_tidy()


func leave() -> void:
	_clear()


# ------------------------------------------------------------------ moving and drawing

func turn_to(at: Vector3, rate: float, dt: float) -> void:
	var to := at - global_position
	if span(to) > 0.05:
		yaw = rotate_toward(yaw, atan2(to.x, to.z), rate * dt)


## Moves ahead inside the ring. True when the ring's edge stopped it.
func forward_by(speed: float, dt: float) -> bool:
	_speed_now = speed
	var to := global_position + forward() * speed * dt
	var held := _inside(to, size.x + 0.4)
	global_position = held
	return span(held - to) > 0.02


func ground() -> Vector3:
	return ground_at(global_position)


func ground_at(at: Vector3) -> Vector3:
	return Vector3(at.x, Play.world.height_at(at.x, at.z), at.z)


## How far, along the ground.
static func span(v: Vector3) -> float:
	return Vector2(v.x, v.z).length()


func _inside(at: Vector3, margin: float) -> Vector3:
	var out := at - centre
	out.y = 0.0
	out = centre + out.limit_length(ring_r - margin)
	return Vector3(out.x, at.y, out.z)


func _arc(k: float, to_lift: float, high: float) -> void:
	var at := _from.lerp(spot, k)
	global_position = Vector3(at.x, global_position.y, at.z)
	lift = lerpf(_from_lift, to_lift, k) + sin(k * PI) * high


func _place(_dt: float) -> void:
	global_position.y = Play.world.height_at(global_position.x, global_position.z) + lift
	rotation.y = yaw


func _draw(k: float) -> void:
	if _sign == null:
		return
	match int(_mv.how):
		How.STRIKE: _sign.fan(ground(), yaw, float(_mv.r), float(_mv.half), k)
		How.RUSH: _sign.lane(ground(), yaw, float(_mv.speed) * float(_mv.time) + float(_mv.r), float(_mv.get("w", _mv.r)), k)
		How.RAY: _sign.lane(ground(), yaw, float(_mv.len), float(_mv.w), k)
		How.LEAP: _sign.circle(ground_at(spot), float(_mv.r), k)
		How.WHIRL: _sign.circle(ground(), float(_mv.r), k)
		How.WAVE: _sign.circle(ground(), 1.2 + k, k)


func _unmark() -> void:
	if _sign:
		Spare.give(_sign)
		_sign = null


## A word over its head.
func word(text: String, seconds: float) -> void:
	if text:
		_word.text = text
		_word_left = seconds
		_word.visible = true


# ------------------------------------------------------------------ company

## Made with the boss, asleep until they are called.
func company(what: String, n: int) -> void:
	for i in n:
		var a := BossAdd.new()
		a.kind = what
		a.boss = self
		add_child(a)
		adds.append(a)


func standing() -> int:
	var n := 0
	for a in adds:
		if a.up:
			n += 1
	return n


## Calls some of them up, at the ring's edge.
func call_up(n: int, r := 0.0) -> void:
	for a in adds:
		if n <= 0:
			return
		if not a.up:
			var way := randf() * TAU
			a.rise(ground_at(centre + Vector3(sin(way), 0, cos(way)) * (r if r > 0.0 else ring_r - 2.0)))
			n -= 1
