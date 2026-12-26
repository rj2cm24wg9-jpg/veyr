extends Node
## Autoload. Playing together: opening our world to friends, joining theirs, who is here, what they write, and a record of
## what the network did. It knows nothing of heroes and foes: `Coop` does, and speaks through `send` and `got`.
##
## One console hosts and the others connect to it directly over ENet (UDP). No server, account or paid service takes part, so
## the consoles must be able to reach each other: the same home network. Friends only: a guest is trusted with their own hero.

signal changed
## Our world is open, or we stand in a friend's.
signal entered
## It is over; `why` is for the player, "" when it was their own choice.
signal closed(why: String)
signal joined(id: int)
signal parted(id: int)
## A friend's machine says something: the host hears its guests, a guest hears the host (id 1).
signal got(from: int, what: StringName, data: Variant)
signal heard(who: String, text: String)
signal said(text: String)
## Host: somebody new wants to come in, and waits for `answer`.
signal knocked(id: int, who: String)

enum { ALONE, HOST, JOINING, GUEST }

## Raise this whenever what is sent changes: two different versions must refuse each other, not misread each other.
const PROTO := 6
## An Xbox app may not use ports 57344 to 65535, and fixed ones belong between 1025 and 49151.
const PORT := 28765
const FIND_PORT := 28766
const SEATS := 4
const NAME_MAX := 18
## A world's code, as the web game's server makes them: no letter or number that reads like another.
const CODE := 6
const CODE_LETTERS := "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const TEXT_MAX := 120
const FILE := "user://net.cfg"
const HELLO_TIME := 6.0
const JOIN_TIME := 5.0
const AGAIN := 3.0
## A guest who has heard nothing at all from the host for this long knocks again at once: the engine on its own notices up
## to 9 s late, and then the line may be long back.
const SILENCE := 4.0
## While we find our way back a knock is given up sooner, and the next one follows sooner: the host is known to be there.
const KNOCK := 2.0
const KNOCK_AGAIN := 1.0
## How long a goodbye may take (ms): a wireless network holds a packet for a moment, or loses it and it is sent again.
const FAREWELL := 500
## And when the console puts the game aside, which leaves it little time: the journey is saved after this.
const FAREWELL_ASIDE := 150
## How long a lost connection is tried again: a router needs most of a minute to start.
const PATIENCE := 60.0
## How long the seat of somebody whose connection dropped is kept, and they come back to it unasked.
const SEAT_KEPT := 40.0
## How long the host may take to say yes or no.
const ANSWER := 60.0
## How long a world is looked for by its code.
const SEEK := 7.0
const SAME_VERSION := "Both consoles need the same version of the game."
const FULL := "That world already has four players."
const HOST_GONE := "The host has gone. Your character is safe."
## What a guest may write: so many lines at once, then one each so many seconds.
const LINES := 5.0
const LINE_EVERY := 1.6
const REPORT := 60.0
const OLD_LINES := 40

var state := ALONE
## Everybody here by network id, the host as 1: {name, seat}.
var roster: Dictionary = {}
var my_name := "Wanderer"
var last_address := ""
## The code of our own world. It stays the same until a new journey begins.
var code := ""
## Host: who waits at the door, by network id: {name, key, seconds}.
var asking: Dictionary = {}
var port := PORT
var find_port := FIND_PORT
var finder: NetFinder
## The last lines written, {who, text}; `who` is "" for news.
var lines: Array[Dictionary] = []
var journal := PackedStringArray()
var file := FILE
## Ours. Tests pretend to be another version.
var proto := PROTO

