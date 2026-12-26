class_name Builder
extends Node
## Build mode, and what the hero's own pieces and the village's benches offer. What may be built, for how much and what is
## said about it are the web game's (Game.ts updateBuild and build, systems/build-site.ts); its buttons are input/padPlay.ts.

const ALONE := "Homesteads are personal to Single Player and do not sync to online realms."
const AIM_FAR := 40.0
const WARMS := 24.0
const WARM_AGAIN := 12.0
## A foe that is awake this near is a fight.
const FIGHT := 18.0
## A pick stays this far from a piece's middle, to the side and down.
const KEEPS := 2.2
const KEEPS_DEEP := 4.0

var main: Main
var on := false
var kind := "floor"
var turn := 0
## How far off the piece is held, once the player has said so. 0: where they look.
var reach := 0.0
var removing := false
## Why the piece may not go where it is, "" when it may.
var status := ""
var view := HomeView.new()
var panel := BuildPanel.new()
## What the homestead has become (Home.ledger), and how many pieces are not known yet.
var stands: Dictionary = {}
var unknown := 0

var _piece: Dictionary = {}
var _pointed: Dictionary = {} ## tests say what is aimed at
var _shown := true ## our homestead is there: not while friends are
var _spot := ""
var _spot_issue := ""
var _spot_left := 0.0
var _warm_left := 0.0
var _stale := true
var _down := false ## the hero has fallen
var _half := Vector2.ZERO
var _wake := Vector3.ZERO ## where whoever has no bed of their own wakes


func _ready() -> void:
	main = get_parent()
	_wake = main.player.home
	_half = main.world.site.half_width()
	view.ground = ground
	main.world.add_child(view)
	main.world.site.keep = _keeps
	main.hud.pin(panel)
	main.hud.places = workplace
	main.home.changed.connect(_on_home)
	(main.player.bag as Inventory).changed.connect(func() -> void: _stale = true)
	_village()
	_on_home()
	main.home.learn(main.player.bag) # quietly: it was all known before
	unknown = Home.kinds().size() - known().size()
	_stale = false


func _process(dt: float) -> void:
	_warm_left = maxf(0.0, _warm_left - dt)
	_spot_left -= dt
	if _shown == Net.shared():
		_on_home()
	if _stale:
		_stale = false
		_learn()
	if _down and main.player.hp > 0.0 and _shown and not main.home.bed().is_empty():
		main.hud.say("You wake at your homestead.", 5.0) # said on waking, after whatever Main says of it
	_down = main.player.hp <= 0.0
	if on and (main.hud.screen != "" or main.player.hp <= 0.0 or not _shown):
		_leave()
	if on:
		look()


# ------------------------------------------------------------------ the homestead in the world

func _on_home() -> void:
	_shown = not Net.shared()
	_stale = true
	_spot = ""
	stands = main.home.ledger()
	view.refresh(main.home.plot.pieces if _shown else [])
	var bed: Dictionary = main.home.bed() if _shown else {}
	main.player.home = _wake if bed.is_empty() else view.where(bed).origin + Vector3(0, 0.6, 0)


func _learn() -> void:
	var fresh := main.home.learn(main.player.bag)
	unknown = Home.kinds().size() - known().size()
	if fresh.is_empty() or not main.hud.quiet():
		return
	if fresh.size() == 1:
		main.hud.say("New recipe: %s." % fresh[0])
	elif fresh.size() <= 3:
		main.hud.say("New recipes: %s." % ", ".join(fresh))
	else:
		main.hud.say("%d new recipes in your crafting book." % fresh.size())


