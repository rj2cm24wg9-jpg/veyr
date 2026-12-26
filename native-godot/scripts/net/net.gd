extends Node
## Autoload. Playing together: up to four in the host's world. The host's `Realm` decides everything for everyone; a guest
## asks it over a line and is sent what changed. Each machine moves its own hero, and one machine in each land moves the
## foes there (the host where it stands, elsewhere whoever holds the realm's lease). Friends are `Friend`s among
## `Fighter.all`. Other parts of the game add their own events with `tell` and `heard`, and what a land's runner must show
## every moment with `showing`.

## A friend came, left, or is being looked for again.
signal friends_changed
## Something a friend's machine told: see `tell`.
signal heard(what: String, args: Dictionary, from: String)
## A line of talk. `mine` when we said it.
signal talked(who: String, text: String, mine: bool)
## "" | "opening" | "open" | "calling" | "playing" | "searching" (the host cannot be heard; we keep calling)
signal state_changed(to: String)
## Our hero lies wounded and a friend may pull them up: seconds left, and who kneels by them. 0 when it is over.
signal bleeding(left: float, helper: String)

const VERSION := 1
const SEATS := 4
const QUIET := 6000          ## ms without a word before a friend is taken out of the land
const GIVE_UP := 60000       ## ms a guest looks for a lost host, and a host keeps a lost guest's seat warm
const ASK_TIME := 12000      ## ms a guest waits for one answer
const HOME_CARE := 45.0      ## seconds between two copies of a guest's hero sent home
const MAX_TEXT := 160
## What no guest may ask, whoever they are: the world and its characters are the host's to make and end.
const NOT_FOR_GUESTS: Array[String] = ["register", "create_world", "create_character", "delete_character", "delete_world", "leave_world", "kick",
	"join", "enter", "rename_world"]

class Peer:
	var cid := ""
	var ch := ""
	var name := ""
	var look: Dictionary = {}
	var line: Line
	var who := ""
	var at := 0          ## when last heard
	var welcomed := 0
	var zone := ""
	var seen := 0        ## the revision of the realm it was last sent
	var home := 0.0
	var friend: Friend
	var worn: Dictionary = {}
	var asks := 0.0
	var gone := false

var state := ""
var role := ""
var cid := ""
var problem := ""
var peers: Dictionary[String, Peer] = {}
## Characters whose talk and voice we do not want.
var muted: Dictionary[String, bool] = {}
## name -> [Callable() -> Variant, Callable(Variant)]: what the runner of a land sends along with its foes, and what
## the others do with it.
var showing: Dictionary[String, Array] = {}
## Our own journey, kept safe while its hero is away.
var home: Realm

var _seal: Seal
var _lines: Array[Line] = []
var _host := ""
var _home_slot := 0
var _home_player := ""
var _home_hero := ""
var _home_came := false
var _take_over := 0
var _clock := 0.0
var _since := 0.0
var _views := 0.0
var _n := 0
var _answers: Dictionary[int, Dictionary] = {}
var _heard_host := 0
var _called := 0
var _code := ""
var _address := ""
var _runner := ""
var _runs := true
var _lease := 0
var _worn_sent := ""
var _down := 0.0
var _down_look := 0.0
var _hero: Hero


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	Game.leaving.connect(_on_leaving)
	Land.arrived.connect(func(_zone: String) -> void: _new_land())
	set_process(false)


func active() -> bool:
	return role != ""


## Whether we move this land's foes.
func runs() -> bool:
	return _runs


## The machine that moves a land's foes, "" when it is ours or nobody's.
func runner_of(zone: String) -> String:
	return "" if _runs or zone != Land.zone else _runner


func code() -> String:
	return _code


func _set(to: String) -> void:
	if state != to:
		state = to
		state_changed.emit(to)


# ------------------------------------------------------------------ letting friends in

## Opens our world. The code to give friends is `code()`. "" or what went wrong.
func open_door() -> String:
	if active():
		return ""
	if Game.realm == null or not Game.playing():
		return "Open a journey first"
	role = "host"
	cid = Game.session
	_code = Game.world["code"]
	_seal = Seal.new(_code)
	_lines = [HomeLine.open_door(_seal.topic)]
	var far := FarLine.on(_seal.topic)
	if far:
		_lines.append(far)
	for l in _lines:
		_listen(l)
	if _lines.all(func(l: Line) -> bool: return l.state not in ["", "up"]):
		problem = _lines[0].state
		_shut()
		return problem
	Game.open_door = true
	set_process(true)
	_set("open")
	return ""


