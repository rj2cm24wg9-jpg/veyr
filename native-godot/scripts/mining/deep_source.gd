class_name DeepSource
extends RefCounted
## Where a field's rock comes from. This one is the deep on its own (DeepRock); LandRock is the rock under the land.
## Never changed once made, so every thread may read it at once.

var world_seed: int
var noise: Array[FastNoiseLite]


func _init(p_seed: int) -> void:
	world_seed = p_seed & 0x7fffffff
	noise = DeepRock.noises(world_seed)


## A save dug in another shape of rock is not laid over this one.
func shape() -> int:
	return DeepRock.SHAPE


func in_world(c: Vector3i) -> bool:
	return DeepRock.in_world(c)


## The world's own edge. Nothing there is ever changed, so a save or a guest that says otherwise is wrong.
func is_footing(p: Vector3i) -> bool:
	return DeepRock.is_footing(p)


## No stone may be laid here.
func is_held(p: Vector3i) -> bool:
	return is_footing(p)


## {density, material, solid: none of its rock is open}, and from LandRock also {sky: some of it lies above the ground,
## bare: all of it does}
func grow(c: Vector3i) -> Dictionary:
	return DeepRock.grow(world_seed, noise, c)