## How high the ground is. In the copper hill it is whatever has been left of it.
func ground(x: float, z: float) -> float:
	var land: LandSite = main.world.site.land
	if land and land.of_land().is_open(LandHolds.column(Vector2(x, z))):
		return maxf(land.of_land().top_of(x, z), land.land.height(x, z) - 8.0)
	var site := main.world.site
	var at := Vector2(x - site.global_position.x, z - site.global_position.z)
	if at.x > 0.5 and at.y > 0.5 and at.x < _half.x * 2 - 0.5 and at.y < _half.y * 2 - 0.5:
		var q := PhysicsRayQueryParameters3D.create(Vector3(x, 60, z), Vector3(x, -60, z), 2)
		var hit := main.get_world_3d().direct_space_state.intersect_ray(q)
		if not hit.is_empty():
			return hit.position.y
	return maxf(0.0, main.world.wilds.shape.height(x, z)) if maxf(absf(x), absf(z)) < WildsShape.INNER else main.world.wilds.shape.height(x, z)


## Nobody digs away what a house stands on, also while friends are here and it is out of sight. In a friend's world ours is not.
func _keeps(where: Vector3) -> String:
	for p in main.home.around(Vector2(-where.x, -where.z), KEEPS) if not main.coop.visiting else []:
		if where.y > view.where(p).origin.y - KEEPS_DEEP:
			return LandHolds.PLOT
	return ""


## The village has a bench and the hunters a fire: the web game's places for them.
func _village() -> void:
	for s: Dictionary in GameData.rows("stations"):
		if s.zone == "over" and s.kind in ["bench", "cook"]:
			var at := GameData.from_web(s.x, s.z)
			at.y = ground(at.x, at.z)
			var n := MeshInstance3D.new()
			n.mesh = HomeView.mesh_of("bench" if s.kind == "bench" else "campfire")
			n.material_override = Kit.brush()
			n.position = at
			main.world.add_child(n)
			var size := n.mesh.get_aabb().size
			Kit.block(n, Vector3(size.x, size.y, size.z), Vector3(0, size.y / 2, 0))


# ------------------------------------------------------------------ what X does here

func _web() -> Vector2:
	return Vector2(-main.player.global_position.x, -main.player.global_position.z)


func near(_here: Vector3) -> Dictionary:
	if on or not _shown:
		return {}
	for p in main.home.around(_web(), Home.beside()):
		var offer: Dictionary = Home.pieces()[p.kind].get("interaction", {})
		if not offer.is_empty():
			return {"label": offer.label, "at": view.where(p).origin, "act": _use.bind(p)}
	return {}


func _use(p: Dictionary) -> void:
	if Home.holds(p) > 0:
		main.hud.chest = main.home.key(p)
		main.show_screen("chest")
	elif p.kind == "bed":
		main.home.rest(p)
		main.hud.say("Home respawn set.")
		Sound.play(&"craft")
	elif p.kind == "well":
		main.hud.say("Cold, clean water. A village can grow around this.")
	else:
		if p.kind == "campfire":
			_warm()
		main.show_screen("craft")


func _warm() -> void:
	var hero: VillageHero = main.player
	var fight := get_tree().get_nodes_in_group("foes").any(func(f: SliceFoe) -> bool:
		return f.alive() and f.state != SliceFoe.IDLE and f.global_position.distance_to(hero.global_position) < FIGHT)
	if fight or hero.combat > 0.0 or _warm_left > 0.0:
		main.hud.say("Give the campfire a moment.")
	elif hero.hp >= hero.progress.max_hp():
		main.hud.say("The fire keeps the chill away.")
	else:
		_warm_left = WARM_AGAIN
		hero.hp = minf(hero.progress.max_hp(), hero.hp + WARMS)
		main.hud.say("The fire restores some health.")


