class_name Fighter
extends Node3D
## A player's hero as foes see one: ours, or a friend's shown from what their machine tells us. Foes choose among
## `Fighter.all` and strike with `hurt`; a friend's hero passes the blow on to the machine that owns it, which alone
## decides whether it was dodged, blocked or parried.

static var all: Array[Fighter] = []
## Ours, or null.
static var mine: Fighter

var id := ""
var shown_name := ""
var yaw := 0.0
var velocity_flat := Vector3.ZERO
var dead := false
var downed := false
var blocking := false
## Off while a foe should take no notice: a menu in single player, a story scene, waking up.
var exposed := true


func _enter_tree() -> void:
	all.append(self)


func _exit_tree() -> void:
	all.erase(self)
	if mine == self:
		mine = null


func fair_game() -> bool:
	return exposed and not dead and not downed


## A blow reaches this hero. `how` may hold: parryable, unblockable (bool), knock (float), source (Target), src (its id or
## a boss's id). True when it hurt.
func hurt(_damage: float, _from: Vector3, _how: Dictionary = {}) -> bool:
	return false


static func nearest(to: Vector3) -> Fighter:
	var best: Fighter = null
	var far := INF
	for f in all:
		if f.fair_game():
			var d := f.global_position.distance_squared_to(to)
			if d < far:
				far = d
				best = f
	return best
