extends Suite
## The five people of the game and what they wear (scripts/people): who a kept look is, that every one of them can put on
## every piece of armour there is, how much there is to draw, and that a blow falls when the rules say so.

const FULL := 46000 ## triangles of one person bare-headed in their own clothes, near enough to count threads
const FAR := 6000 ## and the fewest, across a field


func test_who_a_kept_look_is() -> void:
	same(PersonLook.PEOPLE.size(), 5, "people")
	for who: StringName in PersonLook.PEOPLE:
		same(PersonLook.of(PersonLook.CAST[who]), who, "the six numbers of " + who)
		check(PersonLook.NAMES.has(who) and PersonLook.OWN.has(who), who + " has a name and colours of their own")
	same(PersonLook.NAMES.values(), ["Knight", "Ranger", "Veteran", "Wanderer", "Shieldmaiden"], "the names Charlie gave them")
	same(PersonLook.of({}), &"hallam", "a journey from before there were five")
	same(PersonLook.of({"who": "nobody", "body": "x", "hair": []}), &"hallam", "a friend's look that makes no sense")
	same(PersonLook.of({"who": "isolde", "body": 1}), &"isolde", "a look that says who")


## CC BY 4.0 asks for the work, its maker, the licence and that it was changed, inside the game.
func test_their_makers_are_named() -> void:
	var words := ""
	for row: Array in PersonLook.CREDITS:
		check(row.size() == 2 and row[0] in ["head", "line"] and row[1] is String, "a row of the credits page: " + str(row[0]))
		words += row[1] + "\n"
	for title: String in ["Midnight Quilted Gambeson", "The Wayfarer", "Leather Adventurer Tunic", "Linen Lace Up Tunic", "The Weary Peasant", "The Iron Wanderer"]:
		check(words.contains(title), title + " is named")
	for need: String in ["Meshy Community", "Model created with Meshy – CC BY 4.0 License", "creativecommons.org/licenses/by/4.0", "Changed for this game", "MakeHuman team", "MargaretToigo", "Mint"]:
		check(words.contains(need), "the credits say: " + need)


func test_every_colour_has_its_place() -> void:
	for shader: String in ["body", "hair"]:
		var code := FileAccess.get_file_as_string("res://shaders/people/%s.gdshader" % shader)
		check(code.contains("uniform vec3 tint[%d]" % PersonLook.SLOTS.size()), shader + ".gdshader takes as many colours as there are")
	for who: StringName in PersonLook.PEOPLE:
		same(PersonLook.tints(who).size(), PersonLook.SLOTS.size(), "colours of " + who)
		same(PersonLook.tints(who, Vector3i(99, -7, 6)), PersonLook.tints(who), "choices that do not exist")


## Every piece the game has goes on: "Every equipped item must visibly appear".
func test_every_piece_of_armour_shows() -> void:
	var pieces := 0
	for item: Dictionary in GameData.items.values():
		if str(item.get("slot", "")) not in PersonCut.SLOTS or not str(item.id).begins_with("arm_"):
			continue
		var letter := PersonCut.letter_of(str(item.id))
		if item.id == "arm_cloth":
			same(letter, "-", "Village Wool is what they wear already")
			continue
		pieces += 1
		check(PersonCut.SUITS.has(letter) or letter == PersonCut.CIRCLET, "%s has a look" % item.id)
	check(pieces >= 45, "%d pieces of armour" % pieces)


func test_everyone_can_wear_everything() -> void:
	for who: StringName in PersonLook.PEOPLE:
		var bare := _made(who, PersonCut.BARE)
		check(_all(bare) < FULL, "%s: %d triangles near by" % [who, _all(bare)])
		check(_fewest(bare) < FAR, "%s: %d triangles far off" % [who, _fewest(bare)])
		for path: String in bare.pictures:
			var size := 1024 if path.ends_with("_hair.webp") else 2048
			check(bare.pictures[path] != null and (bare.pictures[path].get_width() == size or path.ends_with("_orm.webp")), path)
		for letter: String in PersonCut.SUITS:
			var suited := _made(who, letter.repeat(5))
			same(suited.worn.get_surface_count(), 2, "%s in %s: body and suit" % [who, letter])
			check(not Array(suited.cut.body).any(func(s: int) -> bool: return s in [10, 11, 13, 30, 31, 32]), "%s in %s: own clothes stay out of the way" % [who, letter])
		# half dressed in two suits: a helm of iron, a coat of leather, boots of steel
		var mixed := _made(who, "il--s")
		same(mixed.suits.size(), 3, who + " in pieces of three suits")
		check(Array(mixed.cut.body).has(PersonCut.HAND), who + " with bare hands keeps their hands")


## Points, weights and faces that belong together: a joint that is not there or a face past the last point draws nonsense.
func test_the_bodies_are_whole() -> void:
	for who: StringName in PersonLook.PEOPLE:
		var d: PersonData = load(PersonBuild.ART + who + ".res")
		same(d.joints.size(), 57, who + ": joints")
		near(d.height, 1.8, 0.16, who + ": height")
		for part: PersonMesh in [d.body, d.hair]:
			var fit := d.body_fit if part == d.body else d.hair_fit
			var points := fit.at.size()
			check(part.normal.size() == points and part.uv.size() == points and part.bones.size() == points * 4 and part.weights.size() == points * 4, who + ": lists of one length")
			check(fit.mark.size() == points * 4, who + ": a mark for each point")
			var most := 0
			for b: int in part.bones:
				most = maxi(most, b)
			check(most < PersonPose.JOINTS, "%s: joint %d" % [who, most])
			for section: int in part.faces:
				var had := 1 << 30
				for level: PackedInt32Array in part.faces[section]:
					check(level.size() <= had and level.size() % 3 == 0, "%s section %d: fewer faces further off" % [who, section])
					had = level.size()
				var last := 0
				for i: int in part.faces[section][0]:
					last = maxi(last, i)
				check(last < points, "%s section %d: faces within the points" % [who, section])
		for section: int in [0, 1, 2, 3, 4, 5, 10, 12, 13, 30, 31, 32, 40, 41]:
			check(d.body.faces.has(section), "%s has section %d" % [who, section])


