class_name FoeFigure
extends Figure
## A foe's body, as the web game wears it (web/src/game/play/mobs.ts, animateModel): which model, how large, what colour comes
## from data/foe_models.json, which clip goes with which moment from here. The models are the web's own, unpacked by
## tools/models/foes.mjs, each a metre tall. `Foe.pose` leads it.

const FOLDER := "res://art/foes/"
const PERSON := 1.72 ## how tall the web counts a stock person
const HEAD := 0.58 ## a stock person's head is made smaller, the web's `headScale`
## The names a clip goes by: a Meshy body brings its own (the web's CLIP_ALIAS), the small goblins have three in small letters.
const ALSO := {
	"Walk": ["Walking_D_Skeletons", "Walking_A", "Walking", "Fly", "idle"], "Run": ["Running_A", "Running", "Fly", "Walk", "idle"], "Idle": ["Hover", "idle"],
	"Idle_Combat": ["Idle", "Hover", "idle"], "Attack": ["1H_Melee_Attack_Slice_Diagonal", "Bite", "Dive", "attack"], "Heavy": ["Axe_Spin_Attack", "Attack", "1H_Melee_Attack_Slice_Diagonal", "attack"],
	"Cast": ["Special", "Spellcast_Raise", "Spellcast_Shoot", "Attack"], "Loose": ["Special", "Spellcast_Shoot", "Attack"], "Hit": ["Hit_A"], "Death": ["Death_A", "dead"],
}
const ROUND: Array[String] = ["Idle", "Idle_Combat", "IdlePant", "Hover", "idle", "Walk", "Walking", "Walking_A", "Walking_D_Skeletons", "Run", "Running", "Running_A", "Fly", "Sleep"]

static var _scenes: Dictionary[String, PackedScene] = {}
static var _paints: Dictionary[String, Material] = {}
static var _lit: StandardMaterial3D

var _anim: AnimationPlayer
var _model: Node3D
var _meshes: Array[MeshInstance3D] = []
var _beast: Dictionary = {}
var _names: Dictionary[String, String] = {}
var _now := ""
var _flash := 0.0
var _lean := 0.0
var _long := 0.0 ## how far a beast's feet reach before and behind it, together


## Whether a foe of this kind has a body in the game.
static func known(kind: String) -> bool:
	return not _files(kind).is_empty()


static func of(kind: String, nr: int) -> FoeFigure:
	var files := _files(kind)
	if files.is_empty():
		return null
	var f := FoeFigure.new()
	f._put_on(kind, files[nr % files.size()])
	return f


static func _files(kind: String) -> Array[String]:
	var out: Array[String] = []
	for url: String in GameData.table("foe_models").get(kind, {}).get("urls", []):
		var file := FOLDER + url.get_file()
		if ResourceLoader.exists(file):
			out.append(file)
	return out


func _put_on(kind: String, file: String) -> void:
	var worn: Dictionary = GameData.table("foe_models")[kind]
	var tall := float(GameData.table("foes")[kind]["height"])
	if not _scenes.has(file):
		_scenes[file] = load(file)
	_model = _scenes[file].instantiate()
	add_child(_model)
	var big := tall * float(worn.get("size", 1.0))
	if worn.has("scale"): # as large as it was made
		big = float(worn["scale"]) * 0.439
	_model.scale = Vector3.ONE * big
	_model.position.y = float(worn.get("lift", 0.0))
	_beast = worn.get("beast", {})
	_long = tall if worn.get("quad", false) else 0.0
	for m: MeshInstance3D in _model.find_children("*", "MeshInstance3D", true, false):
		if m.get_parent().name.begins_with("handslot"): # the web empties a stock person's hands and gives them their own
			m.visible = false
			continue
		_meshes.append(m)
		m.visibility_range_end = Foes.FAR
		for i in m.mesh.get_surface_count():
			m.set_surface_override_material(i, _paint(file, m.mesh.surface_get_material(i), worn))
	if kind == "soldier":
		_carry(_musket())
	if not worn.get("quad", false) and not worn.get("gob", false) and not worn.has("head"):
		for s: Skeleton3D in _model.find_children("*", "Skeleton3D", true, false):
			var head := s.find_bone("head")
			if head >= 0:
				s.set_bone_pose_scale(head, Vector3.ONE * HEAD)
	_anim = _model.find_children("*", "AnimationPlayer", true, false)[0]
	_anim.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	for c in ROUND:
		if _anim.has_animation(c):
			_anim.get_animation(c).loop_mode = Animation.LOOP_LINEAR


