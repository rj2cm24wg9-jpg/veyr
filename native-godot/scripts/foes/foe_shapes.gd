class_name FoeShapes
## The greybox bodies of the common foes: one shape for each family, cut and coloured for each kind. A body is at most seven
## pieces (trunk, head or arms, legs); each piece is one mesh with its colours in it, made once and shared by all of a kind.

const EYES := Color("ffb45e")

## family, and what sets the kind apart. `tall` is how high the family's shape stands before it is scaled to the kind.
const LOOK := {
	"goblin": {"family": "small", "skin": Color("7c8a4e"), "cloth": Color("5e4636"), "arms": "dagger", "ears": 0.32},
	"redcap": {"family": "small", "skin": Color("8a7a52"), "cloth": Color("4a3a34"), "arms": "club", "ears": 0.2, "hat": Color("8e2f35"), "bulk": 1.35},
	"soldier": {"family": "small", "skin": Color("c9a27a"), "cloth": Color("8e2f35"), "arms": "spear", "hat": Color("2a2430"), "metal": Color("b08a3e")},
	"bandit": {"family": "folk", "skin": Color("b98a68"), "cloth": Color("5d4a36"), "arms": "sword", "hood": Color("3f3a30")},
	"deserter": {"family": "folk", "skin": Color("a87c60"), "cloth": Color("5a4a5c"), "arms": "spear", "helm": Color("7d7480"), "bulk": 1.1},
	"kennelmaster": {"family": "folk", "skin": Color("a06f58"), "cloth": Color("4a3328"), "arms": "club", "hood": Color("5a4334"), "bulk": 1.45},
	"warlord": {"family": "folk", "skin": Color("6b7a48"), "cloth": Color("3a3038"), "arms": "axe", "helm": Color("6a5f66"), "bulk": 1.55, "horns": true},
	"witch": {"family": "folk", "skin": Color("8f9a78"), "cloth": Color("3c3450"), "arms": "", "hood": Color("2f2840"), "robe": true},
	"necromancer": {"family": "folk", "skin": Color("b8ac90"), "cloth": Color("2c2834"), "arms": "staff", "hood": Color("221e2c"), "robe": true, "eyes": Color("6aff9a")},
	"black_guard": {"family": "folk", "skin": Color("3a343e"), "cloth": Color("2f2a34"), "arms": "sword", "helm": Color("4a4450"), "shield": Color("3a2e30"), "bulk": 1.2},
	"keep_knight": {"family": "folk", "skin": Color("4a4450"), "cloth": Color("5a5260"), "arms": "greatsword", "helm": Color("6c6472"), "bulk": 1.35},
	"undead_knight": {"family": "folk", "skin": Color("c8bc9c"), "cloth": Color("4a4238"), "arms": "greatsword", "helm": Color("6a5a48"), "shield": Color("4a3a30"), "bulk": 1.3, "horns": true, "eyes": Color("8ad8c8")},
	"standard_bearer": {"family": "folk", "skin": Color("c8bc9c"), "cloth": Color("5a2c30"), "arms": "banner", "helm": Color("6a5a48"), "bulk": 1.35, "eyes": Color("8ad8c8")},
	"grave_confessor": {"family": "folk", "skin": Color("cabf9f"), "cloth": Color("8a7c68"), "arms": "staff", "hood": Color("9a8f7a"), "robe": true, "bulk": 1.2, "eyes": Color("d8f0ff")},
	"skeleton": {"family": "dead", "skin": Color("d8cbb0"), "cloth": Color("5a4a40"), "arms": "sword"},
	"crypt_dead": {"family": "dead", "skin": Color("b8a888"), "cloth": Color("4a4450"), "arms": "sword", "helm": Color("6a5a48")},
	"skel_archer": {"family": "dead", "skin": Color("d8cbb0"), "cloth": Color("4a5238"), "arms": "bow", "hood": Color("4a5238")},
	"zombie": {"family": "dead", "skin": Color("7f8a68"), "cloth": Color("4e4238"), "arms": "", "fleshy": true},
	"drowned": {"family": "dead", "skin": Color("6f8a88"), "cloth": Color("2f4038"), "arms": "", "fleshy": true, "eyes": Color("9fe0d0")},
	"ghost": {"family": "ghost", "cloth": Color("b8d8d0"), "eyes": Color("8ad8c8")},
	"wraith": {"family": "ghost", "cloth": Color("4a4a68"), "eyes": Color("9fb8ff")},
	"wolf": {"family": "beast", "coat": Color("6e6468"), "belly": Color("a89a88"), "tail": 0.5, "ears": 0.13, "snout": 0.24},
	"hound": {"family": "beast", "coat": Color("6a4a34"), "belly": Color("8a6a4c"), "tail": 0.35, "ears": 0.09, "snout": 0.2},
	"blackwolf": {"family": "beast", "coat": Color("2e2a34"), "belly": Color("4a4450"), "tail": 0.55, "ears": 0.14, "snout": 0.26, "girth": 1.1},
	"kennel_hound": {"family": "beast", "coat": Color("4a3a38"), "belly": Color("6a5048"), "tail": 0.25, "ears": 0.08, "snout": 0.22, "girth": 1.2, "collar": Color("b08a3e")},
	"warg": {"family": "beast", "coat": Color("4a4038"), "belly": Color("6a5a48"), "tail": 0.5, "ears": 0.14, "snout": 0.28, "girth": 1.25, "mane": true},
	"gravewolf": {"family": "beast", "coat": Color("a89c88"), "belly": Color("6a6258"), "tail": 0.4, "ears": 0.12, "snout": 0.26, "girth": 0.8, "eyes": Color("8ad8c8")},
	"deer": {"family": "beast", "coat": Color("8a6240"), "belly": Color("cdb890"), "tail": 0.1, "ears": 0.14, "snout": 0.18, "leg": 0.62, "neck": 0.42, "girth": 0.75, "antlers": true, "eyes": Color("2a2430")},
	"rabbit": {"family": "beast", "coat": Color("9a8468"), "belly": Color("d8cbb0"), "tail": 0.0, "ears": 0.42, "snout": 0.06, "leg": 0.28, "girth": 1.35, "short": 0.62, "eyes": Color("2a2430")},
	"mouse": {"family": "beast", "coat": Color("a9643c"), "belly": Color("b08a3e"), "tail": 0.6, "ears": 0.3, "snout": 0.2, "leg": 0.22, "girth": 1.2, "short": 0.75},
	"boar": {"family": "beast", "coat": Color("4a3a30"), "belly": Color("5e4a3c"), "tail": 0.12, "ears": 0.12, "snout": 0.3, "leg": 0.36, "girth": 1.6, "tusks": true, "mane": true},
	"bear": {"family": "beast", "coat": Color("4c3628"), "belly": Color("5e4634"), "tail": 0.06, "ears": 0.1, "snout": 0.2, "leg": 0.42, "girth": 1.75},
	"horse": {"family": "beast", "coat": Color("a88c66"), "belly": Color("7a2c30"), "tail": 0.45, "ears": 0.1, "snout": 0.42, "leg": 0.6, "neck": 0.4, "mane": true, "rockers": true},
	"croc": {"family": "beast", "coat": Color("4a5238"), "belly": Color("8a8a5c"), "tail": 1.3, "ears": 0.0, "snout": 0.8, "leg": 0.3, "girth": 1.5, "long": 1.9, "flat": true},
	"spider": {"family": "spider", "coat": Color("3a3038"), "belly": Color("8e5a3c")},
	"cave_spider": {"family": "spider", "coat": Color("5a4c44"), "belly": Color("9a8a70")},
	"spiderling": {"family": "spider", "coat": Color("6a5a50"), "belly": Color("a88a64")},
	"broodmother": {"family": "spider", "coat": Color("2a2430"), "belly": Color("6a7a3c"), "brood": true},
	"bat": {"family": "bat", "coat": Color("4a3a44"), "belly": Color("7a5058")},
	"cave_bat": {"family": "bat", "coat": Color("5c5048"), "belly": Color("7e6a5c")},
	"ooze": {"family": "ooze", "coat": Color("7a9a48"), "belly": Color("a8c070")},
	"oozeling": {"family": "ooze", "coat": Color("8aa850"), "belly": Color("b0c878")},
}

