class_name Wayside
extends Node3D
## The noticeboard's three bounties, and the meetings on the road: an abandoned cart, a hurt traveller, toll-keepers, a
## pedlar some days, a pilgrim by night. Kept with the character, as the shipping game keeps them in its codex.

var panel: DialoguePanel
## {board: number, ids: [], base: [], paid: []}
var bounty: Dictionary = {}
## encounters already met
var met: Array = []

var _offers: Array[Interact] = []
var _marks: Array = [] ## [def, node]


func _ready() -> void:
	Events.hour_struck.connect(func(_h: int) -> void: _show_marks())


## Builds this zone's board and meetings. Called while a zone is being entered.
func enter(zone: String) -> void:
	for o in _offers:
		Play.withdraw(o)
	_offers.clear()
	_marks.clear()
	for c in get_children():
		c.queue_free()
	var data: Dictionary = GameData.table("people")
	if zone == "over":
		var at := _ground(float(data.board.x), float(data.board.z))
		var board := Node3D.new()
		board.position = at
		board.rotation.y = float(data.board.yaw)
		add_child(board)
		for s: float in [-0.75, 0.75]:
			Kit.put(board, Kit.box(Vector3(0.14, 2.1, 0.14)), Vector3(s, 1.05, 0), Kit.TIMBER)
		Kit.put(board, Kit.box(Vector3(1.6, 0.95, 0.07)), Vector3(0, 1.45, 0), Kit.TIMBER.darkened(0.2))
		for k in 3:
			Kit.put(board, Kit.box(Vector3(0.36, 0.5, 0.02)), Vector3(-0.48 + 0.48 * k, 1.45 + 0.05 * (k % 2), 0.05), Kit.BONE, Vector3(0, 0, 0.05 * (k - 1)))
		Kit.put(board, Kit.box(Vector3(1.9, 0.1, 0.4)), Vector3(0, 2.15, 0), Kit.THATCH)
		Kit.block(board, Vector3(1.7, 2.0, 0.3), Vector3(0, 1.0, 0))
		_offer(Interact.make(at, "Read the noticeboard", read_board, 2.6))
	for e: Dictionary in data.encounters:
		if e.zone != zone:
			continue
		# the web game nudges a meeting off walls; here it only has to stay inside the land
		var land: Rect2 = Play.world.bounds().grow(-5.0)
		var at := _ground(clampf(float(e.x), land.position.x, land.end.x), clampf(float(e.z), land.position.y, land.end.y))
		var mark := Node3D.new()
		mark.position = at
		add_child(mark)
		if e.kind == "cart":
			Kit.put(mark, Kit.box(Vector3(2.2, 0.5, 1.2)), Vector3(0, 0.7, 0), Kit.TIMBER, Vector3(0, 0.4, 0.5))
			for s: float in [-0.7, 0.7]:
				Kit.put(mark, Kit.tube(0.55, 0.55, 0.15), Vector3(s, 0.55, 0.7), Kit.TIMBER.darkened(0.2), Vector3(PI / 2, 0, 0))
		else:
			Kit.put(mark, Kit.box(Vector3(0.35, 1.6, 0.35)), Vector3(0, 0.8, 0), Kit.STONE)
			Kit.put(mark, Kit.box(Vector3(0.3, 0.3, 0.3)), Vector3(0, 1.8, 0), Kit.GOLD)
		Kit.put(mark, Kit.ball(0.12), Vector3(0, 2.1, 0), Kit.AMBER, Vector3.ZERO, 4.0)
		_marks.append([e, mark])
		_offer(Interact.make(at, func() -> String: return e.label if visible_now(e) and not panel.open else "", meet.bind(e), 2.2))
	_show_marks()


# ------------------------------------------------------------------ bounties

## The board in words, with what is ready to be claimed as answers.
func read_board() -> void:
	_post()
	var lines: PackedStringArray = []
	var replies: Array = []
	for i in bounty.ids.size():
		var b := _bounty(bounty.ids[i])
		var have := killed(i)
		var state := "paid" if bounty.paid[i] else "%d/%d" % [have, int(b.n)]
		lines.append("%s: %s  (%s, %s)" % [b.name, b.text, state, _pay_words(b)])
		if not bounty.paid[i] and have >= int(b.n):
			replies.append("Claim: %s" % b.name)
	replies.append("Step away.")
	panel.face = null
	panel.say("Noticeboard", "Bounties", ["\n".join(lines)], Callable(), replies, func(k: int) -> void:
		var picked: String = replies[k]
		panel.close()
		for i in bounty.ids.size():
			if picked == "Claim: %s" % _bounty(bounty.ids[i]).name:
				await claim(i)
				read_board())


