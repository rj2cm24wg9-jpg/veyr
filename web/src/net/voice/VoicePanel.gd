# Add to the host's menu CanvasLayer. Feed the already-drained, authenticated batch.
extends Control
signal dismissed

const BONE := Color("f6e7c8")
const GOLD := Color("efbc70")
const MOSS := Color("bbd49c")
const DIM := Color("c7b9b3")
const SOOT := Color("17141c")
const COPPER := Color("936444")
const SIZE := Vector2(1580, 876)
const MIC := {
    "listening":"Listening only", "off":"Mic off", "requesting":"Check permission", "denied":"Mic denied",
    "policy-blocked":"Mic blocked by host", "unsupported":"Mic unsupported",
    "no-input":"No microphone", "device-busy":"Check headset", "interrupted":"Mic interrupted",
    "unavailable":"Mic unavailable"
}
const HELP := {
    "unsupported":"Voice unavailable here. You can still use text.",
    "policy-blocked":"The host has blocked the mic. Use Listen or text.",
    "denied":"Allow the mic in site settings and retry, or use Listen or text.",
    "no-input":"Connect a headset and retry, or use Listen or text.",
    "device-busy":"Check other apps using the headset and retry. Text stays on.",
    "interrupted":"Voice stopped. Check the headset or controller before rejoining.",
    "unavailable":"No audio. Check your output and try again, or use text.",
    "requesting":"Check the permission prompt. Cancel to stay in text chat.",
    "listening":"Your mic is off. Allow a player to hear their voice."
}
# Left, right, up, down. Skip unavailable actions without leaving the modal.
const NEIGHBORS := {
    "nearby":["","party","","join"], "party":["nearby","back","","talk"],
    "back":["party","","","send"],
    "join":["","talk","nearby","person"], "talk":["join","mode","party","text"],
    "mode":["talk","draft","party","text"],
    "person":["","draft","join","voice"],
    "voice":["","text","person","block"], "text":["voice","ready","person","block"],
    "block":["","ready","text",""],
    "draft":["person","send","party","coming"], "send":["draft","","back","help"],
    "ready":["text","coming","draft",""], "coming":["ready","help","draft",""],
    "help":["coming","","send",""]
}
var _shell
var _card: Panel
var _ui := {}
var _state := {}
var _people := {}
var _names := {}
var _selected := ""
var _sender := ""
var _channel := ""
var _focus_before: Control
var _pad := -1
var _confirm_until := 0

func _box(fill: Color, edge: Color, border := 2, corners := 10) -> StyleBoxFlat:
    var style := StyleBoxFlat.new()
    style.bg_color = fill
    style.border_color = edge
    style.set_border_width_all(border)
    style.set_corner_radius_all(corners)
    return style

func _place(key: String, child: Control, rect: Rect2, font := 29) -> void:
    _card.add_child(child)
    _ui[key] = child
    child.name = key
    child.position = rect.position
    child.size = rect.size
    child.add_theme_font_size_override("font_size",font)
    child.add_theme_color_override("font_color",BONE)

func _label(key: String, value: String, rect: Rect2, font := 28, color := BONE) -> void:
    var label := Label.new()
    label.text = value
    label.clip_text = true
    label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
    _place(key,label,rect,font)
    label.add_theme_color_override("font_color",color)

func _button(key: String, value: String, rect: Rect2, action: Callable) -> Button:
    var button := Button.new()
    button.text = value
    button.clip_text = true
    button.focus_mode = FOCUS_ALL
    _place(key,button,rect,28)
    button.add_theme_stylebox_override("normal",_box(Color("342933"),COPPER))
    button.add_theme_stylebox_override("hover",_box(Color("48353b"),GOLD))
    button.add_theme_stylebox_override("pressed",_box(Color("644338"),GOLD))
    button.add_theme_stylebox_override("disabled",_box(Color("241f2a"),Color("54474f")))
    button.add_theme_stylebox_override("focus",_box(Color.TRANSPARENT,GOLD,5))
    button.add_theme_color_override("font_disabled_color",Color("a99ca4"))
    button.add_theme_color_override("font_focus_color",GOLD)
    button.pressed.connect(action)
    return button

