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
	same(Held.shape("arm_home_bronze_shield"), Held.shape("arm_stump_shield"), "the Bronze Round Shield is the modelled round one, as in the web game")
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


func _own(p: Player, wear: Array) -> OwnHands:
	add_child(p)
	p.set_physics_process(false)
	for id: String in wear:
		p.bag.add(id, 1)
		p.bag.equip(p.bag.stacks.size() - 1)
	p.set_first_person(true)
	return p.camera.get_node("OwnHands")


## Every bow has a string that bends to the fingers, with an arrow on it until it is let go.
func test_own_bow() -> void:
	var p: Player = (load("res://scenes/player.tscn") as PackedScene).instantiate()
	var own := _own(p, ["wpn_hunting_bow"])
	await frames(30)
	for id: String in ["wpn_oak_longbow", "wpn_horn_recurve", "wpn_ironwood_warbow", "wpn_ember_bow", "wpn_hunting_bow"]:
		p.figure.hold(&"main", id)
		await frames(3)
		var bow := Held.shape(id) as ArrayMesh
		check(bow.surface_find_by_name("string") >= 0, id + " has a string of its own")
		check(own._string[0].visible and own._weapon.mesh.get_surface_count() == bow.get_surface_count() - 1, id + ": the straight one is not drawn with it")
		check(own._top.y - own._foot.y > 0.8, id + " is strung from tip to tip")
		check(not own._arrow.visible, "no arrow at rest")
	var long := func() -> float: return own._string[0].scale.y + own._string[1].scale.y
	var rest: float = long.call()
	p.figure.play_for(&"light1", 0.5, 0.25)
	await frames(13)
	check(own._arrow.visible, "an arrow on the string")
	check(long.call() > rest + 0.03, "the string is drawn back")
	check(own._arrow.basis.z.dot(Vector3.FORWARD) > 0.8, "the arrow points ahead")
	await frames(6)
	check(not own._arrow.visible, "and is gone when it is let go")
	await frames(30)
	check(absf(long.call() - rest) < 0.02, "the string is straight again")
	p.figure.hold(&"main", &"wpn_stone_knife")
	await frames(3)
	check(not own._string[0].visible and not own._arrow.visible, "a knife has no string")
	p.queue_free()


## The shield tells how the guard stands: a glint while a blow would be parried, cracks as breath runs out, and it breaks.
func test_own_guard() -> void:
	var p: Player = (load("res://scenes/player.tscn") as PackedScene).instantiate()
	var own := _own(p, ["wpn_stone_knife", "arm_stump_shield"])
	var ahead := p.global_position + p.forward() * 2.0
	await frames(30)
	check(own._drawn == 0, "nothing shines at rest")
	p.blocking = true
	p.block_time = 0.05
	await frames(2)
	check(own._drawn == 2, "a glint while a blow would be parried")
	check(p.take_hit(10, ahead) == "parry", "it is")
	await frames(2)
	check(own._motes.size() == 20, "a parry throws sparks")
	p.block_time = 1.0
	await frames(40)
	check(own._motes.is_empty() and own._drawn == 2, "then the blade glints: strike now")
	await frames(20)
	check(own._drawn == 0, "until the moment is over")
	check(p.take_hit(10, ahead) == "block", "a late guard blocks")
	await frames(2)
	check(own._motes.size() == 7, "with a few sparks")
	p.stamina = p.progress.max_stamina() * 0.2
	await frames(40)
	var some := own._drawn
	p.stamina = p.progress.max_stamina() * 0.05
	await frames(30)
	check(some > 0 and own._drawn > some, "it cracks further and further as breath runs out")
	var up := own.left.position
	check(p.take_hit(10, ahead) == "block", "the last breath")
	await frames(20)
	check(own._motes.size() > 0 and own._motes[0].colour == Color(own._rules.EMBER), "it breaks in embers")
	check(own.left.position.x < up.x - 0.1, "and is flung wide")
	check(own._drawn <= int(own._rules.CAP), "never more than there is room for")
	p.blocking = false
	p.stamina = p.progress.max_stamina()
	await frames(80)
	check(own._drawn == 0, "nothing of it stays")
	p.queue_free()


