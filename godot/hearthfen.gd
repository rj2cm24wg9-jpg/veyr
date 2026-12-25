extends Node3D

# Independent greybox. No access to Three.js saves, accounts or realms.
const Display = preload("res://display_state.gd")
var pause_reason := ""
var last_label := ""
var save_path := "user://hearthfen_quarry_v1.json"
var quarry := preload("res://quarry.gd").new()
var controls := preload("res://controls.gd").new()
var player := CharacterBody3D.new()
var camera := Camera3D.new()
var ground := StaticBody3D.new()
var surface := MeshInstance3D.new()
var shape := CollisionShape3D.new()
# The development shell denies microphone access. Desktop speech stays opt-in.
var xbox := OS.has_feature("web") and bool(JavaScriptBridge.eval(
	"!!(window.__veyrXbox || window.chrome?.webview || /Xbox/i.test(navigator.userAgent))",true))
var overlay := preload("res://hearthfen_hud.gd").new()
var hud := overlay.body
var blade: MeshInstance3D
var avatar := Node3D.new()
var dummy := Node3D.new()
var village := preload("res://village.gd").new()
var first := false
var pitch := 0.34
var swing := 0.0
var dash := 0.0
var cooldown := 0.0
var chat := preload("res://chat.gd").new()
var chatting := false
var paused := false
var suspend_callback: JavaScriptObject
var bag := false
var notice := ""
var hits := 0
var writable := true

func box(parent: Node, pos: Vector3, size: Vector3, color: Color) -> MeshInstance3D:
	var model := MeshInstance3D.new()
	var cube := BoxMesh.new()
	cube.size = size
	model.mesh = cube
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	model.material_override = mat
	parent.add_child(model)
	model.position = pos
	return model

func _ready():
	# The shell sends a synthetic pagehide even when WebView focus never changes.
	if OS.has_feature("web"):
		suspend_callback = JavaScriptBridge.create_callback(_web_suspend)
		JavaScriptBridge.get_interface("window").addEventListener("pagehide",suspend_callback)
	Input.joy_connection_changed.connect(_pad_change)
	controls.configure(0.22, xbox)
	village.controller_only = xbox
	overlay.xbox = xbox
	if FileAccess.file_exists(save_path):
		writable = quarry.restore(save_path)
		if not writable:
			notice = "Unknown save format. Mining disabled."
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-48,-36,0)
	sun.light_color = Color("ffcd88")
	add_child(sun)
	var env := Environment.new()
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("ada0d0")
	env.ambient_light_energy = 0.65
	camera.environment = env
	add_child(ground)
	ground.add_child(surface)
	ground.add_child(shape)
	var stone := StandardMaterial3D.new()
	stone.albedo_color = Color("84715f")
	surface.material_override = stone
	rebuild()
	var base := CollisionShape3D.new()
	var floor_shape := BoxShape3D.new()
	floor_shape.size = Vector3(16,0.2,16)
	base.shape = floor_shape
	ground.add_child(base)
	base.position = Vector3(8,-0.1,8)
	box(self,base.position,floor_shape.size,Color("453344"))
	add_child(player)
	player.position = Vector3(8,1.05,8)
	var body := CollisionShape3D.new()
	body.shape = CapsuleShape3D.new()
	body.shape.radius = 0.32
	body.shape.height = 1.7
	player.add_child(body)
	body.position.y = 0.85
	player.add_child(avatar)
	figure(avatar,Color("394156"))
	player.add_child(camera)
	camera.current = true
	blade = box(player,Vector3.ZERO,Vector3(0.07,0.09,1.1),Color("ebcc91"))
	village.setup(self)
	for id in village.CAST:
		var data: Array = village.CAST[id]
		var actor := Node3D.new()
		actor.name = id
		add_child(actor)
		actor.position = Vector3(data[1],1,data[2])
		actor.rotation.y = atan2(8-actor.position.x,8-actor.position.z)
		village.actors[id] = actor
		figure(actor,Color("a35e38"))
		label(actor,data[0])
	add_child(dummy)
	dummy.position = Vector3(8,1,5)
	box(dummy,Vector3(0,0.7,0),Vector3(0.3,1.4,0.3),Color("66342b"))
	box(dummy,Vector3(0,1.1,0),Vector3(1.2,0.22,0.32),Color("bb7633"))
	label(dummy,"Training post")
	var layer := CanvasLayer.new()
	add_child(layer)
	layer.add_child(overlay)
	update_camera()

func figure(root: Node3D, color: Color):
	box(root,Vector3(0,0.92,0),Vector3(0.58,1.05,0.36),color)
	box(root,Vector3(0,1.59,0),Vector3(0.34,0.36,0.34),Color("c29670"))
	for side in [-1,1]:
		box(root,Vector3(side*0.15,0.24,0),Vector3(0.2,0.48,0.26),Color("312431"))