func _ready() -> void:
    hide()
    set_anchors_and_offsets_preset(PRESET_FULL_RECT)
    var shade := ColorRect.new()
    shade.color = Color("100e19cb")
    add_child(shade)
    shade.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
    _card = Panel.new()
    add_child(_card)
    _card.size = SIZE
    var frame := _box(SOOT,COPPER,3,18)
    frame.shadow_color = Color("08060ab0")
    frame.shadow_size = 26
    _card.add_theme_stylebox_override("panel",frame)
    resized.connect(_fit)
    _fit()
    _label("heading","Voice & chat",Rect2(52,30,560,78),54)
    _label("mic","Mic off",Rect2(902,47,386,52),30,GOLD)
    _ui.mic.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
    _button("back","B   Close",Rect2(1320,38,208,72),close)
    _button("nearby","Nearby   ·   24 m",Rect2(52,140,348,78),_switch.bind("proximity"))
    _button("party","Party",Rect2(416,140,260,78),_switch.bind("party"))
    _label("scope","",Rect2(728,146,800,65),28,DIM)
    _label("voice_heading","VOICE",Rect2(52,248,620,44),26,GOLD)
    _button("join","Join voice",Rect2(52,306,206,78),_join)
    var talk := _button("talk","Hold to talk",Rect2(270,306,196,78),func(): pass)
    talk.button_down.connect(_talk.bind(true))
    talk.button_up.connect(_talk.bind(false))
    talk.focus_exited.connect(_release)
    _button("mode","Listen",Rect2(478,306,198,78),_mode)
    _ui.mode.focus_exited.connect(_cancel_confirm)
    _label("hint","",Rect2(52,398,625,90),26,DIM)
    _ui.hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    _label("contacts","PLAYERS",Rect2(52,505,620,44),26,GOLD)
    _button("person","No players",Rect2(52,558,624,74),_next)
    _button("voice","Allow voice",Rect2(52,648,300,74),_voice)
    _button("text","Allow text",Rect2(368,648,308,74),_text)
    _button("block","Block player",Rect2(52,738,624,74),_block)
    _label("chat_heading","CHAT",Rect2(728,248,800,44),26,GOLD)
    var chat := Panel.new()
    chat.add_theme_stylebox_override("panel",_box(Color("25202f"),Color("514451")))
    _place("paper",chat,Rect2(728,306,800,222))
    _label("author","",Rect2(752,322,516,42),26,MOSS)
    var more := _button("more","X   More",Rect2(1280,314,224,54),_next_page)
    more.focus_mode = FOCUS_NONE
    more.hide()
    _label("message","",Rect2(752,374,750,138),28)
    _ui.message.vertical_alignment = VERTICAL_ALIGNMENT_TOP
    _ui.message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    _ui.message.clip_contents = true
    _ui.message.max_lines_visible = 3
    var edit := LineEdit.new()
    edit.placeholder_text = "Write a message"
    edit.max_length = 240
    edit.add_theme_stylebox_override("normal",_box(Color("24212a"),COPPER))
    edit.add_theme_stylebox_override("focus",_box(Color("24212a"),GOLD,4))
    edit.text_submitted.connect(_send)
    _place("draft",edit,Rect2(728,550,614,76),28)
    _button("send","Send",Rect2(1358,550,170,76),func(): _send(edit.text))
    _label("quick","QUICK REPLIES",Rect2(728,646,800,44),26,GOLD)
    _button("ready","Ready",Rect2(728,700,216,74),_send.bind("Ready"))
    _button("coming","On my way",Rect2(960,700,280,74),_send.bind("On my way"))
    _button("help","Need help",Rect2(1256,700,272,74),_send.bind("Need help"))
    _label("notice","",Rect2(728,792,800,48),26,DIM)
    visibility_changed.connect(_release)

func _fit() -> void:
    var factor := minf(size.x/1920.0,size.y/1080.0)
    _card.scale = Vector2.ONE * factor
    _card.position = (size - SIZE * factor) * 0.5

func show_room(shell, batch: Dictionary, names: Dictionary) -> void:
    if not batch.get("state",{}).get("privateSocket",false):
        return
    _focus_before = get_viewport().gui_get_focus_owner()
    _shell = shell
    show()
    display(batch,names)
    if visible:
        _ui.nearby.grab_focus()

func _release() -> void:
    if _shell != null:
        _shell.release_ptt()
    _pad = -1
    _cancel_confirm()

func close() -> void:
    if not visible:
        return
    _release()
    hide()
    _clear_chat()
    _state = {}
    _names = {}
    _people.clear()
    _selected = ""
    _channel = ""
    _shell = null
    if is_instance_valid(_focus_before) and _focus_before.is_visible_in_tree():
        _focus_before.grab_focus()
    dismissed.emit()

func _next_page() -> void:
    var label: Label = _ui.message
    var next := label.lines_skipped + 3
    label.lines_skipped = next if next < label.get_line_count() else 0

func _clear_chat() -> void:
    _sender = ""
    _ui.more.hide()
    _ui.message.lines_skipped = 0
    _ui.draft.clear()
    _ui.author.text = "No messages yet"
    _ui.message.text = ""
    _ui.notice.text = ""

