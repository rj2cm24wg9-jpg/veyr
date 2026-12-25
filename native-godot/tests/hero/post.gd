class_name Post
extends Node3D
## Something to hit that never hits back: a foe with no thoughts of its own.

var radius := 0.5
var kind := "goblin"
var boss_id := ""
var hp := 100000.0
var max_hp := 100000.0
var blows: Array[int] = []
var frame := -1


static func at(place: Vector3) -> Post:
	var p := Post.new()
	p.position = place
	Game.hero.get_parent().add_child(p)
	p.rotation.y = PI # looks south, at a hero who comes from there
	Game.foes.append(p)
	return p


func alive() -> bool:
	return hp > 0.0


func take_hit(n: int, _from: Vector3) -> void:
	hp -= n
	blows.append(n)
	frame = Engine.get_physics_frames()


func gone() -> void:
	Game.foes.erase(self)
	queue_free()
