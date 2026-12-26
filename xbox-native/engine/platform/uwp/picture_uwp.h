#pragma once

#include "veyr_host.h"

// Plain C++, so that tests/run.sh can try it anywhere.

struct Picture {
	int width, height;
};

// The largest picture that is drawn, whatever the window says; the system stretches it over the television. A console gets what the web game
// gives it (PIXELS in web/src/input/platform.ts). More does not only cost speed: another game drew at 3840 x 2160 on a console, used more of
// the card's memory than it was given, and stood still.
inline constexpr Picture largest_picture(int p_device) {
	switch (p_device) {
		case VEYR_DEVICE_PC:
			return { 3840, 2160 };
		case VEYR_DEVICE_SERIES_X:
			return { 2560, 1440 };
		default:
			return { 1920, 1080 };
	}
}
