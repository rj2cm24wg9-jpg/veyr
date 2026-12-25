class_name Bram
extends Duelist
## Bram, Warden of the Giant Forest (web/src/game/play/bosses/bram.ts).
##  1. The Warden wakes: slow two-blow runs of the maul, and a charge if you keep away.
##  2. The forest rages (half his health): three blows, a leap onto you, goblins out of the wood, and roots under whoever
##     stands too near.
##  3. The heartwood splits (the last fifth): four blows, and hardly a breath between.


func _init() -> void:
	greeting = "You cut the old wood. Now the old wood cuts back."
	phase_names = ["", "The Warden wakes", "The forest rages!", "The heartwood splits!"]
	steps = [0.5, 0.2]
	speeds = [0.0, 2.4, 3.2, 3.2]
	size = Vector2(0.75, 2.6)
	word_height = 3.6
	poise = GameData.table("boss_fights").poise.bram
	blows([16, 18, 22], 0.8, 0.65)
	table.rush = {"how": How.RUSH, "tell": 0.9, "lock": 0.65, "turn": 4.0, "speed": 22.0, "time": 0.5, "r": 1.6, "w": 1.6, "dmg": 22, "guard": "block", "knock": 3.0, "rest": 0.7}
	table.leap = {"how": How.LEAP, "tell": 0.8, "lock": 0.56, "r": 2.8, "time": 0.45, "high": 2.6, "dmg": 28, "guard": "block", "knock": 3.2, "open": 1.2, "open_word": ""}


func _on_phase(n: int) -> void:
	super(n)
	if n == 2:
		call_up(2 if _party >= 3 else 1, 4.0)


func _build() -> void:
	company("goblin", 2)
	var bark := Color("4a3a28")
	body(2.6, 1.3, Color("4a5a34"), Color("3a3226"), Color("8a6a48"))
	# bark over the shoulders, a beard like roots, and the wood growing out of his head
	for s: float in [-1.0, 1.0]:
		Kit.put(figure, Kit.box(Vector3(0.55, 0.28, 0.6)), Vector3(s * 0.68, 2.12, 0), bark, Vector3(0, 0, -s * 0.35))
		Kit.put(figure, Kit.tube(0.0, 0.1, 0.55, 5), Vector3(s * 0.82, 2.4, -0.1), bark.lightened(0.1), Vector3(-0.3, 0, -s * 0.5))
		var horn := Node3D.new()
		horn.position = Vector3(s * 0.14, 0.34, 0)
		horn.rotation.z = -s * 0.65
		skull.add_child(horn)
		Kit.put(horn, Kit.tube(0.03, 0.07, 0.8, 5), Vector3(0, 0.4, 0), bark)
		Kit.put(horn, Kit.tube(0.0, 0.05, 0.5, 5), Vector3(-s * 0.05, 0.75, 0.12), bark, Vector3(0.5, 0, s * 0.9))
		Kit.put(horn, Kit.tube(0.0, 0.045, 0.45, 5), Vector3(s * 0.12, 0.62, -0.05), bark, Vector3(-0.3, 0, -s * 0.9))
		Kit.put(horn, Kit.ball(0.12), Vector3(0, 0.82, 0), Kit.MOSS)
	Kit.put(skull, Kit.tube(0.2, 0.02, 0.6, 7), Vector3(0, -0.12, 0.14), Color("6a5236"))
	Kit.put(figure, Kit.box(Vector3(0.5, 0.35, 0.1)), Vector3(0, 1.7, 0.42), Kit.AMBER.darkened(0.3), Vector3(0, 0, 0.8), 0.7) # the heartwood
	# the maul: a trunk on a haft
	var h := hand(2.6)
	Kit.put(h, Kit.tube(0.06, 0.07, 2.0, 7), Vector3(0, 0, 0.6), Kit.TIMBER, Vector3(PI / 2, 0, 0))
	Kit.put(h, Kit.tube(0.32, 0.32, 0.95, 8), Vector3(0, 0, 1.55), bark, Vector3(0, 0, 0))
	for y: float in [-0.36, 0.36]:
		Kit.put(h, Kit.tube(0.35, 0.35, 0.1, 8), Vector3(0, y, 1.55), Kit.COPPER)