func shut_door() -> void:
	if role != "host":
		return
	for p: Peer in peers.values():
		_send_home(p)
		_say(p, {"k": "e", "w": "shut", "a": {}}, true)
		_let_go(p)
	_shut()


## The host sends a guest away.
func send_away(who: String) -> void:
	var p: Peer = peers.get(who)
	if role != "host" or p == null:
		return
	_say(p, {"k": "shut", "why": "The host has closed the door"}, true)
	_let_go(p)


func _let_go(p: Peer) -> void:
	if role == "host" and Game.realm:
		Game.realm.ask(p.ch, "leave")
	_drop(p)
	peers.erase(p.cid)
	friends_changed.emit()


func _drop(p: Peer) -> void:
	if p.friend:
		Near.drop("raise_" + p.cid)
		p.friend.queue_free()
		p.friend = null


# ------------------------------------------------------------------ going to a friend

## Takes the hero of one of our journeys to a friend's world. "" once we stand in it, or what went wrong. Awaited.
func join(slot: int, code_: String, address := "") -> String:
	if active() or Game.playing():
		return "Leave this journey first"
	var clean := ""
	for c in code_.to_upper():
		if c >= "0" and c <= "9" or c >= "A" and c <= "Z":
			clean += c
	if clean.length() < 4:
		return "That code is too short"
	var read := Game.peek(slot)
	if read.has("error"):
		return read["error"]
	home = read["realm"]
	_home_slot = slot
	_home_player = read["player"]
	var ours := home.export_character(read["hero"])
	_home_hero = read["hero"]
	role = "guest"
	problem = ""
	cid = Crypto.new().generate_random_bytes(16).hex_encode()
	_code = clean
	_address = address
	_seal = Seal.new(clean)
	set_process(true)
	_set("calling")
	_call_lines()
	var until := Time.get_ticks_msec() + 15000
	while role == "guest" and state == "calling" and Time.get_ticks_msec() < until:
		if Time.get_ticks_msec() - _called > 1000:
			_called = Time.get_ticks_msec()
			_shout({"k": "hello", "v": VERSION, "player": _home_player, "hero": ours})
		await get_tree().process_frame
	if state == "playing":
		return ""
	if problem == "":
		problem = "No open world answered to that code"
	var said := problem
	_shut()
	return said


func _call_lines() -> void:
	for l in _lines:
		l.close()
	_lines = [HomeLine.call_host(_seal.topic, _address)]
	if _address == "":
		var far := FarLine.on(_seal.topic)
		if far:
			_lines.append(far)
	for l in _lines:
		_listen(l)


## Back to the title from a friend's world: our hero comes home first.
func go_home() -> void:
	if role != "guest":
		return
	if state == "playing":
		await Game.beat()
		_home_came = false
		tell("bye", {}, _host)
		var until := Time.get_ticks_msec() + 3000
		while not _home_came and role == "guest" and Time.get_ticks_msec() < until:
			await get_tree().process_frame
	if role == "guest":
		Game.leave()


func _on_leaving() -> void:
	if role == "host":
		shut_door()
	elif role == "guest" and state != "calling":
		if not _home_came:
			tell("bye", {}, _host)
		_shut()


func _shut() -> void:
	for p: Peer in peers.values():
		_drop(p)
	peers.clear()
	for l in _lines:
		l.close()
	_lines.clear()
	for n: int in _answers:
		_answers[n]["r"] = {"error": "The line to your friend is gone"}
	role = ""
	_host = ""
	_runner = ""
	_runs = true
	_worn_sent = ""
	_down = 0.0
	home = null
	Game.open_door = false
	Game.carrier = Callable()
	Foes.run(true)
	set_process(false)
	_set("")
	friends_changed.emit()


# ------------------------------------------------------------------ messages

func _listen(l: Line) -> void:
	l.heard.connect(func(who: String, data: PackedByteArray) -> void: _receive(l, who, data))
	l.lost.connect(func(who: String) -> void:
		for p: Peer in peers.values():
			if p.line == l and p.who == who:
				p.at = mini(p.at, Time.get_ticks_msec() - QUIET))


