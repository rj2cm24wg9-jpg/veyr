class_name Realm
extends "realm_village.gd"
## One world, its members and everything the game decides about them: the shipping game's rules (web/server/schema.sql
## and, for single player, web/src/net/solo.ts and beside it), with no nodes and no drawing.
##
##     var realm := Realm.new()
##     var player: String = realm.ask("", "register")["id"]
##     var hero: String = realm.ask(player, "create_character", {"name": "Wren", "look": {}})["id"]
##     realm.ask(player, "create_world", {"name": "The Moor"})
##     realm.ask(hero, "enter")
##     var made := realm.ask(hero, "craft", {"recipe": "recipe_stone_pick", "station": "bench"})
##     if made.has("error"): show(made["error"])

## Whose word a rule takes: ANYONE's, a player's, or a character's.
enum { ANYONE, PLAYER, CHARACTER }

## Every rule, who may ask it, and what answers.
const RULES: Dictionary = {
	"register": [ANYONE, &"_rule_register"], "content": [ANYONE, &"_rule_content"],
	"profile": [PLAYER, &"_rule_profile"], "create_character": [PLAYER, &"_rule_create_character"],
	"import_character": [PLAYER, &"_rule_import_character"], "create_world": [PLAYER, &"_rule_create_world"],
	"leave_world": [PLAYER, &"_rule_leave_world"], "delete_world": [PLAYER, &"_rule_delete_world"], "kick": [PLAYER, &"_rule_kick"],
	"character": [CHARACTER, &"_rule_character"], "delete_character": [CHARACTER, &"_rule_delete_character"],
	"join": [CHARACTER, &"_rule_join"], "enter": [CHARACTER, &"_rule_enter"], "leave": [CHARACTER, &"_rule_leave"],
	"heartbeat": [CHARACTER, &"_rule_heartbeat"], "rest": [CHARACTER, &"_rule_rest"],
	"claim_runner": [CHARACTER, &"_rule_claim_runner"], "peer_sessions": [CHARACTER, &"_rule_peer_sessions"],
	"talent": [CHARACTER, &"_rule_talent"], "mark_note": [CHARACTER, &"_rule_mark_note"],
	"progress_sync": [CHARACTER, &"_rule_progress_sync"], "gather": [CHARACTER, &"_rule_gather"], "mine": [CHARACTER, &"_rule_mine"],
	"hill_ore": [CHARACTER, &"_rule_hill_ore"], "land_ore": [CHARACTER, &"_rule_land_ore"], "land_stone": [CHARACTER, &"_rule_land_stone"], "find": [CHARACTER, &"_rule_find"],
	"craft": [CHARACTER, &"_rule_craft"], "equip": [CHARACTER, &"_rule_equip"], "use": [CHARACTER, &"_rule_use"],
	"trade": [CHARACTER, &"_rule_trade"], "enchant": [CHARACTER, &"_rule_enchant"], "buy": [CHARACTER, &"_rule_buy"],
	"sell": [CHARACTER, &"_rule_sell"], "loot": [CHARACTER, &"_rule_loot"], "mob_engage": [CHARACTER, &"_rule_mob_engage"],
	"mob_killed": [CHARACTER, &"_rule_mob_killed"], "mob_reward": [CHARACTER, &"_rule_mob_reward"],
	"world_flag": [CHARACTER, &"_rule_world_flag"], "char_flag": [CHARACTER, &"_rule_char_flag"],
	"member_flag": [CHARACTER, &"_rule_member_flag"], "boss_hit": [CHARACTER, &"_rule_boss_hit"],
	"boss_reset": [CHARACTER, &"_rule_boss_reset"], "boss_rules": [CHARACTER, &"_rule_boss_rules"],
	"encounter_join": [CHARACTER, &"_rule_encounter_join"], "parry": [CHARACTER, &"_rule_parry"],
	"down": [CHARACTER, &"_rule_down"], "revive_start": [CHARACTER, &"_rule_revive_start"],
	"revive_finish": [CHARACTER, &"_rule_revive_finish"], "revive_cancel": [CHARACTER, &"_rule_revive_cancel"],
	"down_status": [CHARACTER, &"_rule_down_status"], "died": [CHARACTER, &"_rule_died"], "quest": [CHARACTER, &"_rule_quest"],
	"quest_sync": [CHARACTER, &"_rule_quest_sync"], "travel": [CHARACTER, &"_rule_travel"],
	"shrine_rest": [CHARACTER, &"_rule_shrine_rest"], "xchg_open": [CHARACTER, &"_rule_xchg_open"],
	"xchg_offer": [CHARACTER, &"_rule_xchg_offer"], "xchg_accept": [CHARACTER, &"_rule_xchg_accept"],
	"xchg_cancel": [CHARACTER, &"_rule_xchg_cancel"], "xchg_status": [CHARACTER, &"_rule_xchg_status"],
	"drop": [CHARACTER, &"_rule_drop"], "pickup": [CHARACTER, &"_rule_pickup"], "ground_near": [CHARACTER, &"_rule_ground_near"],
	# single player's own, in realm_home.gd
	"homestead": [CHARACTER, &"_rule_homestead"], "homestead_change": [CHARACTER, &"_rule_homestead_change"],
	"homestead_craft": [CHARACTER, &"_rule_homestead_craft"], "homestead_wake": [CHARACTER, &"_rule_homestead_wake"],
	"waystone": [CHARACTER, &"_rule_waystone"], "eat_raw": [CHARACTER, &"_rule_eat_raw"], "earth": [CHARACTER, &"_rule_earth"],
	"earth_change": [CHARACTER, &"_rule_earth_change"], "codex": [CHARACTER, &"_rule_codex"],
	"codex_save": [CHARACTER, &"_rule_codex_save"],
	# the running village's own, in realm_village.gd
	"felled": [CHARACTER, &"_rule_felled"], "set_down": [CHARACTER, &"_rule_set_down"], "pulled_up": [CHARACTER, &"_rule_pulled_up"],
}