## In the right hand, as large as it is whoever holds it.
func _carry(what: Node3D) -> void:
	var hand := _model.find_child("handslot_r", true, false) as Node3D
	if hand == null:
		return
	hand.add_child(what)
	var by := Transform3D.IDENTITY
	var n := hand.get_parent() as Node3D
	while n != self:
		by = n.transform * by
		n = n.get_parent() as Node3D
	what.scale = Vector3.ONE / by.basis.get_scale().x


## The web's, from the same three shapes (web/src/game/play/weapons.ts): wood, barrel, bayonet.
static func _musket() -> Node3D:
	var gun := Node3D.new()
	var wood := BoxMesh.new()
	wood.size = Vector3(0.06, 0.9, 0.08)
	var barrel := CylinderMesh.new()
	barrel.top_radius = 0.015
	barrel.bottom_radius = 0.015
	barrel.height = 0.5
	barrel.radial_segments = 6
	var point := CylinderMesh.new()
	point.top_radius = 0.0
	point.bottom_radius = 0.02
	point.height = 0.3
	point.radial_segments = 4
	for part: Array in [[wood, Color.hex(0x5b4632ff), 0.2, 0.0], [barrel, Color.hex(0x55595eff), 0.85, 0.02], [point, Color.hex(0xd0d4d8ff), 1.25, 0.02]]:
		var m := MeshInstance3D.new()
		var paint := StandardMaterial3D.new()
		paint.albedo_color = part[1]
		paint.roughness = 0.9 if part[0] == wood else 0.45
		(part[0] as PrimitiveMesh).material = paint
		m.mesh = part[0]
		m.position = Vector3(0, part[2], part[3])
		m.visibility_range_end = Foes.FAR
		gun.add_child(m)
	return gun


static func _paint(file: String, was: Material, worn: Dictionary) -> Material:
	var id := "%s %s %s" % [file, was.get_instance_id() if was else 0, worn.get("tint", 0)]
	if not _paints.has(id):
		var m: StandardMaterial3D = was.duplicate() if was is StandardMaterial3D else StandardMaterial3D.new()
		m.albedo_color = m.albedo_color * Color.hex((int(worn.get("tint", 0xffffff)) << 8) | 0xff)
		m.metallic_specular = 0.3
		if worn.has("roughness"):
			m.roughness = worn["roughness"]
		if worn.has("emissive"):
			m.emission_enabled = true
			m.emission = Color.hex((int(worn["emissive"]) << 8) | 0xff)
			m.emission_energy_multiplier = worn.get("emissiveIntensity", 1.0)
		if worn.has("fade"):
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_DEPTH_PRE_PASS
			m.albedo_color.a = worn["fade"]
		_paints[id] = m
	return _paints[id]


func flash(seconds := 0.12) -> void:
	if _lit == null:
		_lit = StandardMaterial3D.new()
		_lit.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_lit.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_lit.albedo_color = Color(1.0, 0.92, 0.8, 0.55)
	if _flash <= 0.0:
		for m in _meshes:
			m.material_overlay = _lit
	_flash = seconds


