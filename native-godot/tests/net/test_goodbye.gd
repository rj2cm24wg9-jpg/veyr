extends Suite
## The end of a connection that closes under us: the engine shuts its end at once and tells us with the next frame. Any
## word sent in between is an ERROR line in the console's log, and that fails this suite.

var _line: ENetMultiplayerPeer


## Somebody at the door of our world.
func _knock() -> int:
	Net.port = 21000 + randi() % 5000 # other suites run beside this one
	same(Net.open(), "", "our world is open")
	_line = ENetMultiplayerPeer.new()
	_line.create_client("127.0.0.1", Net.port)
	for i in 300:
		_line.poll()
		await frames(1)
		if not Net.multiplayer.get_peers().is_empty():
			break
	return Net.multiplayer.get_peers()[0] if not Net.multiplayer.get_peers().is_empty() else 0


func test_whoever_is_gone_already_hears_no_goodbye() -> void:
	var port := Net.port
	var id := await _knock()
	check(id != 0, "somebody is at the door")
	check(Net._there(id), "and the line is open")
	Net._enet.get_peer(id).reset()
	check(not Net._there(id), "their end has closed, and nobody has told us yet")
	Net.leave()
	same(Net.state, Net.ALONE, "we go without a word to nobody")
	_line.close()
	Net.port = port