func _name_for(cid: String) -> String:
    return str(_names.get(cid,"Player")).strip_edges().left(24)

func display(batch: Dictionary, names: Dictionary) -> void:
    if not visible:
        return
    var s: Dictionary = batch.get("state",{})
    if not s.get("online",false) or not s.get("privateSocket",false) or _shell.link == null:
        close()
        return
    _state = s
    _names = names
    if _channel != s.channel:
        _channel = s.channel
        _clear_chat()
        _selected = ""
    _people.clear()
    for person in s.contacts:
        _people[person.cid] = person
    if not _people.has(_selected):
        _selected = "" if _people.is_empty() else _people.keys()[0]
    var current: Dictionary = _people.get(_selected,{})
    var writer: Dictionary = _people.get(_sender,{})
    if _sender != "" and (not writer.get("text",false) or writer.muted or writer.blocked):
        _clear_chat()
    for line in batch.messages:
        var author: Dictionary = _people.get(line.from,{})
        if line.get("channel") == _channel and author.get("text",false) and not author.muted and not author.blocked:
            _sender = line.from
            _ui.message.lines_skipped = 0
            _ui.author.text = _name_for(_sender)
            _ui.message.text = line.text
    if not _sender.is_empty():
        var pages := ceili(_ui.message.get_line_count()/3.0)
        _ui.more.visible = pages > 1
        _ui.more.text = "X   More   %d/%d" % [1 + int(_ui.message.lines_skipped/3.0),pages]
    var party: bool = _channel == "party"
    _ui.nearby.text = "Nearby   ·   24 m" if party else "Nearby   ·   Active"
    _ui.party.text = "Party   ·   Active" if party else "Party"
    _ui.party.disabled = not s.hasParty
    var recipients := 0
    for p in s.contacts:
        if p.canText and not p.blocked:
            recipients += 1
    _ui.scope.text = ("Party" if party else "Nearby   ·   24 m") + " chat   ·   " + str(recipients) + (" recipient" if recipients == 1 else " recipients")
    _ui.mic.text = MIC.get(s.status,"Speaking" if s.speaking else "On air" if s.transmitting else "Mic muted")
    var live: bool = s.status in ["ready","listening"]
    var open: bool = s.mode == "open"
    if s.status != "ready" or open or Time.get_ticks_msec() > _confirm_until:
        _cancel_confirm()
    _ui.join.text = "Leave voice" if live else "Cancel" if s.status == "requesting" else "Join mic" if s.status == "off" else "Retry mic"
    _ui.join.disabled = s.shellBlocksMic and not live and s.status != "requesting"
    if _ui.join.disabled:
        _ui.join.text = "Mic blocked"
        _ui.mic.text = "Xbox mic blocked"
    _ui.talk.disabled = s.status != "ready" or open
    _ui.talk.text = "Talking" if s.transmitting else "Waiting" if s.pttHeld else "Hold to talk"
    _ui.mode.disabled = s.status in ["requesting","listening"]
    _ui.mode.text = "Mute now" if open else "Confirm" if _confirm_until > 0 else "Open mic" if s.status == "ready" else "Listen"
    _ui.hint.text = HELP.get(s.status,"Both players must allow voice. Hold to talk while connected." if live else "Joining starts muted. Direct calls may share your network address with peers.")
    if _ui.join.disabled:
        _ui.hint.text = "This Xbox app blocks the mic. Listen may share your network address. Text stays on."
    elif open:
        _ui.mic.text = "Speaking" if s.speaking else "Open mic"
        _ui.hint.text = "Approved players can hear you. Choose Mute now to stop."
    elif _confirm_until > 0:
        _ui.hint.text = "Open mic stays on during play. Confirm to let approved players hear you."
    elif current.get("state") == "unreachable":
        _ui.hint.text = "No direct voice route. Retrying without a relay. Text stays on."
    _ui.contacts.text = "PLAYERS   ·   " + str(_people.size())
    var absent := current.is_empty()
    var blocked: bool = current.get("blocked",false)
    var suffix := ""
    if not absent:
        suffix = "Blocked" if blocked else "Speaking" if current.speaking else str(current.state).capitalize()
    _ui.person.text = "No players" if absent else _name_for(_selected) + "   ·   " + suffix + ("   ›" if _people.size() > 1 else "")
    _ui.person.disabled = _people.size() < 2
    _ui.person.add_theme_color_override("font_disabled_color", DIM if absent else BONE)
    _ui.text.disabled = absent or blocked or not current.canText
    _ui.voice.disabled = absent or blocked or not current.canVoice or not live
    _ui.block.disabled = absent
    _ui.block.text = "Unblock player" if blocked else "Block player"
    _ui.voice.text = "Stop voice" if current.get("audio",false) else "Allow voice"
    _ui.text.text = "Allow text" if not current.get("text",false) else "Unmute text" if current.muted else "Mute text"
    for key in ["ready","coming","help","send"]:
        _ui[key].disabled = recipients == 0
    if _sender == "":
        if absent:
            _ui.message.text = "No one nearby. Join a party or move closer." if not party else "No other party members here."
        elif blocked:
            _ui.message.text = "This player is blocked. Voice and text are off for both of you."
        elif not current.canText:
            _ui.message.text = "Text is unavailable for this player."
        elif not current.text:
            _ui.message.text = "Choose Allow text to see replies from this player."
        else:
            _ui.message.text = "Text muted for this player." if current.muted else "Waiting for a reply."

