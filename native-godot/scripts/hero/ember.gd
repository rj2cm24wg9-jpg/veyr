class_name Ember
extends Node
## Ember: the breath that burns. Once Tanic has seen a blade it is the hero's, and a staff in the hand makes it hotter,
## cheaper and quicker (web/src/game/systems/combat/staff.ts, Game.ts castEmber).

const SPEED := 19.0
const LIFE := 0.9
const FIRE := 14.0
const CAST := 0.5
const REACH := 14.0

var _wait := 0.0


func _ready() -> void:
	Pool.stock("ember", Shot.ember, 6)
	Pool.stock("ember_burst", _make_burst, 4)
	Pad.action.connect(func(a: String, down: bool) -> void:
		if a == "ember" and down:
			cast())


func _physics_process(dt: float) -> void:
	_wait = maxf(0.0, _wait - dt)
	var h := Game.hero
	if h and h.breath < h.max_breath():
		h.breath = minf(h.max_breath(), h.breath + (1.2 if h.fighting > 0.0 else 3.0) * dt)


static func how() -> Dictionary:
	var t: Dictionary = Moves.table()
	return t.staffs.get(Game.equipped("main").get("id", ""), t.ember)


static func damage() -> float:
	return roundf(FIRE * float(how().power) * Game.hero.marks.bonus("ember"))


func cast() -> bool:
	var h := Game.hero
	if not Game.has_flag("ember") or not h.controls or h.hp <= 0.0 or not Game.playing:
		return false
	if h.riding:
		h.steed.get_down()
		return false
	if h.arms.action != "" or _wait > 0.0:
		return false
	var c := how()
	if h.breath < float(c.cost):
		Game.say("No breath for Ember", "plain", 1.5)
		return false
	h.breath -= float(c.cost)
	_wait = float(c.cd)
	var foe := h.sight.soft(h.heading, REACH)
	if foe:
		h.turn_to_place(foe.global_position)
	else:
		h.turn_to(h.heading)
	h.arms.start("cast", CAST, Moves.LANDS.cast, _launch.bind(foe))
	return true


func _launch(foe: Node3D) -> void:
	var h := Game.hero
	var from := h.eye() + h.ahead() * 0.7 + Vector3.DOWN * 0.3
	var way := from.direction_to(HeroAim.chest(foe)) if HeroAim.fights(foe) else h.sight.line(from, SPEED * LIFE)
	var n := int(damage())
	Pad.rumble(0.1, 0.5, 0.12)
	h.feel.kick(0.06)
	(Pool.take("ember") as Shot).loose(from, way, SPEED, SPEED * LIFE, 0.5, 1, _hit.bind(n))
	if h.techniques:
		h.techniques.cast()


func _hit(foe: Node3D, n: int) -> void:
	if foe == null:
		return
	var h := Game.hero
	flash(HeroAim.chest(foe), 1.0)
	h.arms.land_on(foe, 1.0, "light1", n)
	h.feel.hold(0.03)
	Pad.rumble(0.3, 0.2, 0.08)
	h.marks.note("burn")


## Fire opening and gone in a third of a second.
static func flash(at: Vector3, r: float) -> void:
	var b := Pool.take("ember_burst") as Node3D
	b.global_position = at
	b.scale = Vector3.ONE * 0.3
	var t := b.create_tween()
	t.tween_property(b, "scale", Vector3.ONE * r, 0.22).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
	Pool.give_after(b, 0.26)


static func _make_burst() -> Node3D:
	var n := Node3D.new()
	var paint := StandardMaterial3D.new()
	paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	paint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	paint.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	paint.albedo_color = Color(1.0, 0.5, 0.16, 0.5)
	var m := MeshInstance3D.new()
	m.mesh = Kit.ball(1.0)
	m.material_override = paint
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.add_child(m)
	return n
