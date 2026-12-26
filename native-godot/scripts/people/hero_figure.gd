class_name HeroFigure
extends Figure
## One of the five people (Person) behind the calls every body of the game has, for our own hero and for a friend's.

## the moves a hero's rules know by other names
const MOVES: Dictionary[StringName, StringName] = {&"guard_break": &"hurt", &"charge": &"heavy"}

var person := Person.new()

var _worn: PackedStringArray = ["-", "-", "-", "-", "-"]
var _main := ""
var _off := ""


## `look`: who they are and what was chosen for them, as it is kept with the journey.
func _init(look := {}) -> void:
	add_child(person)
	be(look)


func be(look: Dictionary) -> void:
	person.be(PersonLook.of(look), PersonLook.choice(look))


func wear(slot: StringName, what: StringName) -> void:
	var i := PersonCut.SLOTS.find(slot)
	if i < 0:
		return
	_worn[i] = PersonCut.letter_of(what)
	person.wear("".join(_worn))


## All of it at once, from whatever gives an item by its slot: `dress(bag.equipped)`.
func dress(worn: Callable) -> void:
	var code := PersonCut.code_of(worn)
	for i: int in _worn.size():
		_worn[i] = code[i]
	person.wear(code)
	_main = str(worn.call("main").get("id", ""))
	_off = str(worn.call("off").get("id", ""))
	person.hold(_main, _off)


func hold(where: StringName, item: StringName) -> void:
	if where == &"shield":
		_off = item
	else:
		_main = item
	person.hold(_main, _off)


func set_move(ahead: float, aside := 0.0) -> void:
	person.move(ahead, aside)
	person.guard(stance == &"block")
	person.ride(stance == &"ride")


func play_for(clip: StringName, seconds: float, lands := -1.0) -> void:
	person.act(MOVES.get(clip, clip), seconds, lands)


func play(clip: StringName, rate := 1.0) -> void:
	play_for(clip, 1.0 / maxf(rate, 0.05))


func stop() -> void:
	person.stop()


func flash(seconds := 0.12) -> void:
	person.flash(seconds)


func die(_how := &"stay") -> void:
	person.act(&"dead", 0.0)


func renew() -> void:
	person.stop()


func ready_to_show() -> bool:
	return not person.busy()
