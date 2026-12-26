#include "../engine/platform/uwp/barriers_uwp.h"

#include <cstdio>

static int failed = 0;

static void check(bool p_good, const char *p_what) {
	if (!p_good) {
		std::printf("FAILED: %s\n", p_what);
		failed++;
	}
}

int main() {
	check(use_enhanced_barriers(true, true, true), "used when offered, possible and proven");
	check(!use_enhanced_barriers(true, false, true), "not without ID3D12Device10, which makes the resources");
	check(!use_enhanced_barriers(false, true, true), "not when the card does not offer them");
	check(!use_enhanced_barriers(true, true, false), "not before a start with them is known to work");
	check(!use_enhanced_barriers(true, true, ENHANCED_BARRIERS_PROVEN), "a console that offers them starts the way the automatic run does");
	if (!failed) {
		std::puts("barriers: ok");
	}
	return failed ? 1 : 0;
}
