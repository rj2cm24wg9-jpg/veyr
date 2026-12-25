#include "host.h"

#include <array>

#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Gaming.Input.h>

using namespace winrt::Windows::Gaming::Input;

namespace pads {

static std::mutex mutex;
static std::array<Gamepad, VEYR_PADS> slots{ nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr };

static void tell(int p_slot, bool p_there) {
	VeyrEvent event = {};
	event.kind = VEYR_EVENT_PAD;
	event.a = p_slot;
	event.b = p_there;
	event.usec = now_usec();
	send(event);
	journal::line("Controller " + std::to_string(p_slot + 1) + (p_there ? " connected." : " gone."), false);
}

static void add(const Gamepad &p_pad) {
	int slot = -1;
	{
		std::lock_guard lock(mutex);
		for (int i = 0; i < VEYR_PADS; i++) {
			if (slots[i] == p_pad) {
				return;
			}
			if (slot < 0 && !slots[i]) {
				slot = i;
			}
		}
		if (slot < 0) {
			return;
		}
		slots[slot] = p_pad;
	}
	tell(slot, true);
}

static void remove(const Gamepad &p_pad) {
	int slot = -1;
	{
		std::lock_guard lock(mutex);
		for (int i = 0; i < VEYR_PADS; i++) {
			if (slots[i] == p_pad) {
				slots[i] = nullptr;
				slot = i;
			}
		}
	}
	if (slot >= 0) {
		tell(slot, false);
	}
}

void start() {
	Gamepad::GamepadAdded([](auto &&, const Gamepad &p_pad) { add(p_pad); });
	Gamepad::GamepadRemoved([](auto &&, const Gamepad &p_pad) { remove(p_pad); });
	for (const Gamepad &pad : Gamepad::Gamepads()) {
		add(pad);
	}
}

bool state(int p_slot, VeyrPad *r_pad) {
	if (p_slot < 0 || p_slot >= VEYR_PADS) {
		return false;
	}
	Gamepad pad = nullptr;
	{
		std::lock_guard lock(mutex);
		pad = slots[p_slot];
	}
	if (!pad) {
		return false;
	}
	const GamepadReading now = pad.GetCurrentReading();
	r_pad->buttons = uint32_t(now.Buttons);
	r_pad->left_trigger = float(now.LeftTrigger);
	r_pad->right_trigger = float(now.RightTrigger);
	r_pad->left_x = float(now.LeftThumbstickX);
	r_pad->left_y = float(now.LeftThumbstickY);
	r_pad->right_x = float(now.RightThumbstickX);
	r_pad->right_y = float(now.RightThumbstickY);
	r_pad->usec = now.Timestamp;
	return true;
}

void rumble(int p_slot, float p_low, float p_high, float p_left, float p_right) {
	if (p_slot < 0 || p_slot >= VEYR_PADS) {
		return;
	}
	std::lock_guard lock(mutex);
	if (slots[p_slot]) {
		slots[p_slot].Vibration({ p_low, p_high, p_left, p_right });
	}
}

uint32_t held() {
	uint32_t all = 0;
	for (int i = 0; i < VEYR_PADS; i++) {
		VeyrPad pad = {};
		if (state(i, &pad)) {
			all |= pad.buttons;
		}
	}
	return all;
}

} // namespace pads
