extends RefCounted
## What a Realm holds, and the few things every rule needs: the clock, the dice, distances, refusals that undo
## themselves, and marks on what changed. The rules are in the files that extend this one, subject by subject, ending
## in realm.gd. (One chain rather than parts that point back at each other: a RefCounted ring would never be freed.)
##
## Rows are plain dictionaries with the server's own column names (web/server/schema.sql), so the two can be read side
## by side. Positions are the server's too: world coordinates, the zone's origin plus the place in the zone.

const Content := preload("realm_content.gd")

const SECOND := 1000000
## A member not heard from for this long is away.
const AWAY := 40 * SECOND
## The most a character carries of everything that heals, together.
const HEAL_CAP := 4
## The most of raw materials a single player bag takes from the ground.
const LOAD_CAP := 40
const NO_LIMIT := 1000000

## The world's part a column belongs to, for the changes co-op sends. A column not named here is nobody's business.
const WORLD_PART: Dictionary = {
	"name": &"world", "flags": &"world", "boss_elig": &"world", "deleted": &"world", "hour": &"clock", "day": &"clock",
}

var content: Content = Content.shared()

## Single player's rules (web/src/net/solo.ts): a load limit on what is dug and gathered, homesteads, earthworks, and
## Burger Land's door in Harrenvale. A shared realm of the web game runs without them. It belongs to the world: friends
## who join a single player world play by its rules.
var solo := true
## How many stacks a bag holds, crowns aside. 0 is no limit, as in the web game. With one, pay that finds no place waits
## with the character (`owed`) until there is one.
var bag_slots := 0
## The member whose machine runs this realm. Set, it runs every zone's foes. Empty, zones are leased member by member
## as the web game's server does.
var host := ""

var world: Dictionary = {}
var players: Dictionary = {}
var characters: Dictionary = {}
## What each character carries: character id -> {uid: {uid, def, count, equipped, mod}}, oldest uid first.
var bags: Dictionary = {}
## Members by character id, in the order they joined.
var members: Dictionary = {}

var boss_hits: Dictionary = {}
var presence: Dictionary = {}
var encounters: Dictionary = {}
var revive_use: Dictionary = {}
var grants: Dictionary = {}
var engagements: Dictionary = {}
var kills: Dictionary = {}
var rewards: Dictionary = {}
## One list of attempts to pull somebody up, under "list", so a refusal can put the old one back.
var rescues: Dictionary = {"list": []}
var exchanges: Dictionary = {}
var ground: Dictionary = {}
var seams: Dictionary = {}
var strikes: Dictionary = {}
var homesteads: Dictionary = {}
var earth: Dictionary = {}
var soil: Dictionary = {}
var codexes: Dictionary = {}

## What a newer version of the game saved that this one does not know: kept, and written back.
var _unknown: Dictionary = {}

## Counts every accepted change. Each part remembers the count it last changed at.
var revision := 0
var _changed_at: Dictionary = {}

var _now := 0
var _now_text := ""
var _refusal := ""
var _me: Dictionary = {}
var _player := ""
var _undo: Array = []
var _touched: Array = []
## How much of the caller's pay had to wait in this call.
var _waits := 0

var _set_time := -1
var _time_base := 0
var _dice := 0
var _ids := 0
var _dealt := PackedFloat64Array()
var _dealt_at := 0
var _iso_second := -1
var _iso_text := ""


func _init() -> void:
	_time_base = int(Time.get_unix_time_from_system() * SECOND) - Time.get_ticks_usec()
	var seeds := Crypto.new().generate_random_bytes(16)
	_dice = seeds.decode_s64(0)
	_ids = seeds.decode_s64(8)


# ------------------------------------------------------------------ time

## The realm's time now, in microseconds since 1970. It never runs backwards, whatever the machine's clock does.
func now() -> int:
	return _set_time if _set_time >= 0 else _time_base + Time.get_ticks_usec()


## Stops the clock at a time (microseconds since 1970); -1 lets it run again. For tests.
func set_now(us: int) -> void:
	_set_time = us


