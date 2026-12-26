class_name OreSeam
extends StaticBody3D
## A rock of ore standing in the open land (web data/mining.ts SEAMS, world/seam-rock.ts, vm_mine). A pick good enough takes
## one or two hits off it a blow; nothing is paid until the last, and then the rubble grows back over two and a half
## minutes. The rock is the web game's own model: eight lumps that come off as it is worked.

const REACH := 3.0 ## SEAM_REACH
const RESPAWN := 150.0 ## SEAM_RESPAWN_SECONDS
const LUMPS := 8 ## seam-state.ts, with the three below
const PLAYED := 3.0
const HEAP_LOW := 0.42
const HEAP_GROWN := 0.95
const SEEN := 110.0

static var _shapes: Dictionary[String, Mesh] = {}
static var _places: Array[Vector3] = []

var id := ""
var ore := ""
var tier := 0
var most := 0
var left := 0
var _blows := 0
var _item := ""
var _wide := 1.0
var _spent := 0.0 ## seconds since it broke
var _rock := MeshInstance3D.new()
var _paint := ShaderMaterial.new()
var _shape := CollisionShape3D.new()
var _top := 1.6


static func rows() -> Array:
	return GameData.rows("seams").filter(func(r: Dictionary) -> bool: return r.zone == "over")


static func places() -> Array[Vector3]:
	var out: Array[Vector3] = []
	for r: Dictionary in rows():
		out.append(GameData.from_web(r.x, r.z))
	return out


## Read once, before the land's threads begin to ask (CaveLand): they may only look.
static func know() -> void:
	if _places.is_empty():
		_places = places()


static func near(at: Vector3, far: float) -> bool:
	for p in _places:
		if Vector2(p.x - at.x, p.z - at.z).length_squared() < far * far:
			return true
	return false


static func make(r: Dictionary) -> OreSeam:
	var s := OreSeam.new()
	var o: Dictionary = GameData.ores[r.ore]
	s.id = r.id
	s.name = r.id
	s.ore = r.ore
	s.tier = int(o.tier)
	s.most = int(o.hits)
	s.left = s.most
	s._item = o.item
	s.position = GameData.from_web(r.x, r.z)
	var i := int(str(r.id).get_slice("_", 3))
	s.rotation.y = i * 2.399
	s._build("pillar" if r.face else "boulder", 1.35 if r.face else 1.0, 1.0 + (i % 5) * 0.035, Color.hex((int(o.color) << 8) | 0xff))
	return s


func _build(shape: String, wide: float, size: float, paint: Color) -> void:
	collision_layer = 2 # a pick takes it for rock
	collision_mask = 0
	_wide = wide
	if _shapes.is_empty():
		var kit := Models.open("res://art/places/ore_seam.glb")
		for n in Models.meshes(kit):
			_shapes[n.name] = n.mesh
		kit.free()
	_rock.mesh = _shapes[shape]
	_top = _rock.mesh.get_aabb().end.y
	_paint.shader = load("res://shaders/ore_seam.gdshader")
	_paint.set_shader_parameter("ore", paint)
	_paint.set_shader_parameter("stone", load("res://art/places/stone_coat.webp"))
	_rock.material_override = _paint
	_rock.scale = Vector3.ONE * size
	_rock.lod_bias = 128.0 # the distance meshes made on import would drop lumps
	_rock.visibility_range_end = SEEN
	add_child(_rock)
	var c := CylinderShape3D.new()
	c.radius = wide
	c.height = _top
	_shape.shape = c
	_shape.position.y = _top / 2.0
	add_child(_shape)
	set_process(false)
	_look()


func holds(where: Vector3) -> bool:
	var p := where - global_position
	return left > 0 and Vector2(p.x, p.z).length() <= _wide + 0.1 and p.y > -0.1 and p.y < _top + 0.1