## From behind: the blade leaves light where it cut, the guard cracks and breaks, a parry glints until it is answered.
func test_marks_from_behind() -> void:
	var p: Player = (load("res://scenes/player.tscn") as PackedScene).instantiate()
	_own(p, ["wpn_iron_sword", "arm_oak_shield"])
	p.set_first_person(false)
	p.figure.person.wait_dressed()
	var marks: HeroMarks = p.figure.get_node("HeroMarks")
	var ahead := p.global_position + p.forward() * 2.0
	await frames(5)
	check(not marks._air.visible and not marks._mark.visible, "nothing at rest")
	p.figure.play_for(&"light1", Player.SWING_TIME, Player.HIT_AT)
	var most := 0
	var far := 0.0
	var lit := 0
	for i in 60:
		await frames(1)
		most = maxi(most, marks._ages.size())
		if marks._arc.visible:
			lit += 1
			check(lit > 1 or absf(i / 60.0 - Player.HIT_AT) < 0.05, "the arc flashes as the blow lands")
		if marks._ages.size() > 1:
			far = maxf(far, marks._swept[1].distance_to(marks._swept[3]))
	check(most >= 6 and most <= HeroMarks.POINTS, "a sword leaves a trail of %d" % most)
	check(far > 0.05, "along the way its point went")
	check(not marks._air.visible, "which fades")
	check(lit >= 8 and lit <= 11, "the arc is seen for %d frames" % lit)
	check(absf(absf(marks._arc_size.x) - float(GameData.item("wpn_iron_sword").range) * 0.8) < 0.01, "as wide as the sword reaches")
	check(marks._point.length() > 0.5 and marks._point.length() < 1.3, "the point of a sword is %.2f from the hand" % marks._point.length())
	for quiet: Array in [["wpn_iron_sword", &"mine"], ["wpn_hunting_bow", &"light1"], ["", &"light1"]]:
		p.figure.person.hold(quiet[0], "")
		p.figure.play_for(quiet[1], Player.SWING_TIME, Player.HIT_AT)
		await frames(12)
		check(marks._ages.is_empty() and not marks._arc.visible, "no trail for %s with '%s'" % [quiet[1], quiet[0]])
	p.figure.stop()
	var body := p.figure.person
	body.hold("wpn_iron_sword", "arm_oak_shield")
	body.guard(true) # Player says so while it runs; here it stands still
	p.blocking = true
	await frames(40)
	var low := body.hand_r.global_position.y
	p.block_time = 0.05
	check(p.take_hit(10, ahead) == "parry", "a parry")
	await frames(2)
	check(marks._mark.visible and marks._mark.position == HeroMarks.SWORD, "glints over the sword")
	p._answer = 0.5
	await frames(20)
	check(body.hand_r.global_position.y > low + 0.4, "and the sword is drawn back over the shoulder")
	p._answer = 0.0
	await frames(30)
	check(absf(body.hand_r.global_position.y - low) < 0.1, "and down again")
	var shield := body.strap.global_position
	check(not marks._mark.visible, "until it is answered")
	p.block_time = 1.0
	p.stamina = p.progress.max_stamina() * 0.3
	await frames(2)
	var some := marks._mark.mesh.get_faces().size()
	p.stamina = p.progress.max_stamina() * 0.05
	await frames(20)
	check(body.strap.global_position.y < shield.y - 0.03, "a tired guard sinks")
	check(marks._mark.visible and marks._mark.mesh.get_faces().size() > some, "a tired guard cracks further and further")
	check(p.take_hit(10, ahead) == "block", "the last breath")
	await frames(2)
	check(marks._broken > 0.0 and p.figure.act == &"guard_break", "it breaks, and they reel")
	await frames(14)
	check(body._pose.open > 0.9 and body.strap.global_position.distance_to(shield) > 0.25, "with the shield flung wide")
	p.blocking = false
	p.stamina = p.progress.max_stamina()
	await frames(80)
	check(not marks._mark.visible and not body._pose._braced(), "nothing of it stays")
	p.set_first_person(true)
	p.figure.play_for(&"light1", Player.SWING_TIME, Player.HIT_AT)
	await frames(12)
	check(marks._ages.is_empty() and not marks._arc.visible, "OwnHands has first person")
	p.queue_free()


## The weapon that is put away hangs on the back; which one is as in the browser game (hotbar.test.ts).
func test_the_other_weapon_is_on_the_back() -> void:
	for c: Array in [
		[["wpn_iron_axe", "wpn_iron_sword"], "wpn_fists", "wpn_iron_sword"],
		[["wpn_iron_sword", "wpn_fists", "wpn_steel_sword"], "wpn_iron_sword", "wpn_steel_sword"],
		[["wpn_iron_axe", "wpn_iron_pick"], "wpn_fists", "wpn_iron_axe"],
		[["wpn_iron_sword", "wpn_iron_mace"], "", "wpn_iron_sword"],
		[["cons_bandage", "arm_oak_shield"], "wpn_iron_sword", ""],
	]:
		check(HeroFigure.on_back(c[0], c[1]) == c[2], "%s beside %s" % [c[2], c[1]])
	var p: Player = (load("res://scenes/player.tscn") as PackedScene).instantiate()
	add_child(p)
	p.set_physics_process(false)
	var body := p.figure.person
	p.bag.stacks.clear()
	for id: String in ["wpn_iron_pick", "wpn_iron_sword"]:
		p.bag.add(id, 1)
	p.bag.equip(0)
	check(body._main == "wpn_iron_pick" and body._away == "wpn_iron_sword", "a pick in hand, the sword on the back")
	await frames(5)
	var at := p.figure.to_local(body._away_thing.global_position)
	check(at.distance_to(Person.STOWED) < 0.15, "behind the right shoulder: %s" % at)
	p.swap()
	check(body._main == "wpn_iron_sword" and body._away == "wpn_iron_pick", "and the other way round")
	p.figure.be({"who": "hallam"})
	check(is_instance_valid(body._away_thing) and body._away_thing.name == "wpn_iron_pick", "it stays with whoever they become")
	p.bag.stacks.clear()
	p.bag.add("wpn_iron_sword", 1)
	p.bag.equip(0)
	check(body._away == "" and body._away_thing == null, "nothing there with one weapon")
	p.queue_free()