## A time as the server writes it in its JSON. Two of these compare as text in the order of the times they name.
func _iso(us: int) -> String:
	@warning_ignore("integer_division")
	var s := us / SECOND
	if s != _iso_second:
		_iso_second = s
		_iso_text = Time.get_datetime_string_from_unix_time(s)
	var part := us % SECOND
	if part == 0:
		return _iso_text + "+00:00"
	return _iso_text + "." + str(part).lpad(6, "0").rstrip("0") + "+00:00"


## The time a text names, in microseconds; 0 if it names none.
static func _us(text: String) -> int:
	if text.length() < 19:
		return 0
	var us := int(Time.get_unix_time_from_datetime_string(text.left(19))) * SECOND
	if text.length() > 20 and text[19] == ".":
		var digits := text.substr(20, 6).get_slice("+", 0).get_slice("Z", 0)
		us += int(digits.rpad(6, "0"))
	return us


# ------------------------------------------------------------------ chance

## Seeds the dice, so the same calls bring the same luck.
func seed_dice(value: int) -> void:
	_dice = value


## Deals these rolls before any of the realm's own. For tests.
func deal(rolls: PackedFloat64Array) -> void:
	_dealt = rolls
	_dealt_at = 0


## The next roll, 0 up to (not including) 1. (SplitMix64: one 64-bit number of state, which a save can hold.)
func _random() -> float:
	if _dealt_at < _dealt.size():
		_dealt_at += 1
		return _dealt[_dealt_at - 1]
	_dice += -7046029254386353131
	return float((_mix(_dice) >> 11) & 0x1fffffffffffff) / 9007199254740992.0


static func _mix(z: int) -> int:
	z = (z ^ ((z >> 30) & 0x3ffffffff)) * -4658895280553007687
	z = (z ^ ((z >> 27) & 0x1fffffffff)) * -7723592293110705685
	return z ^ ((z >> 31) & 0x1ffffffff)


## A new id, in the form the web game's ids have.
func _new_id() -> String:
	_ids += -7046029254386353131
	var a := _mix(_ids)
	_ids += -7046029254386353131
	var b := _mix(_ids)
	return "%08x-%04x-4%03x-%04x-%012x" % [(a >> 32) & 0xffffffff, (a >> 16) & 0xffff, a & 0xfff, 0x8000 | ((b >> 48) & 0x3fff), b & 0xffffffffffff]


# ------------------------------------------------------------------ numbers

static func _f4(v: float) -> float:
	return Content.f4(v)


static func _dist(x1: float, z1: float, x2: float, z2: float) -> float:
	return sqrt((x1 - x2) * (x1 - x2) + (z1 - z2) * (z1 - z2))


## Rounds halves to even, as the server rounds a `double precision`.
static func _rint(v: float) -> int:
	var f := floorf(v)
	var d := v - f
	if d > 0.5 or (d == 0.5 and int(f) % 2 != 0):
		f += 1.0
	return int(f)


## Rounds halves away from zero after 15 digits, as the server rounds a `numeric`. For numbers from 0 up.
static func _round_up(v: float) -> int:
	return int(floorf(v + 0.5 + 1e-9))


static func _tenths(v: float) -> float:
	return _round_up(v * 10.0) / 10.0 if v >= 0.0 else -_round_up(-v * 10.0) / 10.0


## Whole milliseconds or seconds covering a stretch of time, rounded up.
@warning_ignore_start("integer_division")
static func _ceil_div(v: int, by: int) -> int:
	return -(-v / by) if v <= 0 else (v + by - 1) / by


static func _floor_div(v: int, by: int) -> int:
	return v / by if v >= 0 else -((-v + by - 1) / by)
@warning_ignore_restore("integer_division")


func level_of(xp: int) -> int:
	return maxi(1, content.level_xp.bsearch(xp, false))


# ------------------------------------------------------------------ reading what a caller sent

static func _text(args: Dictionary, key: String) -> String:
	var v: Variant = args.get(key)
	return "" if v == null else str(v)


static func _whole(args: Dictionary, key: String, otherwise: int) -> int:
	var v: Variant = args.get(key)
	if v is int or (v is float and is_finite(v)):
		return int(v)
	return int(v) if v is String and (v as String).is_valid_int() else otherwise