static var _made: Dictionary = {}
static var _paint: StandardMaterial3D
static var _thin: StandardMaterial3D
static var _flash: StandardMaterial3D


static func look(kind: String) -> Dictionary:
	return LOOK.get(kind, LOOK.bandit)


## The pieces of a kind: [[mesh, where it hangs], ...] in the family's order, or null for one it has not.
static func pieces(kind: String) -> Array:
	if not _made.has(kind):
		var o := look(kind)
		match String(o.family):
			"beast": _made[kind] = _beast(o)
			"spider": _made[kind] = _spider(o)
			"bat": _made[kind] = _bat(o)
			"ghost": _made[kind] = _ghost(o)
			"ooze": _made[kind] = _ooze(o)
			_: _made[kind] = _folk(o)
	return _made[kind]


## How tall the family's shape stands before it is scaled.
static func tall(kind: String) -> float:
	var o := look(kind)
	match String(o.family):
		"small": return 1.45
		"beast": return (float(o.get("leg", 0.5)) + 0.35 * float(o.get("girth", 1.0)) + float(o.get("neck", 0.12)))
		"spider": return 0.95
		"bat": return 1.95
		"ghost": return 1.9
		"ooze": return 1.0
	return 1.85


static func flash() -> StandardMaterial3D:
	if _flash == null:
		_flash = StandardMaterial3D.new()
		_flash.albedo_color = Color(1.0, 0.86, 0.68, 0.6)
		_flash.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_flash.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return _flash