## Tells the others something: `to` is a machine, or "" for everyone. Quick things that are soon told again go unsure.
func tell(what: String, args: Dictionary, to := "", sure := true) -> void:
	if role == "":
		return
	var msg := {"k": "e", "w": what, "a": args, "c": cid}
	if to:
		msg["to"] = to
	_route(msg, sure, "")


## Sends to everyone it is for. A guest gives it to the host, who passes it on where the line itself does not.
func _route(msg: Dictionary, sure: bool, from: String) -> void:
	var to: String = msg.get("to", "")
	var data := _seal.close(msg)
	if role == "guest":
		var h: Peer = peers.get(_host)
		if h:
			h.line.send(h.who, data, sure)
		return
	var came: Peer = peers.get(from)
	var said: Dictionary = {}
	for p: Peer in peers.values():
		if p.cid == from or to != "" and p.cid != to or came and came.line == p.line and p.line.shared:
			continue
		if p.line.shared:
			if said.has(p.line):
				continue
			said[p.line] = true
		p.line.send(p.who, data, sure)


func _say(p: Peer, msg: Dictionary, sure: bool) -> void:
	msg["c"] = cid
	msg["to"] = p.cid
	p.line.send(p.who, _seal.close(msg), sure)


## Before we know who is there.
func _shout(msg: Dictionary) -> void:
	msg["c"] = cid
	var data := _seal.close(msg)
	for l in _lines:
		if l.state == "up":
			l.send("", data, true)


func _receive(l: Line, who: String, data: PackedByteArray) -> void:
	if _seal == null:
		return
	var m := _seal.open(data)
	if m.is_empty() or not m.get("c") is String or m["c"] == cid:
		return
	var from: String = m["c"]
	var p: Peer = peers.get(from)
	if role == "host" and m.get("k") == "hello":
		_welcome(l, who, from, m)
		return
	if role == "guest" and p == null and m.get("k") == "welcome" and m.get("to") == cid and (_host == "" or state == "searching"):
		_arrive(l, who, from, m)
		return
	if role == "guest" and m.get("k") == "no" and m.get("to") == cid and state == "calling":
		problem = str(m.get("why", "The host said no"))
		_set("refused")
		return
	if p == null or p.line != l or not l.shared and role == "host" and p.who != who:
		# on a home line a guest hears its friends only through the host
		if role != "guest" or p == null:
			return
	p.at = Time.get_ticks_msec()
	if role == "guest" and l == peers[_host].line and (not l.shared or from == _host):
		_heard_host = p.at
	var to: String = m.get("to", "")
	if role == "host" and m.get("k") in ["s", "e", "v"] and to != cid:
		_route(m, m["k"] == "e", from)
	if to != "" and to != cid:
		return
	match m.get("k"):
		"s":
			_see(p, m)
		"e":
			if m.get("w") is String and m.get("a") is Dictionary:
				_event(m["w"], m["a"], p)
		"ask":
			if role == "host":
				_answer(p, m)
		"a", "view", "hero", "who":
			if from == _host:
				_from_host(m)


# ------------------------------------------------------------------ the host's side

func _welcome(l: Line, who: String, from: String, m: Dictionary) -> void:
	var refuse := func(why: String) -> void:
		l.send(who, _seal.close({"k": "no", "c": cid, "to": from, "why": why}), true)
	if m.get("v") != VERSION:
		refuse.call("Your friend's game is a different version: both need the latest")
		return
	var again: Peer = peers.get(from)
	if again and not again.gone and not m.get("again", false):
		return # it shouts more than once, and on every line it has
	if m.get("again", false) and again and again.line == l and again.who == who and Time.get_ticks_msec() - again.welcomed < 1500:
		return
	if again == null and peers.size() >= SEATS - 1:
		refuse.call("Four players are already in that world")
		return
	var realm := Game.realm
	var ch: String = again.ch if again else ""
	if again == null:
		if not m.get("player") is String or m["player"] == Game.player or not m.get("hero") is Dictionary:
			refuse.call("That hero already belongs to this world")
			return
		ch = realm.adopt_character(m["hero"], m["player"])
		if ch == "":
			refuse.call("That hero could not be let in")
			return
		for p: Peer in peers.values():
			if p.ch == ch:
				_let_go(p) # the same hero on a new line: the old one is dead
				break
	var r := realm.ask(ch, "join", {"code": _code})
	if r.has("error"):
		refuse.call(r["error"])
		return
	var p := again if again else Peer.new()
	p.cid = from
	p.ch = ch
	p.name = r["character"]["name"]
	p.look = r["character"]["look"] if r["character"].get("look") is Dictionary else {}
	p.line = l
	p.who = who
	p.at = Time.get_ticks_msec()
	p.welcomed = p.at
	p.gone = false
	p.seen = realm.revision
	peers[from] = p
	_say(p, {"k": "welcome", "r": r, "view": realm.member_view(ch), "who": _roll()}, true)
	_send_roll()
	_make_friend(p)
	_worn_sent = ""
	Game.sync()
	Game.say(p.name + (" is back" if again else " has joined you"))
	friends_changed.emit()


