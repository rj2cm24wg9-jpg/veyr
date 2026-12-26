class_name OldFoe
extends Target
## A foe of the prototype (SliceFoe) as the ported hero sees one: something to lock on and to strike. It hangs on the foe, so its
## feet are the foe's. The foe fights and falls by its own health, here and in co-op, as it did. It leaves with SliceFoe, when the
## ported foes take their places (GB-GODOT-01, slices 3 and 7).

var foe: SliceFoe


static func on(f: SliceFoe) -> OldFoe:
	var t := OldFoe.new()
	t.foe = f
	t.key = f.boss_id
	t.kind = f.kind
	f.fell.connect(t._on_fell)
	return t


func _ready() -> void:
	radius = foe.radius
	height = foe.height()
	_read()


func _physics_process(_dt: float) -> void:
	_read()


func _read() -> void:
	alive = foe.alive()
	hp = foe.hp
	max_hp = foe.max_hp
	yaw = wrapf(foe.rotation.y + PI, -PI, PI) # it looks along its own -Z


func open() -> bool:
	return foe.alive()


func unaware() -> bool:
	return foe.state == SliceFoe.IDLE


## Whether it is this hero it is fighting.
func is_after(hero: Node3D) -> bool:
	return foe.alive() and foe.state != SliceFoe.IDLE and foe.target == hero


## The words of the ported foe, for the states this one has. A great foe gives no openings.
func opening(from: Vector3) -> String:
	if key:
		return ""
	if foe.state == SliceFoe.RECOVER and foe._clock < 0.0: # it was parried
		return "Reeling"
	# from behind, before it has turned on us
	var away := Vector2(from.x - global_position.x, from.z - global_position.z).normalized()
	if foe.state != SliceFoe.CHASE and away.dot(Vector2(sin(yaw), cos(yaw))) < -0.45:
		return "Backstab"
	return ""


func take(b: Blow) -> int:
	if not foe.alive():
		return 0
	foe.burnt = b.fire
	foe.heavy = b.heavy
	var much := foe.worth(b.damage, b.from)
	if much == 0:
		return 0
	if key and foe.in_the_back(b.from):
		Fx.number("Back-stitch!", foe.global_position + Vector3(0, 3.6, 0), "crit")
	foe.take_hit(b.damage, b.from) # it reckons the same for itself, or the host does
	_read()
	return much


## A friend's foe is the host's to stagger.
func stagger(_seconds: float) -> void:
	if not foe.puppet:
		foe.parried()


func _on_fell(_f: SliceFoe) -> void:
	_read()
	fell.emit(self)
