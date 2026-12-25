class_name SettingWords
## Every setting's name and what it does in one short line, in the sections the settings screen shows them in.

## section -> [[key, name, words]]
const SECTIONS := {
	"Controller": [
		["look", "Look speed", "How fast the right stick turns you."],
		["aim", "Aim speed", "How fast it turns you while you guard or draw a bow."],
		["dead_left", "Left stick dead zone", "Raise it if you walk without touching the stick."],
		["dead_right", "Right stick dead zone", "Raise it if the view drifts by itself."],
		["invert_x", "Invert left and right", "Push the stick left to look right."],
		["invert_y", "Invert up and down", "Push the stick up to look down."],
		["edge_run", "Run at the edge", "Push the left stick all the way to run."],
		["hold_sprint", "Hold to sprint", "On: hold the stick in to sprint. Off: press it once."],
		["aim_assist", "Aim assist", "Your blows lean towards the foe in front of you."],
		["vibration", "Vibration", "How hard the controller shakes. 0 is off."],
		["mouse", "Mouse speed", "How fast the mouse turns you."],
	],
	"Picture": [
		["graphics", "Graphics", "Performance is steadiest. Quality has the most light and leaves."],
		["frame_rate", "Frame rate", "The most frames a second. 120 needs a screen that can show it."],
		["dynamic_resolution", "Steady picture", "Softens the picture for a moment to keep it smooth in big fights."],
		["fov", "Field of view", "How much you see at once. Wider feels faster."],
		["camera_shake", "Camera shake", "How much a heavy blow moves the view. 0 is off."],
		["brightness", "Brightness", "Raise it if caves are too dark to play in."],
		["frame_times", "Show frame times", "Small numbers in a corner, for finding slow places."],
	],
	"Sound": [
		["vol_master", "Everything", "All sound together."],
		["vol_music", "Music", "The songs of each land, and of its bosses."],
		["vol_ambience", "Surroundings", "Wind, water, birds and rain."],
		["vol_effects", "Effects", "Blows, footsteps, picks and doors."],
		["vol_voice", "Voices", "What people say out loud."],
		["vol_interface", "Menus", "The small sounds these pages make."],
		["vol_chat", "Other players", "How loud other players' voices are."],
	],
	"Interface": [
		["hud_scale", "Size on screen", "Makes everything drawn over the world larger or smaller."],
		["safe_area", "Edge of the screen", "Moves everything inwards, if your television cuts the edge off."],
		["subtitles", "Subtitles", "Shows what is said, and who says it."],
		["subtitle_size", "Subtitle size", "Larger is easier to read from a sofa."],
		["damage_numbers", "Damage numbers", "Shows how much each blow does."],
		["high_contrast", "High contrast", "Darkens what is behind words, so that they stand out more."],
	],
	"Play together": [
		["voice_chat", "Voice chat", "On: other players hear you, and you hear them."],
		["text_chat", "Text chat", "Shows what other players write."],
		["player_names", "Names over players", "Shows who is who from a distance."],
	],
}
const PERCENT := ["look", "aim", "mouse", "dead_left", "dead_right", "vibration", "camera_shake", "brightness", "hud_scale", "safe_area", "subtitle_size",
	"vol_master", "vol_music", "vol_ambience", "vol_effects", "vol_voice", "vol_interface", "vol_chat"]


static func value(key: String) -> String:
	if Settings.DEFAULTS[key] is bool:
		return "On" if Settings.on(key) else "Off"
	if key in PERCENT:
		return "%d%%" % int(Settings.num(key))
	if key == "frame_rate":
		return "%d a second" % int(Settings.num(key))
	if key == "fov":
		return "%d degrees" % int(Settings.num(key))
	return Settings.text(key).capitalize()
