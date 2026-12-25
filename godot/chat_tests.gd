extends SceneTree
var checks := 0
var failures := 0

func check(ok: bool, label: String):
	checks += 1
	if not ok:
		failures += 1
		push_error(label)

func _initialize():
	var chat := preload("res://chat.gd").new()
	var calls := []
	var messages := []
	chat.voice_command.connect(func(method,args): calls.append([method,args]))
	chat.text_requested.connect(func(text): messages.append(text))
	chat.request_join(true)
	check(calls.is_empty() and not chat.send_text("hello"),"no solo transport")
	chat.online = true
	chat.request_join(false)
	check(calls.is_empty(),"no consent")
	chat.request_join(true)
	chat.request_join(true)
	check(calls == [["join",[]]],"one join")
	chat.apply_snapshot({"status":"denied"})
	chat.hold(true)
	check(not chat.held and calls.size() == 1,"no denied capture")
	chat.apply_snapshot({"status":"ready","speaking":true})
	check(not chat.speaking and not chat.transmitting,"no false activity")
	chat.set_mode("ptt")
	chat.hold(true)
	chat.hold(true)
	check(calls.slice(1) == [["setMode",["ptt"]],["hold",[true]]],"press edge")
	chat.apply_snapshot({"status":"ready","transmitting":true,"speaking":true})
	check(chat.speaking and chat.transmitting,"snapshot")
	check(not chat.send_text(" ") and not chat.send_text("a".repeat(161)),"length limits")
	check(chat.send_text("  Ready  ") and messages == ["Ready"],"plain text intent")
	chat.leave()
	check(calls.slice(-3) == [["hold",[false]],["silence",[]],["leave",[]]],"release before teardown")
	check(not chat.online and not chat.transmitting and chat.mode == "mute","reset")
	print(checks-failures,"/",checks," chat checks passed")
	quit(1 if failures else 0)