## A realm from saved data, whatever state it is in: see `load_notes` for what was wrong with it.
## `over` stands in for the shared tables (see Content.laid_over).
static func from_data(data: Variant, over: Content = null) -> Realm:
	var realm := Realm.new()
	if over:
		realm.content = over
	realm._read(data)
	return realm


## The same from a file's text. Text that is no JSON at all is kept whole in the realm, and so in its next save.
static func from_text(text: String, over: Content = null) -> Realm:
	var json := JSON.new()
	return from_data(json.data if json.parse(text) == OK else text, over)


## Asks the realm for something. `member` says who asks: a character's id, or a player's id with the character (if the
## rule needs one) as `char` in the arguments. The answer is the rule's, or {"error": text} in the words the player
## reads, and then nothing has changed. What an answer holds is the caller's to read, not to change.
func ask(member: String, rule: String, args: Dictionary = {}) -> Dictionary:
	if not RULES.has(rule):
		return {"error": "Unknown rule " + rule}
	var entry: Array = RULES[rule]
	_begin()
	_me = characters.get(member, {})
	_player = _me["player"] if not _me.is_empty() else member
	if entry[0] != ANYONE:
		if not players.has(_player):
			return {"error": "Not signed in on this device"}
		if entry[0] == CHARACTER:
			if args.get("char") != null:
				_me = characters.get(str(args["char"]), {})
			if _me.is_empty() or _me["deleted"] or _me["player"] != _player:
				return {"error": "That character is not yours"}
	var out: Dictionary = call(entry[1], args)
	# whatever a member did may have made room for what waits for them
	if _refusal == "" and _me.get("owed") and _hand_owed(_me["id"]):
		out = _with_bag(out, _me["id"])
	return out if _settle() else {"error": _refusal}