func label(root: Node3D, text: String):
	var tag := Label3D.new()
	tag.text = text
	tag.visibility_range_end = 7.0
	tag.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	tag.position.y = 2.0
	root.add_child(tag)

func rebuild():
	surface.mesh = quarry.build(true)
	shape.shape = surface.mesh.create_trimesh_shape() if surface.mesh.get_surface_count() else null

func update_camera():
	avatar.visible = not first
	camera.rotation.x = -pitch
	camera.position = Vector3(0,1.52,0) + camera.basis.z * (0.0 if first else 3.6) + Vector3.RIGHT * (0.0 if first else 0.72)

func persist() -> bool:
	if not writable or not quarry.save_to(save_path):
		notice = "Save unavailable. Check storage and retry."
		return false
	elif OS.has_feature("web") and not OS.is_userfs_persistent():
		notice = "Session only. Browser storage is unavailable."
	else:
		notice = "Quarry saved"
	return true

func _web_suspend(_args: Array):
	# Successful mining already committed. Do not rewrite a save on suspension.
	interrupt("Suspended")

func _exit_tree():
	if suspend_callback:
		JavaScriptBridge.get_interface("window").removeEventListener("pagehide",suspend_callback)
		suspend_callback = null
	village.close()
	if village.bridge:
		village.bridge.dispose()
	chat.leave()

func _pad_change(_device: int, connected: bool):
	if not connected and Input.get_connected_joypads().is_empty():
		interrupt("Controller disconnected")

func interrupt(reason: String):
	if village.speaker != "":
		notice = ""
	village.close()
	paused = true
	chatting = false
	pause_reason = reason
	dash = 0
	swing = 0
	chat.leave()

func _notification(what: int):
	if what in [NOTIFICATION_APPLICATION_FOCUS_OUT, NOTIFICATION_APPLICATION_PAUSED]:
		interrupt("Focus lost")

func _unhandled_input(event: InputEvent):
	if event is InputEventJoypadButton or event is InputEventKey:
		overlay.keyboard = event is InputEventKey
	if not paused and village.speaker != "":
		if event.is_action_pressed("bag") or event.is_action_released("bag"):
			if not chat.online and not village.controller_only:
				village.push(event.is_action_pressed("bag"))
			return
		# A confirms an open console prompt. It cannot mine behind a subtitle.
		var confirm: bool = xbox and event is InputEventJoypadButton and event.button_index == JOY_BUTTON_A and event.pressed
		if confirm or event.is_action_pressed("less") or event.is_action_pressed("more"):
			if village.nearest(player.position) == village.speaker:
				notice = village.talk(village.speaker, camera, event.is_action_pressed("less"))
			return
		if event.is_action_pressed("dodge"):
			village.close()
			notice = ""
			return
		if event.is_action_pressed("pause") or event.is_action_pressed("mine") or event.is_action_pressed("attack"):
			village.close()
			notice = ""
	if chatting:
		if event.is_action_pressed("pause") or event.is_action_pressed("dodge"):
			chatting = false
		elif event.is_action_pressed("less"):
			chat.choice = posmod(chat.choice - 1,chat.QUICK.size())
		elif event.is_action_pressed("more"):
			chat.choice = (chat.choice + 1) % chat.QUICK.size()
		elif event.is_action_pressed("talk" if not controls.swapped else "mine"):
			chat.feedback = "Requested" if chat.send_text(chat.QUICK[chat.choice]) else "Offline • no message sent"
		return
	if paused and event.is_action_pressed("talk" if controls.swapped and event is InputEventJoypadButton else "mine"):
		Display.apply(get_viewport(),0)
		pause_reason = "Low restored"
		return
	if paused and event.is_action_pressed("view"):
		# Mining commits immediately. Never overwrite a damaged save on exit.
		get_tree().change_scene_to_file("res://startup.tscn")
		return
	if paused and event.is_action_pressed("bag"):
		chatting = true
		chat.hold(false)
		return
	if event.is_action_pressed("pause"):
		paused = not paused
		pause_reason = ""
		chat.hold(false)
	elif event.is_action_pressed("swap"):
		controls.configure(controls.deadzone, not controls.swapped)
	elif event.is_action_pressed("less") or event.is_action_pressed("more"):
		controls.configure(controls.deadzone + (0.05 if event.is_action_pressed("more") else -0.05),controls.swapped)
	elif paused:
		return
	elif event.is_action_pressed("view") or (xbox and event is InputEventJoypadButton and event.is_action_pressed("center")):
		first = not first
		update_camera()
	elif event.is_action_pressed("bag"):
		bag = not bag
	elif event.is_action_pressed("center"):
		pitch = 0.34
	elif event.is_action_pressed("save"):
		persist()
	elif event.is_action_pressed("talk"):
		var nearby := village.nearest(player.position)
		if nearby != "":
			bag = false
			notice = village.talk(nearby,camera)
		else:
			notice = "Move closer to a villager"
	elif event.is_action_pressed("mine"):
		if not writable:
			notice = "Save could not be read. Mining disabled."
			return
		var target := player.position - player.basis.z * 1.45
		var x := floori(target.x)
		var z := floori(target.z)
		if quarry.mine(x,z):
			if persist():
				rebuild()
			else:
				quarry.holes.erase(x + z * quarry.SIDE)
		else:
			notice = "No stone ahead"
	elif event.is_action_pressed("attack") and swing <= 0 and not Input.is_action_pressed("block"):
		swing = 0.38
	elif event.is_action_pressed("dodge") and cooldown <= 0:
		dash = 0.17
		cooldown = 0.8

