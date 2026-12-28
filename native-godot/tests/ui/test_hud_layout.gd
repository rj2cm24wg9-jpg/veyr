extends Suite
## The HUD fits a television: safe area, boss bar, hotbar and list at every size.

func test_measure_fits_every_television() -> void:
	for view: Vector2 in [Vector2(1280, 720), Vector2(1920, 1080), Vector2(2560, 1440), Vector2(960, 540)]:
		for safe: float in [0.0, 0.03, 0.05]:
			var m := HudLayout.measure(view, safe)
			var room: Vector2 = view - m.edge * 2.0
			check(m.side >= 0.0, "side panel fits %s safe %s" % [view, safe])
			check(m.slot > 0.0 and m.slot * 7.0 + 24.0 <= room.x + 0.01, "hotbar inside safe area %s" % view)
			check(m.boss <= view.x * 0.36 + 0.01, "boss bar capped %s" % view)
			check(m.list.x <= room.x and m.list.y <= room.y, "list inside safe area %s" % view)
			check(m.line <= room.x, "say line inside safe area %s" % view)

func test_text_floor() -> void:
	check(HudLayout.TEXT == 18, "smallest text 27px at 1080p (Xbox Guideline 101)")