# ------------------------------------------------------------------ families

## Two legs, two arms: trunk, right arm, left arm, right leg, left leg. The right hand is at -X.
static func _folk(o: Dictionary) -> Array:
	var small: bool = o.family == "small"
	var dead: bool = o.family == "dead" and not o.get("fleshy", false)
	var w := float(o.get("bulk", 1.0)) * (0.62 if dead else 1.0)
	var skin: Color = o.skin
	var cloth: Color = o.cloth
	var hip := 0.42 if small else 0.86
	var chest := 0.98 if small else 1.42
	var metal: Color = o.get("metal", Kit.STONE)
	var t: Array = [
		[Kit.tube(0.25 * w, 0.2 * w, chest - hip, 9), _at(0, (chest + hip) / 2, 0), cloth],
		[Kit.tube(0.22 * w, 0.24 * w, 0.09, 9), _at(0, hip + 0.08, 0), Kit.GOLD.darkened(0.35)],
		[Kit.ball(0.21 if small else 0.155), _at(0, chest + (0.2 if small else 0.2), 0.02), skin],
	]
	var top := chest + 0.2
	if o.get("robe", false):
		t.append([Kit.tube(0.22 * w, 0.42 * w, hip + 0.1, 10), _at(0, (hip + 0.1) / 2, 0), cloth.darkened(0.12)])
	else:
		t.append([Kit.tube(0.23 * w, 0.29 * w, 0.24, 9), _at(0, hip - 0.04, 0), cloth.darkened(0.2)])
	if dead:
		for i in 3:
			t.append([Kit.box(Vector3(0.4, 0.035, 0.28)), _at(0, chest - 0.1 - i * 0.13, 0.03), skin])
	else:
		for s: float in [-1.0, 1.0]:
			t.append([Kit.ball(0.12 * w), _at(s * 0.25 * w, chest - 0.04, 0), metal if o.has("helm") else cloth.lightened(0.1)])
	if o.has("ears"):
		for s: float in [-1.0, 1.0]:
			t.append([Kit.tube(0.0, 0.07, float(o.ears), 5), _at(s * (0.17 + float(o.ears) / 2), top + 0.04, 0, Vector3(0, 0, -s * 1.3)), skin])
	if o.has("hat"):
		t.append([Kit.tube(0.05 if small and o.skin == LOOK.redcap.skin else 0.19, 0.22, 0.3, 8), _at(0, top + 0.24, 0), o.hat])
	if o.has("hood"):
		t.append([Kit.tube(0.02, 0.23, 0.4, 9), _at(0, top + 0.1, -0.05), o.hood])
	if o.has("helm"):
		t.append([Kit.tube(0.1, 0.19, 0.24, 9), _at(0, top + 0.07, -0.01), o.helm])
		t.append([Kit.box(Vector3(0.04, 0.2, 0.05)), _at(0, top - 0.02, 0.18), o.helm])
	if o.has("horns"):
		for s: float in [-1.0, 1.0]:
			t.append([Kit.tube(0.0, 0.05, 0.32, 5), _at(s * 0.24, top + 0.2, 0, Vector3(0, 0, -s * 0.7)), Kit.BONE])
	var eyes := _eyes(0.075, top + (0.03 if small else 0.0), 0.19 if small else 0.15, 0.032 if small else 0.024)
	var reach := 0.48 if small else 0.62
	var arm := func(s: float, more: Array) -> Array:
		var a: Array = [
			[Kit.tube(0.075 * w, 0.055 * w, reach, 7), _at(0, -reach / 2, 0), skin if dead else cloth.darkened(0.08)],
			[Kit.ball(0.07), _at(0, -reach, 0), skin],
		]
		a.append_array(more)
		return [_mesh(a), Vector3(s * 0.31 * w, chest - 0.06, 0)]
	var held: Array = []
	var hand := -reach
	var steel := Color("8f8890")
	match String(o.get("arms", "")):
		"dagger": held = [[Kit.box(Vector3(0.035, 0.07, 0.42)), _at(0, hand, 0.26), Kit.BONE]]
		"sword": held = [[Kit.box(Vector3(0.035, 0.08, 0.82)), _at(0, hand, 0.5), steel], [Kit.box(Vector3(0.2, 0.05, 0.05)), _at(0, hand, 0.1), Kit.COPPER]]
		"greatsword": held = [[Kit.box(Vector3(0.05, 0.13, 1.25)), _at(0, hand, 0.72), steel], [Kit.box(Vector3(0.34, 0.06, 0.06)), _at(0, hand, 0.1), Kit.GOLD]]
		"club": held = [[Kit.tube(0.13, 0.04, 0.8, 7), _at(0, hand, 0.42, Vector3(PI / 2, 0, 0)), Kit.TIMBER], [Kit.ball(0.13), _at(0, hand, 0.8), Kit.STONE]]
		"axe": held = [[Kit.tube(0.03, 0.035, 1.1, 6), _at(0, hand, 0.4, Vector3(PI / 2, 0, 0)), Kit.TIMBER], [Kit.box(Vector3(0.05, 0.5, 0.3)), _at(0, hand + 0.05, 0.86), steel]]
		"spear": held = [[Kit.tube(0.025, 0.025, 1.5, 6), _at(0, hand, 0.35, Vector3(PI / 2, 0, 0)), Kit.TIMBER], [Kit.tube(0.0, 0.055, 0.26, 5), _at(0, hand, 1.2, Vector3(PI / 2, 0, 0)), steel]]
		"staff": held = [[Kit.tube(0.03, 0.03, 1.6, 6), _at(0, hand + 0.1, 0.05), Kit.TIMBER], [Kit.ball(0.09), _at(0, hand + 0.95, 0.05), o.get("eyes", EYES)]]
		"banner": held = [[Kit.tube(0.03, 0.03, 2.6, 6), _at(0, hand + 0.6, 0.05), Kit.TIMBER], [Kit.box(Vector3(0.05, 0.9, 0.6)), _at(0, hand + 1.4, -0.28), Color("7a2c30")]]
	var left: Array = []
	if o.has("shield"):
		left = [[Kit.box(Vector3(0.5, 0.75, 0.07)), _at(0.05, hand + 0.12, 0.16), o.shield], [Kit.ball(0.09), _at(0.05, hand + 0.12, 0.2), Kit.COPPER]]
	elif o.get("arms", "") == "bow":
		left = [[Kit.tube(0.02, 0.03, 0.6, 5), _at(0, hand + 0.27, 0.08, Vector3(-0.35, 0, 0)), Kit.TIMBER], [Kit.tube(0.03, 0.02, 0.6, 5), _at(0, hand - 0.27, 0.08, Vector3(0.35, 0, 0)), Kit.TIMBER]]
	var leg := func(s: float) -> Array:
		if o.get("robe", false):
			return [null, Vector3.ZERO]
		return [_mesh([
			[Kit.tube(0.095 * w, 0.07 * w, hip, 7), _at(0, -hip / 2, 0), skin if dead else cloth.darkened(0.35)],
			[Kit.box(Vector3(0.13, 0.09, 0.25)), _at(0, -hip + 0.05, 0.05), Kit.SOOT],
		]), Vector3(s * 0.12 * w, hip, 0)]
	return [[_mesh(t, eyes, o.get("eyes", EYES)), Vector3.ZERO], arm.call(-1.0, held), arm.call(1.0, left), leg.call(-1.0), leg.call(1.0)]


