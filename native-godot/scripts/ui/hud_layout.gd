class_name HudLayout
extends RefCounted
## How large the parts of the HUD may be, so that nothing leaves the safe area or covers its neighbour at any text size.
## `view` is the canvas after the text size has been applied, so a larger size arrives here as a smaller canvas.

const GAP := 12.0
## The smallest text anywhere, in canvas units: 27 pixels tall on a 1080p television, where 26 is the least that reads
## from a sofa (Xbox Accessibility Guideline 101).
const TEXT := 18
## Title, legend, padding and the gaps between them: what a panel needs besides its list.
const AROUND_LIST := 130.0


static func measure(view: Vector2, safe: float) -> Dictionary:
	var edge := (view * safe).ceil()
	var room := view - edge * 2.0
	var boss := minf(440.0, view.x * 0.36)
	return {
		"edge": edge,
		"boss": boss,
		# clear of the boss bar, and of the middle of the picture
		"side": minf(320.0, minf((room.x - boss) / 2.0 - GAP, view.x * 0.3 - edge.x)),
		"slot": minf(100.0, (room.x - 6.0 * 4.0) / 7.0),
		"line": minf(760.0, room.x - 24.0),
		"list": Vector2(minf(640.0, room.x - 32.0), minf(470.0, room.y - AROUND_LIST)),
	}