## Shows what the foe is doing, `dt` further on.
func follow(f: Foe, dt: float) -> void:
	if _flash > 0.0:
		_flash -= dt
		if _flash <= 0.0:
			for m in _meshes:
				m.material_overlay = null
	var part := clampf(1.0 - f.t / maxf(0.01, float(f.atk.get("tell" if f.state == Foe.TELL else "active", 1.0))), 0.0, 1.0) if f.atk else 0.0
	var lean := 0.0
	match f.state:
		Foe.DEAD:
			if not _pose(_clip(f, "death", "Death"), dt, 20.0, -2.0, f.dead_for):
				lean = PI / 2.0
		Foe.STAGGER:
			if not _pose(_clip(f, "hurt", "Hit"), dt, 20.0, 1.0 - f.t / 0.7):
				lean = 0.35
		Foe.TELL, Foe.ACTIVE:
			var tell := f.state == Foe.TELL
			var pair: Array = _beast.get("atk", {}).get(str(f.atk["name"]), [_beast.get("tell", ""), _beast.get("hit", "")])
			var ok: bool
			if _beast:
				var same: bool = pair[0] == pair[1]
				ok = _pose(pair[0], dt, 14.0, (0.45 if same else 0.9) * part) if tell else _pose(pair[1], dt, 30.0, lerpf(0.45 if same else 0.15, 0.92, part))
			else:
				var cast: bool = f.atk.get("tellPose", "") == "cast"
				var what := ("Cast" if tell else "Loose") if cast else "Heavy" if f.atk.get("hitPose", "") == "heavy" else "Attack"
				ok = _pose(_find(what), dt, 14.0 if tell else 30.0, 0.4 * part if tell else 0.4 + 0.4 * part)
			if not ok:
				lean = 0.22 * part if tell else -0.35 * (1.0 - part)
		_:
			var run := float(f.def["run"])
			if f.speed > run * 0.7:
				_pose(_clip(f, "run", "Run"), dt, 8.0, -1.0, maxf(0.7, f.speed / (run * 0.85)))
			elif f.speed > 0.2:
				_pose(_clip(f, "walk", "Walk"), dt, 8.0, -1.0, maxf(0.6, f.speed / maxf(0.8, float(f.def["speed"]))))
			elif f.lurking and _beast.has("lurk"):
				_pose(_beast["lurk"], dt, 4.0, -1.0, 0.6)
			elif not _pose(_clip(f, "alert" if f.roused and _beast.has("alert") else "idle", "Idle_Combat" if f.roused else "Idle"), dt, 5.0):
				_pose(_find("Walk"), dt, 5.0, 0.0)
	_lean = lerpf(_lean, lean, 1.0 - exp(-14.0 * dt))
	# one that has no clip for it leans back, springs, or rolls onto its side
	if f.state == Foe.DEAD:
		rotation = Vector3(0, 0, _lean)
	else:
		rotation = Vector3(-_lean, 0, 0)
	# leaning over its middle would put the front feet in the ground
	position.y = sin(-_lean) * 0.5 * _long if _lean < 0.0 and f.state != Foe.DEAD else 0.0


func _clip(_f: Foe, beast: String, other: String) -> String:
	return _beast[beast] if _beast.has(beast) else _find(other)


## The name this body has for a clip, or "".
func _find(what: String) -> String:
	if not _names.has(what):
		_names[what] = ""
		for n: String in [what] + ALSO.get(what, []):
			if _anim.has_animation(n):
				_names[what] = n
				break
	return _names[what]


## One clip: `at` a place in it from 0 to 1, or running on at `rate`; -2: `rate` is its second. False when there is none.
func _pose(clip: String, dt: float, quick: float, at := -1.0, rate := 1.0) -> bool:
	if clip == "" or not _anim.has_animation(clip):
		return false
	if _now != clip:
		_now = clip
		_anim.play(clip, 2.0 / quick)
		if at > -1.0:
			_anim.seek(clampf(at, 0.0, 0.999) * _anim.current_animation_length, true)
	if at == -1.0:
		_anim.advance(dt * rate)
		return true
	var long := _anim.current_animation_length
	var to := minf(rate, long * 0.999) if at == -2.0 else clampf(at, 0.0, 0.999) * long
	var gone := to - _anim.current_animation_position
	if gone < -0.02:
		_anim.seek(to, true)
	else:
		_anim.advance(maxf(0.0, gone))
	return true
