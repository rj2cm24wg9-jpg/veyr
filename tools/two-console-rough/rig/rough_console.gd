class_name RoughConsole
extends TestConsole
## A console that also counts what reaches it, plays by itself, and tells how it is doing.

var _heard := {} ## what -> how often
var _gaps := {} ## what -> the longest wait for it, ms
var _was := {}
var _errors := 0


func begin(args: Dictionary) -> void:
	super(args)
	Net.got.connect(func(_from: int, what: StringName, _d: Variant) -> void:
		var now := Time.get_ticks_msec()
		_heard[what] = int(_heard.get(what, 0)) + 1
		if _was.has(what):
			_gaps[what] = maxi(int(_gaps.get(what, 0)), now - int(_was[what]))
		_was[what] = now)


## What came since this was last asked: {counts, gaps, links}.
func tally() -> Dictionary:
	var out := {"n": _heard.duplicate(), "gap": _gaps.duplicate(), "links": Net.links(), "throttle": []}
	if Net._enet and Net._enet.get_connection_status() == MultiplayerPeer.CONNECTION_CONNECTED:
		for id in Net.multiplayer.get_peers():
			var p := Net._enet.get_peer(id)
			if p:
				out.throttle.append([p.get_statistic(ENetPacketPeer.PEER_PACKET_THROTTLE), p.get_statistic(ENetPacketPeer.PEER_ROUND_TRIP_TIME), p.get_statistic(ENetPacketPeer.PEER_LAST_ROUND_TRIP_TIME), p.get_statistic(ENetPacketPeer.PEER_LAST_ROUND_TRIP_TIME_VARIANCE)])
	_heard.clear()
	_gaps.clear()
	return out
