class_name TestConsole
extends Node
## One console in the net tests: a whole game in a process of its own, with its own saves, that does what the test asks
## over a local line and tells what it sees. The game's own traffic goes over real ENet and UDP sockets beside it.

var main: Main
var said: Array[String] = []

var _tcp := StreamPeerTCP.new()
var _line := PacketPeerStream.new()
var _parry := 0
var _until_full := false


func begin(args: Dictionary) -> void:
	Engine.max_fps = 60
	SaveGame.folder = args.folder
	Game.folder = args.folder
	Net.file = args.folder + ".cfg"
	Net.my_name = args.name
	Net.port = int(args.port)
	Net.find_port = int(args.find)
	Main.saving = true
	Net.said.connect(func(t: String) -> void: said.append(t))
	main = (load("res://scenes/main.tscn") as PackedScene).instantiate()
	add_child(main)
	main.player.controls = false
	# somebody who has made Tanic's knife already
	JourneyAid.give("wpn_stone_knife")
	JourneyAid.wear("wpn_stone_knife")
	process_mode = Node.PROCESS_MODE_ALWAYS
	process_physics_priority = 100 # after the hero, who would lower the shield again
	_tcp.connect_to_host("127.0.0.1", int(args.line))
	_line.stream_peer = _tcp
	_line.input_buffer_max_size = 1 << 22
	_line.output_buffer_max_size = 1 << 22


func _physics_process(_dt: float) -> void:
	if _parry > 0:
		_parry -= 1
		main.player.blocking = true
		main.player._block_t = 0.05


func _process(_dt: float) -> void:
	if _until_full and main.coop.rescue.done() >= 1.0:
		hold(false)
	_tcp.poll()
	if _tcp.get_status() in [StreamPeerTCP.STATUS_NONE, StreamPeerTCP.STATUS_ERROR]:
		get_tree().quit() # the test is over, or gone
	if _tcp.get_status() != StreamPeerTCP.STATUS_CONNECTED:
		return
	while _line.get_available_packet_count() > 0:
		var ask: Array = _line.get_var()
		_line.put_var(callv(ask[0], ask.slice(1)))


# ------------------------------------------------------------------ what it can be asked

func see() -> Dictionary:
	var p: VillageHero = main.player
	var friends := {}
	for f: Friend in main.coop.friends.values():
		friends[f.who] = {"id": f.id, "pos": f.global_position, "last": f.trail.last, "hp": f.hp, "held": f.held, "worn": f.dress[1] if f.dress else "", "shown": f.visible, "drawn": f.figure.person.code, "fares": f.fares(), "tag": f.tag()}
	var foes := {}
	for n: int in main.coop.foes:
		var f: Node3D = main.coop.foes[n]
		if f is Foe:
			foes[n] = {"kind": f.kind, "key": f.key, "pos": f.global_position, "hp": float(f.hp), "max": float(f.max_hp), "state": f.state, "puppet": f.puppet, "target": f.victim.friend.who if is_instance_valid(f.victim) and f.victim is FriendFighter else "me"}
			continue
		foes[n] = {"kind": f.kind, "pos": f.global_position, "hp": f.hp, "max": f.max_hp, "state": f.state, "puppet": f.puppet, "target": f.target.get("who") if f.target is Friend else "me"}
		if f is Bram:
			foes[n].merge({"now": f.now, "phase": f.phase, "centre": f.centre, "roots": f._roots.size()})
	return {
		"state": Net.state, "roster": Net.roster.values().map(func(r: Dictionary) -> String: return r.name), "id": Net.me(),
		"worlds": Net.finder.worlds.values(), "pos": p.global_position, "hp": p.hp, "xp": p.progress.xp, "flags": p.progress.flags,
		"bag": p.bag.to_data(), "friends": friends, "foes": foes, "visiting": main.coop.visiting, "arrived": main.coop.arrived,
		"rock": hash(main.world.site.field.density), "ground": main.coop.ground, "paused": get_tree().paused, "said": said,
		"lines": Net.lines, "shown": main.hud._chat.get_children().map(func(c: Node) -> String: return c.get_meta("words")),
		"group": get_tree().get_nodes_in_group("foes").size() + Foes.all.size(), "screen": main.hud.screen,
		"asking": Net.asking.values().map(func(a: Dictionary) -> String: return a.name), "code": Net.world_code(), "seat": int(Net.roster.get(Net.me(), {}).get("seat", -1)),
		"waits": Net.waiting_for() if Net.state == Net.JOINING else "", "party": [main.hud._party.visible, main.hud._party_head.get_child(0).text, main.hud._party_head.get_child(1).text],
		"speech": "" if main.hud.quiet() else main.hud._line.text, "home": main.player.home, "camp": main.story.camp.size(),
		"need": main.coop.rescue.lying.get(Net.me(), [0, 0, 0, 0.0])[3], "swing": p.swing_left(), "down": main.coop.rescue.down, "left": main.coop.rescue.left(), "whole": main.coop.rescue.whole, "by": Net.name_of(main.coop.rescue.by()) if main.coop.rescue.by() else "",
		"helping": main.coop.rescue.helping, "done": main.coop.rescue.done(), "offer": main.hud._prompt.text, "card": main.coop.rescue.look(),
	}