var _enet: ENetMultiplayerPeer
var _id := 1
var _clock := 0.0
var _quiet := 0.0 ## guest: seconds since anything at all came from the host
var _lost := -1.0 ## seconds since the connection was lost, or -1
var _untold := false ## host: the door is open again, but there may be no network behind it yet
var _key := "" ## tells the host that whoever knocks is the one it still believes to be here
var _keys: Dictionary = {} ## host: id -> theirs
var _kept: Dictionary = {} ## host: key -> {seat, left} of those whose connection dropped
var _seeking := "" ## the code of the world we look for
var _asked := false ## the host has been asked about us, and has not answered yet
var _realm := "" ## the last world we shared, for while the connection is down
var _their_code := ""
var _again := 0.0
var _waiting: Dictionary = {} ## host: connected, not yet let in -> seconds
var _purse: Dictionary = {} ## host: id -> {left, at}
var _since_report := 0.0
var _sent := 0
var _received := 0
var _wake := ALONE
var _sought := false
var _host_id := ""


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_key = "%08x%08x" % [randi(), randi()]
	read()
	# guests speak only to the host, who passes on what the others should know
	(multiplayer as SceneMultiplayer).server_relay = false
	multiplayer.peer_connected.connect(_on_connected)
	multiplayer.peer_disconnected.connect(_on_gone)
	multiplayer.connected_to_server.connect(_on_reached)
	multiplayer.connection_failed.connect(_on_failed)
	multiplayer.server_disconnected.connect(_on_lost)
	finder = NetFinder.new()
	add_child(finder)


func is_host() -> bool:
	return state == HOST


## The network went away under our open world, and it has not opened again yet.
func shut() -> bool:
	return state == HOST and (_lost >= 0.0 or _untold)


func is_guest() -> bool:
	return state == GUEST


## Others are in this world with us, so its time cannot stop.
func shared() -> bool:
	return state == GUEST or roster.size() > 1


func me() -> int:
	return _id


## The world we share: its host's. In the web game a world is named so until its maker gives it another name.
func realm() -> String:
	if roster.has(1):
		_realm = named(name_of(1))
	return _realm


static func named(host: String) -> String:
	return "%s's Realm" % host


## The code friends can join the world we are in with.
func world_code() -> String:
	return code if state == HOST else _their_code


func name_of(id: int) -> String:
	return str(roster.get(id, {}).get("name", "Somebody"))


# ------------------------------------------------------------------ opening and joining

## Opens our world. "" or what is wrong, in words for the player.
func open() -> String:
	if state != ALONE:
		return "You are already playing together."
	if code == "":
		new_code()
	_host_id = "%08x%08x" % [randi(), randi()]
	if not _open_door():
		return "The world could not be opened: this console would not give the game its network port."
	state = HOST
	_id = 1
	_lost = -1.0
	roster = {1: {"name": my_name, "seat": 0}}
	changed.emit()
	entered.emit()
	return ""


func _open_door() -> bool:
	finder.stop()
	_enet = ENetMultiplayerPeer.new()
	# one place more than there are seats, so that a fifth player is told why and not left to wait
	var err := _enet.create_server(port, SEATS)
	if err != OK:
		note("could not open UDP port %d: %s" % [port, error_string(err)])
		_enet = null
		return false
	multiplayer.multiplayer_peer = _enet
	for key: String in _kept:
		_kept[key].left = SEAT_KEPT
	finder.answer = func() -> Dictionary:
		return {"id": _host_id, "name": my_name, "players": roster.size(), "max": SEATS, "port": port, "proto": proto, "code": code}
	err = finder.listen()
	note("opened as \"%s\", code %s, on %s, UDP port %d; %s" % [my_name, code, ", ".join(addresses()), port,
		"answering searches on %d" % find_port if err == OK else "searches will not find it (port %d: %s)" % [find_port, error_string(err)]])
	return true


## Joins the world at an address, "192.168.1.20" or "192.168.1.20:28765". "" or what is wrong.
func join(address: String) -> String:
	if state != ALONE:
		return "You are already playing together."
	var where := parse(address)
	if where.is_empty():
		return "That is not an address. It looks like 192.168.1.20."
	last_address = address.strip_edges()
	write()
	_lost = -1.0
	return _reach()


## Joins the world with this code, wherever on the network it is. "" or what is wrong.
func join_code(typed: String) -> String:
	if state != ALONE:
		return "You are already playing together."
	var wanted := plain_code(typed)
	if wanted.length() != CODE:
		return "A world code is six letters and numbers."
	if not finder.looking() and finder.look() != OK:
		return "This console could not start a connection. Is it on the network?"
	_seeking = wanted
	_lost = -1.0
	_again = 0.0
	_clock = 0.0
	state = JOINING
	note("looking for the world %s" % wanted)
	changed.emit()
	return ""


