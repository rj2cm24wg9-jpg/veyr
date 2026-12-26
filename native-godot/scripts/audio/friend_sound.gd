class_name FriendSound
extends Node
## What a friend's hero sounds like from here: steps, the swing, the dodge, a blow taken and a fall. It is a child of the
## Friend and reads what their console told ours. (Their pick in the rock is VillageSound's.)

const HAND := Vector3(0, 1.1, 0)
## A swing runs down by itself, and a late report lifts it a little: only so much more is a new one.
const NEW_SWING := 0.2

var friend: Friend

var _feet: VillageSound.Feet
var _swing := 0.0
var _flags := 0
var _hp := 0.0


func _ready() -> void:
	friend = get_parent()
	_feet = VillageSound.Feet.new("friend:%d" % friend.id, (friend.get_parent() as Main).world)


func _exit_tree() -> void:
	Sound.forget(_feet.id)


func _process(_dt: float) -> void:
	if not friend.visible: # nothing has been heard of them yet
		return
	var at := friend.global_position
	if friend._swing > _swing + NEW_SWING:
		var pick: bool = GameData.items.get(friend.held, {}).get("family", "") == "pick"
		Sound.play(&"swing_heavy" if pick else &"swing_light", at + HAND, 0.6 if pick else 1.0)
	_swing = friend._swing
	if friend.flags & ~_flags & Friend.DODGING:
		Sound.play(&"dodge", at)
	_flags = friend.flags
	if friend.hp < _hp:
		if _flags & Friend.BLOCKING:
			Sound.play(&"block", at + HAND)
		Sound.play(&"hurt" if friend.alive() else &"death", at + HAND)
	_hp = friend.hp
	if friend.alive() and not _flags & Friend.DODGING:
		_feet.go(at, true)
