class_name MenuScreen
extends Control
## One screen of the menus. Extend it, or give Menus.register() any Control with the same methods.

var menus: Menus
## the words over the page
var title := ""
var _focus_was: Control


## Shown now, with whatever the asker passed along. "again" is true when the player has come back to it with B.
func open(_args: Dictionary) -> void:
	pass


func close() -> void:
	pass


## The buttons that do something here: [[menu action, words], ...]. Back is always shown.
func hints() -> Array:
	return []


## A menu button went down: "use", "other", "page_next"... True if this screen has dealt with it.
func on_menu(_a: String) -> bool:
	return false


## Where the controller starts, and where it goes back to if what was chosen has gone.
func first() -> Control:
	return Menus.first_button(self)