## What was typed, as a code is written.
static func plain_code(typed: String) -> String:
	var out := ""
	for c in typed.to_upper():
		if c >= "A" and c <= "Z" or c >= "0" and c <= "9":
			out += c
	return out


## A code nobody has used: another journey is another world.
func new_code() -> void:
	code = ""
	for i in CODE:
		code += CODE_LETTERS[randi() % CODE_LETTERS.length()]
	write()


## What we are waiting for while we join, for the player.
func waiting_for() -> String:
	if _seeking:
		return "Looking for that world..."
	return "Waiting for the host to let you in..." if _asked else "Knocking at %s..." % last_address


## {host, port}, or {} if it is no IPv4 address.
func parse(address: String) -> Dictionary:
	var parts := address.strip_edges().split(":")
	if parts.size() > 2 or not parts[0].is_valid_ip_address() or parts[0].contains(":"):
		return {}
	if parts.size() == 2 and (not parts[1].is_valid_int() or int(parts[1]) < 1 or int(parts[1]) > 65535):
		return {}
	return {"host": parts[0], "port": int(parts[1]) if parts.size() == 2 else port}


func _reach() -> String:
	finder.stop()
	_seeking = ""
	_asked = false
	var where := parse(last_address)
	_drop()
	_enet = ENetMultiplayerPeer.new()
	var err := _enet.create_client(where.host, where.port)
	_clock = 0.0
	_again = 0.0
	if err != OK:
		note("could not start a connection to %s: %s" % [last_address, error_string(err)])
		_enet = null
		state = ALONE
		changed.emit()
		return "This console could not start a connection. Is it on the network?"
	multiplayer.multiplayer_peer = _enet
	state = JOINING
	note("knocking at %s:%d" % [where.host, where.port])
	changed.emit()
	return ""


## Leaves, or closes our world. `why` goes to the player only when it was not their own doing.
func leave(why := "", patience := FAREWELL) -> void:
	if state == ALONE:
		return
	note("left%s" % (": " + why if why else ""))
	_farewell("closed", patience)
	_over(why)


## Host: a friend is asked to go.
func send_away(id: int) -> void:
	if state == HOST and id != 1 and roster.has(id):
		note("sent %s (%d) away" % [name_of(id), id])
		_turn_down(id, "The host has asked you to leave.")
		_out(id)


## Host: lets in whoever knocked, or not.
func answer(id: int, yes: bool) -> void:
	if state != HOST or not asking.has(id):
		return
	var a: Dictionary = asking[id]
	asking.erase(id)
	note("%s (%d) is %s" % [a.name, id, "let in" if yes else "refused"])
	if not yes:
		_turn_down(id, "%s did not let you in." % my_name)
	elif roster.size() + _kept.size() >= SEATS:
		_turn_down(id, FULL)
	else:
		_let_in(id, a.name, a.key)
	changed.emit()


func _over(why: String) -> void:
	_drop()
	finder.stop()
	state = ALONE
	_untold = false
	roster = {}
	_lost = -1.0
	_again = 0.0
	_waiting.clear()
	_purse.clear()
	_keys.clear()
	_kept.clear()
	asking.clear()
	_seeking = ""
	_asked = false
	lines.clear()
	closed.emit(why)
	changed.emit()
	if why:
		said.emit(why)


func _drop() -> void:
	if _enet:
		multiplayer.multiplayer_peer = OfflineMultiplayerPeer.new()
		_enet.close()
		_enet = null


## Tells everybody that we go, and stays until they have heard it, though not for long. Lost on the way, or come together with
## the end of the connection, the word is never read, and a friend would knock for a minute at a world that was closed on purpose.
func _farewell(how: String, patience := FAREWELL) -> void:
	if not _enet or _enet.get_connection_status() != MultiplayerPeer.CONNECTION_CONNECTED:
		return
	var left := {} # network id -> that end of the line
	for id: int in multiplayer.get_peers():
		if _there(id):
			_bye.rpc_id(id, how)
			left[id] = _enet.get_peer(id)
			left[id].peer_disconnect_later() # once they have said that it arrived
	var end := Time.get_ticks_msec() + patience
	while Time.get_ticks_msec() < end and left.values().any(func(p: ENetPacketPeer) -> bool: return p.is_active()):
		if _enet.host.service(10)[0] == ENetConnection.EVENT_ERROR:
			break
	for id: int in left:
		if not left[id].is_active():
			continue
		# Who has not answered may only be late: their picture hitches, and the word waits for them. An end sent now would wipe
		# it out. But whoever is in our world while we are put aside knocks again either way, and an end is quicker.
		if state == HOST and (how != "aside" or not roster.has(id)):
			left[id].reset()
		else:
			left[id].peer_disconnect_now()


