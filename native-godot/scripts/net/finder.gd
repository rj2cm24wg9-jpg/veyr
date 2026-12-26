class_name NetFinder
extends Node
## Finds open worlds on the home network. The host answers a short question on FIND_PORT; whoever looks asks everybody at
## once (broadcast) and, because many routers and wireless access points swallow that, every address nearby one by one.

signal found(worlds: Array[Dictionary])

const ASK := "VEYR-FIND"
const HERE := "VEYR-HERE "
const EVERY := 3.0
const A_FRAME := 12 ## addresses asked in a frame, so that no router is flooded
const FORGET := 14.0
const SWEEP := 4 ## every so many rounds each address is asked by name; broadcasts go out every round

## Worlds that answered: {address, port, name, code, players, max, proto, at}.
var worlds: Dictionary = {}
## Host: what to answer, Callable() -> Dictionary.
var answer := Callable()

var _udp := PacketPeerUDP.new()
var _looking := false
var _wait := 0.0
var _round := 0
var _queue: Array[String] = []


## Host: answers whoever looks. OK, or why nobody will find this world (joining by address still works).
func listen() -> Error:
	_udp.close()
	_looking = false
	# 0.0.0.0 and not "*": a socket for both kinds of address does not take IPv4 broadcasts everywhere
	return _udp.bind(Net.find_port, "0.0.0.0")


func look() -> Error:
	_udp.close()
	worlds.clear()
	_queue.clear()
	_wait = 0.0
	_round = 0
	var err := _udp.bind(0, "0.0.0.0")
	_looking = err == OK
	if _looking:
		_udp.set_broadcast_enabled(true)
	return err


func looking() -> bool:
	return _looking


func stop() -> void:
	_udp.close()
	_looking = false
	_queue.clear()


func _process(dt: float) -> void:
	if not _udp.is_bound():
		return
	if _looking:
		_wait -= dt
		if _wait <= 0.0:
			_wait = EVERY
			# whoever was found is asked again each round, or a world only the sweep reaches would come and go
			_queue = everyone(Net.addresses()) if _round % SWEEP == 0 else everyone([])
			for w: Dictionary in worlds.values():
				_queue.append(w.address)
			_round += 1
			_forget()
		for i in mini(A_FRAME, _queue.size()):
			_udp.set_dest_address(_queue.pop_back(), Net.find_port)
			_udp.put_packet(ASK.to_ascii_buffer())
	# a flood of packets must not hold a frame
	for i in mini(64, _udp.get_available_packet_count()):
		var bytes := _udp.get_packet()
		if _udp.get_packet_error() != OK or bytes.size() > 512:
			continue
		var text := bytes.get_string_from_utf8()
		if _looking:
			_hear(text, _udp.get_packet_ip())
		elif text == ASK and answer.is_valid():
			_udp.set_dest_address(_udp.get_packet_ip(), _udp.get_packet_port())
			_udp.put_packet((HERE + JSON.stringify(answer.call())).to_utf8_buffer())


## Every address to ask, the likeliest last (they are taken from the end).
static func everyone(mine: Array[String]) -> Array[String]:
	var out: Array[String] = []
	for a: String in mine.slice(0, 3):
		var near: String = a.left(a.rfind(".") + 1)
		for i in range(254, 0, -1):
			if near + str(i) != a:
				out.append(near + str(i))
		out.append(near + "255")
	out.append("127.0.0.1") # two copies on one computer
	out.append("255.255.255.255")
	return out


func _hear(text: String, from: String) -> void:
	if not text.begins_with(HERE):
		return
	var json := JSON.new()
	if json.parse(text.substr(HERE.length())) != OK or not json.data is Dictionary:
		return
	var d: Dictionary = json.data
	for part: String in ["port", "players", "max", "proto"]:
		if not d.get(part) is float:
			return
	# this very computer answers under more than one address
	var id := str(d.get("id", from)).left(40)
	var known: bool = worlds.has(id)
	if not known and worlds.size() >= 16:
		return
	worlds[id] = {
		"address": worlds[id].address if known else from, "port": clampi(int(d.port), 1, 65535), "name": Net.clean(str(d.get("name", "")), Net.NAME_MAX),
		"code": Net.plain_code(str(d.get("code", ""))).left(Net.CODE), "players": int(d.players), "max": int(d.max), "proto": int(d.proto), "at": Time.get_ticks_msec(),
	}
	if not known:
		Net.note("found %s's world at %s:%d (%d of %d, version %d)" % [worlds[id].name, from, d.port, d.players, d.max, d.proto])
	_tell()


func _forget() -> void:
	for id: String in worlds.keys():
		if Time.get_ticks_msec() - int(worlds[id].at) > FORGET * 1000.0:
			worlds.erase(id)
			_tell()


func _tell() -> void:
	var list: Array[Dictionary] = []
	list.assign(worlds.values())
	found.emit(list)