## Four legs: trunk, head, then the legs, front right, front left, back right, back left.
static func _beast(o: Dictionary) -> Array:
	var coat: Color = o.coat
	var g := 0.2 * float(o.get("girth", 1.0))
	var leg := float(o.get("leg", 0.5))
	var half := 0.42 * float(o.get("long", 1.0)) * float(o.get("short", 1.0))
	var neck := float(o.get("neck", 0.12))
	var y := leg + g * 0.55
	var squash := 0.6 if o.get("flat", false) else 1.0
	var t: Array = [
		[Kit.ball(1.0), Transform3D(Basis.from_scale(Vector3(g * 1.05, g * 1.12 * squash, half * 0.75)), Vector3(0, y + 0.02, half * 0.35)), coat],
		[Kit.ball(1.0), Transform3D(Basis.from_scale(Vector3(g * 0.95, g * 0.98 * squash, half * 0.8)), Vector3(0, y, -half * 0.4)), coat.darkened(0.06)],
		[Kit.ball(1.0), Transform3D(Basis.from_scale(Vector3(g * 0.8, g * 0.7 * squash, half * 0.95)), Vector3(0, y - g * 0.4 * squash, 0)), o.belly],
	]
	var tail := float(o.tail)
	if tail > 0.0:
		var low := 1.35 if o.get("flat", false) else 0.95
		t.append([Kit.tube(0.02, 0.07 * (1.8 if o.get("flat", false) else 1.0), tail, 6), _at(0, y, -half - tail * 0.42, Vector3(-PI / 2 - (0.0 if low > 1.0 else 0.45), 0, 0)), coat.darkened(0.12)])
	if o.get("mane", false):
		t.append([Kit.box(Vector3(0.07, 0.16, half * 1.5)), _at(0, y + g * 1.05, half * 0.15), coat.darkened(0.35)])
	if o.has("collar"):
		t.append([Kit.tube(g * 0.75, g * 0.75, 0.07, 9), _at(0, y + g * 0.4, half * 0.95, Vector3(1.1, 0, 0)), o.collar])
	if o.get("rockers", false):
		for s: float in [-1.0, 1.0]:
			t.append([Kit.box(Vector3(0.07, 0.07, half * 3.2)), _at(s * g * 0.75, 0.05, 0), Color("8e2f35")])
	# the head hangs from the shoulders, so it can go down to graze and up to stare
	var h := 0.13 + g * 0.2
	var hy := neck + h * 0.5
	var hz := 0.1 + neck * 0.55
	var s0 := float(o.snout)
	var head: Array = [
		[Kit.tube(h * 0.75, g * 0.75, maxf(neck * 1.5, 0.2), 8), _at(0, hy * 0.45, hz * 0.4, Vector3(0.7, 0, 0)), coat],
		[Kit.ball(h), _at(0, hy, hz), coat],
		[Kit.tube(h * 0.45, h * 0.72, s0, 7), _at(0, hy - h * 0.2, hz + h * 0.55 + s0 * 0.4, Vector3(PI / 2, 0, 0)), coat.lightened(0.08)],
		[Kit.ball(h * 0.28), _at(0, hy - h * 0.1, hz + h * 0.55 + s0 * 0.88), Kit.SOOT],
	]
	var ears := float(o.ears)
	if ears > 0.0:
		for s: float in [-1.0, 1.0]:
			head.append([Kit.tube(0.0, 0.05 + ears * 0.08, ears, 5), _at(s * h * 0.6, hy + h * 0.6 + ears * 0.4, hz - h * 0.2, Vector3(-0.2, 0, -s * 0.25)), coat.darkened(0.2)])
	if o.get("antlers", false):
		for s: float in [-1.0, 1.0]:
			head.append([Kit.tube(0.012, 0.025, 0.42, 5), _at(s * 0.13, hy + h + 0.16, hz - 0.08, Vector3(-0.3, 0, -s * 0.55)), Kit.BONE])
			head.append([Kit.tube(0.008, 0.02, 0.22, 5), _at(s * 0.2, hy + h + 0.2, hz + 0.03, Vector3(0.7, 0, -s * 0.4)), Kit.BONE])
	if o.get("tusks", false):
		for s: float in [-1.0, 1.0]:
			head.append([Kit.tube(0.0, 0.025, 0.16, 5), _at(s * h * 0.6, hy - h * 0.1, hz + h + s0 * 0.5, Vector3(0.3, 0, -s * 0.4)), Kit.BONE])
	var legs: Array = []
	for z: float in [half * 0.62, -half * 0.72]:
		for s: float in [-1.0, 1.0]:
			legs.append([_mesh([
				[Kit.tube(0.075 * maxf(g * 4.0, 0.8), 0.04 * maxf(g * 4.0, 0.8), leg, 6), _at(0, -leg / 2, 0), coat.darkened(0.12)],
				[Kit.box(Vector3(0.09, 0.05, 0.13) * maxf(g * 4.0, 0.8)), _at(0, -leg + 0.025, 0.02), Kit.SOOT],
			]), Vector3(s * g * 0.68, leg, z)])
	return [[_mesh(t), Vector3.ZERO], [_mesh(head, _eyes(h * 0.55, hy + h * 0.3, hz + h * 0.72, h * 0.2), o.get("eyes", EYES)), Vector3(0, y + g * 0.2, half * 0.8)]] + legs


