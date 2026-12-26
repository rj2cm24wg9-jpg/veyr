#pragma once

#include "veyr_host.h"

#include <algorithm>

// Plain C++, so that tests/run.sh can try it anywhere.

struct Picture {
	int width, height;
};

// How large the picture is drawn; the system stretches it over the window and the television.
//   - A console's window says 1920 x 1080 whatever the television shows (Cemu, PPSSPP and others found it so): there the television decides.
//   - A console gets no more than the web game gives it (PIXELS in web/src/input/platform.ts). More does not only cost speed: another game
//     drew at 3840 x 2160 on a console, used more of the card's memory than it was given, and stood still.
inline constexpr Picture picture_for(VeyrDevice p_device, Picture p_window, Picture p_television) {
	const bool pc = p_device == VEYR_DEVICE_PC;
	const Picture whole = pc || p_television.width < 1 || p_television.height < 1 ? p_window : p_television;
	const Picture most = pc ? Picture{ 3840, 2160 } : p_device == VEYR_DEVICE_SERIES_X ? Picture{ 2560, 1440 } : Picture{ 1920, 1080 };
	return { std::clamp(whole.width, 1, most.width), std::clamp(whole.height, 1, most.height) };
}
