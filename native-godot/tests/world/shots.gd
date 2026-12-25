extends Pictures
## Hearthfen through the day, in every weather, and what can be gathered, found and travelled from.


func shot_a_day() -> void:
	main.systems.weather.turn("clear")
	for t: Array in [["dawn", 6.3], ["noon", 12.5], ["dusk", 19.2], ["midnight", 0.2]]:
		main.systems.daylight.set_clock(t[1])
		await stand(Vector3(1.5, 0.1, -23), Vector3(-3, 0, 14), 14)
		await take("day_" + t[0])


func shot_gathering() -> void:
	main.systems.weather.turn("clear")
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


func shot_rain() -> void:
	await stand(Vector3(0, 0.1, -16), Vector3(0, 0, 1))
	for p: Array in [["rain_dawn", 6.3, "rain"], ["rain_noon", 12.5, "rain"], ["storm_dusk", 19.2, "storm"], ["rain_midnight", 0.2, "rain"], ["snow_noon", 12.5, "snow"], ["fog_dawn", 6.3, "fog"]]:
		main.systems.daylight.set_clock(p[1])
		main.systems.weather.turn(p[2])
		main.systems.daylight.settle()
		for i in 70:
			await get_tree().process_frame
		await take(p[0])


func shot_places() -> void:
	main.systems.weather.turn("clear")
	main.systems.daylight.set_clock(18.6)
	await stand(Vector3(-4.8, 0.1, -17.2), Vector3(-0.5, 0, 1))
	await take("bedroll")
	Game.ask("member_flag", {"flag": "sh_forest"})
	await stand(Vector3(40, 0.1, 81), Vector3(0, 0, 1))
	await take("shrine")
	await main.systems.travel._rest(Places.of("shrines", "over", true)[1])
	await take("shrine_choose")
	main.systems.travel._panel.close()
	await stand(Vector3(0, 0.1, 78), Vector3(0, 0, 1))
	await take("castle_road")
