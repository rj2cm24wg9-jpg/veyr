class_name CaveJournal
## The cave journal on the map (web data/chart.ts `caves`, data/caveSketch.ts): which caves are found, and a page for each
## sight that was seen in one. What was seen is known from the cave's own survey, kept with the hero's others.


## Where a place in the land lies on a cave's own plan.
static func on_plan(l: CaveNet.Live, p: Vector3) -> Vector2:
	var off := Vector2(p.x, p.z) - l.at
	return Vector2(off.dot(l.aside), off.dot(l.into))


## [{id, name, about, sketches: [{id, title, note}]}] of the caves that lie in this land.
static func found(lives: Array[CaveNet.Live], survey: Dictionary) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for l in lives:
		var c: Dictionary = GameData.table("caves")[l.id]
		var entered := survey.has(l.id)
		if not entered and (c.get("hidden", false) or not Survey.seen(Survey.read(survey.get(c.host, "")), GameData.table("zones")[c.host].bounds, c.x, c.z)):
			continue
		var tier: Dictionary = GameData.table("cave_rules").caves.CAVE_TIERS[c.tier]
		out.append({"id": l.id, "name": c.name if entered else "An unexplored cave",
			"about": "%s · %s, danger %d of 5 · Lv %d–%d" % [GameData.table("zones")[c.host].name, tier.name, tier.skulls, c.level[0], c.level[1]],
			"sketches": sketches(l.id, survey.get(l.id, ""))})
	return out


## The pages of a cave whose sights have been seen and are built here.
static func sketches(cave: String, survey: String) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var seen := Survey.read(survey)
	for s: Dictionary in GlowcapGrotto.table().CAVE_SKETCHES:
		if s.cave != cave or not s.has("cell") or not ResourceLoader.exists(picture(s.id)):
			continue
		var i := int(s.cell[1]) * Survey.SIZE + int(s.cell[0])
		if seen[i >> 3] & (1 << (i & 7)):
			out.append(s)
	return out


static func picture(id: String) -> String:
	return "res://art/caves/sketch_%s.svg" % id