## Whether that end of the line is still open. It can close under us, and we are told of it only with the next frame: both
## going at once, for one.
func _there(id: int) -> bool:
	return multiplayer.get_peers().has(id) and _enet.get_peer(id).get_state() == ENetPacketPeer.STATE_CONNECTED


# ------------------------------------------------------------------ the door

func _on_connected(id: int) -> void:
	if state != HOST:
		return
	var p := _enet.get_peer(id)
	_steady(p)
	_waiting[id] = 0.0
	note("somebody knocks from %s (%d)" % [p.get_remote_address(), id])


## How long a silent console is waited for, and that no word is held back when the way gets slower: left to itself the
## engine then drops the quick ones on purpose, up to all of them, and a friend stands still for seconds on a network
## that loses nothing.
func _steady(p: ENetPacketPeer) -> void:
	# The first number is how far the engine may stretch the wait between two tries before it gives up. At 32 it gave up after
	# six, often just when the network was back; it may not be more than the second.
	p.set_timeout(4000, 4000, 9000)
	p.throttle_configure(5000, ENetPacketPeer.PACKET_THROTTLE_SCALE, 0)


func _on_reached() -> void:
	note("reached the host, saying hello")
	_steady(_enet.get_peer(1))
	_quiet = 0.0
	_hello.rpc_id(1, {"proto": proto, "name": my_name, "key": _key})


@rpc("any_peer", "call_remote", "reliable")
func _hello(d: Dictionary) -> void:
	var id := multiplayer.get_remote_sender_id()
	if state != HOST or not _waiting.has(id):
		return
	_waiting.erase(id)
	if not d.get("proto") is int or d.proto != proto:
		note("turned %d away: their version is %s, ours %d" % [id, d.proto if d.get("proto") is int else "unknown", proto])
		_turn_down(id, SAME_VERSION)
		said.emit(SAME_VERSION) # whoever opened the world waits for somebody too
		return
	# back before we noticed that they were gone: the one we still see is only what is left of them
	var key := str(d.get("key", "")).left(40)
	var old: Variant = _keys.find_key(key) if key else null
	if old != null:
		note("%s (%d) knocks again as %d" % [name_of(old), old, id])
		_enet.disconnect_peer(old)
		_drop_out(old, false)
	# a seat kept for somebody else is not free, but one who has a seat here is not kept from it either
	if roster.size() + _kept.size() - int(_kept.has(key)) >= SEATS:
		note("turned %d away: full" % id)
		_turn_down(id, FULL)
		return
	var who := clean(str(d.get("name", "")), NAME_MAX)
	who = who if who else "Wanderer"
	if _kept.has(key):
		_let_in(id, who, key)
		return
	# the same console knocks again: the one that knocked before has gone
	for other: int in asking.keys():
		if key and asking[other].key == key:
			asking.erase(other)
	asking[id] = {"name": who, "key": key, "seconds": 0.0}
	note("%s (%d) wants to join" % [who, id])
	_wait.rpc_id(id)
	knocked.emit(id, who)
	changed.emit()


func _let_in(id: int, who: String, key: String) -> void:
	var taken := roster.values().map(func(r: Dictionary) -> int: return r.seat)
	var seat := 1
	if _kept.has(key):
		seat = _kept[key].seat
		_kept.erase(key)
	for k: String in _kept:
		taken.append(_kept[k].seat)
	while taken.has(seat):
		seat = seat % (SEATS - 1) + 1
	roster[id] = {"name": _free_name(who), "seat": seat}
	_keys[id] = key
	note("%s came in (%d, seat %d)" % [name_of(id), id, seat])
	_welcome.rpc_id(id, roster, code)
	_tell_roster()
	joined.emit(id)
	changed.emit()
	_news("%s joined the world." % name_of(id))