## Eight legs in four pairs that step in turn: trunk, nothing, then the pairs.
static func _spider(o: Dictionary) -> Array:
	var coat: Color = o.coat
	var t: Array = [
		[Kit.ball(0.3), _at(0, 0.5, 0.12), coat],
		[Kit.ball(1.0), Transform3D(Basis.from_scale(Vector3(0.44, 0.38, 0.52)), Vector3(0, 0.62, -0.5)), o.belly],
		[Kit.box(Vector3(0.12, 0.05, 0.62)), _at(0, 0.99, -0.5), coat],
		[Kit.ball(0.17), _at(0, 0.46, 0.4), coat.darkened(0.2)],
	]
	for s: float in [-1.0, 1.0]:
		t.append([Kit.tube(0.0, 0.04, 0.22, 5), _at(s * 0.07, 0.32, 0.54, Vector3(PI, 0, 0)), Kit.BONE])
	if o.get("brood", false):
		for i in 7:
			t.append([Kit.ball(0.12), _at(sin(i * 0.9) * 0.36, 0.82 + 0.1 * cos(i * 1.7), -0.5 + cos(i * 0.9) * 0.36), Kit.BONE])
	var out: Array = [[_mesh(t, _eyes(0.07, 0.54, 0.54, 0.035) + _eyes(0.12, 0.6, 0.48, 0.024), Color("ff5a3c")), Vector3.ZERO], [null, Vector3.ZERO]]
	for i in 4:
		var legs: Array = []
		for s: float in [-1.0, 1.0]:
			var a := -0.75 + i * 0.5
			var way := Vector3(s * cos(a), 0, sin(a))
			var knee := way * 0.55 + Vector3(0, 0.42, 0)
			legs.append([Kit.tube(0.035, 0.05, knee.length(), 5), _along(Vector3.ZERO, knee), coat])
			legs.append([Kit.tube(0.012, 0.035, 1.05, 5), _along(way * 1.02 + Vector3(0, -0.46, 0), knee), coat.darkened(0.2)])
		out.append([_mesh(legs), Vector3(0, 0.46, 0.1)])
	return out


