class_name LocalRealm
extends RefCounted
## A small realm for one player, until the full port of the rules (scripts/rules/realm.gd) is in: same way of asking,
## same names and answers as web/server/schema.sql without the vm_. Game picks the full one as soon as it exists.

var bag := Inventory.new()
var progress := Progress.new()
var hp := 100.0
var food := 100.0
var name := "Wanderer"
var look: Dictionary = {}
var member_flags: Dictionary = {}
var kills: Dictionary = {}
var place := ""
## what the people rules keep (scripts/npc/people_rules.gd): quests
var people: Dictionary = {}
## what the world's rules keep (scripts/world/world_rules.gd): nodes gathered from, finds, the map walked
var land: Dictionary = {}
## what the foe rules keep (scripts/foes/foe_rules.gd): when each fallen foe may pay again
var felled: Dictionary = {}
## deeds counted toward marks: {parries, dodges, burns, arrows}
var marks: Dictionary = {}

const DEEDS := {"parry": "parries", "dodge": "dodges", "burn": "burns", "arrow": "arrows"}


func new_member(_member: String, who: Dictionary) -> void:
	name = str(who.get("name", name)).left(24)
	look = who.get("look", {})


func ask(_member: String, rule: String, args: Dictionary = {}) -> Dictionary:
	var of_world: Variant = WorldRules.ask(self, rule, args)
	if of_world != null:
		return of_world
	match rule:
		"equip":
			var i := _find(str(args.get("uid", "")))
			return _items() if i >= 0 and bag.equip(i) else _no("That cannot be worn.")
		"take_off":
			var i := _find(str(args.get("uid", "")))
			if i < 0:
				return _no("You do not have that.")
			bag.stacks[i].equipped = false
			bag.changed.emit()
			return _items()
		"use":
			return _use(str(args.get("uid", "")))
		"drop":
			var i := _find(str(args.get("uid", "")))
			if i < 0 or GameData.item(bag.stacks[i].def).get("soulbound", false):
				return _no("That will not leave you.")
			var def: String = bag.stacks[i].def
			var n := mini(int(args.get("n", 1)), int(bag.stacks[i].count))
			bag.stacks[i].count -= n
			if bag.stacks[i].count <= 0:
				bag.stacks.remove_at(i)
			bag.changed.emit()
			var out := _items()
			out.merge({"def": def, "n": n})
			return out
		"swap_places":
			var a := int(args.get("a", -1))
			var b := int(args.get("b", -1))
			if a < 0 or b < 0 or a >= bag.stacks.size() or b >= bag.stacks.size():
				return _no("Nothing to move.")
			var s := bag.stacks[a]
			bag.stacks[a] = bag.stacks[b]
			bag.stacks[b] = s
			bag.changed.emit()
			return _items()
		"gather":
			return _give(args.get("drops", {}))
		"loot":
			if args.has("mob"):
				return FoeRules.loot(self, str(args.mob))
			progress.gain(int(args.get("xp", 0)))
			var kind := str(args.get("kind", ""))
			kills[kind] = int(kills.get(kind, 0)) + 1
			return _give(args.get("drops", {}))
		"craft":
			return _craft(str(args.get("recipe", "")), str(args.get("station", "hand")))
		"boss_down":
			var got: Dictionary = {}
			for r: Array in progress.defeat(str(args.get("boss", ""))):
				got[r[0]] = int(r[1])
			return _give(got)
		"member_flag", "char_flag", "world_flag":
			member_flags[str(args.get("flag", ""))] = true
			return {"flags": member_flags}
		"mark_note":
			var what := str(args.get("what", ""))
			if not DEEDS.has(what):
				return _no("Unknown mark note")
			marks[DEEDS[what]] = int(marks.get(DEEDS[what], 0)) + 1
			return {"ok": true, "marks": marks}
		"save_health":
			hp = clampf(float(args.get("hp", hp)), 0.0, progress.max_hp())
			food = clampf(float(args.get("food", food)), 0.0, 100.0)
			return {"hp": hp, "food": food}
	var theirs: Variant = PeopleRules.ask(self, rule, args)
	if theirs != null:
		return theirs
	return _no("The realm does not know \"%s\" yet." % rule)