## The host is being asked: no hurry on our side.
@rpc("authority", "call_remote", "reliable")
func _wait() -> void:
	if state == JOINING:
		_asked = true
		note("the host is being asked")
		changed.emit()


@rpc("authority", "call_remote", "reliable")
func _welcome(r: Dictionary, its_code: String) -> void:
	if state != JOINING:
		return
	state = GUEST
	_asked = false
	_id = multiplayer.get_unique_id()
	_lost = -1.0
	_their_code = plain_code(its_code).left(CODE)
	roster = r
	note("let in by %s as %d after %.1f s; here: %s" % [name_of(1), me(), _clock, ", ".join(roster.values().map(func(x: Dictionary) -> String: return x.name))])
	changed.emit()
	entered.emit()


@rpc("authority", "call_remote", "reliable")
func _who(r: Dictionary) -> void:
	if state != GUEST:
		return
	var was := roster
	roster = r
	for id: int in was:
		if not r.has(id):
			parted.emit(id)
	for id: int in r:
		if not was.has(id):
			joined.emit(id)
	changed.emit()


@rpc("authority", "call_remote", "reliable")
func _refused(why: String) -> void:
	if state in [JOINING, GUEST]:
		note("refused: " + why)
		_over(why)


@rpc("any_peer", "call_remote", "reliable")
func _bye(how: String) -> void:
	var id := multiplayer.get_remote_sender_id()
	if state == HOST:
		note("%s (%d) says goodbye (%s)" % [name_of(id), id, "aside" if how == "aside" else "left"])
		if how != "aside":
			_out(id) # of their own will: no seat is kept
	elif state in [GUEST, JOINING] and id == 1:
		if how == "aside":
			note("the host has put the game aside")
			_retry(true) # we were at the door at least, and knock again
		else:
			note("the host closed the world")
			_over(HOST_GONE)


## A reason first, and then the door: it closes once the other console has said that the reason arrived.
func _turn_down(id: int, why: String) -> void:
	_refused.rpc_id(id, why)
	_enet.get_peer(id).peer_disconnect_later()


func _on_gone(id: int) -> void:
	if state != HOST:
		return
	_waiting.erase(id)
	if asking.erase(id):
		changed.emit()
	_drop_out(id)


## Their connection is gone, but they may be back: their seat waits a while.
func _drop_out(id: int, told := true) -> void:
	if roster.has(id) and _keys.get(id, ""):
		_kept[_keys[id]] = {"seat": roster[id].seat, "left": SEAT_KEPT}
	_out(id, told)


## Host: it is our own door that goes, and everybody may come back to where they were.
func _keep_seats() -> void:
	asking.clear()
	for id: int in _keys:
		if _keys[id] and roster.has(id):
			_kept[_keys[id]] = {"seat": roster[id].seat, "left": SEAT_KEPT}


## Nothing more is sent to whoever is out, though their connection may take a moment longer to end.
func _out(id: int, told := true) -> void:
	_purse.erase(id)
	_keys.erase(id)
	if roster.has(id):
		var who := name_of(id)
		roster.erase(id)
		note("%s (%d) is gone" % [who, id])
		_tell_roster()
		parted.emit(id)
		changed.emit()
		if told:
			_news("%s left the world." % who)


func _on_failed() -> void:
	if state == JOINING:
		note("no answer from %s" % last_address)
		_retry()


func _on_lost() -> void:
	if state in [GUEST, JOINING]:
		note("the connection to the host is lost")
		_retry()
	elif state == HOST:
		# a send that fails (the router restarts, the cable is out) ends the whole door, and nobody else is told
		note("the network went away under our open world")
		_keep_seats()
		_alone(HOST)
		_waiting.clear()
		_drop()
		finder.stop()
		_lost = 0.0
		_again = AGAIN
		changed.emit()
		if not _untold:
			said.emit("The network went away. Your world opens again when it is back.")
		_untold = false


