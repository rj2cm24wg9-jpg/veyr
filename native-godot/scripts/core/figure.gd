class_name Figure
extends Node3D
## The body of a hero, a foe or a steed as the rules see it: they say what it wears, holds and does and never look inside.
## Every body stands at its node's place and looks along +Z, like every model of the game.
##
##   var body := Figure.make(&"hero", {"who": "isolde"})     null when there is no body of that kind yet
##   body.wear(&"chest", "arm_iron_chest")                   an item id, a style ("iron") or "" for their own clothes
##   body.hold(&"hand_r", "wpn_iron_sword")                  or &"shield"; "" for an empty hand
##   body.set_move(ahead, aside)                             every frame, metres a second; ahead below 0 walks backwards
##   body.stance = &"block"                                  idle, idle_combat, block, ride
##   body.play_for(&"light1", 0.38, 0.14)                    one move over so many seconds, landing after so many
##   body.play(&"bite", 1.0 / tell)                          a foe's clip at so many a second
##
## What a body cannot do it leaves out, so the rules never have to ask.

var stance := &"idle"


static func make(kind: StringName, look := {}) -> Figure:
	if kind == &"hero":
		return HeroFigure.new(look)
	return FoeFigure.of(kind, look.get("nr", 0))


func wear(_slot: StringName, _what: StringName) -> void:
	pass


func hold(_where: StringName, _item: StringName) -> void:
	pass


func set_move(_ahead: float, _aside := 0.0) -> void:
	pass


func play_for(_clip: StringName, _seconds: float, _lands := -1.0) -> void:
	pass


func play(_clip: StringName, _rate := 1.0) -> void:
	pass


## Back to standing or walking, whatever it was doing.
func stop() -> void:
	pass


## A blow went home: it lights up for a moment.
func flash(_seconds := 0.12) -> void:
	pass


func die(_how := &"stay") -> void:
	pass


## On its feet again.
func renew() -> void:
	pass


## Whether everything it wears can be seen: a loading screen waits for it.
func ready_to_show() -> bool:
	return true
