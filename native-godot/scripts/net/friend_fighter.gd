class_name FriendFighter
extends Fighter
## A friend as the land's foes see one: they hunt it like our own hero, and the blow goes to the console it belongs to.

var friend: Friend


func _init(of: Friend) -> void:
	friend = of
	id = "friend:%d" % of.id
	shown_name = of.who


func _physics_process(_dt: float) -> void:
	yaw = wrapf(friend.rotation.y + PI, -PI, PI) # a friend looks along its own -Z
	blocking = friend.flags & Friend.BLOCKING != 0


func fair_game() -> bool:
	return friend.alive() and friend.live()


func hurt(damage: float, _from: Vector3, how: Dictionary = {}) -> bool:
	friend.struck.emit(friend, how.get("source"), int(damage))
	return false
