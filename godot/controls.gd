extends RefCounted

const BUTTONS := {
	"talk": JOY_BUTTON_A, "dodge": JOY_BUTTON_B, "mine": JOY_BUTTON_X,
	"bag": JOY_BUTTON_Y, "view": JOY_BUTTON_BACK, "pause": JOY_BUTTON_START,
	"sprint": JOY_BUTTON_LEFT_STICK, "center": JOY_BUTTON_RIGHT_STICK,
	"block": JOY_BUTTON_LEFT_SHOULDER, "attack": JOY_BUTTON_RIGHT_SHOULDER,
	"save": JOY_BUTTON_DPAD_DOWN, "swap": JOY_BUTTON_DPAD_UP,
	"less": JOY_BUTTON_DPAD_LEFT, "more": JOY_BUTTON_DPAD_RIGHT
}
const KEYS := {
	"talk": KEY_E, "dodge": KEY_SPACE, "mine": KEY_F, "bag": KEY_I,
	"view": KEY_V, "pause": KEY_ESCAPE, "sprint": KEY_SHIFT, "center": KEY_C,
	"block": KEY_Q, "attack": KEY_J, "save": KEY_P, "swap": KEY_R,
	"less": KEY_MINUS, "more": KEY_EQUAL, "west": KEY_A, "east": KEY_D,
	"north": KEY_W, "south": KEY_S, "left": KEY_LEFT, "right": KEY_RIGHT,
	"up": KEY_UP, "down": KEY_DOWN
}
var deadzone := 0.22
var swapped := false

func configure(dead: float, swap: bool):
	deadzone = clampf(dead, 0.1, 0.5)
	swapped = swap
	for action in KEYS:
		if not InputMap.has_action(action):
			InputMap.add_action(action)
		InputMap.action_erase_events(action)
		var key := InputEventKey.new()
		key.physical_keycode = KEYS[action]
		InputMap.action_add_event(action, key)
		if BUTTONS.has(action):
			var button := InputEventJoypadButton.new()
			var binding: String = action
			if swap and action in ["talk","mine"]:
				binding = "mine" if action == "talk" else "talk"
			button.button_index = BUTTONS[binding]
			InputMap.action_add_event(action, button)
	for pair in [["west","east"],["north","south"],["left","right"],["up","down"],["","block"],["","attack"]]:
		for index in 2:
			if pair[index] == "":
				continue
			var motion := InputEventJoypadMotion.new()
			motion.axis = [JOY_AXIS_LEFT_X,JOY_AXIS_LEFT_Y,JOY_AXIS_RIGHT_X,JOY_AXIS_RIGHT_Y,JOY_AXIS_TRIGGER_LEFT,JOY_AXIS_TRIGGER_RIGHT][["east","south","right","down","block","attack"].find(pair[1])]
			motion.axis_value = -1 if index == 0 else 1
			InputMap.action_add_event(pair[index], motion)
