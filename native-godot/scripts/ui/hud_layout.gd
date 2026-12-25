class_name HudLayout
extends RefCounted
## How large the parts of the HUD may be, so that nothing leaves the safe area or covers its neighbour at any text size.
## `view` is the canvas after the text size has been applied, so a larger size arrives here as a smaller canvas.

const GAP := 12.0
## Title, legend, padding and the gaps between them: what a panel needs besides its list.
const AROUND_LIST := 130.0


static func measure(view: Vector2, safe: float) -> Dictionary:
	var edge := (view * safe).ceil()
	var room := view - edge * 2.0
	var boss := minf(440.0, view.x * 0.36)
	return {
		"edge": edge,
		"boss": boss,
		"side": minf(320.0, (room.x - boss) / 2.0 - GAP),
		"slot": minf(92.0, (room.x - 6.0 * 4.0) / 7.0),
		"list": Vector2(minf(620.0, room.x - 20.0), minf(420.0, room.y - AROUND_LIST)),
	}