## Whoever is chosen is there at once, after a reload, and on a friend's console.
func test_the_chosen_hero_lasts() -> void:
	var make := func() -> Player:
		var p: Player = (load("res://scenes/player.tscn") as PackedScene).instantiate()
		add_child(p)
		return p
	var p: Player = make.call()
	check(p.figure.person.who == &"hallam" and p.to_data().look == {}, "nobody chosen is Hallam")
	for who: StringName in PersonLook.CAST:
		p.be({"who": who})
		check(p.figure.person.who == who and p.to_data().look == PersonLook.CAST[who], "%s, by name" % who)
		var kept: Dictionary = JSON.parse_string(JSON.stringify(p.to_data()))
		var q: Player = make.call()
		q.from_data(kept)
		check(q.figure.person.who == who and q.to_data().look == p.to_data().look, "%s after a reload" % who)
		var told := Friend.dress_of(q.figure.look, q.bag)
		check(Friend.can_wear(told) and Array(told[0]) == Friend.LOOK.map(func(k: String) -> int: return PersonLook.CAST[who][k]), "%s for a friend" % who)
		q.free()
	p.be({"who": "isolde", "hairColor": 1, "beard": 1})
	check(p.figure.person.who == &"isolde" and p.figure.look.hairColor == 1 and p.figure.look.beard == 0, "their colours can be changed, not who they are")
	for bad: Variant in [null, "isolde", [], {"body": "x"}, {"who": 7}, {"skin": -99999}]:
		var d := p.to_data()
		d.look = bad
		p.from_data(d)
		check(PersonLook.PEOPLE.has(p.figure.person.who), "a damaged look (%s) is somebody" % str(bad))
	var old := p.to_data()
	old.erase("look")
	p.from_data(old)
	check(p.figure.person.who == &"hallam", "a journey from before looks were kept")
	p.free()


## The foot that bears them stays where it stands, at any speed they go.
func test_feet_do_not_slide() -> void:
	var f := HeroFigure.new()
	add_child(f)
	while not f.ready_to_show():
		await frames(1)
	var body := f.person.skeleton
	for speed: float in [1.4, GameData.walk_speed, GameData.sprint_speed]:
		f.set_move(speed, 0.0)
		var slid := 0.0
		var n := 0
		var was: Array[Vector3] = []
		for i in 180:
			f.position.z += speed / 60.0
			await frames(1)
			var now: Array[Vector3] = []
			for side: String in ["Left", "Right"]:
				now.append(body.global_transform * body.get_bone_global_pose(body.find_bone(side + "ToeBase")).origin)
			if i > 60:
				var low := 0 if now[0].y < now[1].y else 1
				if now[low].y < 0.05:
					slid += absf(now[low].z - was[low].z) * 60.0
					n += 1
			was = now
		print("speed %.1f: the standing foot moves %.2f m/s over %d frames" % [speed, slid / maxi(1, n), n])
		check(n > 20 and slid / n < speed * 0.25, "at %.1f m/s" % speed)
	f.queue_free()


## "The edge glows when it is swung": cold at rest, hot at the blow, cold again; no other weapon, and not on the back.
func test_the_emberite_edge() -> void:
	var f := HeroFigure.new({"who": "hallam"})
	add_child(f)
	f.person.wait_dressed()
	f.hold(&"hand_r", EmberEdge.OF)
	await frames(2)
	var edge := f.person.in_hand().edge
	check(edge != null and not edge.visible, "cold in a resting hand")
	f.play_for(&"light1", 0.4, 0.2)
	await frames(12)
	check(edge.visible and edge.heat == 1.0, "hot when the blow falls")
	await frames(50)
	check(not edge.visible, "and cold again")
	f.play_for(&"dodge", 0.4)
	await frames(6)
	check(not edge.visible, "a roll is no swing")
	f.hold(&"hand_r", "wpn_steel_greatsword")
	await frames(2)
	check(f.person.in_hand().edge == null, "steel stays steel")
	f.free()
	var p: Player = (load("res://scenes/player.tscn") as PackedScene).instantiate()
	var own := _own(p, [EmberEdge.OF])
	await frames(30)
	check(own._edge != null and not own._edge.visible, "cold in our own hands")
	p.figure.play_for(&"light1", 0.4, 0.2)
	await frames(12)
	check(own._edge.visible, "and hot in the swing")
	p.free()
