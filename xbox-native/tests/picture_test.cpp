#include "../engine/platform/uwp/picture_uwp.h"

#include <cstdio>

static int failed = 0;

static void check(const char *p_what, VeyrDevice p_device, Picture p_window, Picture p_television, Picture p_should) {
	const Picture is = picture_for(p_device, p_window, p_television);
	if (is.width != p_should.width || is.height != p_should.height) {
		std::printf("FAILED: %s, not %d x %d\n", p_what, is.width, is.height);
		failed++;
	}
}

int main() {
	const Picture hd = { 1920, 1080 }, qhd = { 2560, 1440 }, uhd = { 3840, 2160 };
	// The sizes are those of web/src/input/xboxProfile.ts, which the design notes agree with.
	check("a Series X draws 2560 x 1440 for a 4K television, though its window says 1920 x 1080", VEYR_DEVICE_SERIES_X, hd, uhd, qhd);
	check("a Series S draws 1920 x 1080 for it", VEYR_DEVICE_SERIES_S, hd, uhd, hd);
	check("a console that nobody knows is treated like the smaller one", VEYR_DEVICE_UNKNOWN, hd, uhd, hd);
	check("nobody draws more than the television shows", VEYR_DEVICE_SERIES_X, hd, hd, hd);
	check("a window that does say 3840 x 2160 changes nothing", VEYR_DEVICE_SERIES_X, uhd, uhd, qhd);
	check("without a word from the television the window decides", VEYR_DEVICE_SERIES_X, hd, { 0, 0 }, hd);
	check("on a PC the window decides", VEYR_DEVICE_PC, { 800, 600 }, { 800, 600 }, { 800, 600 });
	check("and may have all of a large screen", VEYR_DEVICE_PC, uhd, uhd, uhd);
	check("there is always something to draw", VEYR_DEVICE_PC, { 0, 0 }, { 0, 0 }, { 1, 1 });
	if (!failed) {
		std::puts("picture: ok");
	}
	return failed ? 1 : 0;
}
