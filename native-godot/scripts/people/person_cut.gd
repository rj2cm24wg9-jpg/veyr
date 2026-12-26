class_name PersonCut
extends RefCounted
## Which parts of a person and of their armour are drawn together. Bodies and suits are made in numbered sections; what a
## piece covers is left out altogether, so nothing can poke through it and nothing hidden is paid for. This table is the
## whole rule: a new suit needs a letter here, its files under art/heroes, and no other code.
## Godot is the game, the browser version (web/src/game/engine/people-cut.ts) is where the rule was first proved.

enum { CLOSED = 1, GREAVES = 2, TALL = 4, GORGET = 8 }

const SUITS: Dictionary[String, int] = {
	"l": TALL, ## leather
	"i": GREAVES, ## iron
	"s": GREAVES | CLOSED | GORGET, ## steel
	"h": TALL, ## houndhide
	"g": GREAVES | CLOSED | GORGET, ## grave iron
	"b": GREAVES | CLOSED | GORGET, ## Black Keep
	"z": GREAVES, ## bronze
	"v": GREAVES, ## silver
	"o": GREAVES, ## gilded
}
const CIRCLET := "c"
const BARE := "-----"
const SLOTS: Array[String] = ["head", "chest", "hands", "legs", "feet"]
const FACE := 0
const SCALP := 1
const FOREARM := 2
const HAND := 3
const EYES := 4
const NECK := 5
const TUNIC := 10
const SLEEVE := 11
const CUFFED := 12
const BELT := 13
const THIGH := 30
const SHIN := 31
const KNEE := 32
const SHAFT := 40
const FOOT := 41
const HAIR := 50
const BEARD := 51
const BROWS := 52
const LASHES := 53
## the sections of a suit that each slot brings
## (plain lists on purpose: a constant Array[PackedInt32Array] written like this holds garbage in Godot 4.8)
const BRINGS: Array[Array] = [[0], [10, 11, 12], [20, 21], [30, 31], [40, 41]]

## item sets → letters, read from the middle of an armour's id: arm_<set>_<slot>, arm_home_<set>_<slot>
const OF_SET: Dictionary[String, String] = {
	"leather": "l", "hunter": "l", "home_hardened": "l", "delver": "l", "silk": "l",
	"iron": "i", "home_rivet": "i", "steel": "s", "hound": "h", "home_hound": "h", "bk": "b", "emberwarden": "b", "gi": "g",
	"home_bronze": "z", "home_silver": "v", "rimeglass": "v", "home_gold": "o",
}

## what shows of the body, of the hair, and of each suit (letter → sections)
var body: PackedInt32Array
var hair: PackedInt32Array
var suits: Dictionary[String, PackedInt32Array]
## how sections give way to what is worn with them: PersonFit.ways, for the body, the hair and each suit
var body_way: Dictionary[int, StringName]
var hair_way: Dictionary[int, StringName]
var suit_way: Dictionary[String, Dictionary]


## `code`: a letter each for head, chest, hands, legs and feet; anything unknown is an empty slot.
func _init(code: String) -> void:
	var at: Array[String] = []
	var is_: Array[int] = []
	for i: int in 5:
		var l := code.substr(i, 1)
		at.append(l if SUITS.has(l) else "")
		is_.append(SUITS.get(l, 0))
	var head := at[0] != ""
	var chest := at[1] != ""
	var hands := at[2] != ""
	var legs := at[3] != ""
	var feet := at[4] != ""
	var closed := is_[0] & CLOSED != 0
	var greaves := is_[3] & GREAVES != 0
	var tall := is_[4] & TALL != 0
	body = [CUFFED]
	if not (closed and is_[1] & GORGET):
		body.append(NECK)
	if not closed:
		body.append_array([FACE, SCALP, EYES])
		hair.append_array([BEARD, BROWS, LASHES])
	if not head:
		hair.append(HAIR)
	if not chest:
		body.append_array([TUNIC, SLEEVE, BELT])
	if not hands:
		body.append_array([HAND, FOREARM])
	# a leg piece brings its own hose from hip to ankle: nothing of the wearer's trousers is left under it
	if not legs:
		body.append_array([THIGH, KNEE, SHIN])
	# a plate shoe is strapped over the boot, whose shaft stands down into it; a tall boot replaces it, and greaves close over it
	if not greaves and not tall:
		body.append(SHAFT)
	if not feet:
		body.append(FOOT)
	for i: int in 5:
		if at[i] != "":
			var s: PackedInt32Array = suits.get(at[i], PackedInt32Array())
			s.append_array(PackedInt32Array(BRINGS[i]))
			suits[at[i]] = s
	# what of the wearer's own clothes meets armour lies under it
	if chest:
		body_way[NECK] = &"5:chest-l"
		hair_way[HAIR] = StringName("50:chest-" + at[1])
	if hands:
		body_way[CUFFED] = StringName("12:hands-" + at[2])
	elif chest:
		body_way[CUFFED] = StringName("12:chest-" + at[1])
	if legs and not chest:
		body_way[TUNIC] = StringName("10:legs-" + at[3])
		body_way[BELT] = StringName("13:legs-" + at[3])
	if feet and not greaves:
		for s: int in ([THIGH, KNEE, SHIN] if tall else [SHAFT]):
			body_way[s] = StringName("%d:feet-%s" % [s, at[4]])
	# a suit's own leg piece was made to lie under its own skirt
	if at[1] != at[3]:
		if chest:
			suit_way[at[1]] = {10: StringName("10:" + (at[3] if legs else "-"))} as Dictionary[int, StringName]
		if legs:
			suit_way[at[3]] = {30: StringName("30:" + (at[1] if chest else "-"))} as Dictionary[int, StringName]


## The five letters for what someone has on (Inventory.equipped of each slot, or anything else that gives an item by slot).
static func code_of(worn: Callable) -> String:
	var out := ""
	for slot: String in SLOTS:
		var d: Dictionary = worn.call(slot)
		out += letter_of(str(d.get("id", "")))
	return out


static func letter_of(id: String) -> String:
	if id == "arm_home_gold_circlet":
		return CIRCLET
	var parts := id.split("_")
	if parts.size() < 3 or parts[0] != "arm":
		return "-"
	return OF_SET.get("_".join(parts.slice(1, -1)), "-")