func _next() -> void:
    var ids := _people.keys()
    if not ids.is_empty():
        _selected = ids[(ids.find(_selected)+1)%ids.size()]

func _switch(channel: String) -> void:
    if channel != _channel:
        _release()
        _shell.link.voiceChannel(channel)

func _join() -> void:
    if _state.status in ["ready","listening","requesting"]:
        _release()
        _shell.link.leaveVoice()
    else:
        _shell.link.join()

func _cancel_confirm() -> void:
    _confirm_until = 0

func _mode() -> void:
    if _state.status != "ready":
        _shell.link.listen()
    elif _state.mode == "open":
        _shell.link.mode("mute")
    elif _confirm_until > Time.get_ticks_msec():
        _cancel_confirm()
        _shell.link.mode("open")
    else:
        _confirm_until = Time.get_ticks_msec() + 5000

func _talk(down: bool) -> void:
    if not down:
        _release()
    elif _shell != null and _state.status == "ready":
        _shell.link.mode("ptt")
        if _pad >= 0:
            _shell.pad_ptt(_pad,true)
        else:
            _shell.link.hold(true)

func _voice() -> void:
    var p: Dictionary = _people[_selected]
    _shell.link.approve(_selected,not p.audio,p.text)

func _text() -> void:
    var p: Dictionary = _people[_selected]
    if p.text:
        _shell.mute_text(_selected,not p.muted)
    else:
        _shell.mute_text(_selected,false)
        _shell.link.approve(_selected,p.audio,true)

func _block() -> void:
    _shell.block_peer(_selected,not _people[_selected].blocked)

func _send(value: String) -> void:
    var text := value.strip_edges()
    if _shell.send_text(_channel,text):
        if _ui.draft.text.strip_edges() == text:
            _ui.draft.clear()
        _ui.notice.text = "Queued for " + ("party" if _channel == "party" else "nearby players")
    else:
        _ui.notice.text = "Check your text and recipients, then retry in a second."

func _input(event: InputEvent) -> void:
    if not is_visible_in_tree():
        return
    if event.is_action_pressed("ui_cancel") or (event is InputEventJoypadButton and event.button_index == JOY_BUTTON_B and event.pressed):
        get_viewport().set_input_as_handled()
        close()
        return
    if event is InputEventJoypadButton and event.button_index == JOY_BUTTON_X and _ui.more.visible:
        get_viewport().set_input_as_handled()
        if event.pressed:
            _next_page()
        return
    var focus := get_viewport().gui_get_focus_owner()
    if not event is InputEventJoypadButton:
        return
    var direction := [JOY_BUTTON_DPAD_LEFT,JOY_BUTTON_DPAD_RIGHT,JOY_BUTTON_DPAD_UP,JOY_BUTTON_DPAD_DOWN].find(event.button_index)
    if direction >= 0:
        get_viewport().set_input_as_handled()
        if event.pressed:
            if focus == null or not _card.is_ancestor_of(focus):
                _ui.nearby.grab_focus()
                return
            var key := str(focus.name)
            if direction == 3 and key in ["party","nearby"] and _ui.join.disabled and not _ui.mode.disabled:
                _ui.mode.grab_focus()
                return
            while key != "":
                key = NEIGHBORS[key][direction]
                if key != "" and (not _ui[key] is Button or not _ui[key].disabled):
                    _ui[key].grab_focus()
                    return
        return
    if event.button_index == JOY_BUTTON_A and focus is Button and _card.is_ancestor_of(focus):
        get_viewport().set_input_as_handled()
        if focus == _ui.talk:
            if event.pressed and _pad < 0 and not focus.disabled:
                _pad = event.device
                _talk(true)
            elif not event.pressed and _pad == event.device:
                _release()
        elif event.pressed and not focus.disabled:
            focus.pressed.emit()
