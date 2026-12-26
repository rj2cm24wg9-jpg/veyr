class_name SafeFrame
extends Control
## Corner marks at the edge of the safe area, shown while the player sets it. All four should be in sight.

const ARM := 46.0


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	resized.connect(queue_redraw)


func _draw() -> void:
	for x: float in [0.0, size.x]:
		for y: float in [0.0, size.y]:
			var at := Vector2(x, y)
			var into := Vector2(1.0 if x == 0.0 else -1.0, 1.0 if y == 0.0 else -1.0)
			for ink: Array in [[Color("1c1720"), 7.0], [Color("c79a45"), 3.0]]:
				draw_polyline([at + Vector2(ARM * into.x, 0), at, at + Vector2(0, ARM * into.y)], ink[0], ink[1])
