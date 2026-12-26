class_name Line
extends RefCounted
## One way for machines to reach each other. `Net` closes and opens the messages; a line only carries bytes. `who` is a
## peer's handle on this line; "" is everyone on it.

signal heard(who: String, data: PackedByteArray)
signal lost(who: String)

## Everyone on it hears everyone, so the host passes nothing on along it.
var shared := false
## Our own state goes out this many times a second, for so many players.
var rates: Array[float] = [15.0, 15.0, 15.0, 15.0]
## "" while it opens, "up", or what went wrong.
var state := ""


func poll() -> void:
	pass


func send(_who: String, _data: PackedByteArray, _sure: bool) -> void:
	pass


func close() -> void:
	pass
