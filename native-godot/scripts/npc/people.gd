extends Node3D
## The people of the zone the hero is in: where they stand and walk, speaking to them, the counter, the noticeboard and
## the meetings on the road.

var villagers: Array[Villager] = []
var paths := NpcPaths.new()
var panel := DialoguePanel.new()
var shop := ShopPanel.new()
var menus: Menus
var talk := Talk.new()
var wayside := Wayside.new()

var _offers: Array[Interact] = []
var _zone := ""


func _ready() -> void:
	panel.name = "Dialogue"
	shop.name = "Shop"
	add_child(panel)
	add_child(talk)
	add_child(wayside)
	talk.panel = panel
	talk.shop = shop
	wayside.panel = panel
	panel.visibility_changed.connect(_let_go)
	Events.screen_opened.connect(func(which: String) -> void:
		if which != "talk":
			panel.close())
	Events.screen_closed.connect(func(which: String) -> void:
		if which == "shop":
			_let_go())
	Events.zone_entered.connect(enter)


## Builds everyone for a zone, while it is being entered and never in a fight.
func enter(zone: String) -> void:
	_zone = zone
	talk.quests = get_parent().get_node_or_null(^"Quests")
	panel.close()
	# the menus are added after the people, so the counter joins them on the first entry
	if menus == null:
		menus = get_parent().systems.menus
		menus.register("shop", shop)
	for o in _offers:
		Play.withdraw(o)
	_offers.clear()
	for v in villagers:
		Tick.drop(v)
		v.queue_free()
	villagers.clear()
	wayside.enter(zone)
	# the land's solid things must be in the physics world before ways are found round them
	await get_tree().physics_frame
	await get_tree().physics_frame
	if _zone != zone or Play.world == null:
		return
	var data: Dictionary = GameData.table("people")
	var here: Array = data.npcs.filter(func(n: Dictionary) -> bool: return n.zone == zone and not _taken(n.id))
	if here.is_empty():
		return
	var around := Rect2(here[0].stops[0].x, here[0].stops[0].z, 0, 0)
	for n: Dictionary in here:
		for s: Dictionary in n.stops + ([n.night] if n.night != null else []):
			around = around.expand(Vector2(s.x, s.z))
	var table := Vector3(data.supper.x, 0, data.supper.z)
	if zone == "over":
		around = around.expand(Vector2(table.x, table.z))
		_table(table)
		await get_tree().physics_frame
		await get_tree().physics_frame
	paths.build(Play.world, around.grow(6.0))
	var seats := 0
	for n: Dictionary in here:
		var v := Villager.new()
		v.setup(n, paths)
		if zone == "over" and n.night != null and not n.id.begins_with("child"):
			# places round the long table, the next free one
			for tries in 24:
				var a := TAU * seats / 12.0
				var at := table + Vector3(sin(a) * 2.6, 0, cos(a) * 2.0)
				seats += 1
				if paths.free_at(at):
					v.seat = at
					break
		add_child(v)
		villagers.append(v)
		# made once: the prompt is asked for every frame
		var words := "Talk to %s" % n.name
		var o := Interact.make(v.position, func() -> String: return "" if v.indoors or panel.open else words, talk.talk_to.bind(v), 2.4)
		o.node = v
		o.owner = v
		o.rank = 1
		_offers.append(Play.offer(o))


func villager(id: String) -> Villager:
	for v in villagers:
		if v.def.id == id:
			return v
	return null


func to_data() -> Dictionary:
	return {"said": talk.said, "bounty": wayside.bounty, "met": wayside.met}


func from_data(d: Dictionary) -> void:
	talk.said = d.get("said", [])
	wayside.bounty = d.get("bounty", {})
	wayside.met = d.get("met", [])


## The miner's wife already stands at her own table in the stand-in village, and The Second Bell speaks for her.
func _taken(id: String) -> bool:
	return id == "miners_wife" and Play.world is Hearthfen


func _table(at: Vector3) -> void:
	if has_node(^"Supper"):
		return
	var t := Node3D.new()
	t.name = "Supper"
	t.position = Vector3(at.x, Play.world.height_at(at.x, at.z), at.z)
	add_child(t)
	Kit.put(t, Kit.box(Vector3(2.7, 0.1, 1.1)), Vector3(0, 0.82, 0), Kit.TIMBER)
	for x: float in [-1.15, 1.15]:
		Kit.put(t, Kit.box(Vector3(0.14, 0.8, 0.9)), Vector3(x, 0.4, 0), Kit.TIMBER.darkened(0.2))
	for x: float in [-0.9, -0.3, 0.3, 0.9]:
		Kit.put(t, Kit.tube(0.13, 0.08, 0.09), Vector3(x, 0.92, 0.22 if x < 0 else -0.22), Kit.COPPER)
	Kit.put(t, Kit.box(Vector3(0.12, 0.18, 0.12)), Vector3(0, 0.96, 0), Kit.AMBER, Vector3.ZERO, 4.0)
	Kit.block(t, Vector3(2.7, 1.2, 1.1), Vector3(0, 0.6, 0))


func _let_go() -> void:
	if not panel.visible:
		for v in villagers:
			v.talking = false
