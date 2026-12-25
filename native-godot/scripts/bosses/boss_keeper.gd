extends Node3D
## Calls the boss whose turn it is, in the fixed order, and records its fall. Cookie waits in his ring from the start.
## Each later boss stands in its own land once that land is here; until then the ring north of Hearthfen answers for them
## all, and the interact button there calls the next one.

## The bosses that have a fight here.
const BUILT := {
	"cookie": preload("res://scripts/bosses/cookie.gd"),
	"bram": preload("res://scripts/bosses/bram.gd"),
	"shift_below": preload("res://scripts/bosses/shift_below.gd"),
	"keeper_of_tolls": preload("res://scripts/bosses/keeper_of_tolls.gd"),
	"boe": preload("res://scripts/bosses/boe.gd"),
	"finlay": preload("res://scripts/bosses/finlay.gd"),
	"stevie": preload("res://scripts/bosses/stevie.gd"),
	"grave_king": preload("res://scripts/bosses/grave_king.gd"),
}

var boss: Boss
## the one after, made and out of sight
var _ahead: Boss
var _offer: Interact


func _ready() -> void:
	Boss.stock()
	Events.foe_fell.connect(_on_fell)
	Events.zone_entered.connect(func(_z: String) -> void: call_next.call_deferred())
	_offer = Play.offer(Interact.make(Vector3.ZERO, _words, _call_from_ring, 3.5))
	_offer.owner = self
	call_next.call_deferred()


func next_boss() -> String:
	for id in GameData.boss_order:
		if not Play.has_flag(GameData.bosses[id].flag):
			return id
	return ""


## Sets the next boss down if it is waiting somewhere here; one that has to be called is made now, while nobody fights.
func call_next() -> void:
	if boss != null and is_instance_valid(boss):
		return
	boss = null
	if not _here():
		return
	_offer.at = ring()
	var id := next_boss()
	if id == "cookie":
		start(id, ring())
	elif BUILT.has(id) and not (_ahead and _ahead.boss_id == id):
		_drop_ahead()
		_ahead = _make(id, ring(), 11.0)
		_ahead.wait_unseen()


## Puts a boss in a ring, now. Anything may use it to begin a fight.
func start(id: String, at: Vector3, r := 11.0) -> Boss:
	if boss != null and is_instance_valid(boss):
		boss.queue_free()
	if _ahead and _ahead.boss_id == id and _ahead.centre.is_equal_approx(at) and _ahead.ring_r == r:
		boss = _ahead
		_ahead = null
		boss.come_forth()
	else:
		boss = _make(id, at, r)
	return boss


func _make(id: String, at: Vector3, r: float) -> Boss:
	var b: Boss = (BUILT[id] as GDScript).new()
	b.boss_id = id
	b.target = Play.hero
	b.ring_r = r
	b.position = at
	add_child(b)
	return b


func _drop_ahead() -> void:
	if _ahead:
		_ahead.queue_free()
		_ahead = null


func ring() -> Vector3:
	var at: Variant = Play.world.get("ring")
	return at if at is Vector3 else Vector3.ZERO


func _here() -> bool:
	return Play.world != null and Play.world.get("ring") is Vector3


func _words() -> String:
	if not _here() or (boss != null and is_instance_valid(boss)):
		return ""
	var id := next_boss()
	return "" if id == "" else "Call %s" % GameData.bosses[id].name


func _call_from_ring() -> void:
	var id := next_boss()
	if id == "":
		return
	if not BUILT.has(id):
		Play.say("%s is next, but that fight is not made yet. The way on opens when it is." % GameData.bosses[id].name, "bad", 7.0)
		return
	start(id, ring())


func _on_fell(f: Node3D) -> void:
	if f != boss:
		return
	var b := boss
	Play.gained(b.paid)
	Events.boss_ended.emit(b, true)
	Play.say("%s has fallen." % GameData.bosses[b.boss_id].name, "good", 6.0)
	# it lies there a while, then the ring is empty again
	await get_tree().create_timer(9.0).timeout
	if is_instance_valid(b):
		b.queue_free()
	if boss == b:
		boss = null
		call_next()
		var next := next_boss()
		if next:
			Play.say("%s waits. Stand in the middle of the ring and press %s." % [GameData.bosses[next].name, Pad.label("interact")], "plain", 7.0)
