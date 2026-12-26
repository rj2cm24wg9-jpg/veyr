#include "joypad_uwp.h"

#include "core/os/os.h"

static const struct {
	uint32_t bit;
	JoyButton button;
} BUTTONS[] = {
	{ VEYR_PAD_A, JoyButton::A },
	{ VEYR_PAD_B, JoyButton::B },
	{ VEYR_PAD_X, JoyButton::X },
	{ VEYR_PAD_Y, JoyButton::Y },
	{ VEYR_PAD_VIEW, JoyButton::BACK },
	{ VEYR_PAD_MENU, JoyButton::START },
	{ VEYR_PAD_LS, JoyButton::LEFT_STICK },
	{ VEYR_PAD_RS, JoyButton::RIGHT_STICK },
	{ VEYR_PAD_LB, JoyButton::LEFT_SHOULDER },
	{ VEYR_PAD_RB, JoyButton::RIGHT_SHOULDER },
	{ VEYR_PAD_UP, JoyButton::DPAD_UP },
	{ VEYR_PAD_DOWN, JoyButton::DPAD_DOWN },
	{ VEYR_PAD_LEFT, JoyButton::DPAD_LEFT },
	{ VEYR_PAD_RIGHT, JoyButton::DPAD_RIGHT },
	{ VEYR_PAD_PADDLE1, JoyButton::PADDLE1 },
	{ VEYR_PAD_PADDLE2, JoyButton::PADDLE2 },
	{ VEYR_PAD_PADDLE3, JoyButton::PADDLE3 },
	{ VEYR_PAD_PADDLE4, JoyButton::PADDLE4 },
};

void JoypadUWP::_axis(int p_slot, JoyAxis p_axis, float p_new, float p_old) {
	if (p_new != p_old) {
		Input::get_singleton()->joy_axis(p_slot, p_axis, p_new);
	}
}

void JoypadUWP::_connect(int p_slot, bool p_connected) {
	pads[p_slot] = Pad();
	pads[p_slot].connected = p_connected;
	Input::get_singleton()->joy_connection_changed(p_slot, p_connected, p_connected ? "Xbox Controller" : "", "__UWP_GAMEPAD__");
	if (p_connected) {
		Input::get_singleton()->set_joy_features(p_slot, this);
	}
}

void JoypadUWP::process() {
	Input *input = Input::get_singleton();
	const uint64_t now = OS::get_singleton()->get_ticks_usec();
	for (int i = 0; i < VEYR_PADS; i++) {
		VeyrPad state = {};
		const bool connected = host->pad_state(i, &state) != 0;
		Pad &pad = pads[i];
		if (connected != pad.connected) {
			_connect(i, connected); // Lets go of everything that was held.
		}
		if (!connected) {
			continue;
		}

		const uint32_t changed = state.buttons ^ pad.last.buttons;
		if (changed) {
			for (const auto &b : BUTTONS) {
				if (changed & b.bit) {
					input->joy_button(i, b.button, (state.buttons & b.bit) != 0);
				}
			}
		}
		// Down is positive in Godot.
		_axis(i, JoyAxis::LEFT_X, state.left_x, pad.last.left_x);
		_axis(i, JoyAxis::LEFT_Y, -state.left_y, -pad.last.left_y);
		_axis(i, JoyAxis::RIGHT_X, state.right_x, pad.last.right_x);
		_axis(i, JoyAxis::RIGHT_Y, -state.right_y, -pad.last.right_y);
		_axis(i, JoyAxis::TRIGGER_LEFT, state.left_trigger, pad.last.left_trigger);
		_axis(i, JoyAxis::TRIGGER_RIGHT, state.right_trigger, pad.last.right_trigger);
		pad.last = state;

		const uint64_t stamp = input->get_joy_vibration_timestamp(i);
		if (stamp > pad.rumble_stamp) {
			pad.rumble_stamp = stamp;
			const Vector2 strength = input->get_joy_vibration_strength(i); // x: weak, y: strong
			const float seconds = input->get_joy_vibration_duration(i);
			host->pad_rumble(i, strength.y, strength.x, 0, 0);
			const bool on = strength.x > 0 || strength.y > 0;
			pad.rumble_end = on && seconds > 0 ? now + uint64_t(seconds * 1000000.0) : 0;
		} else if (pad.rumble_end != 0 && now >= pad.rumble_end) {
			pad.rumble_end = 0;
			host->pad_rumble(i, 0, 0, 0, 0);
		}
	}
}

void JoypadUWP::stop_rumble() {
	for (int i = 0; i < VEYR_PADS; i++) {
		if (pads[i].connected) {
			host->pad_rumble(i, 0, 0, 0, 0);
			pads[i].rumble_end = 0;
		}
	}
}

JoypadUWP::JoypadUWP(const VeyrHost *p_host) :
		host(p_host) {
}
