extends Pictures
## Hearthfen, the hill, a tunnel and Cookie.


func shot_1_hearthfen() -> void:
	await stand(Vector3(1.5, 0.1, -23), Vector3(-3, 0, 14))
	await take("1_hearthfen")


func shot_2_copper_hill() -> void:
	hero.swap()
	await stand(_hill() + Vector3(-17.5, 0.1, -5), Vector3(1, 0, 0.25))
	await take("2_copper_hill")


func shot_3_tunnel() -> void:
	# a short tunnel, dug with a good pick
	for i in 18:
		for k in 3:
			main.world.site.dig_at(_hill() + Vector3(-12.5 + i * 0.6, 1.3, 0), 1.45, 9)
	hero.set_first_person(true)
	await stand(_hill() + Vector3(-7.5, 0.6, 0.0), Vector3(1, -0.05, -0.1))
	await take("3_tunnel")
	hero.set_first_person(false)


func shot_4_cookie() -> void:
	await stand(main.world.ring + Vector3(-0.6, 0.1, -5.5), Vector3.BACK, 4)
	for i in 300:
		if main.systems.boss_keeper.boss.state == Foe.TELL:
			break
		await get_tree().physics_frame
	await take("4_cookie")


func _hill() -> Vector3:
	return GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
