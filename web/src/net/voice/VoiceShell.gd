# Godot 4 web adapter. Instantiate once per multiplayer room.
extends RefCounted

const PROTOCOL_VERSION := 1
var failure := ""
var link: JavaScriptObject
var _private := false
# The player's setting. Off by default. The host saves it and it survives room changes.
var voice_on := false

func start(cid: String, authenticated_socket := false) -> bool:
    stop()
    failure = "Chat unavailable outside the web export"
    if not OS.has_feature("web"):
        return false
    failure = "Chat session unavailable"
    if cid.is_empty() or cid.length() > 96 or not ("c"+cid.replace("-","_")).is_valid_ascii_identifier():
        return false
    failure = "Chat bridge unavailable"
    # A JavaScript null can be a non-null JavaScriptObject in an exported game.
    var version := str(JavaScriptBridge.eval(
        "!globalThis.VeyrVoice ? 'missing' : typeof VeyrVoice.create === 'function' && typeof VeyrVoice.createPrivate === 'function' ? String(VeyrVoice.protocolVersion) : 'unknown'",true))
    if version == "missing":
        return false
    failure = "Chat bridge update needed"
    if version != str(PROTOCOL_VERSION):
        return false
    var api := JavaScriptBridge.get_interface("VeyrVoice")
    if api == null:
        return false
    _private = authenticated_socket
    link = api.createPrivate(cid) if _private else api.create(cid)
    if link != null:
        failure = ""
        if voice_on:
            link.voiceOn(true)
    return link != null

# The one voice control. Call from the Settings toggle's press.
func set_voice(on: bool) -> void:
    voice_on = on
    if link != null:
        link.voiceOn(on)

func mute_voice(cid: String, muted: bool) -> void:
    if link != null:
        link.muteVoice(cid, muted)

func allow_text(cid: String) -> void:
    if link != null:
        link.allowText(cid, true)

# Feed only the dedicated authenticated connection. Never a public Room event.
func host_packet(raw: String, right: Vector3) -> bool:
    return _private and link != null and link.accept(raw, right.x, right.z)

func drain() -> Dictionary:
    if link == null:
        return {}
    var result = JSON.parse_string(link.poll())
    return result if result is Dictionary else {}

func tick(listener: Dictionary, peers: Array, connected: bool, party: Dictionary = {}) -> Dictionary:
    if link == null:
        return {}
    if _private:
        if not connected:
            stop()
            return {}
        return drain()
    var frame := {"connected": connected, "listener": listener, "peers": peers}
    if not party.is_empty():
        frame.party = party
    link.frame(JSON.stringify(frame))
    return drain()

func incoming(sender_cid: String, event: Dictionary) -> bool:
    return not _private and link != null and event.get("k") == "chat1" and link.receive(sender_cid, JSON.stringify(event))

# Only call for authenticated, recipient-only packets.
func direct(sender_cid: String, event: Dictionary) -> bool:
    return not _private and link != null and event.get("k") in ["chat2", "voice1"] and link.receive(sender_cid, JSON.stringify(event))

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

# The caller owns authentication, privilege checks and socket lifetime.
# Use a dedicated, already authenticated WebSocketPeer. Never pass the public realm socket.
func pump(socket: WebSocketPeer, right: Vector3) -> Dictionary:
    if not _private or link == null:
        return {}
    socket.poll()
    if socket.get_ready_state() != WebSocketPeer.STATE_OPEN:
        stop()
        return {}
    while socket.get_available_packet_count() > 0:
        var packet := socket.get_packet()
        if not socket.was_string_packet() or packet.size() > 65536:
            stop()
            return {}
        host_packet(packet.get_string_from_utf8(), right)
    var batch := drain()
    for event in batch.get("direct", []):
        if socket.send_text(JSON.stringify(event)) != OK:
            stop()
            return {}
    batch.erase("direct")
    return batch
