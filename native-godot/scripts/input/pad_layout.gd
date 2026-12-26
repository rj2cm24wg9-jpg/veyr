class_name PadLayout
extends RefCounted
## The rules of the controller layout, with no engine state: which button may hold which action, how a kept layout is
## repaired, how a trigger and a stick are read. Pad applies them.
## A button is its W3C number; SHIFT + a button is the same button with LB held.

const SHIFT := 100
const LB := 4
const VIEW := 8
const MENU := 9
const A := 0
## These never move, so no layout can lose the way into or out of a menu.
const FIXED := ["pause", "gear", "hotPrevious"]
## Kept down rather than tapped, so they cannot live in the LB layer (web/src/input/pad.ts HELD).
const HELD := ["attack", "block", "sprint"]
## What the buttons mean in a menu, whatever they do in play. A chooses, and the engine's own focus reads it.
const IN_MENU := {1: "dodge", LB: "hotPrevious", 5: "hotNext", MENU: "pause"}
## A trigger is let go this far below the point where it was pulled, so a finger resting there does not stutter.
const SLACK := 0.08


static func may_move(action: String, table: Dictionary) -> bool:
	return table.has(action) and not FIXED.has(action)


static func may_hold(code: int) -> bool:
	var plain := code - SHIFT if code >= SHIFT else code
	return plain >= 0 and plain < 16 and not plain in [LB, VIEW, MENU]


## Whether this button may hold this very action.
static func fits(action: String, code: int) -> bool:
	return may_hold(code) and not (code >= SHIFT and HELD.has(action))


## Every action -> its button, from the shipping table and what the player changed. A damaged or older file is repaired:
## what cannot stand is ignored, no two actions share a button, and no action is left without one.
static func codes(table: Dictionary, changes: Dictionary) -> Dictionary:
	var out := {}
	var used := {}
	for a: String in table:
		if FIXED.has(a):
			out[a] = int(table[a].code)
			used[out[a]] = true
	for a: String in table:
		if may_move(a, table) and changes.has(a) and (changes[a] is int or changes[a] is float):
			var code := int(changes[a])
			if fits(a, code) and not used.has(code):
				out[a] = code
				used[code] = true
	var homeless: Array[String] = []
	for a: String in table:
		if out.has(a):
			continue
		var code := int(table[a].code)
		if used.has(code):
			homeless.append(a)
		else:
			out[a] = code
			used[code] = true
	for a in homeless:
		for code: int in range(16) + range(SHIFT, SHIFT + 16):
			if fits(a, code) and not used.has(code):
				out[a] = code
				used[code] = true
				break
		if not out.has(a): # a held action with only LB places left: nothing of such a layout can be kept
			return codes(table, {})
	return out


## What has this button now, or "".
static func on(now: Dictionary, code: int) -> String:
	for a: String in now:
		if int(now[a]) == code:
			return a
	return ""


## Why `action` cannot have `code`, in the web game's words, or "". `named` says a button: Callable(code) -> String.
static func refusal(table: Dictionary, now: Dictionary, action: String, code: int, named: Callable) -> String:
	if not may_move(action, table) or not may_hold(code):
		return "That button cannot be used."
	if not fits(action, code):
		return "%s is held down, so it cannot share LB." % table[action].label
	var other := on(now, code)
	if other and other != action and not fits(other, int(now[action])):
		return "%s is held down, so it cannot move to %s." % [table[other].label, named.call(int(now[action]))]
	return ""


## The changes to keep once `action` has `code`. Whatever had it takes the old button. Empty if it may not be done.
static func trade(table: Dictionary, now: Dictionary, action: String, code: int) -> Dictionary:
	if refusal(table, now, action, code, func(_c: int) -> String: return ""):
		return {}
	var next := now.duplicate()
	var other := on(now, code)
	if other:
		next[other] = now[action]
	next[action] = code
	return next


## Only what differs from the shipping layout, which is what the settings file holds.
static func changes(table: Dictionary, now: Dictionary) -> Dictionary:
	var out := {}
	for a: String in now:
		if int(now[a]) != int(table[a].code):
			out[a] = int(now[a])
	return out


static func pulled(was: bool, amount: float, point: float) -> bool:
	return amount >= (maxf(0.02, point - SLACK) if was else point)


## A stick past its dead zone, 0..1, bent by the player's choice. Full tilt is always full speed.
static func bend(stick: Vector2, how: String) -> Vector2:
	var m := minf(1.0, stick.length())
	match how:
		"fine": return stick * (0.35 + 0.65 * m * m)
		"finest": return stick * (0.12 + 0.88 * m * m)
	return stick
