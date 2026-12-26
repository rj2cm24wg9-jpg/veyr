class_name HomeLine
extends Line
## Consoles in one house: the host listens, the others call it. ENet over the home network, found by a shout.
## An Xbox gives a developer's app the ports from 57344 up and no others.

const PORT := 57710
const SHOUT := 57711
const SEATS := 6

var address := ""
var _enet: ENetConnection
var _peers: Dictionary[String, ENetPacketPeer] = {}
var _ear: PacketPeerUDP
var _topic := ""
var _hosting := false
var _count := 0
var _since := 0.0
var _last := 0


static func open_door(topic: String) -> HomeLine:
	var l := HomeLine.new()
	l._topic = topic
	l._hosting = true
	l._enet = ENetConnection.new()
	var e := l._enet.create_host_bound("*", PORT, SEATS, 2)
	if e != OK:
		l.state = "The home network could not be opened (%s)" % error_string(e)
		l._enet = null
		return l
	l._ear = PacketPeerUDP.new()
	if l._ear.bind(SHOUT) != OK:
		l._ear = null # still reachable by its address
	l.state = "up"
	return l


## Calls a host: at `to`, or whoever answers a shout for this world.
static func call_host(topic: String, to := "") -> HomeLine:
	var l := HomeLine.new()
	l._topic = topic
	l._enet = ENetConnection.new()
	if l._enet.create_host(1, 2) != OK:
		l.state = "This console has no network"
		return l
	if to:
		l._dial(to)
	else:
		l._ear = PacketPeerUDP.new()
		l._ear.set_broadcast_enabled(true)
		l._ear.bind(0)
		l._shout()
	return l


func _shout() -> void:
	for to: String in ["255.255.255.255", "127.0.0.1"]:
		_ear.set_dest_address(to, SHOUT)
		_ear.put_packet(("veyrmarch? " + _topic).to_ascii_buffer())


func _dial(to: String) -> void:
	if _enet.connect_to_host(to, PORT, 2) == null:
		state = "The host could not be reached"
	else:
		address = to


func poll() -> void:
	if _ear:
		while _ear.get_available_packet_count() > 0:
			var said := _ear.get_packet().get_string_from_ascii()
			if _hosting and said == "veyrmarch? " + _topic:
				_ear.set_dest_address(_ear.get_packet_ip(), _ear.get_packet_port())
				_ear.put_packet(("veyrmarch! " + _topic).to_ascii_buffer())
			elif not _hosting and address == "" and said == "veyrmarch! " + _topic:
				_dial(_ear.get_packet_ip())
		if not _hosting and address == "":
			var now := Time.get_ticks_msec()
			if now - _last > 400:
				_last = now
				_shout()
	if _enet == null:
		return
	for i in 256:
		var e: Array = _enet.service()
		if e[0] == ENetConnection.EVENT_NONE or e[0] == ENetConnection.EVENT_ERROR:
			break
		var p: ENetPacketPeer = e[1]
		match e[0]:
			ENetConnection.EVENT_CONNECT:
				_count += 1
				var id := "h%d" % _count
				p.set_meta(&"who", id)
				p.set_timeout(0, 4000, 8000)
				_peers[id] = p
				state = "up"
			ENetConnection.EVENT_DISCONNECT:
				var id: String = p.get_meta(&"who", "")
				_peers.erase(id)
				if not _hosting:
					state = "The host is gone"
				lost.emit(id)
			ENetConnection.EVENT_RECEIVE:
				heard.emit(p.get_meta(&"who", ""), p.get_packet())


func send(who: String, data: PackedByteArray, sure: bool) -> void:
	var how := ENetPacketPeer.FLAG_RELIABLE if sure else ENetPacketPeer.FLAG_UNRELIABLE_FRAGMENT
	for id in _peers:
		if who == "" or who == id:
			_peers[id].send(0 if sure else 1, data, how)


func close() -> void:
	if _enet:
		_enet.flush() # what was said last still goes
	for p: ENetPacketPeer in _peers.values():
		p.peer_disconnect_now()
	_peers.clear()
	if _enet:
		_enet.destroy()
		_enet = null
	if _ear:
		_ear.close()
		_ear = null
	state = "closed"
