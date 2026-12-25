extends Pictures
## Hearthfen through the day, in every weather, and what can be gathered, found and travelled from.


func shot_a_day() -> void:
	for t: Array in [["dawn", 6.3], ["noon", 12.5], ["dusk", 19.2], ["midnight", 0.2]]:
		main.systems.daylight.set_clock(t[1])
		await stand(Vector3(1.5, 0.1, -23), Vector3(-3, 0, 14), 14)
		await take("day_" + t[0])