## A coordinate as the server's `real` holds it, or NAN when none was sent.
static func _place(args: Dictionary, key: String) -> float:
	var v: Variant = args.get(key)
	return Content.f4(float(v)) if v is float or v is int else NAN


static func _yes(from: Dictionary, key: String) -> bool:
	var v: Variant = from.get(key)
	return v is bool and v


# ------------------------------------------------------------------ changing things

## The rule says no, in the words the player reads. Whatever the call had changed is put back.
func _refuse(text: String) -> Dictionary:
	_refusal = text
	return {}


## Every change goes through here, so a refusal can take it back.
func _put(row: Dictionary, key: Variant, value: Variant) -> void:
	_undo.push_back(row)
	_undo.push_back(key)
	_undo.push_back(row.has(key))
	_undo.push_back(row.get(key))
	row[key] = value


func _cut(row: Dictionary, key: Variant) -> void:
	if row.has(key):
		_undo.push_back(row)
		_undo.push_back(key)
		_undo.push_back(true)
		_undo.push_back(row[key])
		row.erase(key)


## The same for a list: a longer or shorter copy takes the old one's place.
func _swap(row: Dictionary, key: Variant, list: Array) -> void:
	_put(row, key, list)


func _roll_back() -> void:
	var i := _undo.size() - 4
	while i >= 0:
		var row: Dictionary = _undo[i]
		if _undo[i + 2]:
			row[_undo[i + 1]] = _undo[i + 3]
		else:
			row.erase(_undo[i + 1])
		i -= 4


## Notes that a part changed: `id` is whose, or which.
func _touch(part: StringName, id: String = "") -> void:
	_touched.push_back(part)
	_touched.push_back(id)


func _begin() -> void:
	_now = now()
	_now_text = ""
	_refusal = ""
	_undo.clear()
	_touched.clear()
	_waits = 0


## Ends a call: keeps what it changed, or puts everything back if it was refused.
func _settle() -> bool:
	if _refusal != "":
		_roll_back()
		_undo.clear()
		return false
	_undo.clear()
	if not _touched.is_empty():
		revision += 1
		for i in range(0, _touched.size(), 2):
			var part: StringName = _touched[i]
			if not _changed_at.has(part):
				_changed_at[part] = {}
			_changed_at[part][_touched[i + 1]] = revision
	return true


func _put_world(key: String, value: Variant) -> void:
	_put(world, key, value)
	if WORLD_PART.has(key):
		_touch(WORLD_PART[key])


func _set_flag(flag: String) -> void:
	_put_world("flags", _with(world["flags"], flag, true))


func _put_boss(id: String, fight: Dictionary) -> void:
	_put(world["boss"], id, fight)
	_touch(&"boss", id)


func _put_char(c: Dictionary, key: String, value: Variant) -> void:
	_put(c, key, value)
	_touch(&"character", c["id"])


func _put_member(m: Dictionary, key: String, value: Variant) -> void:
	_put(m, key, value)
	_touch(&"member", m["character_id"])


## A copy with one key set. Small JSON values (flags, marks) are never changed in place, so what was handed out stays.
static func _with(d: Dictionary, key: String, value: Variant) -> Dictionary:
	var out := d.duplicate()
	out[key] = value
	return out


# ------------------------------------------------------------------ who and where

func _seen_since(m: Dictionary, us: int) -> bool:
	return m["last_seen"] > _now - us


func _is_here(m: Dictionary) -> bool:
	return m["left_at"] == null


## The caller's member row, or none and a refusal.
func _my_member() -> Dictionary:
	var m: Dictionary = members.get(_me["id"], {})
	if m.is_empty() or not _is_here(m) or world.is_empty():
		_refuse("Not in this world")
		return {}
	return m


## Another character's member row, if they are in the world.
func _member_of(id: String) -> Dictionary:
	var m: Dictionary = members.get(id, {})
	return m if not m.is_empty() and _is_here(m) else {}


## Seconds since the member's place was last saved.
func _age(m: Dictionary) -> float:
	return (_now - int(m["pos_at"])) / 1e6


