class_name Inventory
extends RefCounted
## The bag: stacks keyed by the shipping item ids. The same limits as web/src/game/rules.ts (material load, healing
## items, stack sizes, one of each soulbound item). Hotbar 7 and backpack 20 (Charlie, 21 Dec 2026).

signal changed

const HOTBAR := 7
const SLOTS := 27

## Each: {def: String, count: int, equipped: bool}. The hotbar is what bar() says.
var stacks: Array[Dictionary] = []


func count_of(def: String) -> int:
	var n := 0
	for s in stacks:
		if s.def == def:
			n += int(s.count)
	return n


func load_used() -> int:
	return _sum(func(d: Dictionary) -> bool: return d.kind == "mat")


## `past_load` counts slots only: for the few things a new character must never be too laden to pick up.
func room_for(def: String, past_load := false) -> int:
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
	if d.kind == "mat" and not past_load:
		room = mini(room, GameData.load_limit - load_used())
	if heals(d):
		room = mini(room, GameData.heal_cap - _sum(heals))
	return maxi(0, room)


## Adds up to n and says how many went in.
func add(def: String, n: int = 1, past_load := false) -> int:
	var left := mini(n, room_for(def, past_load))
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
		stacks.append({"def": def, "count": take, "equipped": false})
		left -= take
	changed.emit()
	return added


## Turns a recipe's inputs into what it makes. "" when it was made, otherwise why not.
func craft(r: Dictionary) -> String:
	for i: Dictionary in r.inputs:
		if count_of(i.id) < int(i.n):
			return "Not enough %s." % str(GameData.item(i.id).name).to_lower()
	var before := to_data()
	for i: Dictionary in r.inputs:
		take(i.id, int(i.n))
	if add(r.out, int(r.get("n", 1))) == 0:
		from_data(before)
		return "No room for that in your pack."
	return ""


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
	for raw: Variant in data:
		if raw is Dictionary and raw.get("def") is String and int(raw.get("count", 0)) > 0:
			stacks.append({"def": raw.def, "count": int(raw.count), "equipped": bool(raw.get("equipped", false))})
	changed.emit()


## What the player may put on the hotbar: weapons, tools among them, and what is eaten, drunk or bound on (hotbarUsable in
## web/src/game/systems/hotbar.ts).
static func for_bar(d: Dictionary) -> bool:
	return d.get("kind", "") in ["weapon", "consumable"]


## The hotbar: which stacks stand on it, in its order. The first seven things in the bag that may, each kind once.
func bar() -> Array[int]:
	var out := _for_bar()
	out.resize(mini(HOTBAR, out.size()))
	return out


func _for_bar() -> Array[int]:
	var out: Array[int] = []
	var seen := {}
	for i in stacks.size():
		if not seen.has(stacks[i].def) and for_bar(GameData.item(stacks[i].def)):
			seen[stacks[i].def] = true
			out.append(i)
	return out


## Where one step left (-1) or right (1) along the hotbar takes this stack, or -1 for nowhere. From the backpack the way
## is left, onto the last place; right from the last place is off the bar again, when something is there to take it.
func step_to(from: int, way: int) -> int:
	var all := _for_bar()
	var at := all.find(from)
	if at < 0 or at >= HOTBAR and way > 0:
		return -1
	var to := mini(at + way, HOTBAR - 1) if way < 0 else at + way
	return -1 if to < 0 or to >= all.size() else all[to]


## The others keep their order. Says where it is now.
func step(from: int, way: int) -> int:
	var to := step_to(from, way)
	if to < 0:
		return from
	stacks.insert(to, stacks.pop_at(from))
	changed.emit()
	return to


static func heals(d: Dictionary) -> bool:
	return d.kind == "consumable" and d.heal > 0


func _sum(want: Callable) -> int:
	var n := 0
	for s in stacks:
		var d := GameData.item(s.def)
		if not d.is_empty() and want.call(d):
			n += int(s.count)
	return n
