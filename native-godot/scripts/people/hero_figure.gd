class_name HeroFigure
extends Figure
## One of the five people (Person) behind the calls every body of the game has, for our own hero and for a friend's.

## the moves a hero's rules know by other names
const MOVES: Dictionary[StringName, StringName] = {&"guard_break": &"hurt", &"charge": &"heavy"}

var person := Person.new()
## for OwnHands, which shows in first person what this body would be doing
var look := {}
var main_held := ""
var off_held := ""
var act := &""
var act_for := 0.0
var act_lands := 0.0 ## seconds until it lands
var acts := 0 ## goes up with each

var _worn: PackedStringArray = ["-", "-", "-", "-", "-"]


## `who`: who they are and what was chosen for them, as it is kept with the journey.
func _init(who := {}) -> void:
	add_child(person)
	be(who)


func be(who: Dictionary) -> void:
	look = who
	person.be(PersonLook.of(look), PersonLook.choice(look))


func wear(slot: StringName, what: StringName) -> void:
	var i := PersonCut.SLOTS.find(slot)
	if i < 0:
		return
	_worn[i] = PersonCut.letter_of(what)
	person.wear("".join(_worn))


## All of it at once, from whatever gives an item by its slot: `dress(bag.equipped)`.
func dress(on: Callable) -> void:
	var code := PersonCut.code_of(on)
	for i: int in _worn.size():
		_worn[i] = code[i]
	person.wear(code)
	main_held = str(on.call("main").get("id", ""))
	off_held = str(on.call("off").get("id", ""))
	person.hold(main_held, off_held)


## The letter of the suit that this piece is of (PersonCut.SUITS), "-" for their own clothes.
func worn(slot: StringName) -> String:
	return _worn[PersonCut.SLOTS.find(slot)]


func hold(where: StringName, item: StringName) -> void:
	if where == &"shield":
		off_held = item
	else:
		main_held = item
	person.hold(main_held, off_held)


func set_move(ahead: float, aside := 0.0) -> void:
	person.move(ahead, aside)
	person.guard(stance == &"block")
	person.ride(stance == &"ride")


func play_for(clip: StringName, seconds: float, lands := -1.0) -> void:
	act = clip
	act_for = seconds
	act_lands = lands if lands >= 0.0 else seconds * 0.5
	acts += 1
	person.act(MOVES.get(clip, clip), seconds, lands)


func play(clip: StringName, rate := 1.0) -> void:
	play_for(clip, 1.0 / maxf(rate, 0.05))


func stop() -> void:
	act_for = 0.0
	person.stop()


func flash(seconds := 0.12) -> void:
	person.flash(seconds)


func die(_how := &"stay") -> void:
	person.act(&"dead", 0.0)


func renew() -> void:
	person.stop()


func ready_to_show() -> bool:
	return not person.busy()


## Which of the things on the hotbar hangs on the back: the best other weapon, the first of equals, or else the first tool
## (stowedWeaponId in the browser game's hotbar.ts). `bar`: item ids.
static func on_back(bar: Array, in_hand: String) -> String:
	var tool := ""
	var best := ""
	for id: String in bar:
		var d := GameData.item(id)
		if d.get("slot", "") != "main" or id == in_hand or id == "wpn_fists":
			continue
		if d.family in ["pick", "axe"]:
			if tool == "":
				tool = id
		elif best == "" or d.tier > GameData.item(best).tier:
			best = id
	return best if best != "" else tool