## Trunk, right wing, left wing. It hangs in the air.
static func _bat(o: Dictionary) -> Array:
	var coat: Color = o.coat
	var y := 1.5
	var t: Array = [
		[Kit.ball(1.0), Transform3D(Basis.from_scale(Vector3(0.15, 0.17, 0.26)), Vector3(0, y, 0)), coat],
		[Kit.ball(0.13), _at(0, y + 0.1, 0.26), coat.lightened(0.05)],
	]
	for s: float in [-1.0, 1.0]:
		t.append([Kit.tube(0.0, 0.06, 0.22, 5), _at(s * 0.08, y + 0.27, 0.24, Vector3(0, 0, -s * 0.3)), coat])
	var out: Array = [[_mesh(t, _eyes(0.05, y + 0.13, 0.37, 0.025), EYES), Vector3.ZERO]]
	for s: float in [-1.0, 1.0]:
		out.append([_mesh([
			[Kit.box(Vector3(0.42, 0.025, 0.4)), _at(s * 0.21, 0, 0), o.belly],
			[Kit.box(Vector3(0.44, 0.02, 0.28)), _at(s * 0.6, 0, -0.04, Vector3(0, s * 0.25, 0)), o.belly.darkened(0.15)],
			[Kit.tube(0.02, 0.025, 0.85, 5), _at(s * 0.42, 0.02, 0.19, Vector3(0, 0, PI / 2)), coat],
		]), Vector3(s * 0.1, y + 0.05, 0)])
	return out