func _roll() -> Array:
	var out: Array = [{"c": cid, "ch": Game.hero, "name": Game.sheet["name"], "look": Game.sheet.get("look", {}), "host": true}]
	for p: Peer in peers.values():
		out.append({"c": p.cid, "ch": p.ch, "name": p.name, "look": p.look})
	return out


func _send_roll() -> void:
	for p: Peer in peers.values():
		_say(p, {"k": "who", "who": _roll()}, true)


func _answer(p: Peer, m: Dictionary) -> void:
	var rule: Variant = m.get("r")
	var args: Variant = m.get("a")
	if not rule is String or not args is Dictionary or not m.get("n") is int:
		return
	p.asks += 1.0
	var r: Dictionary
	if rule in NOT_FOR_GUESTS or p.asks > 90.0:
		r = {"error": "The host does not allow that"}
	else:
		r = Game.realm.ask(p.ch, rule, args)
	var view := Game.realm.member_view(p.ch, p.seen)
	p.seen = Game.realm.revision
	_say(p, {"k": "a", "n": m["n"], "r": r, "view": view}, true)
	Game.sync()


func _tend(dt: float) -> void:
	var now := Time.get_ticks_msec()
	_views += dt
	var look := _views >= 0.1
	if look:
		_views = 0.0
	for p: Peer in peers.values():
		p.asks = maxf(0.0, p.asks - dt * 30.0)
		if now - p.at > QUIET:
			if not p.gone:
				p.gone = true
				Game.realm.ask(p.ch, "leave")
				_drop(p)
				Game.say(p.name + " cannot be heard")
				friends_changed.emit()
			elif now - p.at > GIVE_UP:
				_let_go(p)
				_send_roll()
			continue
		if look and Game.realm.revision != p.seen:
			var view := Game.realm.member_view(p.ch, p.seen)
			p.seen = Game.realm.revision
			if view.size() > 2:
				_say(p, {"k": "view", "view": view}, true)
		p.home += dt
		if p.home > HOME_CARE:
			_send_home(p)


## A guest's hero as it is now, for its own console to keep.
func _send_home(p: Peer) -> void:
	p.home = 0.0
	_say(p, {"k": "hero", "hero": Game.realm.export_character(p.ch)}, true)


# ------------------------------------------------------------------ the guest's side

func _arrive(l: Line, who: String, from: String, m: Dictionary) -> void:
	if not m.get("r") is Dictionary or not m.get("view") is Dictionary:
		return
	var back := state == "searching"
	_host = from
	var h := Peer.new()
	h.cid = from
	h.line = l
	h.who = who
	h.at = Time.get_ticks_msec()
	_heard_host = h.at
	peers = {from: h}
	for other in _lines:
		if other != l:
			other.close()
	_lines = [l]
	Game.carrier = _ask_host
	var r: Dictionary = m["r"]
	Game.hero = r["character"]["id"]
	Game.player = _home_player
	if back:
		Game.session = r["session"]
		Game.take(m["view"])
		_take_roll(m.get("who", []))
		_set("playing")
		_worn_sent = ""
		Game.say("Together again")
		return
	await Game.admit(r)
	if role != "guest":
		return
	Game.take(m["view"])
	_take_roll(m.get("who", []))
	_worn_sent = ""
	_set("playing")
	Game.entered.emit()


