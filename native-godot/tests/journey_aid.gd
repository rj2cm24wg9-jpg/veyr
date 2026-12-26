class_name JourneyAid
## For tests that begin in the middle: changes the journey being played as no rule would. The realm's own rules are not
## loosened for it, and nothing in the game uses it.


static func give(def: String, n := 1) -> void:
	_reach(func(r: Realm) -> void: r._put_item(Game.hero, def, n))


## False if there are not so many.
static func take(def: String, n := 1) -> bool:
	var had := Game.count(def)
	_reach(func(r: Realm) -> void: r._take_item(Game.hero, def, n))
	return Game.count(def) == had - n


## In hand or on the body, by the rule that does it in play.
static func wear(def: String) -> bool:
	for i: Dictionary in Game.bag:
		if i.def == def and (i.equipped or not Game.at_once("equip", {"uid": i.uid}).has("error")):
			return true
	return false


static func learn(xp: int) -> void:
	_reach(func(r: Realm) -> void: r._add_xp(r.characters[Game.hero], xp))


## Writes a field of the character as a save from elsewhere might hold it.
static func remember(field: String, what: Variant) -> void:
	_reach(func(r: Realm) -> void: r._put_char(r.characters[Game.hero], field, what))


## Things until no place is left in the bag.
static func fill(def := "wpn_iron_mace") -> void:
	while Game.bag.filter(func(i: Dictionary) -> bool: return i.def != "coin_crown").size() < Game.bag_slots:
		give(def)


## Nothing is carried and nothing worn.
static func empty() -> void:
	_reach(func(r: Realm) -> void:
		for i: Dictionary in Game.bag.duplicate():
			r._drop_stack(Game.hero, i.uid))


## Tanic has been met, has seen the knife and has paid for it: 80 XP, 10 crowns and the ember.
static func past_tanic() -> bool:
	if Game.count("wpn_stone_knife") == 0:
		give("wpn_stone_knife")
	return not (Game.at_once("char_flag", {"flag": "talked"}).has("error") or Game.at_once("char_flag", {"flag": "ember"}).has("error"))


## A homestead as a save might hold it, or none.
static func home(plot: Variant) -> void:
	_reach(func(r: Realm) -> void:
		r._put(r.homesteads, Game.hero, r.read_plot(plot))
		r._touch(&"homestead", Game.hero))


## Seconds go by for the realm and for nobody else.
static func later(seconds: float) -> void:
	Game.realm.set_now(Game.realm.now() + int(seconds * 1e6))


## The world's clock shows this hour, and goes on from there.
static func at_hour(hour: float) -> void:
	_reach(func(r: Realm) -> void:
		r._put(r.world, "hour", hour)
		r._put(r.world, "clock_at", r._now))
	Game.hour = hour # which the next heartbeat would show


static func _reach(what: Callable) -> void:
	var r := Game.realm
	r._begin()
	what.call(r)
	if not r._settle():
		push_error("the realm took it back")
	Game.sync()
