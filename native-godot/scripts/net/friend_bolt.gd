class_name FriendBolt
extends EmberBolt
## An ember a friend threw, as seen from here. It hurts nothing: their own console knows what it struck.


static func seen(parent: Node3D, from: Vector3, p_way: Vector3) -> void:
	var b := FriendBolt.new()
	b.way = p_way.normalized()
	parent.add_child(b)
	b.global_position = from


func _physics_process(dt: float) -> void:
	var to := global_position + way * SPEED * dt
	_left -= dt
	Fx.burst(2, global_position, 0.6, Color("ffc060"), 0.35, 0.3, 0.3, -1.0)
	var met := not get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(global_position, to, 3)).is_empty()
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		met = met or f.alive() and to.distance_to(f.global_position + Vector3.UP * 0.9) < f.radius + REACH
	if met:
		_burst(to)
	elif _left <= 0.0:
		queue_free()
	else:
		global_position = to