## Kills counted toward a posted bounty since it went up.
func killed(i: int) -> int:
	var b := _bounty(bounty.ids[i])
	var n := 0
	for kind: String in b.kinds:
		n += int(Play.view.get("kill_counts", {}).get(kind, 0))
	return clampi(n - int(bounty.base[i]), 0, int(b.n))


func claim(i: int) -> void:
	var b := _bounty(bounty.ids[i])
	if bounty.paid[i] or killed(i) < int(b.n):
		return
	var drops := {"coin_crown": int(b.crowns)}
	if b.has("item"):
		drops[b.item[0]] = int(b.item[1])
	bounty.paid[i] = true
	var r: Dictionary = await Play.ask("gather", {"drops": drops})
	if r.has("error"):
		bounty.paid[i] = false
		Play.say(r.error, "bad")
		return
	Play.say("%s paid: %s" % [b.name, _pay_words(b)], "good")


## A standing board: it waits as long as you like, and a new one goes up when all three are paid.
func _post() -> void:
	if not bounty.is_empty() and not bounty.paid.all(func(p: bool) -> bool: return p):
		return
	var number := int(bounty.get("board", 0)) + 1
	var level := Play.level()
	var pool: Array = GameData.table("people").bounties.filter(func(b: Dictionary) -> bool: return int(b.level) <= level + 2)
	pool.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return absi(int(a.level) - level) < absi(int(b.level) - level))
	var near := pool.slice(0, mini(pool.size(), 6))
	var h := 2166136261
	for ch in "board-%d" % number:
		h = ((h ^ ch.unicode_at(0)) * 16777619) & 0xffffffff
	bounty = {"board": number, "ids": [], "base": [], "paid": []}
	while bounty.ids.size() < mini(3, near.size()):
		h = (h * 1664525 + 1013904223) & 0xffffffff
		var b: Dictionary = near[h % near.size()]
		if not bounty.ids.has(b.id):
			var n := 0
			for kind: String in b.kinds:
				n += int(Play.view.get("kill_counts", {}).get(kind, 0))
			bounty.ids.append(b.id)
			bounty.base.append(n)
			bounty.paid.append(false)


func _bounty(id: String) -> Dictionary:
	for b: Dictionary in GameData.table("people").bounties:
		if b.id == id:
			return b
	return {}


func _pay_words(b: Dictionary) -> String:
	var out := "%d crowns" % int(b.crowns)
	if b.has("item"):
		out += " and %s ×%d" % [GameData.item(b.item[0]).get("name", b.item[0]), int(b.item[1])]
	return out


# ------------------------------------------------------------------ meetings

func visible_now(e: Dictionary) -> bool:
	if met.has(e.id):
		return false
	var night := Play.hour >= 20.5 or Play.hour < 5.5
	if (e.get("when", "") == "night" and not night) or (e.get("when", "") == "day" and night):
		return false
	# the pedlar is here one day in so many
	return not e.has("chanceDays") or absi(hash("%d:%s" % [Play.day, e.id])) % int(e.chanceDays) == 0


func meet(e: Dictionary) -> void:
	if not visible_now(e):
		return
	panel.face = null
	if e.has("need") and Play.count(e.need) == 0:
		panel.say(e.name, e.role, e.get("needLines", e.lines))
		return
	if e.has("toll") and Play.count("coin_crown") < int(e.toll):
		# the fight the shipping game starts here needs bandits, which this build cannot raise yet: they wait
		panel.say(e.name, e.role, ["\"Road tax,\" the bigger one says, and looks at your purse. \"Come back when it is heavier.\""])
		return
	panel.say(e.name, e.role, e.lines, func() -> void:
		if met.has(e.id):
			return
		met.append(e.id)
		if e.has("need"):
			await Play.ask("consume", {"item": e.need, "n": 1})
		if e.has("toll"):
			await Play.ask("consume", {"item": "coin_crown", "n": int(e.toll)})
		var drops: Dictionary = {}
		for p: Array in e.get("reward", []):
			drops[p[0]] = int(p[1])
		if not drops.is_empty():
			await Play.ask("gather", {"drops": drops})
		_show_marks())


func _show_marks() -> void:
	for m: Array in _marks:
		m[1].visible = visible_now(m[0])


func _offer(i: Interact) -> void:
	_offers.append(Play.offer(i))


func _ground(x: float, z: float) -> Vector3:
	return Vector3(x, Play.world.height_at(x, z), z)
