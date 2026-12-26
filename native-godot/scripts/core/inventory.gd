class_name Inventory
extends RefCounted
## The bag: stacks keyed by the shipping item ids. The same limits as web/src/game/rules.ts (material load, healing
## items, stack sizes, one of each soulbound item). Hotbar 7 and backpack 20 (Charlie, 21 Dec 2026).

signal changed

const HOTBAR := 7
const SLOTS := 27

## Each: {def: String, count: int, equipped: bool}. The hotbar is what bar() says.
var stacks: Array[Dictionary] = []
## What the player put where on the hotbar; empty until they choose.
var places: Array[String] = []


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
	_better(r)
	return ""


## Smiths and armourers turn out a better piece than the recipe promised a quarter of the time (the web game's vm_craft, as in rules/realm_gather.gd).
## Uniques and picks take no modifier.
func _better(r: Dictionary) -> void:
	var d := GameData.item(r.out)
	if not r.get("station", "") in ["forge", "blacksmith", "armourer"] or not d.kind in ["weapon", "armour"] or d.stack != 1 \
			or d.soulbound or str(d.moveset).contains("pick") or randf() >= 0.25:
		return
	var fit := GameData.table("modifiers").values().filter(func(m: Dictionary) -> bool: return m.on == d.kind)
	for i in range(stacks.size() - 1, -1, -1):
		if stacks[i].def == r.out and not stacks[i].has("mod"):
			stacks[i].mod = fit.pick_random().id
			changed.emit()
			return


## The modifier on a stack: {id, name, on, text and what it does}, or {}.
static func mod(s: Dictionary) -> Dictionary:
	return GameData.table("modifiers").get(s.get("mod", ""), {})


## What a stack is called, its modifier with it (moddedName in web/src/game/data/items.ts).
static func name_of(s: Dictionary) -> String:
	var called := str(GameData.item(s.def).get("name", s.def))
	var m := mod(s)
	if m.is_empty():
		return called
	return "%s %s" % ([called, m.name] if m.get("suffix", false) else [m.name, called])


## What the modifiers of all that is worn add up to: "dmg", "stam", "def" or "regen".
func modded(what: String) -> float:
	var n := 0.0
	for s in stacks:
		if s.equipped:
			n += float(mod(s).get(what, 0.0))
	return n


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


## The sets of which enough pieces are worn, by name (setWorn in web/src/game/Game.ts).
func whole_sets() -> Array[String]:
	var worn := {}
	for s in stacks:
		var of_set: Variant = GameData.item(s.def).get("set") if s.equipped else null
		if of_set:
			worn[of_set] = worn.get(of_set, 0) + 1
	var out: Array[String] = []
	var sets := GameData.table("set_bonus")
	for id: String in worn:
		if worn[id] >= int(sets.get(id, {}).get("pieces", 5)):
			out.append(id)
	return out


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
			if raw.get("mod") is String and raw.mod:
				stacks[-1].mod = raw.mod
	changed.emit()


## What the player may put on the hotbar: weapons, tools among them, and what is eaten, drunk or bound on (hotbarUsable in
## web/src/game/systems/hotbar.ts).
static func for_bar(d: Dictionary) -> bool:
	return d.get("kind", "") in ["weapon", "consumable"]


## The seven places of the hotbar, by item id, "" for an empty one. Until the player has chosen, the bar fills itself, in
## the order of _before. Then their choice: what they still carry keeps its place, the place of a thing that is gone
## goes to the next that has none, and a place left empty stays empty (reconcileHotbar in web/src/game/systems/hotbar.ts).
func bar() -> Array[String]:
	var next: Array[String] = []
	for s in stacks:
		if not next.has(s.def) and for_bar(GameData.item(s.def)):
			next.append(s.def)
	next.sort_custom(_before)
	var out: Array[String] = []
	if not places.is_empty():
		out.assign(places.map(func(id: String) -> String: return id if next.has(id) else ""))
		next = next.filter(func(id: String) -> bool: return not out.has(id))
	for i in HOTBAR:
		if places.is_empty():
			out.append("")
		if out[i] == "" and (places.is_empty() or places[i] != "") and not next.is_empty():
			out[i] = next.pop_front()
	return out


## Weapons, picks, axes, what heals, the rest; in each the lowest tier or the weakest first, then by name (deriveHotbar in
## the web game). What is in the hand plays no part: a change of weapon must not move the places.
static func _before(a: String, b: String) -> bool:
	var x := GameData.item(a)
	var y := GameData.item(b)
	var kind := _kind(x)
	if kind != _kind(y):
		return kind < _kind(y)
	var by := "tier" if kind <= 3 else "heal"
	if x[by] != y[by]:
		return x[by] < y[by]
	return str(x.name).nocasecmp_to(y.name) < 0


static func _kind(d: Dictionary) -> int:
	if d.kind != "weapon":
		return 4 if d.heal > 0 else 5
	if d.family == "pick" or "pick" in str(d.moveset):
		return 2
	return 3 if d.family == "axe" or "axe" in str(d.moveset) else 1


## The player's choice as a save has it. Anything that is not one, and the bar fills itself.
func choose(saved: Array) -> void:
	places.clear()
	if saved.is_empty():
		return
	for i in HOTBAR:
		var id: Variant = saved[i] if i < saved.size() else ""
		places.append(id if id is String and not places.has(id) and for_bar(GameData.item(id)) else "")


## A place along the hotbar, left (-1) or right (1): changes places with what is there, or goes into the empty one.
func shift(id: String, way: int) -> bool:
	var now := bar()
	var at := now.find(id)
	if id == "" or at < 0 or at + way < 0 or at + way >= HOTBAR:
		return false
	now[at] = now[at + way]
	now[at + way] = id
	places = now
	changed.emit()
	return true


## Off the hotbar, and its place stays empty; or onto it, in the first empty place, else in place of the last thing there.
func on_off_bar(id: String) -> bool:
	if not for_bar(GameData.item(id)) or count_of(id) == 0:
		return false
	var now := bar()
	var at := now.find(id)
	if at >= 0:
		now[at] = ""
	else:
		var free := now.find("")
		now[free if free >= 0 else HOTBAR - 1] = id
	places = now
	changed.emit()
	return true


static func heals(d: Dictionary) -> bool:
	return d.kind == "consumable" and d.heal > 0


func _sum(want: Callable) -> int:
	var n := 0
	for s in stacks:
		var d := GameData.item(s.def)
		if not d.is_empty() and want.call(d):
			n += int(s.count)
	return n