## Where the hero stands to make things: {name, recipes, home}. Hands go everywhere.
func workplace() -> Dictionary:
	var web := _web()
	var names: Array[String] = []
	var stations := ["hand"]
	for s: Dictionary in GameData.rows("stations"):
		if s.zone == "over" and web.distance_to(Vector2(s.x, s.z)) < float(s.r):
			names.append(s.name)
			stations.append(s.kind)
	var own: Array[String] = []
	var better: Array[Dictionary] = []
	for p in main.home.around(web, Home.beside()) if _shown else []:
		var def := Home.station(p.kind)
		if def.is_empty() or own.has(def.id):
			continue
		own.append(def.id)
		names.append(def.name)
		if p.kind == "bench":
			stations.append("bench")
		if int(p.get("tier", 1)) < 2:
			better.append({
				"id": "improve_" + p.kind, "name": "Improve " + def.name, "improves": p, "station": def.id, "out": "",
				"inputs": def.upgrade.map(func(c: Array) -> Dictionary: return {"id": c[0], "n": int(c[1])}),
			})
	var recipes: Array[Dictionary] = []
	for list: String in ["recipes", "base_recipes"]:
		for r: Dictionary in GameData.rows(list):
			if (r.station in (stations if list == "recipes" else own)) and (r.station == "hand" or main.home.knows(r.id)):
				recipes.append(r)
	recipes.append_array(better)
	return {"name": ", ".join(names), "recipes": recipes, "home": main.home, "level": main.player.progress.level(), "tiers": _tiers(own, web)}


func _tiers(own: Array[String], web: Vector2) -> Dictionary:
	var out := {}
	for id in own:
		out[id] = main.home.tier_near(GameData.table("station_rules").base_stations.BASE_STATIONS[id].kind, web)
	return out


## Makes one of a recipe with what is in the bag, and for a home station's in the chests too. "" or why not.
func make(r: Dictionary) -> String:
	var bag: Inventory = main.player.bag
	if r.has("improves"):
		return main.home.improve(r.improves, bag)
	if Home.level_of(r) > main.player.progress.level():
		return "Unlocks at level %d." % Home.level_of(r)
	if r.has("stationTier"):
		return main.home.craft(r, bag, _web()) if _shown else ALONE
	if not workplace().recipes.any(func(q: Dictionary) -> bool: return q.id == r.id):
		return "Stand at the bench or the forge for that."
	return bag.craft(r)


# ------------------------------------------------------------------ build mode

## A button while building. False when it is not ours.
func takes(a: String) -> bool:
	if a == "build":
		toggle()
		return true
	if not on:
		return false
	match Pad.code_of(a) if GameData.pad.has(a) else -1:
		0, 7: place()
		1: _leave()
		2:
			removing = not removing
			look()
		3:
			turn = (turn + 1) % 4
			look()
		5, 15: _step(1)
		PadLayout.LB, 14: _step(-1)
		12: _further(0.75)
		13: _further(-0.75)
		8, 9:
			_leave()
			return false
	return true


func toggle() -> void:
	if on:
		_leave()
	elif not _shown:
		main.hud.say(ALONE)
	elif main.player.controls and main.player.hp > 0.0:
		on = true
		removing = false
		reach = 0.0
		_pointed = {}
		main.player.building = true
		turn = facing()
		panel.visible = true
		look()


## The quarter turn that puts a piece's front towards the hero.
func facing() -> int:
	return posmod(roundi(float(main.player.cam_yaw) / (PI / 2)), 4)


func _leave() -> void:
	on = false
	main.player.building = false
	panel.visible = false
	view.preview({}, false)


## The pieces that can be chosen: those whose materials have been in hand.
func known() -> Array:
	return Home.kinds().filter(func(k: String) -> bool: return k == kind or main.home.knows("piece:" + k))


func _step(by: int) -> void:
	var all := known()
	kind = all[posmod(all.find(kind) + by, all.size())]
	removing = false
	look()


func _further(by: float) -> void:
	reach = clampf((reach if reach else 3.0) + by, 1.5, Home.reach())
	look()


## For tests: the piece that is aimed at when salvaging.
func point_at(p: Dictionary) -> void:
	_pointed = p
	look()


