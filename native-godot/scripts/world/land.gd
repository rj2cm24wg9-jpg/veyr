extends Node
## Autoload. The land we are in: what is underfoot, what stops a step, and going from one land to another without a hitch.
## Everything that walks asks here, never the physics server: these are the web game's own ground and walls, and cost far
## less. Coordinates are the zone's own.

## The old land is about to go: whoever put things into it takes them back.
signal leaving(zone: String)
## The new land stands and may be walked on.
signal arrived(zone: String)

const ZONE_SCENE := "res://scripts/world/zone_scene.gd"

var zone := ""
## The land's node, a ZoneScene; null in a test without one, where the ground is flat.
var scene: Node3D
## Its data (ZoneData): asked directly in the hot paths.
var data: Object
## Where lands and everybody in them hang. The world scene sets it.
var root: Node3D
## Floors other than the land's own: Callable(x, z, y, ground) -> height. Diggings, a built floor, a boat.
var floors: Array[Callable] = []
## More that stops a step: Callable(x, z, r, y) -> Vector2. Built walls, rocks a boss raises.
var walls: Array[Callable] = []
var travelling := false

var _maker: GDScript


func _ready() -> void:
	if ResourceLoader.exists(ZONE_SCENE):
		_maker = load(ZONE_SCENE)


## Starts reading a land we may soon walk into.
func fetch(to: String) -> void:
	if _maker and to != zone:
		_maker.fetch(StringName(to))


## Leaves this land for another. Awaited: when it comes back the new one stands.
func go(to: String) -> void:
	travelling = true
	if zone != "":
		leaving.emit(zone)
	if scene:
		scene.queue_free()
	scene = null
	data = null
	floors.clear()
	walls.clear()
	Near.clear()
	zone = to
	if _maker and root:
		_maker.fetch(StringName(to))
		while not _maker.is_ready(StringName(to)):
			await get_tree().process_frame
		scene = _maker.taken(StringName(to))
		data = scene.data
		root.add_child(scene)
		# behind the curtain nobody sees one long frame
		scene.settle_now()
	travelling = false
	arrived.emit(to)


## The ground under a point. `y` is where the feet are now, so that a tunnel under a hill is not mistaken for the hill.
func floor_at(x: float, z: float, y := INF) -> float:
	var h: float = data.height_at(x, z) if data else 0.0
	for f in floors:
		h = f.call(x, z, y, h)
	return h


func water_at(x: float, z: float) -> float:
	return data.water_at(x, z) if data else 0.0


func surface_at(x: float, z: float) -> StringName:
	return data.surface_at(x, z) if data else &"grass"


## Where nobody can stand: deep water, the void.
func barred(x: float, z: float) -> bool:
	return data != null and data.barred_at(x, z)


## A circle of radius r pushed out of everything solid.
func push_out(x: float, z: float, r: float, y := -1e9) -> Vector2:
	var p: Vector2 = data.push_out(x, z, r, y) if data else Vector2(x, z)
	for w in walls:
		p = w.call(p.x, p.y, r, y)
	return p


func solid(x: float, z: float, r := 0.1, y := -1e9) -> bool:
	return push_out(x, z, r, y).distance_squared_to(Vector2(x, z)) > 1e-6


## A spot the web game knows by name (door, shrine, bed), or `other`.
func anchor(id: String, other := Vector3.ZERO) -> Vector3:
	return data.anchors.get(id, data.anchors.get(StringName(id), other)) if data else other


## Whether a wall stands between two points at chest height.
func clear_between(a: Vector3, b: Vector3) -> bool:
	var way := b - a
	var n := ceili(Vector2(way.x, way.z).length() / 0.5)
	for i in range(1, n):
		var p := a + way * (float(i) / n)
		if solid(p.x, p.z, 0.05, p.y):
			return false
	return true