func _ask_host(rule: String, args: Dictionary) -> Dictionary:
	_n += 1
	var n := _n
	var h: Peer = peers.get(_host)
	if h == null:
		return {"error": "Looking for your friend…"}
	_answers[n] = {}
	_say(h, {"k": "ask", "n": n, "r": rule, "a": args}, true)
	var until := Time.get_ticks_msec() + ASK_TIME
	while _answers[n].is_empty() and Time.get_ticks_msec() < until:
		await get_tree().process_frame
	var r: Dictionary = _answers[n].get("r", {"error": "Your friend's console did not answer"})
	_answers.erase(n)
	return r


func _from_host(m: Dictionary) -> void:
	match m["k"]:
		"a":
			if m.get("view") is Dictionary:
				Game.take(m["view"])
			if _answers.has(m.get("n")) and m.get("r") is Dictionary:
				_answers[m["n"]] = {"r": m["r"]}
		"view":
			if m.get("view") is Dictionary:
				Game.take(m["view"])
		"who":
			_take_roll(m.get("who", []))
		"hero":
			_keep_home(m.get("hero"))


## Our hero as the host has it goes into our own journey, so that nothing won is lost if the line goes.
func _keep_home(hero: Variant) -> void:
	if home == null or not hero is Dictionary or not hero.get("character") is Dictionary:
		return
	var id: String = hero.get("id", "")
	if not home.characters.has(id):
		return
	# two consoles' clocks need not agree; what comes home is always the later
	hero["character"]["updated_at"] = maxi(int(home.characters[id]["updated_at"]) + 1, int(hero["character"].get("updated_at", 0)))
	_home_came = true
	if home.adopt_character(hero, _home_player) == id:
		Game.store(home, _home_slot)


func _take_roll(list: Variant) -> void:
	if not list is Array:
		return
	var here: Dictionary = {}
	for e: Variant in list:
		if not e is Dictionary or not e.get("c") is String or e["c"] == cid:
			continue
		here[e["c"]] = true
		var p: Peer = peers.get(e["c"])
		if p == null:
			p = Peer.new()
			p.cid = e["c"]
			p.line = peers[_host].line
			p.who = peers[_host].who
			p.at = Time.get_ticks_msec()
			peers[p.cid] = p
		p.ch = str(e.get("ch", ""))
		p.name = str(e.get("name", "")).left(24)
		p.look = e["look"] if e.get("look") is Dictionary else {}
		_make_friend(p)
	for id: String in peers.keys():
		if not here.has(id):
			_drop(peers[id])
			peers.erase(id)
	friends_changed.emit()


func _seek() -> void:
	var now := Time.get_ticks_msec()
	if state == "playing" and now - _heard_host > QUIET:
		_set("searching")
		Game.say("Your friend's world cannot be heard. Calling…")
		for p: Peer in peers.values():
			_drop(p)
		_called = 0
	if state != "searching":
		return
	if now - _heard_host > GIVE_UP:
		problem = "The line to your friend was lost. Your hero is home with what they carried when last heard."
		Game.leave()
		Game.say(problem)
		return
	if now - _called > 2000:
		if (now - _heard_host) % 10000 < 2100 or _lines.all(func(l: Line) -> bool: return l.state not in ["", "up"]):
			_call_lines()
		_called = now
		peers.erase(_host)
		_shout({"k": "hello", "v": VERSION, "again": true, "player": _home_player, "hero": home.export_character(_home_hero)})


# ------------------------------------------------------------------ heroes

func _make_friend(p: Peer) -> void:
	if p.friend or Stage.now == null or p.ch == "":
		return
	p.friend = Friend.new()
	p.friend.setup(p.cid, p.ch, p.name, p.look)
	Stage.now.add_child(p.friend)
	if p.worn:
		p.friend.wears(p.worn)
	Near.put("raise_" + p.cid, Vector3.ZERO, func() -> String:
		return "Pull %s up" % p.name if p.friend and p.friend.downed and p.friend.visible else "", _raise.bind(p), 2.4, 5.0, p.friend)


func _new_land() -> void:
	if not active():
		return
	_lease = 0
	_worn_sent = ""
	_runner = ""
	# until we know better we watch; the host takes a land over from a friend who is in it, as its foes stand
	var met := peers.values().any(func(p: Peer) -> bool: return p.zone == Land.zone and not p.gone)
	_take_over = Time.get_ticks_msec() + 700
	_set_runs(role == "host" and not met)
	for p: Peer in peers.values():
		_make_friend(p)
		if p.friend:
			# the land clears what X can do
			var f := p.friend
			p.friend = null
			f.queue_free()
			_make_friend(p)