## What is aimed at, whether it may be done, and says so.
func look() -> void:
	var aim := _aim()
	if removing:
		_piece = _pointed if not _pointed.is_empty() else aim.piece
	else:
		_piece = main.home.snap(kind, aim.at.x, aim.at.y, turn)
	status = _why()
	view.preview(_piece, status == "", removing)
	panel.tell(self)


func _aim() -> Dictionary:
	var hero: VillageHero = main.player
	var ahead := reach if reach else (4.6 if hero.first_person else 3.1)
	var way := hero.forward()
	var at := _web() - Vector2(way.x, way.z) * ahead
	var from := hero.camera.global_position
	var to := hero.aim()
	var piece := {}
	var hit := {}
	if removing or hero.first_person:
		var q := PhysicsRayQueryParameters3D.create(from, from + to * AIM_FAR, 1, [hero.get_rid()])
		hit = main.get_world_3d().direct_space_state.intersect_ray(q)
		if not hit.is_empty() and hit.collider.has_meta("piece"):
			piece = main.home.at(hit.collider.get_meta("piece"))
		elif not removing:
			hit = {}
	if not reach:
		var land: Variant = _ground_along(from, to)
		if not removing and not piece.is_empty() and Home.pieces()[piece.kind].footprint != "floor" and (land == null or from.distance_to(hit.position) < from.distance_to(land)):
			land = hit.position - to * 0.12
		if land != null and _web().distance_to(Vector2(-land.x, -land.z)) <= Home.reach():
			at = Vector2(-land.x, -land.z)
	if removing and piece.is_empty():
		var close := main.home.around(at, 1.35)
		piece = close[0] if not close.is_empty() else {}
	return {"at": at, "piece": piece}


## Where a sight line first meets the ground, or null.
func _ground_along(from: Vector3, way: Vector3) -> Variant:
	var lo := 0.0
	var step := 0.35
	while lo < AIM_FAR:
		var end := minf(lo + step, AIM_FAR)
		var p := from + way * end
		if p.y > ground(p.x, p.z):
			lo = end
			step = 0.35 + end * 0.03
			continue
		for i in 8:
			var mid := (lo + end) / 2
			p = from + way * mid
			if p.y > ground(p.x, p.z):
				lo = mid
			else:
				end = mid
		return from + way * end
	return null


func _why() -> String:
	if _piece.is_empty():
		return "Aim at a piece to salvage."
	if _web().distance_to(Vector2(_piece.x, _piece.z)) > Home.reach():
		return "Move closer to that snap point."
	if main.world.site.is_below(main.player.global_position):
		return "Move closer to that snap point." # from a cave nothing is built on the grass
	if removing:
		return main.home.salvage_issue(_piece)
	var why := main.home.issue(_piece, main.player.bag)
	if why == "":
		# the land and what stands on it: looked at when the piece moves, and now and then
		var spot := "%s:%s:%s:%s" % [_piece.kind, _piece.x, _piece.z, _piece.turn]
		if spot != _spot or _spot_left <= 0.0:
			_spot = spot
			_spot_left = 0.3
			_spot_issue = _land_issue()
		why = _spot_issue
	if why == "" and main.player.first_person:
		var p := view.where(_piece).origin + Vector3.UP * (1.2 if Home.pieces()[_piece.kind].wall else 0.1)
		if not main.player.camera.is_position_in_frustum(p):
			why = "Look down to see where it goes."
	if why == "" and _on_the_hero():
		why = "Step away from that piece."
	return why


func _land_issue() -> String:
	var why := Home.rules().ground_issue(_piece.kind, view.samples(_piece))
	if why:
		return why
	if _blocked():
		return "Something is in the way."
	return protected(Vector2(_piece.x, _piece.z))


