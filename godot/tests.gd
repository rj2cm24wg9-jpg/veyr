# godot --headless --path godot --script res://tests.gd
extends SceneTree

const Quarry = preload("res://quarry.gd")
var count := 0
var failures := 0

func check(ok: bool, description: String):
	count += 1
	if not ok:
		failures += 1
		push_error(description)

func _initialize():
	run.call_deferred()

func measure(q, greedy: bool) -> Array:
	var times := []
	var mesh: ArrayMesh
	for trial in 11:
		var start := Time.get_ticks_usec()
		mesh = q.build(greedy)
		var elapsed := Time.get_ticks_usec() - start
		if trial > 0:
			times.append(elapsed)
	times.sort()
	var vertices := mesh.get_faces()
	var area := 0.0
	for i in range(0,vertices.size(),3):
		area += (vertices[i+1]-vertices[i]).cross(vertices[i+2]-vertices[i]).length()/2
	print("holes=",q.holes.size()," greedy=",greedy," triangles=",vertices.size()/3,
		" surfaces=",mesh.get_surface_count()," median_us=",(times[4]+times[5])/2.0)
	return [vertices.size()/3,area]

func press(scene, action: String):
	var event := InputEventAction.new()
	event.action = action
	event.pressed = true
	scene._unhandled_input(event)

func run():
	print("VoxelTerrain available: ",ClassDB.class_exists("VoxelTerrain"))
	var q := Quarry.new()
	check(q.COUNT == 256,"chunk size")
	check(not q.mine(-1,1) and not q.mine(16,0),"x bounds")
	check(not q.mine(1,-1) and not q.mine(1,16),"z bounds")
	check(measure(q,false) == [1152,576.0],"exposed surfaces")
	check(measure(q,true) == [12,576.0],"greedy intact")
	check(q.mine(7,7),"mine")
	check(not q.mine(7,7),"duplicate mining")
	check(q.holes.size() == 1,"one item")
	check(not q.solid(7,7) and q.solid(7,8),"neighbor remains")
	var plain := measure(q,false)
	var merged := measure(q,true)
	check(plain[1] == 578 and plain[1] == merged[1],"hole wall area")
	check(merged[0] < plain[0],"mesh reduction")
	var path := "user://test-%s.json" % Time.get_ticks_usec()
	check(q.save_to(path),"save")
	check(q.mine(0,0) and q.save_to(path),"replace save")
	var other := Quarry.new()
	check(other.restore(path) and other.holes == q.holes,"round trip")
	check(other.restore(path) and other.holes.size() == 2,"reload twice")
	for bad in [[1,1],[-1],[256],[1.5],["1"]]:
		var f := FileAccess.open(path,FileAccess.WRITE)
		f.store_string(JSON.stringify({"version":1,"holes":bad}))
		f.close()
		check(not other.restore(path) and other.holes == q.holes,"reject invalid holes")
	DirAccess.remove_absolute(path)
	for i in 256:
		if (i + i/16) % 2 == 0:
			q.mine(i%16,i/16)
	check(measure(q,true)[1] == measure(q,false)[1],"fragmented geometry")
	for i in 256:
		q.mine(i%16,i/16)
	check(q.holes.size() == 256 and q.build(true).get_surface_count() == 0,"exhausted chunk")
	var scene = load("res://hearthfen.tscn").instantiate()
	root.add_child(scene)
	await physics_frame
	check(scene.camera.current and scene.avatar.visible,"third person")
	press(scene,"view")
	check(scene.first and not scene.avatar.visible,"first person")
	press(scene,"view")
	check(not scene.first and scene.avatar.visible,"return")
	press(scene,"pause")
	press(scene,"attack")
	check(scene.swing == 0,"pause")
	press(scene,"pause")
	press(scene,"swap")
	check(InputMap.action_get_events("mine")[1].button_index == JOY_BUTTON_A,"A rebind")
	press(scene,"swap")
	check(InputMap.action_get_events("talk")[1].button_index == JOY_BUTTON_A,"restore binding")
	scene.controls.configure(0,false)
	check(is_equal_approx(scene.controls.deadzone,0.1),"deadzone minimum")
	scene.controls.configure(1,false)
	check(is_equal_approx(scene.controls.deadzone,0.5),"deadzone maximum")
	scene.player.position = Vector3(6,1,7)
	press(scene,"talk")
	check(scene.notice.begins_with("Tanic:"),"dialogue")
	scene.player.position = Vector3(8,1,6.5)
	press(scene,"attack")
	for i in 30:
		await physics_frame
	check(scene.hits == 1,"one hit per swing")
	press(scene,"bag")
	check(scene.bag,"inventory toggle")
	scene.queue_free()
	await process_frame
	print(count-failures,"/",count," checks passed")
	quit(1 if failures else 0)