## Whether the engine may hold quick words back when the way gets slower: how fast it would, for everybody we are joined to.
func holds_back() -> Array:
	var ids: Array = Net.multiplayer.get_peers() if Net.is_host() else [1]
	return ids.map(func(id: int) -> float: return Net._enet.get_peer(id).get_statistic(ENetPacketPeer.PEER_PACKET_THROTTLE_DECELERATION))


func look() -> int:
	return Net.finder.look()


func open() -> String:
	return Net.open()


func join(a: String) -> String:
	return Net.join(a)


func join_code(code: String) -> String:
	return Net.join_code(code)


## The host's answer to whoever has waited longest at the door.
func allow(yes: bool) -> void:
	Net.answer(Net.asking.keys()[0], yes)


## As if the forty seconds were over.
func forget_seats() -> void:
	Net._kept.clear()


func put_on(item: String) -> void:
	JourneyAid.give(item)
	JourneyAid.wear(item)


## As after a reconnection that was given up half-way, at a place where nobody is.
func stale() -> void:
	Net.last_address = "127.0.0.9"
	Net._again = 0.5


func leave() -> void:
	Net.leave()


func write(t: String) -> String:
	return Net.write_line(t)


func pretend(v: int) -> void:
	Net.proto = v


func away(id: int) -> void:
	Net.send_away(id)


func screen(which: String) -> void:
	main.show_screen(which)


func stand(at: Vector3, way: Vector3) -> void:
	main.set_down(at, atan2(way.x, way.z))


func walk(on: bool) -> void:
	main.player.controls = on
	if on:
		Input.action_press("move_forward")
	else:
		Input.action_release("move_forward")


func swap() -> String:
	main.player.swap()
	return main.player.bag.equipped("main").id


## Takes this in hand, and tells what was there.
func take_up(id: String) -> String:
	var bag: Inventory = main.player.bag
	var was: String = bag.equipped("main").id
	for i in bag.stacks.size():
		if bag.stacks[i].def == id:
			bag.equip(i)
	return was


func strike() -> void:
	main.player.strike()


## Tanic has seen the knife and given the ember for it.
func meet_tanic() -> bool:
	return JourneyAid.past_tanic()


func throw_ember() -> bool:
	main.player.mana = 100.0
	return main.player.cast_ember()


func bolts() -> int:
	return main.get_children().filter(func(n: Node) -> bool: return n is FriendBolt).size()


func heal() -> void:
	main.player.hp = main.player.progress.max_hp()


## Swings at the hill's east flank, a little further in each time.
func dig(times: int, along: float) -> void:
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	for i in times:
		main.player.mine_at(hill + Vector3(11.5 - i * 0.3, 1.3, along), Vector3.RIGHT)


## All in one frame, before any word of where we stand now has gone out.
func stand_and_dig(at: Vector3, way: Vector3, times: int, along: float) -> void:
	stand(at, way)
	dig(times, along)


func forge(what: StringName, data: Variant) -> void:
	Net.send(what, data)


## Rock lost here and nowhere else, as a fault would.
func spoil() -> void:
	main.world.site.dig_for_friend(GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y) + Vector3(0, 5, 0), 2.0, 9)


func ready_to_parry() -> void:
	_parry = 90


## The host's foe strikes a friend, as at the end of its tell.
func foe_strikes(n: int, who: String) -> void:
	var f: Node3D = main.coop.foes[n]
	for friend: Friend in main.coop.friends.values():
		if friend.who == who:
			if f is Foe:
				f.atk = f.attacks[0]
				f.state = Foe.ACTIVE
				f.t = 0.4
				f._spent = true
				friend.struck.emit(friend, f, int(f.atk.dmg))
				continue
			f._enter(SliceFoe.STRIKE)
			f._landed = true
			f._strike(friend)


