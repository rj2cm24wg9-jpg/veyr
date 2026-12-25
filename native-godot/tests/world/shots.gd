extends Pictures
## Hearthfen through the day, in every weather, and what can be gathered, found and travelled from.


func shot_a_day() -> void:
	for t: Array in [["dawn", 6.3], ["noon", 12.5], ["dusk", 19.2], ["midnight", 0.2]]:
		main.systems.daylight.set_clock(t[1])
		await stand(Vector3(1.5, 0.1, -23), Vector3(-3, 0, 14), 14)
		await take("day_" + t[0])


func shot_gathering() -> void:
	main.systems.daylight.set_clock(17.4)
	await stand(Vector3(7.6, 0.1, 33.6), Vector3(0.35, 0, 1))
	await take("gather_trees")
	for i in 3:
		WorldRules.ahead += 1.0
		await main.systems.gathering._strike(main.systems.gathering.spots.filter(func(s: Dictionary) -> bool: return s.id == "wood_1")[0])
	for i in 400:
		if main.systems.gathering._falling.is_empty() or main.systems.gathering._falling[0].lean > 0.75:
			break
		await get_tree().process_frame
	await take("gather_felled")
	await stand(Vector3(-2.2, 0.1, 43.5), Vector3(0.4, -0.3, 1))
	await take("gather_copper")
	await stand(Vector3(-8.6, 0.1, 28.5), Vector3(0.4, -0.3, 1))
	await take("gather_fibre")