## A dropped connection is tried again for a while; a first knock that nobody answers is not.
func _retry(was_in := state == GUEST or _lost >= 0.0) -> void:
	_alone(JOINING)
	_drop()
	if not was_in:
		_over(HOST_GONE if _asked else "No world answered at %s. Is it open, and are both consoles on the same network?" % last_address)
		return
	if _lost > PATIENCE:
		_over(HOST_GONE)
		return
	if _lost < 0.0:
		_lost = 0.0
		said.emit("The connection was lost. Trying again.")
	_again = KNOCK_AGAIN
	note("knocking again in %d s; lost for %d s" % [KNOCK_AGAIN, _lost])
	changed.emit()


## The others are gone. Whoever hears of it already finds us without them.
func _alone(now: int) -> void:
	var others := roster.keys().filter(func(id: int) -> bool: return id != _id)
	state = now
	roster = {1: roster[1]} if now == HOST else {}
	_purse.clear()
	_keys.clear()
	for id: int in others:
		parted.emit(id)


func _process(dt: float) -> void:
	_clock += dt
	if _lost >= 0.0:
		_lost += dt
	if state == JOINING:
		if _again > 0.0:
			_again -= dt
			if _again <= 0.0 and _reach() != "":
				_over(HOST_GONE)
		elif _seeking:
			_look_for_code()
		elif _clock > (ANSWER + JOIN_TIME if _asked else KNOCK if _lost >= 0.0 else JOIN_TIME):
			_on_failed()
	elif state == GUEST:
		_quiet = 0.0 if _enet.host.pop_statistic(ENetConnection.HOST_TOTAL_RECEIVED_PACKETS) > 0 else _quiet + minf(dt, 0.25) # a hitch of our own is not their silence
		if _quiet > SILENCE:
			note("nothing from the host for %d s" % SILENCE)
			_quiet = 0.0
			_retry()
	elif state == HOST and _lost >= 0.0:
		_again -= dt
		if _again <= 0.0:
			_again = AGAIN
			if _open_door():
				_lost = -1.0
				_again = AGAIN
				_untold = true
			elif _lost > PATIENCE:
				_over("The network went away, and your world is closed.")
	elif state == HOST:
		if _untold:
			_again -= dt
			if roster.size() > 1 or (_again <= 0.0 and _has_network()):
				_untold = false
				_again = 0.0
				said.emit("Your world is open again.")
				changed.emit()
			elif _again <= 0.0:
				_again = 1.0
		for id: int in _waiting.keys():
			_waiting[id] += dt
			if _waiting[id] > HELLO_TIME:
				note("%d never said hello" % id)
				_waiting.erase(id)
				_enet.disconnect_peer(id)
		for id: int in asking.keys():
			asking[id].seconds += dt
			if asking[id].seconds > ANSWER:
				answer(id, false)
		for key: String in _kept.keys():
			_kept[key].left -= dt
			if _kept[key].left <= 0.0:
				_kept.erase(key)
	if shared():
		_since_report += dt
		if _since_report > REPORT:
			_since_report = 0.0
			for l in links():
				note(l)


## A door opens without a network too, so ask the system to send one byte to everybody at home: with the cable out it cannot.
func _has_network() -> bool:
	var probe := PacketPeerUDP.new()
	if probe.bind(0, "0.0.0.0") != OK:
		return false
	probe.set_broadcast_enabled(true)
	probe.set_dest_address("255.255.255.255", find_port)
	return probe.put_packet(PackedByteArray([0])) == OK


## Whoever answers our search with the code we were given is where we knock.
func _look_for_code() -> void:
	for w: Dictionary in finder.worlds.values():
		if w.code == _seeking:
			if w.proto != proto:
				_over(SAME_VERSION)
				return
			last_address = "%s:%d" % [w.address, w.port]
			write()
			if _reach() != "":
				_over("This console could not start a connection. Is it on the network?")
			return
	if _clock > SEEK:
		note("nobody answers to %s" % _seeking)
		# a game from before there were codes answers without one: that world is the likeliest to be meant
		var old := finder.worlds.values().any(func(w: Dictionary) -> bool: return w.code == "" and w.proto != proto)
		_over("No world has that code." + (" One that is open here needs the same version of the game." if old else ""))


func _tell_roster() -> void:
	for id: int in roster:
		if id != 1:
			_who.rpc_id(id, roster)


