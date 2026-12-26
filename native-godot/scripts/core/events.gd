extends Node
## Autoload. The bus: things that happen, for whoever wants to show, sound or count them. Emitters know no listeners.
## Nothing here is emitted every frame.

@warning_ignore_start("unused_signal")

## words on the screen. `kind`: "plain", "good", "bad" or "item"
signal said(text: String, seconds: float, kind: String)
signal subtitle(speaker: String, text: String, seconds: float)
signal objective(text: String)

## fighting. `how`: "hit", "crit", "block", "parry", "dodge", "break"
signal foe_struck(foe: Node3D, amount: int, how: String, at: Vector3)
signal foe_fell(foe: Node3D)
## a foe has seen somebody and comes on (or, a deer, starts and runs)
signal foe_noticed(foe: Node3D)
## a wraith fades out here, to come back at your side
signal foe_vanished(foe: Node3D, at: Vector3)
signal hero_struck(amount: int, how: String, from: Vector3)
signal hero_fell
signal hero_rose
signal boss_began(boss: Node3D)
signal boss_ended(boss: Node3D, won: bool)
## a blow's weight, 0 to 1: the camera, the controller and time itself answer it
signal impact(weight: float, at: Vector3)

## the world
signal zone_left(zone: String)
signal zone_entered(zone: String)
signal hour_struck(hour: int)
signal weather_changed(kind: String)
## a lightning stroke (0 to 1, how near), and its thunder some seconds behind it
signal lightning(near: float)
signal thunder(near: float)
## somebody chose a shrine to travel to: the map's answer to screen_wanted("map", {"here": shrine})
signal travel_wanted(shrine: String)
signal mined(result: Dictionary, at: Vector3)
signal gathered(node_id: String, drops: Dictionary)
signal built(piece: String, at: Vector3)

## the character: anything the realm changed. `what` is "bag", "level", "quest", "flag", "health"...
signal view_changed(what: String)
signal got(item: String, n: int)
signal levelled(level: int)

## menus. Anything may ask for a screen: "bag", "craft", "gear", "journal", "map", "settings", "pause", "talk", "shop"
signal screen_wanted(name: String, args: Dictionary)
signal screen_opened(name: String)
signal screen_closed(name: String)