## Every weapon, tool and shield lies in a hand as itself: the hand on its grip, or behind its middle.
func test_everything_held_has_its_shape() -> void:
	var seen := 0
	for item: Dictionary in GameData.table("items").values():
		var shield: bool = item.get("moveset", "") == "shield"
		if item.id == "wpn_fists" or not (shield or item.get("slot", "") == "main"):
			continue
		seen += 1
		var mesh := Held.shape(item.id)
		check(mesh != null, item.id + " has a shape")
		if mesh == null:
			continue
		var box := mesh.get_aabb()
		check(box.grow(0.03).has_point(Vector3.ZERO), "%s is held at its grip: %s" % [item.id, box])
		if item.get("family", "") == "bow":
			check(box.position.z < -0.15 and box.end.z < 0.25, "%s is held by its wood, its string behind: %s" % [item.id, box])
		var up := box.end.y
		check(up > 0.15 and up < 1.9, "%s reaches %.2f m up" % [item.id, up])
	check(seen > 70, "%d things to hold" % seen)


## GB-GODOT-11: the blow falls in the same frame as the rules, give or take one.
func test_a_blow_falls_when_the_rules_say() -> void:
	var p := Person.new()
	add_child(p)
	p.be(&"isolde")
	p.wait_dressed()
	for item: String in ["wpn_iron_sword", "wpn_ash_staff", "wpn_hunting_bow", "wpn_stone_pick"]:
		p.hold(item, "")
		for blow: StringName in [&"light1", &"light2", &"light3", &"heavy"]:
			var a := p._clip(blow)
			if a == null:
				continue
			var strike := float(a.get_meta(&"strike", -1.0))
			check(strike > 0.0 and strike < 1.0, "%s %s has a moment that counts" % [item, blow])
			p.act(blow, 0.6, 0.25)
			var falls := -1
			for frame: int in range(1, 60):
				p._process(1.0 / 60.0)
				if falls < 0 and p._pose.move != null and p._pose.at >= strike * float(a.get_meta(&"seconds", a.length)) - 0.0001:
					falls = frame
			check(absi(falls - 15) <= 1, "%s %s falls in frame %d, not 15" % [item, blow, falls])
			check(p._pose.move == null, "%s %s ends" % [item, blow])
	p.queue_free()


func _made(who: StringName, code: String) -> PersonBuild:
	var b := PersonBuild.new(who, code)
	b.run()
	return b


func _all(b: PersonBuild) -> int:
	return (b.data.body.joined(b.cut.body)[0].size() + b.data.hair.joined(b.cut.hair)[0].size()) / 3


func _fewest(b: PersonBuild) -> int:
	var n := 0
	for part: Array in [b.data.body.joined(b.cut.body), b.data.hair.joined(b.cut.hair)]:
		var least: int = part[0].size()
		for step: float in part[1]:
			least = mini(least, part[1][step].size())
		n += least
	return n / 3


## In first person: our own two hands, what is equipped in them, and nothing of it otherwise.
func test_own_hands() -> void:
	var p: Player = (load("res://scenes/player.tscn") as PackedScene).instantiate()
	add_child(p)
	p.set_physics_process(false)
	var own: OwnHands = p.camera.get_node("OwnHands")
	p.give_starter()
	await frames(2)
	check(not own.visible, "no hands in the air in third person")
	p.set_first_person(true)
	await frames(30)
	check(own.visible, "hands in first person")
	var shapes := {}
	for n: MeshInstance3D in own.find_children("*", "MeshInstance3D", true, false):
		if n.mesh and n.is_visible_in_tree():
			shapes[n.mesh] = true
			for i in n.mesh.get_surface_count():
				var m := n.get_active_material(i) as BaseMaterial3D
				check(m.use_fov_override and m.use_z_clip_scale, "no wall cuts it, and no chosen view bends it")
	check(shapes.has(Held.shape("wpn_stone_knife")) and shapes.has(Held.shape("arm_stump_shield")), "the knife and the shield we carry")
	check(not (Held.shape("wpn_stone_knife").surface_get_material(0) as BaseMaterial3D).use_fov_override, "a friend's knife is left as it was")
	var low := own.left.position
	p.blocking = true
	await frames(40)
	check(own.left.position.distance_to(low) > 0.1, "the shield comes up")
	p.blocking = false
	await frames(40)
	var still := own.right.position
	p.figure.play_for(&"light1", 0.5, 0.2)
	await frames(12)
	check(own.right.position.z < still.z - 0.1, "a blow goes out")
	await frames(40)
	check(own.right.position.distance_to(still) < 0.05, "and comes back")
	p.figure.hold(&"main", &"")
	await frames(2)
	check(own.visible, "empty hands are still hands")
	p.hp = 0.0
	await frames(2)
	check(not own.visible, "none when we lie there")
	p.queue_free()