func opened_by_parry(n: int) -> bool:
	var f: Node3D = main.coop.foes[n]
	return f.state == Foe.STAGGER if f is Foe else f.state == SliceFoe.RECOVER and f._clock < 0.0


func blunt(n: int, by: int) -> void:
	_hurt(main.coop.foes[n], by)


func fell_foe(n: int) -> void:
	_hurt(main.coop.foes[n], 100000)


func _hurt(f: Node3D, by: int) -> void:
	if f is Foe:
		f.take(Blow.of(by, f.global_position + Vector3.FORWARD))
	else:
		f.take_hit(by, Vector3.ZERO)


## The time a fallen foe lies there is over.
func hasten() -> void:
	for f in Foes.all:
		f._again = minf(f._again, 0.0)


func hurt_foe(n: int, much: int) -> void:
	_hurt(main.coop.foes[n], much)


## Bram's roots are due.
func press(n: int) -> void:
	(main.coop.foes[n] as Bram)._pressed = 99.0


func glade() -> Vector3:
	return main.world.glade


## Autosaves as the game does, and reads back what is on the disk: {rock, pos, xp, hp}.
func saved() -> Dictionary:
	main.save()
	var d: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(Game.path(0)))
	var kept: Dictionary = d[Main.KEEPER]
	var f := DigField.new()
	f.from_data(kept.dig)
	var c: Dictionary = d.characters[Game.hero]
	return {
		"rock": hash(f.density), "pos": Zones.here(Vector2(kept.pos[0], kept.pos[2])) + Vector3(0, kept.pos[1], 0), "xp": int(c.xp),
		"hp": float(c.hp) if c.hp > 0.0 else float(c.max_hp), # whoever lay there has woken: test_rescue.gd opens such a journey
	}


func aside(on: bool) -> void:
	get_tree().root.propagate_notification(NOTIFICATION_APPLICATION_PAUSED if on else NOTIFICATION_APPLICATION_RESUMED)


func last_try() -> void:
	Net._lost = Net.PATIENCE + 1.0


func begin_again() -> void:
	main._begin_again()


func report() -> String:
	return "\n".join(Net.report())


## The network goes away under an open world: the engine closes such a connection by itself.
func cut() -> void:
	Net._enet.close()


## A guest's own network goes and comes back so fast that the host has not noticed.
func blink() -> void:
	Engine.print_error_messages = false # the engine complains of a connection it finds destroyed
	Net._enet.host.destroy()
	Net._on_lost()
	Engine.print_error_messages = true


## The console stands still, as for a long load.
func stall(ms: int) -> void:
	OS.delay_msec(ms)


## As when the host's rock comes back over a place we had dug while the connection was down.
func bury() -> void:
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	main.player.global_position = hill + Vector3(0, 1.5, 0)
	spoil()


## Whatever would have saved them.
func die() -> void:
	_parry = 0
	main.player.blocking = false
	main.player._safe = 0.0
	main.player.take_hit(200, main.player.global_position + Vector3.FORWARD)


## The button that helps, held down or let go, as the controller sends it.
func hold(on: bool) -> void:
	_until_full = false
	main.player.controls = true
	Pad.send("interact", on)
	if not on:
		main.player.controls = false


func wake() -> void:
	main.coop.rescue.wake()


func most() -> int:
	return main.player.progress.max_hp()


func hurt(n: int) -> String:
	return main.player.take_hit(n, main.player.global_position + Vector3.FORWARD)


## A on the controller, through the engine's own input.
## Held no longer than the bar takes to fill.
func hold_until_full() -> void:
	hold(true)
	_until_full = true


func press_a() -> void:
	main.player.controls = true
	for down: bool in [true, false]:
		var e := InputEventJoypadButton.new()
		e.button_index = JOY_BUTTON_A
		e.pressed = down
		Input.parse_input_event(e)


## So much later, on the clock that says who still lies there.
func later(seconds: float) -> void:
	main.coop.rescue.rule.now += seconds
	main.coop.rescue._tell()


## The goblins' camp on stilts, far out in the hills.
func camp() -> Vector3:
	return main.story.places.ground(QuestPlaces.CAMP)


func talk() -> void:
	main._talk("Tanic", main.player.global_position, ["One.", "Two."])