## Trunk and two sleeves, thin enough to see through.
static func _ghost(o: Dictionary) -> Array:
	var c: Color = o.cloth
	var t: Array = [
		[Kit.tube(0.2, 0.34, 0.75, 10), _at(0, 1.1, 0), c],
		[Kit.tube(0.34, 0.12, 0.6, 10), _at(0, 0.45, -0.06), c.darkened(0.2)],
		[Kit.tube(0.03, 0.25, 0.48, 10), _at(0, 1.68, -0.03), c.darkened(0.1)],
		[Kit.ball(0.15), _at(0, 1.6, 0.06), Kit.SOOT],
	]
	var arm := [
		[Kit.tube(0.06, 0.13, 0.6, 7), _at(0, -0.3, 0), c],
		[Kit.ball(0.06), _at(0, -0.62, 0), c.lightened(0.2)],
	]
	return [[_mesh(t, _eyes(0.06, 1.62, 0.2, 0.03), o.eyes, true), Vector3.ZERO], [_mesh(arm, [], EYES, true), Vector3(-0.26, 1.4, 0)], [_mesh(arm, [], EYES, true), Vector3(0.26, 1.4, 0)]]


static func _ooze(o: Dictionary) -> Array:
	var c: Color = o.coat
	var t: Array = [
		[Kit.ball(1.0), Transform3D(Basis.from_scale(Vector3(0.72, 0.62, 0.72)), Vector3(0, 0.36, 0)), c],
		[Kit.ball(1.0), Transform3D(Basis.from_scale(Vector3(0.95, 0.18, 0.95)), Vector3(0, 0.1, 0)), c.darkened(0.2)],
		[Kit.ball(0.28), _at(0.18, 0.78, 0.1), o.belly],
		[Kit.ball(0.16), _at(-0.3, 0.7, -0.15), o.belly],
		[Kit.box(Vector3(0.3, 0.08, 0.08)), _at(-0.1, 0.5, 0.62, Vector3(0, 0, 0.5)), Kit.BONE],
	]
	return [[_mesh(t, _eyes(0.17, 0.62, 0.62, 0.06), EYES, true), Vector3.ZERO]]


# ------------------------------------------------------------------ making one mesh out of many

static func _at(x: float, y: float, z: float, turn := Vector3.ZERO) -> Transform3D:
	return Transform3D(Basis.from_euler(turn), Vector3(x, y, z))


## A tube (which stands along Y) laid from one point to another.
static func _along(a: Vector3, b: Vector3) -> Transform3D:
	return Transform3D(Basis(Quaternion(Vector3.UP, (b - a).normalized())), (a + b) / 2.0)


static func _eyes(x: float, y: float, z: float, r: float) -> Array:
	return [[Kit.ball(r), _at(-x, y, z), Color.WHITE], [Kit.ball(r), _at(x, y, z), Color.WHITE]]


static func _mesh(list: Array, eyes: Array = [], glow := EYES, thin := false) -> ArrayMesh:
	var m := ArrayMesh.new()
	_surface(m, list)
	m.surface_set_material(0, _cloth(thin))
	if not eyes.is_empty():
		_surface(m, eyes)
		m.surface_set_material(1, Kit.paint(glow, 2.6 if glow != Color("2a2430") else 0.0))
	return m


static func _surface(m: ArrayMesh, list: Array) -> void:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var idx := PackedInt32Array()
	for e: Array in list:
		var a: Array = (e[0] as PrimitiveMesh).get_mesh_arrays()
		var t: Transform3D = e[1]
		var turn := t.basis.inverse().transposed()
		var base := v.size()
		v.append_array(t * (a[Mesh.ARRAY_VERTEX] as PackedVector3Array))
		for q: Vector3 in a[Mesh.ARRAY_NORMAL]:
			n.append((turn * q).normalized())
			c.append(e[2])
		for i: int in a[Mesh.ARRAY_INDEX]:
			idx.append(base + i)
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = v
	arrays[Mesh.ARRAY_NORMAL] = n
	arrays[Mesh.ARRAY_COLOR] = c
	arrays[Mesh.ARRAY_INDEX] = idx
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)


static func _cloth(thin: bool) -> StandardMaterial3D:
	if _paint == null:
		_paint = StandardMaterial3D.new()
		_paint.vertex_color_use_as_albedo = true
		_paint.vertex_color_is_srgb = true
		_paint.roughness = 0.9
		_thin = _paint.duplicate()
		_thin.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_thin.albedo_color = Color(1, 1, 1, 0.72)
	return _thin if thin else _paint