## Trees, rocks, walls and people where the piece would stand.
func _blocked() -> bool:
	if Home.pieces()[_piece.kind].footprint == "roof":
		return false
	var space := main.get_world_3d().direct_space_state
	var post := BoxShape3D.new()
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = post
	q.collision_mask = 1 | 8
	q.exclude = view.bodies() + [main.player.get_rid()]
	var def: Dictionary = Home.pieces()[_piece.kind]
	var points: Array[Vector2] = [Vector2.ZERO]
	if def.footprint == "floor":
		points.append_array([Vector2(-0.7, -0.7), Vector2(0.7, -0.7), Vector2(-0.7, 0.7), Vector2(0.7, 0.7)])
	for c: Array in def.get("collision", []):
		for k: float in [-0.8, -0.4, 0.4, 0.8]:
			points.append(Vector2(c[0] + k * c[2] / 2, c[1]) if c[2] >= c[3] else Vector2(c[0], c[1] + k * c[3] / 2))
	for i in points.size():
		var wide := 0.6 if i == 0 else 0.1
		post.size = Vector3(wide, 1.0, wide)
		var w := HomeView.local(_piece, points[i].x, points[i].y)
		q.transform = Transform3D(Basis(), Vector3(-w.x, ground(-w.x, -w.y) + 1.4, -w.y))
		if not space.intersect_shape(q, 1).is_empty():
			return true
	return false


## Roads, arenas, quest places and where people arrive stay clear, except on the old homestead ground (build-site.ts siteIssue).
func protected(web: Vector2) -> String:
	var plot: Dictionary = HomeView.numbers().PLOT
	if Rect2(plot.x, plot.z, plot.cells * plot.step, plot.cells * plot.step).has_point(web):
		return ""
	var road := false
	for a: Dictionary in GameData.table("protected").protectedAnchors.PROTECTED_ANCHORS:
		if a.zone != "over":
			continue
		if a.kind == "route":
			for i in range(1, a.points.size()):
				var from := Vector2(a.points[i - 1][0], a.points[i - 1][1])
				var to := Vector2(a.points[i][0], a.points[i][1])
				if Geometry2D.get_closest_point_to_segment(web, from, to).distance_to(web) < float(a.halfWidth) + 1.0:
					road = true
					break
		elif _off(web, Vector2(a.x, a.z)) <= float(a.get("radius", 4 if a.kind == "castle" else 2)):
			return "This place is protected."
	# Cookie's ring is only here in the open land; in the web game it lies inside the castle
	if _off(web, Hearthfen.RING_AT) <= 12.0:
		return "This place is protected."
	return "Keep the road clear." if road else ""


## How far a place is from the square a piece stands on.
static func _off(web: Vector2, from: Vector2) -> float:
	return Vector2(maxf(0.0, absf(web.x - from.x) - 0.95), maxf(0.0, absf(web.y - from.y) - 0.95)).length()


func _on_the_hero() -> bool:
	var yaw := int(_piece.turn) * PI / 2
	var d := _web() - Vector2(_piece.x, _piece.z)
	var here := Vector2(d.x * cos(yaw) - d.y * sin(yaw), d.x * sin(yaw) + d.y * cos(yaw))
	return Home.pieces()[_piece.kind].get("collision", []).any(func(c: Array) -> bool:
		return absf(here.x - c[0]) < c[2] / 2 + 0.43 and absf(here.y - c[1]) < c[3] / 2 + 0.43)


func place() -> void:
	look()
	if status or _piece.is_empty():
		Sound.play(&"deny")
		return
	var said := "%s placed." % Home.pieces()[_piece.kind].name
	var why := ""
	var was: int = stands.tier
	if removing:
		said = "Piece salvaged. Half of each cost returned, rounded down."
		why = main.home.salvage(_piece, main.player.bag)
		_pointed = {}
	else:
		why = main.home.place(_piece, main.player.bag, view.samples(_piece))
	var now: int = stands.tier
	if why == "" and now > was:
		said = GameData.table("settlement").tiers[now].rise
	main.hud.say(why if why else said)
	Sound.play(&"deny" if why else &"craft")
	if why == "":
		Pad.rumble(0.25, 0.35, 0.1)
	look()