func _free_name(wanted: String) -> String:
	var plain := clean(wanted, NAME_MAX)
	if plain == "":
		plain = "Wanderer"
	var names := roster.values().map(func(r: Dictionary) -> String: return str(r.name).to_lower())
	var out := plain
	var n := 2
	while names.has(out.to_lower()):
		out = "%s %d" % [plain.left(NAME_MAX - 2), n]
		n += 1
	return out


# ------------------------------------------------------------------ what the game sends

## To everybody (the host), to one friend (the host, with `to`), or to the host (a guest). `quick` may be lost, and what
## comes late is dropped: for things that are sent again a moment later.
func send(what: StringName, data: Variant, to := 0, quick := false) -> void:
	if state == GUEST:
		_one(1, what, data, quick)
	elif state == HOST:
		for id: int in roster:
			if id != 1 and (to == 0 or to == id):
				_one(id, what, data, quick)


func _one(id: int, what: StringName, data: Variant, quick: bool) -> void:
	if not _enet or _enet.get_connection_status() != MultiplayerPeer.CONNECTION_CONNECTED:
		return # gone a moment ago, and not told of it yet
	_sent += 1
	if quick:
		_quick.rpc_id(id, what, data)
	else:
		_sure.rpc_id(id, what, data)


## On the same channel as the door, so nothing sent to a guest overtakes their welcome.
@rpc("any_peer", "call_remote", "reliable")
func _sure(what: StringName, data: Variant) -> void:
	_take(what, data)


@rpc("any_peer", "call_remote", "unreliable_ordered")
func _quick(what: StringName, data: Variant) -> void:
	_take(what, data)


func _take(what: StringName, data: Variant) -> void:
	var from := multiplayer.get_remote_sender_id()
	# nobody is listened to before they are let in
	if state == HOST and roster.has(from) or state == GUEST and from == 1:
		_received += 1
		got.emit(from, what, data)


# ------------------------------------------------------------------ chat

## Writes to everybody here. "" or why not. Our own line shows when the host has passed it on.
func write_line(text: String) -> String:
	text = clean(text, TEXT_MAX)
	if text == "":
		return ""
	if not Settings.value("text_chat"):
		return "Text chat is off. Settings, Play together turns it on."
	if not shared():
		return "Nobody is here to read that."
	if state == HOST:
		_spread(1, text)
	else:
		_line.rpc_id(1, text)
	return ""


@rpc("any_peer", "call_remote", "reliable")
func _line(text: String) -> void:
	var id := multiplayer.get_remote_sender_id()
	text = clean(text, TEXT_MAX)
	if state != HOST or not roster.has(id) or text == "":
		return
	var now := Time.get_ticks_msec() / 1000.0
	var p: Dictionary = _purse.get_or_add(id, {"left": LINES, "at": now})
	p.left = minf(LINES, p.left + (now - p.at) / LINE_EVERY)
	p.at = now
	if p.left < 1.0:
		_told.rpc_id(id, "", "You write too fast. That line was not sent.")
		return
	p.left -= 1.0
	_spread(id, text)


func _spread(from: int, text: String) -> void:
	var who := name_of(from)
	for id: int in roster:
		if id != 1:
			_told.rpc_id(id, who, text)
	_hear(who, text)


@rpc("authority", "call_remote", "reliable")
func _told(who: String, text: String) -> void:
	if state == GUEST:
		_hear(clean(who, NAME_MAX), clean(text, TEXT_MAX))


func _news(text: String) -> void:
	for id: int in roster:
		if id != 1:
			_told.rpc_id(id, "", text)
	_hear("", text)


func _hear(who: String, text: String) -> void:
	if who and not Settings.value("text_chat"):
		return
	lines.append({"who": who, "text": text})
	if lines.size() > OLD_LINES:
		lines.pop_front()
	heard.emit(who, text)


## One line of plain text: nothing that breaks a line, turns it round or is not to be seen.
static func clean(text: String, most: int) -> String:
	var out := ""
	for c in text.left(most * 4):
		var u := c.unicode_at(0)
		if u < 32 or u >= 0x7f and u < 0xa0 or u == 0xad or u >= 0x200b and u <= 0x200f or u >= 0x2028 and u <= 0x202e or u >= 0x2060 and u <= 0x206f or u == 0xfeff:
			c = " "
		if c != " " or not out.ends_with(" "):
			out += c
	return out.strip_edges().left(most).strip_edges()


