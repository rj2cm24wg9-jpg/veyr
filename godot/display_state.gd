extends RefCounted

const PROFILES := ["Low", "Medium", "High"]
const SCALES := [0.55, 0.75, 1.0]

static func apply(viewport: Viewport, profile: int):
	viewport.scaling_3d_scale = SCALES[profile]
	Engine.max_fps = 30 if profile == 0 else 60

# Give the WebView canvas a useful accessible name without publishing save
# identifiers or chat content. Only call across the bridge on state changes.
static func announce(text: String):
	if OS.has_feature("web"):
		var canvas = JavaScriptBridge.get_interface("document").getElementById("canvas")
		if canvas:
			canvas.setAttribute("aria-label",text)
