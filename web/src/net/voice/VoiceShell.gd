# Godot 4 web adapter. Instantiate once per multiplayer room.
extends RefCounted

var link: JavaScriptObject

func start(cid: String) -> bool:
    stop()
    if not OS.has_feature("web"):
        return false
    var api := JavaScriptBridge.get_interface("VeyrVoice")
    if api == null:
        return false
    link = api.create(cid)
    return link != null

func tick(listener: Dictionary, peers: Array, connected: bool, party: Dictionary = {}) -> Dictionary:
    if link == null:
        return {}
    var frame := {"connected": connected, "listener": listener, "peers": peers}
    if not party.is_empty():
        frame.party = party
    link.frame(JSON.stringify(frame))
    var result = JSON.parse_string(link.poll())
    return result if result is Dictionary else {}

func incoming(sender_cid: String, event: Dictionary) -> bool:
    return link != null and event.get("k") == "chat1" and link.receive(sender_cid, JSON.stringify(event))

# Only call for authenticated, recipient-only packets.
func direct(sender_cid: String, event: Dictionary) -> bool:
    return link != null and event.get("k") in ["chat2", "voice1"] and link.receive(sender_cid, JSON.stringify(event))

func send_text(channel: String, text: String) -> bool:
    return link != null and link.send(channel, text)

func mute_text(cid: String, muted: bool) -> void:
    if link != null:
        link.muteText(cid, muted)

func block_peer(cid: String, blocked: bool) -> void:
    if link != null:
        link.block(cid, blocked)

func stop() -> void:
    if link != null:
        link.dispose()
        link = null
