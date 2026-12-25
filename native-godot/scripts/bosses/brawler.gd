class_name Brawler
extends Target
## What a boss and its helpers share: where they are in a fight, and how a blow reaches them.

enum { IDLE, CHASE, TELL, STRIKE, RECOVER, STAGGER, FLEE, RETURN, DEAD }

var boss_id := ""
var title := ""
var state := IDLE
var def: Dictionary = {}
## Who it fights first.
var target: Node3D


func open() -> bool:
	return alive and state != DEAD


func forward() -> Vector3:
	return Vector3(sin(yaw), 0.0, cos(yaw))


## "cut" (light), "heavy", "blunt" (heavy, mace), "fire" or "shot".
static func word_for(b: Blow) -> String:
	if b.fire:
		return "fire"
	if b.family in ["bow", "crossbow"]:
		return "shot"
	return ("blunt" if b.family == "mace" else "heavy") if b.heavy else "cut"


func take(b: Blow) -> int:
	return take_hit(b.damage, b.from, word_for(b))


func take_hit(_amount: float, _from: Vector3, _how := "cut") -> int:
	return 0
