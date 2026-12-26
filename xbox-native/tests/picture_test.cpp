#include "../engine/platform/uwp/picture_uwp.h"

#include <cstdio>

static int failed = 0;

static void check(int p_device, int p_width, int p_height, const char *p_what) {
	const Picture most = largest_picture(p_device);
	if (most.width != p_width || most.height != p_height) {
		std::printf("FAILED: %s, not %d x %d\n", p_what, most.width, most.height);
		failed++;
	}
}

int main() {
	// web/src/input/xboxProfile.ts, which the design notes agree with.
	check(VEYR_DEVICE_SERIES_X, 2560, 1440, "a Series X draws 2560 x 1440, as in the web game");
	check(VEYR_DEVICE_SERIES_S, 1920, 1080, "a Series S draws 1920 x 1080, as in the web game");
	check(VEYR_DEVICE_UNKNOWN, 1920, 1080, "a console that nobody knows is treated like the smaller one");
	check(VEYR_DEVICE_PC, 3840, 2160, "a PC may draw all of its screen");
	if (!failed) {
		std::puts("picture: ok");
	}
	return failed ? 1 : 0;
}