## One blow (vm_mine): what DigSite.dig_at gives back, with the ore in `drops` when the seam breaks.
func strike(where: Vector3, with_tier: int) -> Dictionary:
	var r := {"changed": false, "removed": 0, "drops": {}, "broke": [], "cells": {}, "why": "", "struck": DeepRock.STONE}
	if with_tier < tier:
		r.why = refusal()
		return r
	Game.beat()
	_blows += 1
	var answer := Game.at_once("mine", {"node": id, "strike": "%s-%d-%d" % [id, Time.get_ticks_usec(), _blows]})
	if answer.has("error"):
		r.why = str(answer.error)
		return r
	_take_in(answer.node, answer.now)
	var tint: Color = _paint.get_shader_parameter("ore")
	Fx.burst(16 if left else 26, where, 4.0 if left else 5.0, tint, 0.65, 0.16, 2.8, 10.0)
	Fx.burst(9, where, 4.0, Color("ffe0b0"), 0.28, 0.11, 2.0)
	if left == 0:
		r.broke = [DigField.COPPER] # rock gave way: what is under the hill answers the first time, whatever the ore
		var said: Array[String] = []
		for one: Array in answer.drops: # the realm has put them in the bag
			said.append("+%d %s" % [one[1], GameData.item(one[0]).name])
		Fx.number(" · ".join(said), global_position + Vector3(0, 1.65, 0), "xp")
	return r


## As the realm has it.
func _take_in(d: Dictionary, now: String) -> void:
	left = int(d.left)
	if left == 0:
		_spent = RESPAWN - (_seconds(d.regrow_at) - _seconds(now))
	set_process(left == 0)
	_look()


## How this journey left them.
static func recall(all: Array[OreSeam]) -> void:
	var known: Dictionary = {}
	var answer := Game.at_once("mine")
	for d: Dictionary in answer.get("nodes", []):
		known[d.id] = d
	for s in all:
		if known.has(s.id):
			s._take_in(known[s.id], answer.now)
		else:
			s.renew()


static func _seconds(text: String) -> int:
	return Time.get_unix_time_from_datetime_string(text.left(19))


## A new journey finds it whole.
func renew() -> void:
	left = most
	set_process(false)
	_look()


func _process(dt: float) -> void:
	_spent += dt
	if _spent >= RESPAWN:
		renew()
	else:
		_look()


func _look() -> void:
	_shape.set_deferred(&"disabled", left == 0) # nobody is stopped by rubble
	var lumps := LUMPS if left >= most else maxi(1, LUMPS * left / most)
	var high := 1.0
	if left == 0:
		var grown := clampf((_spent - PLAYED) / (RESPAWN - PLAYED), 0.0, 1.0)
		lumps = 0 if _spent < PLAYED else mini(LUMPS, int(grown * LUMPS) + 1)
		high = lerpf(HEAP_LOW, HEAP_GROWN, floorf(grown * LUMPS) / LUMPS) / _top
	_paint.set_shader_parameter("lumps", lumps)
	_paint.set_shader_parameter("high", high)
	_paint.set_shader_parameter("worn", 1.0 - float(left) / most if left else 0.0)


# ------------------------------------------------------------------ words

static func pick_tier(hero: VillageHero) -> int:
	return int(hero.bag.equipped("main").tier) if hero.holding_pick() else 0


## The lowest pick that can break it, one that can be made or bought before a reward (pickFor).
func pick_for() -> String:
	var best := {}
	for it: Dictionary in GameData.items.values():
		if it.get("family", "") != "pick" or int(it.tier) < tier:
			continue
		if best.is_empty() or [int(bool(it.get("soulbound", false))), int(it.tier), it.name] < [int(bool(best.get("soulbound", false))), int(best.tier), best.name]:
			best = it
	return best.get("name", "a tier %d pick" % tier)


func words(hero: VillageHero) -> String:
	var what: String = GameData.item(_item).name
	return "%s · Equip %s" % [what, pick_for()] if pick_tier(hero) < tier else "Mine %s · %d/%d" % [what, most - left, most]


func refusal() -> String:
	return "Equip %s or better to split %s." % [pick_for(), str(GameData.item(_item).name).to_lower()]