## Whether the member stands within `reach` of a place, by their last saved position.
func _near(m: Dictionary, zone: String, x: float, z: float, reach: float) -> bool:
	return m["zone"] == zone and m["x"] != null and _dist(m["x"], m["z"], x, z) <= reach


func _online(m: Dictionary) -> bool:
	return _is_here(m) and _seen_since(m, AWAY)


func _text_now() -> String:
	if _now_text == "":
		_now_text = _iso(_now)
	return _now_text


## Moves a member. Every saved place goes through here: time spent in a boss's arena is counted from it.
func _stand(m: Dictionary, zone: String, x: float, z: float, at: int) -> void:
	_put_member(m, "zone", zone)
	_put(m, "x", _f4(x))
	_put(m, "z", _f4(z))
	_put(m, "dungeon", zone == "castle")
	var moved: bool = m["pos_at"] != at
	_put(m, "pos_at", at)
	if moved:
		_count_presence(m)


## Every saved place inside a boss's reach, while that boss's fight is on, adds the time since the one before it, if
## that was within 10 seconds.
func _count_presence(m: Dictionary) -> void:
	if m["x"] == null or not _is_here(m) or world.is_empty():
		return
	for def: Dictionary in content.bosses_by_zone.get(m["zone"], []):
		if _dist(m["x"], m["z"], def["x"], def["z"]) > def["reach"]:
			continue
		var fight := _live_fight(def["id"])
		if fight < 0:
			continue
		var seen: Dictionary = _of_fight(presence, def["id"], fight)
		var had: Dictionary = seen.get(m["character_id"], {})
		if had.is_empty():
			_put(seen, m["character_id"], {"secs": 0.0, "last_at": m["pos_at"]})
			continue
		var gap: int = int(m["pos_at"]) - int(had["last_at"])
		_put(seen, m["character_id"], {
			"secs": had["secs"] + (gap / 1e6 if gap > 0 and gap <= 10 * SECOND else 0.0),
			"last_at": maxi(had["last_at"], m["pos_at"]),
		})


## The number of a boss's fight if it is on (somebody has landed a blow and it is not dead), else -1.
func _live_fight(boss: String) -> int:
	var b: Dictionary = world["boss"].get(boss, {})
	if b.is_empty() or _yes(b, "dead"):
		return -1
	var fight: int = b.get("fight", 1)
	return fight if not _fight_page(boss_hits, boss, fight).is_empty() else -1


## A table's records of one boss's fight, by character, to read: none if its last page is of another fight.
static func _fight_page(table: Dictionary, boss: String, fight: int) -> Dictionary:
	var page: Dictionary = table.get(boss, {})
	return page["by"] if page.get("fight", -1) == fight else {}


## The records a table keeps of one boss's fight, by character. A new fight starts a new page, and nothing reads
## the old one. To write in.
func _of_fight(table: Dictionary, boss: String, fight: int) -> Dictionary:
	var page: Dictionary = table.get(boss, {})
	if page.get("fight", -1) != fight:
		page = {"fight": fight, "by": {}}
		_put(table, boss, page)
	return page["by"]


## Whether the member lies downed: not yet pulled up, not bled out, and not walked away from it.
func _is_downed(m: Dictionary) -> bool:
	if m["downed_at"] == null or not _is_here(m) or m["x"] == null:
		return false
	var at: int = m["downed_at"]
	if m["down_revived_at"] != null and m["down_revived_at"] >= at:
		return false
	if (_now - at) / 1e6 >= m["down_bleed"]:
		return false
	return not (m["pos_at"] > at + 2 * SECOND and _dist(m["x"], m["z"], m["down_x"], m["down_z"]) > 4)


# ------------------------------------------------------------------ the world's clock

## Moves the world's clock on. A second is the least it moves by, and half a minute the most a silence counts for.
func _tick() -> void:
	if world.is_empty():
		return
	var dt := minf((_now - int(world["clock_at"])) / 1e6, 30.0)
	if dt < 1.0:
		return
	var h: float = world["hour"] + dt / 90.0
	var days := floorf(h / 24.0)
	_put_world("hour", _f4(h - 24.0 * days))
	if days > 0.0:
		_put_world("day", world["day"] + int(days))
	_put(world, "clock_at", _now)