## What a member may see of themselves. The field names are the web realm's (vm_char_json).
func member_view(_member: String = "me") -> Dictionary:
	var l := progress.level()
	var xp: Array = GameData.level_xp
	return {
		"name": name, "look": look, "hp": hp, "max_hp": progress.max_hp(), "max_stamina": progress.max_stamina(), "food": food,
		"level": l, "xp": progress.xp, "xp_lo": int(xp[l - 1]), "xp_hi": int(xp[mini(l, xp.size() - 1)]), "crowns": progress.crowns,
		"items": bag.stacks, "flags": progress.flags, "beats": progress.beats, "member_flags": member_flags, "kill_counts": kills, "quests": people.get("quests", {}),
		"nodes": land.get("nodes", {}), "finds": land.get("finds", []), "survey": land.get("survey", {}),
		"marks": marks,
	}


func to_data() -> Dictionary:
	return {"kind": "local", "name": name, "look": look, "hp": hp, "food": food, "bag": bag.to_data(), "progress": progress.to_data(), "member_flags": member_flags, "kills": kills, "people": people, "land": land, "marks": marks, "felled": FoeRules.keep(felled)}


static func from_data(d: Dictionary) -> LocalRealm:
	var r := LocalRealm.new()
	r.bag.from_data(d.get("bag", []))
	r.progress.from_data(d.get("progress", {}))
	r.name = str(d.get("name", "Wanderer"))
	r.look = d.get("look", {})
	r.hp = clampf(float(d.get("hp", 100.0)), 1.0, r.progress.max_hp())
	r.food = clampf(float(d.get("food", 100.0)), 0.0, 100.0)
	r.member_flags = d.get("member_flags", {})
	r.kills = d.get("kills", {})
	r.people = d.get("people", {})
	r.land = d.get("land", {})
	r.felled = FoeRules.recall(d.get("felled", {}))
	r.marks = d.get("marks", {})
	return r


func _find(uid: String) -> int:
	for i in bag.stacks.size():
		if bag.stacks[i].uid == uid:
			return i
	return -1


func _items() -> Dictionary:
	return {"items": bag.stacks}


func _no(why: String) -> Dictionary:
	return {"error": why}


func _give(drops: Dictionary) -> Dictionary:
	var got: Dictionary = {}
	var left: Dictionary = {}
	for id: String in drops:
		var n := bag.add(id, int(drops[id]))
		if n > 0:
			got[id] = n
		if n < int(drops[id]):
			left[id] = int(drops[id]) - n
	var out := _items()
	out.merge({"got": got, "left": left})
	return out


func _use(uid: String) -> Dictionary:
	var i := _find(uid)
	if i < 0:
		return _no("You do not have that.")
	var d := GameData.item(bag.stacks[i].def)
	if d.get("kind", "") != "consumable":
		return _no("That is not something to use up.")
	if float(d.heal) > 0.0 and hp >= progress.max_hp() and food >= 100.0:
		return _no("You are well enough already.")
	hp = minf(progress.max_hp(), hp + float(d.heal))
	bag.take(d.id, 1)
	var out := _items()
	out.merge({"hp": hp, "healed": d.heal})
	return out


func _craft(id: String, station: String) -> Dictionary:
	for r: Dictionary in GameData.recipes():
		if r.id != id:
			continue
		if progress.level() < int(r.get("level", 1)):
			return _no("You need level %d." % int(r.level))
		if r.station != "hand" and r.station != station:
			return _no("You need the %s." % str(r.station))
		for need: Dictionary in r.inputs:
			if bag.count_of(need.id) < int(need.n):
				return _no("You need more %s." % GameData.item(need.id).get("name", need.id))
		for need: Dictionary in r.inputs:
			bag.take(need.id, int(need.n))
		var out := _give({r.out: 1})
		if out.left.has(r.out):
			for need: Dictionary in r.inputs:
				bag.add(need.id, int(need.n))
			return _no("There is no room for it.")
		out.made = r.out
		return out
	return _no("Nobody here knows how to make that.")
