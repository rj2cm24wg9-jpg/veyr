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

func tick(listener: Dictionary, peers: Array, connected: bool) -> Dictionary:
    if link == null:
        return {}
    link.frame(JSON.stringify({"connected": connected, "listener": listener, "peers": peers}))
    var result = JSON.parse_string(link.poll())
    return result if result is Dictionary else {}

func incoming(sender_cid: String, event: Dictionary) -> bool:
    return link != null and link.receive(sender_cid, JSON.stringify(event))

func stop() -> void:
    if link != null:
        link.dispose()
        link = null