# ------------------------------------------------------------------ what happened

## A line in the record: on the television under Connection details, and in the console's start.log.
func note(text: String) -> void:
	var line := "%s %s" % [Time.get_time_string_from_system(), text.left(240)]
	print("net: ", line)
	journal.append(line)
	if journal.size() > 60:
		journal.remove_at(0)


## How each connection does.
func links() -> PackedStringArray:
	var out := PackedStringArray()
	if _enet and _enet.get_connection_status() == MultiplayerPeer.CONNECTION_CONNECTED:
		for id in multiplayer.get_peers():
			var p := _enet.get_peer(id)
			if p:
				out.append("%s at %s: answers in %d ms, %.1f%% lost" % [name_of(id), p.get_remote_address(), p.get_statistic(ENetPacketPeer.PEER_ROUND_TRIP_TIME),
					100.0 * p.get_statistic(ENetPacketPeer.PEER_PACKET_LOSS) / ENetPacketPeer.PACKET_LOSS_SCALE])
		out.append("messages: %d sent, %d received" % [_sent, _received])
	return out


## Everything worth reading aloud when two consoles cannot find each other.
func report() -> PackedStringArray:
	var mine := addresses()
	var out := PackedStringArray([
		"%s. Version %d, %s." % [["Alone", "Open to friends", "Joining", "In a friend's world"][state], proto, OS.get_model_name()],
		"This console: %s" % (", ".join(mine) if mine else "no network address"),
		"Ports: UDP %d to play, %d to search" % [port, find_port],
	])
	out.append_array(links())
	out.append("")
	for i in range(journal.size() - 1, maxi(-1, journal.size() - 13), -1):
		out.append(journal[i])
	return out


## Our IPv4 addresses on home networks.
static func addresses() -> Array[String]:
	var out: Array[String] = []
	for a in IP.get_local_addresses():
		if a.count(".") == 3 and not a.begins_with("127.") and not a.begins_with("169.254."):
			out.append(a)
	# a home router hands out 192.168 far more often than anything else
	out.sort_custom(func(x: String, y: String) -> bool: return x.begins_with("192.168.") and not y.begins_with("192.168."))
	return out


# ------------------------------------------------------------------ kept, and put aside

func read() -> void:
	var kept := ConfigFile.new()
	if kept.load(file) == OK:
		var n := clean(str(kept.get_value("net", "name", "")), NAME_MAX)
		my_name = n if n else my_name
		last_address = str(kept.get_value("net", "address", ""))
		code = plain_code(str(kept.get_value("net", "code", "")))
		if code.length() != CODE:
			code = ""


func write() -> void:
	var kept := ConfigFile.new()
	kept.set_value("net", "name", my_name)
	kept.set_value("net", "address", last_address)
	kept.set_value("net", "code", code)
	kept.save(file)


func rename(to: String) -> void:
	to = clean(to, NAME_MAX)
	if to:
		my_name = to
		write()
		changed.emit()


## The console takes the sockets away from a game that is put aside, so they are given back in good order and opened again.
func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_PAUSED:
		if _seeking or state == JOINING and _lost < 0.0:
			leave("", FAREWELL_ASIDE) # not in anywhere yet, so there is nothing to come back to
		_wake = state
		_sought = finder.looking()
		if state != ALONE:
			note("put aside")
			_farewell("aside", FAREWELL_ASIDE)
			_keep_seats()
			_alone(ALONE)
			_drop()
		finder.stop()
	elif what == NOTIFICATION_APPLICATION_RESUMED and _wake == ALONE:
		if _sought:
			finder.look()
		_sought = false
	elif what == NOTIFICATION_APPLICATION_RESUMED:
		note("back")
		var was := _wake
		_wake = ALONE
		if was == HOST:
			var wrong := open()
			if wrong:
				_over(wrong)
		else:
			_lost = 0.0
			if _reach() != "":
				_over(HOST_GONE)
	elif what in [NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_EXIT_TREE] and state != ALONE:
		_farewell("closed")
