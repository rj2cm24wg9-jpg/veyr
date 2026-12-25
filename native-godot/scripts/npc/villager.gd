class_name Villager
extends Node3D
## One person: walks their day (their rounds, supper at the long table, home at night), turns to the hero, calls out as
## they pass. Thinks through Tick, a few times a second near the hero and once a second far off.

const NEAR := 45.0
const NAMED := 8.0
const HAIL := 5.5
const HAIL_REST := 45.0

var def: Dictionary
var paths: NpcPaths
## where supper is taken, or INF for those who do not go
var seat := Vector3.INF
var talking := false
var indoors := false
## "work", "supper" or "home"
var doing := "work"

var _body: Node3D
var _leg_l: Node3D
var _leg_r: Node3D
var _tag: Label3D
var _way := PackedVector2Array()
var _leg := 0
var _goal := Vector3.INF
var _stop := 0
var _wait := 0.0
var _yaw := 0.0
var _stride := 0.0
var _hail_left := 0.0
var _hail_rest := 0.0
var _hails := 0
var _near := true


func setup(p_def: Dictionary, p_paths: NpcPaths) -> void:
	def = p_def
	paths = p_paths
	name = str(def.id).to_pascal_case()
	_body = NpcBody.make(def.look, def.hold)
	add_child(_body)
	_leg_l = _body.get_node("LegL")
	_leg_r = _body.get_node("LegR")
	_tag = Label3D.new()
	_tag.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_tag.pixel_size = 0.0052
	_tag.font_size = 46
	_tag.outline_size = 14
	_tag.modulate = Color("f0e6d0")
	_tag.outline_modulate = Color("1c1720")
	_tag.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	_tag.position.y = float(def.look.get("height", 1.75)) + 0.28
	_tag.visible = false
	add_child(_tag)
	_retag("")
	_wait = randf() * float(def.stops[0].wait)


func _ready() -> void:
	_settle()
	Tick.add(self, 8.0)


## Puts them where the hour says, without walking there: on arriving in a zone and after loading.
func _settle() -> void:
	doing = _hour_says()
	_goal = _target()
	_place(_goal)
	_way = PackedVector2Array()
	_leg = 0
	_show(doing != "home")
	_yaw = _resting_yaw()
	rotation.y = _yaw


func _hour_says() -> String:
	if def.night == null:
		return "work"
	if Play.hour >= 20.5 or Play.hour < 5.5:
		return "home"
	return "supper" if seat.is_finite() and Play.hour >= float(GameData.table("people").dusk) else "work"


func _target() -> Vector3:
	match doing:
		"home": return Vector3(def.night.x, 0, def.night.z)
		"supper": return seat
		_:
			var s: Dictionary = def.stops[_stop]
			return Vector3(s.x, 0, s.z)


func _resting_yaw() -> float:
	if doing == "supper":
		var to: Dictionary = GameData.table("people").supper
		return atan2(float(to.x) - position.x, float(to.z) - position.z)
	return float(def.stops[_stop].get("face", _yaw)) if doing == "work" else _yaw


func think(dt: float) -> void:
	var hero := Play.hero
	if hero == null:
		return
	var to := hero.global_position - global_position
	var far := Vector2(to.x, to.z).length()
	var near := far < NEAR
	if near != _near:
		_near = near
		Tick.rate(self, 8.0 if near else 1.0)
	var now := _hour_says()
	if now != doing:
		doing = now
		_show(true)
		_walk_to(_target())
	var walking := _leg < _way.size()
	_hail_rest -= dt
	if _hail_left > 0.0:
		_hail_left -= dt
		if _hail_left <= 0.0:
			_retag("")
	_tag.visible = not indoors and far < NAMED and not talking
	if indoors:
		return
	if talking:
		_yaw = atan2(to.x, to.z)
		return
	if far < HAIL and _hail_rest <= 0.0:
		_hail()
	if walking:
		return
	if doing == "home":
		_show(false)
		return
	if doing == "work":
		_wait -= dt
		if _wait <= 0.0 and def.stops.size() > 1:
			_stop = (_stop + 1) % def.stops.size()
			_wait = float(def.stops[_stop].wait) * randf_range(0.7, 1.3)
			_walk_to(_target())
			return
	# whoever stands idle looks round at you; whoever works downs tools when you come right up
	_yaw = atan2(to.x, to.z) if far < 3.0 else _resting_yaw()


func _walk_to(where: Vector3) -> void:
	_goal = where
	if not _near:
		_place(where)
		_leg = _way.size()
		return
	_way = paths.way(position, where)
	_leg = 0


func _process(dt: float) -> void:
	if indoors:
		return
	var moved := false
	if _leg < _way.size() and not talking:
		var at := Vector2(position.x, position.z)
		var to := _way[_leg] - at
		# nobody walks into the hero's back
		var h := Play.hero
		var blocked := h != null and Vector2(h.global_position.x - at.x, h.global_position.z - at.y).length() < 1.1
		var speed: float = float(def.speed) if float(def.speed) > 0.0 else 1.4
		var step := speed * dt
		if not blocked:
			if to.length() <= step:
				_leg += 1
				at += to
			else:
				at += to.normalized() * step
			_yaw = atan2(to.x, to.y)
			_place(Vector3(at.x, 0, at.y))
			_stride += step * 4.2
			moved = true
	# on the bench at supper, thighs forward
	var sitting := not moved and not talking and doing == "supper" and _leg >= _way.size()
	_body.position.y = -0.22 if sitting else 0.0
	var swing := sin(_stride) * 0.55 if moved else 0.0
	_leg_l.rotation.x = -1.4 if sitting else swing
	_leg_r.rotation.x = -1.4 if sitting else -swing
	rotation.y = rotate_toward(rotation.y, _yaw, dt * 5.0)


func _place(at: Vector3) -> void:
	position = Vector3(at.x, Play.world.height_at(at.x, at.z), at.z)


func _show(on: bool) -> void:
	indoors = not on
	visible = on
	set_process(on)


func _hail() -> void:
	_hail_rest = HAIL_REST
	var table: Dictionary = GameData.table("people").hails
	var when := "evening" if Play.hour >= 18.2 or Play.hour < 4.0 else ("morning" if Play.hour < 9.0 else ("noon" if Play.hour >= 11.0 and Play.hour < 14.0 else "day"))
	var lines: Array = table[when].get(def.id, [])
	if lines.is_empty():
		return
	_hail_left = 3.6
	_retag(str(lines[_hails % lines.size()]))
	_hails += 1


func _retag(hail: String) -> void:
	var text := "%s\n%s" % [def.name, def.role]
	_tag.text = text if hail == "" else "\"%s\"\n%s" % [hail, text]
