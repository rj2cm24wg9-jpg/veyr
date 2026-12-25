class_name Inventory
extends RefCounted
## The bag: stacks keyed by the shipping item ids. The same limits as web/src/game/rules.ts (material load, healing
## items, stack sizes, one of each soulbound item). Hotbar 7 and backpack 20 (Charlie, 21 Dec 2026).

signal changed

const HOTBAR := 7
const SLOTS := 27

## Each: {uid: String, def: String, count: int, equipped: bool}. The first seven are the hotbar.
var stacks: Array[Dictionary] = []
var _next_uid := 1


func count_of(def: String) -> int:
	var n := 0
	for s in stacks:
		if s.def == def:
			n += int(s.count)
	return n


func load_used() -> int:
	return _sum(func(d: Dictionary) -> bool: return d.kind == "mat")


func room_for(def: String) -> int:
	var d := GameData.item(def)
	if d.is_empty():
		return 0
	if d.soulbound and count_of(def) > 0:
		return 0
	var size := maxi(1, int(d.stack))
	var room := (SLOTS - stacks.size()) * size
	for s in stacks:
		if s.def == def:
			room += size - int(s.count)
	if d.kind == "mat":
		room = mini(room, GameData.load_limit - load_used())
	if _is_heal(d):
		room = mini(room, GameData.heal_cap - _sum(_is_heal))
	return maxi(0, room)


## Adds up to n and says how many went in.
func add(def: String, n: int = 1) -> int:
	var left := mini(n, room_for(def))
	var added := left
	if left <= 0:
		return 0
	var size := maxi(1, int(GameData.item(def).stack))
	for s in stacks:
		if left > 0 and s.def == def:
			var take := mini(left, size - int(s.count))
			s.count += take
			left -= take
	while left > 0:
		var take := mini(left, size)
		stacks.append({"uid": _uid(), "def": def, "count": take, "equipped": false})
		left -= take
	changed.emit()
	return added


## Takes n, or nothing at all.
func take(def: String, n: int = 1) -> bool:
	if n <= 0 or count_of(def) < n:
		return false
	for i in range(stacks.size() - 1, -1, -1):
		if n > 0 and stacks[i].def == def:
			var used := mini(n, int(stacks[i].count))
			stacks[i].count -= used
			n -= used
			if stacks[i].count == 0:
				stacks.remove_at(i)
	changed.emit()
	return true


func equip(index: int) -> bool:
	if index < 0 or index >= stacks.size():
		return false
	var slot: String = GameData.item(stacks[index].def).slot
	if slot == "none":
		return false
	for s in stacks:
		if GameData.item(s.def).slot == slot:
			s.equipped = false
	stacks[index].equipped = true
	changed.emit()
	return true


func equipped(slot: String) -> Dictionary:
	for s in stacks:
		if s.equipped and GameData.item(s.def).slot == slot:
			return GameData.item(s.def)
	return {}


## The next main-hand item after the one held: a pick if `picks`, else a weapon. -1 if there is none.
func next_main(picks: bool) -> int:
	var at := -1
	for i in stacks.size():
		if stacks[i].equipped and GameData.item(stacks[i].def).slot == "main":
			at = i
	for k in range(1, stacks.size() + 1):
		var i := (at + k) % stacks.size()
		var d := GameData.item(stacks[i].def)
		if d.slot == "main" and (d.family == "pick") == picks:
			return i
	return -1


func to_data() -> Array:
	return stacks.duplicate(true)


## A stack whose id this build does not know is kept as it is, so an older build never deletes a newer item.
func from_data(data: Array) -> void:
	stacks.clear()
	_next_uid = 1
	for raw: Variant in data:
		var uid := str(raw.get("uid", "")) if raw is Dictionary else ""
		if uid.begins_with("i") and uid.substr(1).is_valid_int():
			_next_uid = maxi(_next_uid, uid.substr(1).to_int() + 1)
	for raw: Variant in data:
		if raw is Dictionary and raw.get("def") is String and int(raw.get("count", 0)) > 0:
			var uid := str(raw.get("uid", ""))
			stacks.append({"uid": uid if uid else _uid(), "def": raw.def, "count": int(raw.count), "equipped": bool(raw.get("equipped", false))})
	changed.emit()


## "i1", "i2"...: the realm's own form, never used twice in one bag.
func _uid() -> String:
	_next_uid += 1
	return "i%d" % (_next_uid - 1)


func _is_heal(d: Dictionary) -> bool:
	return d.kind == "consumable" and d.heal > 0


func _sum(want: Callable) -> int:
	var n := 0
	for s in stacks:
		var d := GameData.item(s.def)
		if not d.is_empty() and want.call(d):
			n += int(s.count)
	return n
