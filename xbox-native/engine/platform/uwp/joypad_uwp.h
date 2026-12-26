#pragma once

#include "veyr_host.h"

#include "core/input/input.h"

// Up to eight Xbox pads, read by the host with Windows.Gaming.Input. A slot of the host is a device of the game.
class JoypadUWP : public Input::JoypadFeatures {
	const VeyrHost *host = nullptr;

	struct Pad {
		bool connected = false;
		VeyrPad last = {};
		uint64_t rumble_stamp = 0;
		uint64_t rumble_end = 0;
	};
	Pad pads[VEYR_PADS];

	void _axis(int p_slot, JoyAxis p_axis, float p_new, float p_old);
	void _connect(int p_slot, bool p_connected);

public:
	virtual bool has_joy_vibration() const override { return true; }

	void process();
	void stop_rumble();

	JoypadUWP(const VeyrHost *p_host);
};