func _set_runs(ours: bool) -> void:
	_runs = ours
	Foes.run(ours)


func _process(dt: float) -> void:
	_clock += dt
	for l in _lines.duplicate():
		l.poll()
	if role == "":
		return
	if role == "guest":
		_seek()
		if state != "playing":
			return
	else:
		_tend(dt)
		if not _runs and Time.get_ticks_msec() > _take_over:
			_set_runs(true)
	var hero := Fighter.mine as Hero
	if hero != _hero:
		_hero = hero
		if hero:
			hero.fell.connect(func(_killer: String) -> void: _go_down(hero))
	if hero == null or Land.travelling:
		return
	for p: Peer in peers.values():
		if p.friend == null and not p.gone:
			_make_friend(p)
	_since += dt
	var rate := 15.0
	for l in _lines:
		rate = minf(rate, l.rates[clampi(peers.size(), 0, 3)])
	if _since >= 1.0 / rate:
		_since = 0.0
		_send_state(hero)
	if role == "guest":
		_ask_lease()
	if hero.downed:
		_bleed(hero, dt)


func _send_state(hero: Hero) -> void:
	if peers.is_empty():
		return
	var at := hero.global_position
	var msg := {"k": "s", "c": cid, "s": [snappedf(_clock, 0.001), Land.zone, snappedf(at.x, 0.01), snappedf(at.y, 0.01), snappedf(at.z, 0.01), snappedf(hero.yaw, 0.01),
		snappedf(hero.velocity.x, 0.01), snappedf(hero.velocity.y, 0.01), hero.action, snappedf(hero.dur, 0.01), hero.acts,
		hero.blocking, hero.dead, hero.downed, hero.riding, roundf(Game.hp), hero.max_hp, hero.combat > 0.0]}
	var worn := hero.worn_looks()
	var text := str(worn)
	var sure := false
	if text != _worn_sent:
		_worn_sent = text
		msg["wo"] = worn
		sure = true
	if _runs:
		var w := {"z": Land.zone, "m": Foes.snaps()}
		for name_: String in showing:
			var v: Variant = (showing[name_][0] as Callable).call()
			if v != null:
				w[name_] = v
		msg["w"] = w
	_route(msg, sure, "")


func _see(p: Peer, m: Dictionary) -> void:
	if m.get("s") is Array and m["s"].size() > 1:
		p.zone = str(m["s"][1])
		if p.friend:
			p.friend.hear(m["s"])
	if m.get("wo") is Dictionary:
		p.worn = m["wo"]
		if p.friend:
			p.friend.wears(p.worn)
	var w: Variant = m.get("w")
	if w is Dictionary and w.get("z") == Land.zone and not _runs and not Land.travelling and (_runner == "" or _runner == p.cid):
		if w.get("m") is Array:
			Foes.show_snaps(w["m"])
		for name_: String in showing:
			if w.has(name_):
				(showing[name_][1] as Callable).call(w[name_])


## A guest in a land the host is not in may be the one to move its foes: the realm says who.
func _ask_lease() -> void:
	var now := Time.get_ticks_msec()
	if now < _lease:
		return
	_lease = now + 1000
	var zone := Land.zone
	var r := await Game.ask("claim_runner", {"cid": Game.session, "zone": zone})
	if zone != Land.zone or r.has("error") or role != "guest":
		return
	var held: Variant = r.get("lease")
	var ch: String = held["ch"] if held is Dictionary else ""
	_runner = ""
	for p: Peer in peers.values():
		if p.ch == ch:
			_runner = p.cid
	if r.get("granted", false) != _runs:
		_set_runs(r.get("granted", false))
	_lease = now + (2000 if _runs else 1000)


# ------------------------------------------------------------------ what happens between us

