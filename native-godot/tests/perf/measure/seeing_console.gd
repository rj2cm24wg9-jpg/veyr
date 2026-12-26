class_name SeeingConsole
extends MeasuredConsole
## A console whose game is drawn, that tells what the graphics card's driver has made so far.

var _pictures: Array[float] = []
var _picture_at := 0
var _turning := 0


func begin(args: Dictionary) -> void:
	Perf.set_process(false) # a software card is always too slow, and Perf would make the picture smaller at once
	super(args)


func _process(dt: float) -> void:
	super(dt)
	var now := Time.get_ticks_usec()
	if _picture_at:
		_pictures.append((now - _picture_at) / 1000.0)
	_picture_at = now
	if _turning > 0:
		_turning -= 1
		main.player.look(PI / 8.0, 0.0)


## {made: [2D, mesh, surface, draw, finer], pictures, lifted, worst, usual}: the times are of the pictures since the last ask.
func sights(keep := false) -> Dictionary:
	var made: Array = []
	for k: int in [RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_CANVAS, RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_MESH,
			RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SURFACE, RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_DRAW,
			RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_SPECIALIZATION]:
		made.append(RenderingServer.get_rendering_info(k))
	var t := _pictures.duplicate()
	t.sort()
	if not keep:
		_pictures.clear()
	return {"made": made, "pictures": Engine.get_frames_drawn(), "lifted": main.get_children().all(func(n: Node) -> bool: return not n is Curtain),
		"worst": int(t[-1]) if t else 0, "usual": int(t[t.size() / 2]) if t else 0}


## What Perf does when the graphics card is too busy.
func picture(part: float) -> void:
	Perf.set_picture(part)


func turn() -> void:
	_turning = 16


## A foe of the road, or the boss that waits.
func foe_like(boss: bool) -> int:
	for n: int in main.coop.foes:
		if (main.coop.foes[n].boss_id != "") == boss and main.coop.foes[n].alive():
			return n
	return -1


func go_to_foe(n: int) -> void:
	if main.coop.foes.has(n):
		var at: Vector3 = main.coop.foes[n].global_position
		stand(at + Vector3(4, 0.3, 0), Vector3.LEFT)


func watch_friend() -> void:
	stand(main.player.home + Vector3(1.4, 0, 3.0), Vector3.FORWARD)


func bleed() -> void:
	main.player.hp = main.player.progress.max_hp()
	main.player.take_hit(12, main.player.global_position + Vector3.FORWARD)
