extends RefCounted

# Adapter boundary for ProximityVoice (6fc9f1b4). Solo never wires a
# transport. A future online host owns consent, live peers and signalling.
signal voice_command(method: String, arguments: Array)
signal text_requested(message: String)

const STATES := ["off","requesting","ready","unsupported","denied","unavailable","interrupted"]
const QUICK := ["Meet at the quarry", "Need help", "Ready"]
var status := "off"
var mode := "mute"
var transmitting := false
var speaking := false
var online := false
var held := false
var choice := 0
var feedback := ""

func apply_snapshot(snapshot: Dictionary):
	status = snapshot.get("status","unavailable") if snapshot.get("status") in STATES else "unavailable"
	transmitting = online and status == "ready" and snapshot.get("transmitting") == true
	speaking = transmitting and snapshot.get("speaking") == true
	if status != "ready":
		held = false

func send_text(message: String) -> bool:
	var clean := message.strip_edges()
	if not online or clean.is_empty() or clean.length() > 160 or clean.contains("\n"):
		return false
	text_requested.emit(clean)
	return true

func request_join(consent: bool):
	if online and consent and status not in ["ready","requesting"]:
		status = "requesting"
		voice_command.emit("join",[])

func set_mode(value: String):
	if not online or status != "ready" or value not in ["mute","ptt","open"]:
		return
	hold(false)
	mode = value
	voice_command.emit("setMode",[mode])

func hold(pressed: bool):
	if held == pressed or (pressed and (not online or status != "ready" or mode != "ptt")):
		return
	held = pressed
	voice_command.emit("hold",[pressed])

func leave():
	hold(false)
	if online:
		voice_command.emit("silence",[])
		voice_command.emit("leave",[])
	online = false
	mode = "mute"
	apply_snapshot({"status":"off"})

func panel() -> String:
	return "Chat   /   %s     Voice: %s • %s     Mic: %s\n‹  %s  ›     A  Send     B  Close\n%s" % [
		"Online" if online else "Solo • offline",status,mode,
		"speaking" if speaking else ("transmitting" if transmitting else "inactive"), QUICK[choice], feedback]