func update_hud(dt: float):
	var nearby := village.nearest(player.position) if not paused else ""
	if village.speaker != "":
		village.poll_voice(dt)
		village.remaining -= dt
		if village.remaining <= 0 or nearby != village.speaker:
			if notice.begins_with(village.CAST[village.speaker][0] + ":"):
				notice = ""
			village.close()
	var label := "Chat • " + ("online" if chat.online else "offline") if chatting else (
		"Paused • " + pause_reason if paused else
		"Quarry • %s person • Stone %d" % ["First" if first else "Third",quarry.holes.size()])
	if village.speaker != "":
		label = village.subtitle + " " + ("Controller only • Mic off" if village.controller_only else village.reply)
	if label != last_label:
		last_label = label
		Display.announce(label)
	if paused:
		overlay.show_game(chat.panel() if chatting else "Paused    %s\nMenu / Esc resume    •    Y / I chat    •    X / F restore Low    •    View / V title" % pause_reason)
	elif village.speaker != "":
		overlay.show_turn(village, controls.swapped, chat.online)
	else:
		var info := "Bag • mat_stone × %d    |    %d blocks left\n%s" % [quarry.holes.size(), quarry.COUNT - quarry.holes.size(), notice] if bag else notice
		if nearby != "" and not bag:
			info = "%s  Talk to %s" % ["E" if overlay.keyboard else ("X" if controls.swapped else "A"), village.CAST[nearby][0]] + ("    •    " + info if info else "")
		var guide := "%s    B dodge    Y bag    RT strike    LT guard    %s camera    Menu pause\nD-pad up  Swap A/X    Left / Right  Deadzone    Down  Save" % [
			"X talk    A mine" if controls.swapped else "A talk    X mine","R3" if xbox else "View"]
		if overlay.keyboard:
			guide = "WASD move    Arrows look    E talk    F mine    Space dodge    I bag    J strike    Q guard    V camera    Esc pause"
		overlay.show_game("HEARTHFEN    •    %s    |    Stone %d    |    Hits %d    |    Deadzone %.2f\n%s\n%s" % [
			"First person" if first else "Third person",quarry.holes.size(),hits,controls.deadzone,guide,info])

func _physics_process(dt: float):
	update_hud(dt)
	if paused:
		return
	var look := Input.get_vector("left","right","up","down",controls.deadzone)
	player.rotate_y(-look.x * dt * 2.7)
	pitch = clampf(pitch + look.y * dt * 1.8,-0.18,0.85)
	update_camera()
	var move := Input.get_vector("west","east","north","south",controls.deadzone)
	var dir := player.basis * Vector3(move.x,0,move.y)
	var guard := Input.is_action_pressed("block")
	if dash > 0 and dir.is_zero_approx():
		dir = player.basis.z
	var speed := 9.0 if dash > 0 else (1.6 if guard else (5.5 if Input.is_action_pressed("sprint") else 3.2))
	player.velocity = dir * speed + Vector3.UP * (player.velocity.y - dt * 20)
	# Step up from a mined cell onto the remaining stratum.
	var dest := player.position + dir.normalized() * 0.42
	if player.is_on_floor() and player.position.y < 0.1 and quarry.solid(floori(dest.x),floori(dest.z)):
		player.velocity.y = 7.0
	player.move_and_slide()
	player.position.x = clampf(player.position.x,0.4,15.6)
	player.position.z = clampf(player.position.z,0.4,15.6)
	for actor in [dummy] + village.actors.values():
		if actor:
			actor.position.y = 1 if quarry.solid(floori(actor.position.x),floori(actor.position.z)) else 0
	dash = maxf(0,dash - dt)
	cooldown -= dt
	var previous := swing
	swing = maxf(0,swing-dt)
	if previous > 0.19 and swing <= 0.19:
		var offset := dummy.position - player.position
		offset.y = 0
		if offset.length() < 2.3 and offset.normalized().dot(-player.basis.z) > 0.55:
			hits += 1
			notice = "Training post struck!"
			dummy.rotation.x = -0.25
	dummy.rotation.x = move_toward(dummy.rotation.x,0,dt)
	var arc := sin(swing * PI / 0.38)
	blade.position = Vector3(0.36 - arc * 0.55,1.22,-0.75)
	blade.rotation.y = 1.4 if guard else arc - 0.45
