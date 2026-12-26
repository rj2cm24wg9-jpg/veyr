class_name FarLine
extends Line
## Friends in other houses: both ends call out to the realtime service the browser game already uses, which passes
## messages between those on one topic, so that no router has to let anything in. It speaks the service's Phoenix protocol
## and stores nothing. Where the service is stands in `service()`; without it there is only the home network.

const PLACE := "res://data/net_service.json"

var _ws := WebSocketPeer.new()
var _url := ""
var _topic := ""
var _ref := 0
var _beat := 0
var _joined := false
var _retry := 0


## {url, key}, or {} when this build was made without one.
static func service() -> Dictionary:
	var at := OS.get_environment("VEYR_NET_SERVICE")
	if at:
		return {"url": at, "key": "test"}
	if not FileAccess.file_exists(PLACE):
		return {}
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(PLACE))
	return d if d is Dictionary and d.has("url") and d.has("key") else {}


static func on(topic: String) -> FarLine:
	var s := service()
	if s.is_empty():
		return null
	var l := FarLine.new()
	l.shared = true
	# the free allowance is a hundred messages a second for a world, counted where they arrive as well
	l.rates = [10.0, 10.0, 7.0, 5.0]
	l._topic = "realtime:vm-" + topic
	l._url = "%s/realtime/v1/websocket?apikey=%s&vsn=1.0.0" % [str(s["url"]).replace("https://", "wss://"), s["key"]]
	l._open()
	return l


func _open() -> void:
	_ws = WebSocketPeer.new()
	_ws.inbound_buffer_size = 1 << 20
	_ws.outbound_buffer_size = 1 << 20
	_ws.max_queued_packets = 4096
	_joined = false
	state = "" if _ws.connect_to_url(_url) == OK else "The far line could not be opened"


func _put(topic: String, event: String, payload: Dictionary) -> void:
	_ref += 1
	_ws.send_text(JSON.stringify({"topic": topic, "event": event, "payload": payload, "ref": str(_ref), "join_ref": "1"}))


func poll() -> void:
	_ws.poll()
	var now := Time.get_ticks_msec()
	match _ws.get_ready_state():
		WebSocketPeer.STATE_OPEN:
			if not _joined and _retry != -1:
				_retry = -1
				_beat = now
				_put(_topic, "phx_join", {"config": {"broadcast": {"self": false, "ack": false}, "presence": {"key": ""}, "private": false}})
			if now - _beat > 25000:
				_beat = now
				_put("phoenix", "heartbeat", {})
			while _ws.get_available_packet_count() > 0:
				_read(_ws.get_packet().get_string_from_utf8())
		WebSocketPeer.STATE_CLOSED:
			if _joined or state == "up":
				_joined = false
				state = "The far line broke"
				lost.emit("")
			# keeps trying: a console wakes, a router restarts
			if _retry <= 0:
				_retry = now + 2000
			elif now > _retry:
				_open()
				_retry = 0


func _read(text: String) -> void:
	var m: Variant = JSON.parse_string(text)
	if not m is Dictionary or m.get("topic") != _topic:
		return
	var p: Variant = m.get("payload")
	match m.get("event"):
		"phx_reply":
			if not _joined and p is Dictionary and p.get("status") == "ok":
				_joined = true
				state = "up"
			elif not _joined:
				state = "The far line was refused"
		"broadcast":
			if p is Dictionary and p.get("payload") is Dictionary and p["payload"].get("d") is String:
				heard.emit("far", Marshalls.base64_to_raw(p["payload"]["d"]))
		"phx_error", "phx_close":
			_ws.close()


func send(_who: String, data: PackedByteArray, _sure: bool) -> void:
	if _joined:
		_put(_topic, "broadcast", {"type": "broadcast", "event": "m", "payload": {"d": Marshalls.raw_to_base64(data)}})


func close() -> void:
	if _joined:
		_put(_topic, "phx_leave", {})
	_ws.close()
	state = "closed"
