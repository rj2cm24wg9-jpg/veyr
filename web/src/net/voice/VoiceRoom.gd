# Godot web host. Mount in the online scene only. The realm supplies a dedicated
# already authenticated socket. No implicit connection, capture or solo transport.
extends CanvasLayer
var shell := preload("VoiceShell.gd").new()
var panel := preload("VoicePanel.gd").new()
var failure := ""
var _socket: WebSocketPeer
var _camera: Camera3D
var _names: Dictionary
var _chat
var _elapsed := 0.0
var _state := {}
var _banner := Label.new()
# Single transient message while the panel is closed. No history or disk writes.
var _pending := {}
var _until := 0

func _ready() -> void:
    layer = 20
    set_process(false)
    _banner.hide()
    _banner.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    _banner.add_theme_color_override("font_color",Color("f6e7c8"))
    _banner.add_theme_color_override("font_shadow_color",Color.BLACK)
    _banner.add_theme_constant_override("shadow_offset_y",2)
    _banner.clip_text = true
    _banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
    add_child(_banner)
    add_child(panel)

func attach(socket: WebSocketPeer, cid: String, camera: Camera3D, names: Dictionary, chat) -> bool:
    stop()
    failure = "Chat offline"
    if socket == null or socket.get_ready_state() != WebSocketPeer.STATE_OPEN or not is_instance_valid(camera):
        return false
    if not shell.start(cid,true):
        failure = shell.failure
        return false
    _socket = socket
    _camera = camera
    _names = names
    _chat = chat
    _chat.voice_command.connect(_command)
    _chat.text_requested.connect(_send)
    _elapsed = 0.1
    failure = "Waiting for chat access"
    set_process(true)
    return true

func _command(method: String, args: Array) -> void:
    if shell.link == null:
        return
    match method:
        "join": shell.link.join()
        "setMode":
            if args.size() == 1 and args[0] in ["mute","ptt","open"]:
                shell.link.mode(args[0])
        "hold":
            if args.size() == 1:
                shell.link.hold(args[0] == true)
        "silence":
            shell.release_ptt()
            shell.link.mode("mute")
        "leave": stop()

func _send(text: String) -> void:
    if not shell.send_text(_state.get("channel","proximity"),text):
        _chat.feedback = "No eligible players or sending too quickly"

func open() -> bool:
    if not _state.get("online",false):
        return false
    var unread := [_pending] if _readable() else []
    panel.show_room(shell,{"state":_state,"messages":unread},_names)
    _pending = {}
    _banner.hide()
    return panel.visible

func _readable() -> bool:
    if _pending.is_empty() or Time.get_ticks_msec() >= _until or _pending.channel != _state.channel:
        return false
    for person in _state.contacts:
        if person.cid == _pending.from:
            return person.canText and person.text and not person.blocked and not person.muted
    return false

func _process(delta: float) -> void:
    _elapsed += delta
    if _elapsed < 0.1:
        return
    _elapsed = 0.0
    if not is_instance_valid(_camera):
        stop()
        return
    var batch := shell.pump(_socket,_camera.global_basis.x)
    if shell.link == null:
        stop()
        return
    _state = batch.get("state",{})
    _chat.online = _state.get("online",false)
    _chat.apply_snapshot(_state)
    if not _chat.online:
        panel.close()
        _pending = {}
        _banner.hide()
        failure = "Chat offline"
        return
    failure = ""
    if not panel.visible:
        for message in batch.messages:
            if message.get("channel") == _state.channel:
                _pending = message
                _until = Time.get_ticks_msec() + 12000
    if not _readable():
        _pending = {}
    panel.display(batch,_names)
    _activity()

func _activity() -> void:
    var line := ""
    if _state.status == "interrupted":
        line = "Voice stopped   ·   Open chat to rejoin"
    elif _state.mode == "open":
        line = "Open mic" + ("   ·   Speaking" if _state.speaking else "")
    elif _state.transmitting:
        line = "Talking"
    for peer in _state.contacts:
        if peer.speaking and not peer.blocked:
            line += ("   ·   " if not line.is_empty() else "") + str(_names.get(peer.cid,"Player")).left(24) + " speaking"
            break
    if not _pending.is_empty():
        line += ("   ·   " if not line.is_empty() else "") + "New " + ("party" if _pending.channel == "party" else "nearby") + " message"
    _banner.visible = not panel.visible and not line.is_empty()
    if _banner.visible:
        var size := get_viewport().get_visible_rect().size
        _banner.position = size * Vector2(0.1,0.08)
        _banner.size = size * Vector2(0.8,0.07)
        var font := ceili(28 * size.y / 1080.0)
        if _banner.get_theme_font_size("font_size") != font:
            _banner.add_theme_font_size_override("font_size",font)
        _banner.text = line

func stop() -> void:
    set_process(false)
    panel.close()
    shell.stop()
    if _chat != null:
        _chat.voice_command.disconnect(_command)
        _chat.text_requested.disconnect(_send)
        _chat.online = false
        _chat.leave()
        _chat = null
    _banner.hide()
    _state = {}
    _pending = {}
    _names = {}
    _camera = null
    _socket = null
    failure = ""

func _exit_tree() -> void:
    stop()