func _event(what: String, a: Dictionary, p: Peer) -> void:
	var hero := Fighter.mine as Hero
	match what:
		"hurt":
			if hero:
				var at := Vector3(float(a.get("x", 0.0)), hero.global_position.y, float(a.get("z", 0.0)))
				hero.hurt(clampf(float(a.get("d", 0.0)), 0.0, 80.0), at, {"knock": float(a.get("kn", 1.0)), "parryable": bool(a.get("pa", false)),
					"unblockable": bool(a.get("ub", false)), "source": _target(str(a.get("m", ""))), "src": str(a.get("src", ""))})
		"hit":
			var f := Foes.by_key(str(a.get("m", "")))
			if f and _runs and p.friend:
				var b := Blow.of(clampi(int(a.get("d", 0)), 0, 400), Vector3(float(a.get("x", 0.0)), f.global_position.y, float(a.get("z", 0.0))), p.ch, bool(a.get("hv", false)), bool(a.get("f", false)))
				b.hard = bool(a.get("hd", false))
				b.family = str(a.get("fam", ""))
				f.take(b)
		"reel":
			var f := Foes.by_key(str(a.get("m", "")))
			if f and _runs:
				f.stagger(clampf(float(a.get("t", 1.0)), 0.0, 2.0))
		"kill":
			Foes.fallen(str(a.get("m", "")))
		"talk":
			if not muted.has(p.ch):
				talked.emit(p.name, str(a.get("t", "")).left(MAX_TEXT).strip_escapes(), false)
		"bye":
			if role == "host":
				_send_home(p)
				Game.say(p.name + " has gone home")
				_let_go(p)
				_send_roll()
		"shut":
			if role == "guest" and p.cid == _host:
				problem = str(a.get("why", "Your friend has closed their world"))
				Game.leave()
				Game.say(problem)
		_:
			heard.emit(what, a, p.cid)


static func _target(key: String) -> Target:
	if key:
		for t in Target.all:
			if t.key == key:
				return t
	return null


## Says something to everyone in the world.
func talk(text: String) -> void:
	text = text.strip_edges().strip_escapes().left(MAX_TEXT)
	if text == "" or not active():
		return
	tell("talk", {"t": text})
	talked.emit(str(Game.sheet.get("name", "")), text, true)


func mute(ch: String, on: bool) -> void:
	if on:
		muted[ch] = true
	else:
		muted.erase(ch)


# ------------------------------------------------------------------ wounded, and pulled up

## With friends about, a hero who falls lies wounded for a while before they are lost.
func _go_down(hero: Hero) -> void:
	if not active() or peers.is_empty():
		return
	await Game.beat()
	var r := await Game.ask("down", {"x": Zones.world_x(Land.zone, hero.global_position.x), "z": hero.global_position.z})
	if r.get("ok", false) and hero.dead:
		_down = float(r.get("bleed", r.get("bleed_left", 20.0)))
		_down_look = 0.0
		hero.downed = true
		bleeding.emit(_down, "")


func _bleed(hero: Hero, dt: float) -> void:
	_down -= dt
	_down_look -= dt
	if _down_look > 0.0:
		return
	_down_look = 1.0
	var r := await Game.ask("down_status")
	if not is_instance_valid(hero) or not hero.downed:
		return
	match r.get("state", ""):
		"revived":
			hero.raise_up(float(r.get("hp_frac", 0.3)), float(r.get("iframe", 1.5)))
			bleeding.emit(0.0, "")
			for p: Peer in peers.values():
				if p.ch == r.get("by"):
					Game.say(p.name + " pulls you to your feet.")
		"down":
			_down = float(r["bleed_left"])
			var helper := ""
			for p: Peer in peers.values():
				if p.ch == r.get("rescuer"):
					helper = p.name
			bleeding.emit(_down, helper)
		"bled_out", "up":
			hero.downed = false
			bleeding.emit(0.0, "")


## Kneel by a friend until they stand.
func _raise(p: Peer) -> void:
	var hero := Fighter.mine as Hero
	if hero == null or p.friend == null or not p.friend.downed:
		return
	await Game.beat()
	var r := await Game.ask("revive_start", {"target": p.ch})
	if not r.get("ok", false):
		Game.say({"cooldown": "You pulled them up a moment ago", "busy": "Another friend is with them", "pool": "No strength is left for that in this fight"}.get(r.get("why", ""), "Not now"))
		return
	hero.work_at("gather", float(r["need"]) + 0.15, func() -> void:
		await Game.beat()
		var done := await Game.ask("revive_finish", {"target": p.ch})
		if done.get("ok", false) and p.friend:
			Fx.burst(24, p.friend.global_position + Vector3.UP, 3.0, Color("ffd28a"), 1.0, 0.2, 2.0, -0.5)
			Sound.bell(0.12, 523.0, p.friend.global_position)
			Game.say("You pull " + p.name + " to their feet."), 0.99)
