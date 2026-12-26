class_name PadHold
extends RefCounted
## Which buttons are down on which controller, and which of them count. A button that was down while the game could not see
## it, because the controller was gone or the console's own menu lay over the game, does nothing until it has been let go
## and pressed again (web/src/input/pad.ts, PadReader). No engine state in here: Pad tells it what it hears and sees.

## Whatever comes down this soon after the controller or the game is back was down already, and is only seen now.
const SETTLE := 0.25
## Buttons are 0 to 15, their W3C numbers. From here on come the ways of the left stick, which moves menus: they wait like
## buttons, and nobody is told of them.
const STICK := 16

## A controller was lost inside a menu, where the next press could buy or close something: it says that somebody is there
## again, and does nothing else (web: PadReturn). In play it carries on with the game.
var unanswered := false
## What Pad has to tell, in the order it happened: x is the button, y is 1 for down and 0 for up. A button that two
## controllers hold goes down with the first and up with the last.
var news: Array[Vector2i] = []
## Everything that is down anywhere, whether it counts or waits, as bits; and what of it waits.
var all := 0
var waits := 0

## By controller, as bits: what is down and counts, and what is down and has to be let go first.
var _down: Dictionary[int, int] = {}
var _waiting: Dictionary[int, int] = {}
## Every controller met so far, and whether it is there now.
var _here: Dictionary[int, bool] = {}
var _settle: Dictionary[int, float] = {}
## The same for all of them, met or not, when it is the game that is back.
var _back := 0.0
## The game is not in front.
var _covered := false
var _pressed_under := 0
## The game takes nothing yet.
var _shut := false


func has(id: int, code: int) -> bool:
	return (_down.get(id, 0) | _waiting.get(id, 0)) >> code & 1 == 1


## The controllers that are there, as far as anybody has said or pressed.
func here() -> Array[int]:
	var out: Array[int] = []
	for id in _here:
		if _here[id]:
			out.append(id)
	return out


## A button of this controller is down, or up. False if neither the game nor its menus may see it.
func hear(id: int, code: int, down: bool) -> bool:
	var bit := 1 << code
	var late: bool = _waiting.get(id, 0) & bit != 0
	if down == has(id, code):
		return not late
	if down:
		came(id)
		if _covered and code < STICK:
			# a console gives no buttons to a game it has covered. If they come all the same, the word that it is in front
			# again was lost, and the controller must not stay dead: one press is lost with it, no more
			_pressed_under += 1
			_covered = _pressed_under < 2
		late = _covered or _shut or _back > 0.0 or _settle.has(id)
		if unanswered and not late:
			unanswered = false
			late = code < STICK # a stick moves the light, and has answered as well
		if late:
			_waiting[id] = _waiting.get(id, 0) | bit
		else:
			_tell(code, 1)
			_down[id] = _down.get(id, 0) | bit
	elif late:
		_waiting[id] &= ~bit
	else:
		_down[id] &= ~bit
		_tell(code, 0)
	_sum()
	return not late


## A controller is there. If it was gone, what it holds has to be let go first. Its presses may come before this word does.
func came(id: int) -> void:
	if _here.get(id, false):
		return
	# back again, perhaps under another number. The first one ever was never away: its first press counts
	if _here.has(id) or not _here.is_empty() and here().is_empty():
		_settle[id] = SETTLE
	_here[id] = true


## A controller has gone, and what it held with it. Returns the buttons that nobody holds any more.
func gone(id: int) -> Array[int]:
	var held: int = _down.get(id, 0)
	_here[id] = false
	_down.erase(id)
	_waiting.erase(id)
	_settle.erase(id)
	_sum()
	var out: Array[int] = []
	for code in STICK:
		if held >> code & 1 and not counts(code):
			out.append(code)
	news = news.filter(func(n: Vector2i) -> bool: return not n.x in out)
	return out


## Something lies over the game, or it was put aside: whatever is held has to be let go before it counts again.
func cover() -> void:
	_covered = true
	_pressed_under = 0
	_let_go_first()


func uncover() -> void:
	_covered = false
	_back = SETTLE


## The game itself takes nothing for now, however often it is pressed.
func shut(on: bool) -> void:
	_shut = on
	if on:
		_let_go_first()


func pass_time(dt: float) -> void:
	_back = maxf(0.0, _back - dt)
	if _settle.is_empty():
		return
	for id: int in _settle.keys():
		_settle[id] -= dt
		if _settle[id] <= 0.0:
			_settle.erase(id)


func _let_go_first() -> void:
	news.clear()
	for id in _down:
		_waiting[id] = _waiting.get(id, 0) | _down[id]
		_down[id] = 0
	_sum()


## Somebody holds this button, and it counts.
func counts(code: int) -> bool:
	for id in _down:
		if _down[id] >> code & 1:
			return true
	return false


func _tell(code: int, down: int) -> void:
	if code < STICK and not counts(code):
		news.append(Vector2i(code, down))


func _sum() -> void:
	waits = 0
	for id in _waiting:
		waits |= _waiting[id]
	all = waits
	for id in _down:
		all |= _down[id]
