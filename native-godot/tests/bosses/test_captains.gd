extends Fighter
## The captain's duel and the two bosses who share it. They are not in the order of the story here: a test starts them.


func test_finlay() -> void:
	await both_ways("finlay", "wpn_blackiron_sword", 18, ["arm_steel_chest", "arm_steel_legs", "arm_steel_kite"], false)


func test_stevie() -> void:
	await both_ways("stevie", "wpn_steel_sword", 14, ["arm_steel_chest", "arm_steel_legs", "arm_steel_kite"], false)


func test_grave_king() -> void:
	await both_ways("grave_king", "wpn_grave_blade", 25, ["arm_steel_chest", "arm_steel_legs", "arm_steel_kite"], false)
