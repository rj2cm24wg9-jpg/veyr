extends Hosted
## What the host makes of a blow that a friend's console says was struck. The foe is the host's.


func test_a_friends_blow() -> void:
	var m := await together()
	m.set_down(HERE, PI)
	var foe := m.boss
	foe.set_physics_process(false)
	var knife := GameData.item("wpn_stone_knife")
	var f: Friend = m.coop.friends[BEA]
	var dress := Friend.dress_of({}, m.player.bag)
	dress[2] = "wpn_stone_knife"
	f.wear(dress)
	same(f.held, "wpn_stone_knife", "a knife in their hand")
	tell(m, foe.global_position + Vector3(0, 0, foe.radius + 1.2))
	var most := VillageHero.heaviest(knife, 1)
	check(most > 2 * CombatRules.strike(knife.damage, true, 1.0), "a combo, a parry and a back turned are worth more than a plain heavy blow")
	foe.hp = foe.max_hp
	m.coop._hit(f, foe, 9999, false)
	same(foe.max_hp - foe.hp, float(most), "no harder than the weapon in the hands of a hero of their level")
	foe.hp = foe.max_hp
	m.coop._hit(f, foe, 26, false)
	same(foe.hp, foe.max_hp, "no second one at once")
	OS.delay_msec(260)
	m.coop._hit(f, foe, 26, false)
	same(foe.max_hp - foe.hp, 26.0, "but as quickly as a knife can be drawn back, and as hard as it was struck")
	check(VillageHero.heaviest(knife, 5) > most, "a hero of level 5 strikes harder")
	await alone_again(m)


## A blow of our own is never more than the host would allow a friend.
func test_our_own_are_within_it() -> void:
	var m := await start()
	JourneyAid.give("wpn_stone_knife")
	JourneyAid.wear("wpn_stone_knife")
	var p: VillageHero = m.player
	var foe := m.boss
	foe.set_physics_process(false)
	foe.max_hp = 1e6
	p.set_down((foe.global_position + Vector3(0, 0, foe.radius + 0.9)) * Vector3(1, 0, 1), PI)
	await frames(4)
	var most := VillageHero.heaviest(p.outfit.weapon, Game.sheet.level)
	var hardest := 0.0
	for heavy: bool in [false, true]:
		for i in 400: # chance decides which of them is critical
			foe.hp = foe.max_hp
			p.stamina = p.max_stamina
			p._riposte_until = p._clock + 1.0
			p.action = "heavy" if heavy else "light3"
			p._land_swing()
			hardest = maxf(hardest, foe.max_hp - foe.hp)
	p.action = ""
	check(hardest > 40.0 and hardest <= most, "a riposte that is critical does %d, and %d is allowed" % [hardest, most])
	await stop(m)
