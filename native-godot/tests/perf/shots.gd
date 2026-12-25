extends Pictures
## What blows and rock throw up.


func shot_1_blows() -> void:
	await stand(main.world.spawn + Vector3(0, 0.1, 3), Vector3.BACK)
	var at := hero.global_position + Vector3(0.9, 1.1, 1.6)
	Events.foe_struck.emit(hero, 24, "heavy", at)
	Events.foe_struck.emit(hero, 11, "cut", at + Vector3(-1.9, 0, 0.3))
	Events.hero_struck.emit(0, "parry", hero.global_position + Vector3(-1.2, 1, 1.2))
	for i in 5:
		await get_tree().process_frame
	await take("1_blows")


func shot_2_level() -> void:
	Events.levelled.emit(4)
	Events.impact.emit(1.0, hero.global_position + Vector3(1.5, 0, 1))
	for i in 14:
		await get_tree().process_frame
	await take("2_level_and_dust")
